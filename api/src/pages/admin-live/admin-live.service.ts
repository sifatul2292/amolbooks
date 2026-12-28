import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { WhatsappInboxService } from '../../shared/whatsapp/whatsapp-inbox.service';
import { dhakaToday, TeamTasksService } from '../team-tasks/team-tasks.service';

/** Every open page asks again after a few seconds; they all share one answer from the database. */
const SHARED_MS = 3000;
const SETTLED_CHECK_MS = 60 * 1000;

// The same rules as the tabs of custom-orders.html.
export const PROCESSING_STATUSES = [0, 1, 3, 4, 8];
export const SCHEDULE_ACTIVE = ['scheduled', 'sending', 'failed'];

const DELIVERED = {
  orderStatus: { $nin: [6, 7, 9, 10] },
  $or: [{ 'courierStatus.status': { $in: ['delivered', 'partial_delivered'] } }, { orderStatus: 5 }],
};

export interface LiveCounts {
  orders: Record<'all' | 'processing' | 'in_review' | 'future' | 'confirmed' | 'delivered' | 'cancelled' | 'trash', number>;
  today: { count: number; amount: number };
  /** Changes whenever an order is added, edited or deleted. */
  stamp: string;
  incomplete: { count: number; stamp: string };
  messages: { waiting: number };
}

/** The numbers in the admin menu and above the order list, and a sign that the list has changed. */
@Injectable()
export class AdminLiveService {
  private readonly logger = new Logger(AdminLiveService.name);
  private settledAt = 0;
  private shared: { at: number; value: Promise<LiveCounts> } | null = null;

  constructor(
    @InjectModel('Order') private readonly orders: Model<any>,
    @InjectModel('IncompleteOrder') private readonly incomplete: Model<any>,
    @InjectModel('WhatsappChat') private readonly chats: Model<any>,
    private readonly tasks: TeamTasksService,
    private readonly inbox: WhatsappInboxService,
  ) {}

  /** `fresh` skips the shared answer, for a page that has just changed an order. */
  async live(admin: any, as?: string, fresh = false) {
    const [counts, tasks] = await Promise.all([
      this.counts(fresh),
      // The order numbers must not disappear because the task list has a problem.
      this.tasks.openCount(admin, as).catch((error) => {
        this.logger.warn(`Open tasks could not be counted: ${error?.message || error}`);
        return null;
      }),
    ]);
    const { amount, ...today } = counts.today;
    return {
      success: true,
      // `at`: the server's clock, so a page can compare `stamp` with the moment it read its list.
      data: { at: Date.now(), ...counts, today: admin?.role === 'salesman' ? today : { ...today, amount }, tasks },
    };
  }

  private counts(fresh: boolean): Promise<LiveCounts> {
    if (!fresh && this.shared && Date.now() - this.shared.at < SHARED_MS) return this.shared.value;
    const entry = { at: Date.now(), value: this.read() };
    this.shared = entry;
    entry.value.catch(() => {
      if (this.shared === entry) this.shared = null;
    });
    return entry.value;
  }

  private async read(): Promise<LiveCounts> {
    // A request whose order was handled meanwhile no longer waits, also while nobody has the inbox open.
    if (Date.now() - this.settledAt > SETTLED_CHECK_MS) {
      this.settledAt = Date.now();
      await this.inbox.dropSettledRequests().catch((error) => this.logger.warn(`Settled requests: ${error?.message || error}`));
    }
    const waiting = { 'courierSchedule.status': { $nin: SCHEDULE_ACTIVE } };
    const from = new Date(dhakaToday() + 'T00:00:00.000+06:00');
    const to = new Date(from.getTime() + 24 * 60 * 60 * 1000 - 1);
    const latest = (model: Model<any>) => model.findOne({}).sort({ updatedAt: -1 }).select('updatedAt').lean();
    const [all, processing, inReview, future, confirmed, delivered, cancelled, trash, today, lastOrder, incompleteAll, incompleteOpen, lastIncomplete, messages]: any[] =
      await Promise.all([
        this.orders.estimatedDocumentCount(),
        this.orders.countDocuments({ orderStatus: { $in: PROCESSING_STATUSES }, ...waiting }),
        this.orders.countDocuments({ 'courierStatus.status': 'in_review' }),
        this.orders.countDocuments({ 'courierSchedule.status': { $in: SCHEDULE_ACTIVE } }),
        this.orders.countDocuments({ orderStatus: 2, ...waiting }),
        this.orders.countDocuments(DELIVERED),
        this.orders.countDocuments({ orderStatus: { $in: [6, 7, 9] } }),
        this.orders.countDocuments({ orderStatus: 10 }),
        this.orders.aggregate([
          { $match: { createdAt: { $gte: from, $lte: to } } },
          { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: '$grandTotal' } } },
        ]),
        latest(this.orders),
        this.incomplete.estimatedDocumentCount(),
        this.incomplete.countDocuments({ status: { $ne: 'converted' } }),
        latest(this.incomplete),
        this.chats.countDocuments(WhatsappInboxService.waitingFilter()),
      ]);
    const stamp = (last: any, count: number) => `${last?.updatedAt ? new Date(last.updatedAt).getTime() : 0}-${count}`;
    return {
      orders: { all, processing, in_review: inReview, future, confirmed, delivered, cancelled, trash },
      today: { count: today[0]?.count || 0, amount: today[0]?.amount || 0 },
      stamp: stamp(lastOrder, all),
      incomplete: { count: incompleteOpen, stamp: stamp(lastIncomplete, incompleteAll) },
      messages: { waiting: messages },
    };
  }
}
