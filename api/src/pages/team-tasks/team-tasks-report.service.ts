import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { OrderStatus } from '../../enum/order.enum';
import { CampaignProductService } from '../meta-ads/campaign-product.service';
import { TeamBooksService } from './team-books.service';
import { dhakaToday, isDay, shiftDay, TASK_TYPES, TeamTasksService } from './team-tasks.service';

const LOST_STATUSES = [OrderStatus.CANCEL, OrderStatus.REFUND, OrderStatus.RETURN];
const LOST_COURIER = ['cancelled', 'canceled', 'returned', 'refunded'];
// Best sellers listed beside the books that have videos.
const TOP_SELLERS = 15;
const round = (value: number) => Math.round(value * 100) / 100;
const videosIn = (task: any) => (task.type === 'video' ? task.quantity || 1 : 0);

@Injectable()
export class TeamTasksReportService {
  private readonly logger = new Logger(TeamTasksReportService.name);

  constructor(
    @InjectModel('TeamTask') private readonly tasks: Model<any>,
    @InjectModel('Order') private readonly orders: Model<any>,
    @InjectModel('Product') private readonly products: Model<any>,
    @InjectModel('SpecialPackage') private readonly packages: Model<any>,
    private readonly teamTasks: TeamTasksService,
    private readonly workBooks: TeamBooksService,
    private readonly campaigns: CampaignProductService,
  ) {}

  /** What was finished in a month and videos per book (an employee's own, unless allowed); for owners, how those books sold. */
  async month(value: string | undefined, admin: any, as?: string) {
    const today = dhakaToday();
    const month = value || today.slice(0, 7);
    const from = month + '-01';
    if (!isDay(from) || month > today.slice(0, 7)) throw new BadRequestException('Choose a valid month.');
    const actor = await this.teamTasks.actor(admin, as);
    const mine = this.teamTasks.visible(actor);
    await this.teamTasks.makeCopies(today);
    const last = shiftDay(shiftDay(from, 32).slice(0, 8) + '01', -1);
    const to = last < today ? last : today;

    const [done, planned, booksDone]: any[][] = await Promise.all([
      this.tasks.find({ ...mine, doneDate: { $gte: from, $lte: last } }).sort({ doneAt: -1 }).lean(),
      this.tasks.find({ ...mine, dueDate: { $gte: from, $lte: last } }).lean(),
      this.workBooks.finished(from, last, mine),
    ]);
    const people = new Map<string, any>();
    const person = (task: any) => {
      const id = task.assignee ? String(task.assignee._id) : '';
      if (!people.has(id)) people.set(id, {
        id, name: task.assignee?.name || 'Not assigned', done: 0, videos: 0, planned: 0, plannedDone: 0, late: 0,
      });
      return people.get(id);
    };
    const types = new Map<string, number>();
    const days = new Map<string, number>();
    const books = new Map<string, any>();
    const bookRow = (book: any) => {
      const id = String(book.productId);
      if (!books.has(id)) books.set(id, {
        productId: id, name: book.name, kind: book.kind, image: book.image || '', videos: 0, videosPlanned: 0,
      });
      return books.get(id);
    };
    for (const task of done) {
      const row = person(task);
      row.done++;
      row.videos += videosIn(task);
      types.set(task.type, (types.get(task.type) || 0) + 1);
      days.set(task.doneDate, (days.get(task.doneDate) || 0) + 1);
      if (task.type === 'video') task.books.forEach((book) => (bookRow(book).videos += videosIn(task)));
    }
    for (const task of planned) {
      const row = person(task);
      row.planned++;
      if (task.status === 'done') row.plannedDone++;
      else {
        if (task.dueDate < today) row.late++;
        // Missed days of a repeating task will not be made any more.
        if (task.type === 'video' && !(task.routine && task.dueDate < today))
          task.books.forEach((book) => (bookRow(book).videosPlanned += videosIn(task)));
      }
    }
    const total = (key: string) => Array.from(people.values()).reduce((sum, row) => sum + row[key], 0);
    const daily = [];
    for (let day = from; day <= last; day = shiftDay(day, 1)) daily.push({ day, done: days.get(day) || 0 });

    const sales = actor.owner ? await this.addSales(books, from, to) : null;
    return {
      success: true,
      data: {
        month, from, to, today,
        summary: {
          done: done.length,
          planned: planned.length,
          plannedDone: total('plannedDone'),
          late: total('late'),
          videos: total('videos'),
          videoBooks: Array.from(books.values()).filter((row) => row.videos).length,
          videosWithoutBook: done.reduce((sum, task) => sum + (task.books.length ? 0 : videosIn(task)), 0),
        },
        daily,
        types: TASK_TYPES.filter((type) => types.has(type)).map((type) => ({ type, done: types.get(type) })),
        people: Array.from(people.values()).sort((a, b) => b.done - a.done || b.planned - a.planned),
        books: Array.from(books.values()).sort(
          (a, b) => (b.copies || 0) - (a.copies || 0) || b.videos - a.videos || b.videosPlanned - a.videosPlanned,
        ),
        sales,
        booksDone,
        done: done.map((task) => ({
          id: String(task._id),
          title: task.title,
          type: task.type,
          quantity: task.quantity || 1,
          link: task.link || '',
          doneDate: task.doneDate,
          books: task.books.map((book) => book.name),
          person: (task.assignee || task.doneBy)?.name || '',
          personId: String((task.assignee || task.doneBy)?._id || ''),
        })),
      },
    };
  }

  /** Copies, sales and paired ad spend for books with videos and for the month's best sellers. */
  private async addSales(books: Map<string, any>, from: string, to: string) {
    // A running month is compared with the same number of days of the month before.
    const previousFrom = shiftDay(from, -1).slice(0, 8) + '01';
    const sameDay = shiftDay(previousFrom, Number(to.slice(8)) - 1);
    const wholeMonth = shiftDay(to, 1).slice(8) === '01';
    const previousTo = wholeMonth || sameDay >= from ? shiftDay(from, -1) : sameDay;
    const [now, before, ads] = await Promise.all([
      this.bookSales(from, to),
      this.bookSales(previousFrom, previousTo),
      this.adResults(from, to),
    ]);
    const best = Array.from(now.entries())
      .sort((a, b) => b[1].copies - a[1].copies)
      .slice(0, TOP_SELLERS)
      .map(([id]) => id);
    const missing = [...new Set([...best, ...ads.rows.flatMap((row) => row.productIds)])].filter((id) => !books.has(id));
    const [products, packages]: any[][] = await Promise.all([
      this.products.find({ _id: { $in: missing } }).select('name images').lean(),
      this.packages.find({ _id: { $in: missing } }).select('name image').lean(),
    ]);
    const known = new Map<string, any>();
    packages.forEach((pack) => known.set(String(pack._id), { name: pack.name, kind: 'package', image: pack.image || '' }));
    products.forEach((book) => known.set(String(book._id), { name: book.name, kind: 'product', image: book.images?.[0] || '' }));
    for (const id of missing) {
      const book = known.get(id) || (now.has(id) && { name: now.get(id).name, kind: 'product', image: '' });
      if (book) books.set(id, { productId: id, ...book, videos: 0, videosPlanned: 0 });
    }
    const everMade: any[] = await this.tasks.aggregate([
      { $match: { type: 'video', status: 'done' } },
      { $unwind: '$books' },
      { $group: { _id: '$books.productId', videos: { $sum: '$quantity' }, last: { $max: '$doneDate' } } },
    ]);
    const ever = new Map(everMade.map((row) => [String(row._id), row]));
    for (const [id, row] of books) {
      const sold = now.get(id);
      const ad = ads.rows.find((result) => result.productIds.includes(id));
      Object.assign(row, {
        copies: sold?.copies || 0,
        orders: sold?.orders || 0,
        sales: round(sold?.sales || 0),
        previousCopies: before.get(id)?.copies || 0,
        videosEver: ever.get(id)?.videos || 0,
        lastVideo: ever.get(id)?.last || null,
        adSpend: ad ? ad.spend : null,
        roas: ad ? ad.roas : null,
        // One campaign can advertise several books; its spend cannot be split between them.
        adBooks: ad ? ad.productIds.length : 0,
      });
    }
    return { from, to, previousFrom, previousTo, adsFrom: from, adsTo: ads.to, adsComplete: ads.complete };
  }

  /** Copies and money per book from orders created in these Bangladesh days; free gifts are left out. */
  private async bookSales(from: string, to: string) {
    const orders: any[] = await this.orders
      .find({
        createdAt: { $gte: new Date(from + 'T00:00:00+06:00'), $lt: new Date(shiftDay(to, 1) + 'T00:00:00+06:00') },
        orderStatus: { $nin: LOST_STATUSES },
      })
      .select('orderedItems grandTotal deliveryCharge refundAmount courierStatus.status')
      .lean();
    const result = new Map<string, any>();
    for (const order of orders) {
      if (LOST_COURIER.includes(String(order.courierStatus?.status || '').trim().toLowerCase())) continue;
      const lines = (order.orderedItems || [])
        .filter((item) => item?._id && !item.isGift && Number(item.quantity) > 0)
        .map((item) => ({
          id: String(item._id).toLowerCase(),
          name: item.name || 'Book',
          copies: Number(item.quantity),
          price: Number(item.quantity) * (Number(item.salePrice ?? item.unitPrice) || 0),
        }));
      const full = lines.reduce((sum, line) => sum + line.price, 0);
      // Share the order's final book total, so discounts and refunds are respected.
      const paid = Number(order.grandTotal) - (Number(order.deliveryCharge) || 0) - (Number(order.refundAmount) || 0);
      const share = full > 0 && Number.isFinite(paid) ? Math.max(0, paid) / full : 1;
      const counted = new Set<string>();
      for (const line of lines) {
        if (!result.has(line.id)) result.set(line.id, { name: line.name, copies: 0, orders: 0, sales: 0 });
        const row = result.get(line.id);
        row.copies += line.copies;
        row.sales += line.price * share;
        if (!counted.has(line.id)) row.orders++;
        counted.add(line.id);
      }
    }
    return result;
  }

  /** Campaigns paired with books on Profit & Growth. Today's spend is often not synced yet, so yesterday will do. */
  private async adResults(from: string, to: string) {
    try {
      // A gap on a platform without a paired campaign does not touch these books.
      const whole = (one: any) => one.complete || (one.results.length > 0 && one.results.every((row: any) => row.complete));
      let report: any = (await this.campaigns.report(from, to)).data;
      const yesterday = shiftDay(to, -1);
      if (!whole(report) && to === dhakaToday() && yesterday >= from) {
        const earlier: any = (await this.campaigns.report(from, yesterday)).data;
        if (whole(earlier)) report = earlier;
      }
      return { rows: report.results as any[], to: report.endDate, complete: whole(report) };
    } catch (error) {
      this.logger.warn(`Ad results left out of the monthly report: ${error?.message}`);
      return { rows: [] as any[], to, complete: false };
    }
  }
}
