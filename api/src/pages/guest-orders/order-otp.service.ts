import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, randomInt } from 'crypto';
import { Model, Types } from 'mongoose';
import { OrderStatus } from '../../enum/order.enum';
import { BulkSmsService } from '../../shared/bulk-sms/bulk-sms.service';
import { WhatsappService } from '../../shared/whatsapp/whatsapp.service';
import { normalizeOrderPhone } from './guest-orders.policy';

const MINUTE = 60000;
/** The step belongs to checkout: an order opened later is not asked again. */
const ASK_FOR = 30 * MINUTE;
const CODE_LIFE = 10 * MINUTE;
const SENDS_PER_ORDER = 3;
const SENDS_PER_PHONE = 5; // an hour
const TRIES = 5; // for each code sent
const WAITING = [OrderStatus.NONE, OrderStatus.PENDING, OrderStatus.PROCESSING];

const digest = (order: any, phoneNo: string, code: string) =>
  createHash('sha256').update(`${order._id}:${phoneNo}:${code}`).digest('hex');

/**
 * After a cash order is placed the customer may confirm it with a code sent to the order's number
 * (owner, 2026-12-31). The order is already saved and counted as a sale: a wrong code, a skipped
 * step or a failed SMS changes nothing about it. The right code is kept in customerConfirmation
 * (via "otp"), which the Orders page shows as "OTP confirmed", so staff need not call. The order
 * status stays as it is, like a confirm on WhatsApp.
 */
@Injectable()
export class OrderOtpService {
  private readonly logger = new Logger(OrderOtpService.name);

  constructor(
    @InjectModel('OrderOtp') private readonly otps: Model<any>,
    @InjectModel('Order') private readonly orders: Model<any>,
    private readonly sms: BulkSmsService,
    @Optional() private readonly whatsapp?: WhatsappService,
  ) {}

  /** The WhatsApp order message waits for this step; it never holds up or fails the step. */
  private release(order: any): void {
    this.whatsapp?.releaseOrderMessage(String(order._id)).catch((error) =>
      this.logger.warn(`WhatsApp message for order ${order.orderId} failed: ${error?.message || error}`));
  }

  private async order(id: string): Promise<any> {
    const order = Types.ObjectId.isValid(id)
      ? await this.orders
          .findById(id)
          .select('orderId phoneNo paymentType orderStatus orderOrigin manualOrderSource customerConfirmation customerCancelledAt createdAt')
          .lean()
      : null;
    if (!order) throw new NotFoundException();
    return order;
  }

  /** needed: false means "go on to the thank-you page". */
  async send(id: string, again = false) {
    const order = await this.order(id);
    const now = Date.now();
    let phoneNo = '';
    try { phoneNo = normalizeOrderPhone(order.phoneNo); } catch { /* no number an SMS can reach */ }
    if (
      !phoneNo ||
      order.customerConfirmation?.status === 'confirmed' ||
      order.paymentType !== 'cash_on_delivery' ||
      !WAITING.includes(Number(order.orderStatus)) ||
      order.customerCancelledAt ||
      // Staff made it: they talked to the customer, who gets no order messages either.
      ['admin', 'incomplete'].includes(String(order.orderOrigin || '')) || order.manualOrderSource ||
      now - new Date(order.createdAt).getTime() > ASK_FOR
    ) return { success: true, data: { needed: false } };

    const waiting = (otp: any) => ({
      success: true,
      data: { needed: true, retryAfter: Math.max(0, Math.ceil((new Date(otp.resendAfter).getTime() - now) / 1000)) },
    });
    const before: any = await this.otps.findById(order._id).lean();
    // The page was reloaded: the code already sent still counts.
    if (!again && before?.codes?.length && before.codeExpiresAt > new Date(now)) return waiting(before);

    const hour = await this.otps.aggregate([
      { $match: { phoneNo, sentAt: { $gt: new Date(now - 60 * MINUTE) } } },
      { $group: { _id: null, sends: { $sum: '$sends' } } },
    ]);
    const enough = () => new HttpException('আর কোড পাঠানো যাচ্ছে না। OTP ছাড়াই এগিয়ে যান, আপনার অর্ডার আমরা পেয়েছি।', 429);
    if ((hour[0]?.sends || 0) >= SENDS_PER_PHONE) throw enough();
    try {
      await this.otps.updateOne(
        { _id: order._id },
        { $setOnInsert: { resendAfter: new Date(0), purgeAt: new Date(now + 24 * 60 * MINUTE) } },
        { upsert: true },
      );
    } catch (error) {
      if (Number(error?.code) !== 11000) throw error;
    }
    const code = String(randomInt(1000, 10000));
    const hash = digest(order, phoneNo, code);
    const claimed = await this.otps.findOneAndUpdate(
      { _id: order._id, sends: { $not: { $gte: SENDS_PER_ORDER } }, resendAfter: { $lte: new Date(now) } },
      {
        $set: { phoneNo, attempts: 0, sentAt: new Date(now), codeExpiresAt: new Date(now + CODE_LIFE), resendAfter: new Date(now + MINUTE) },
        $push: { codes: { $each: [hash], $slice: -2 } },
        $inc: { sends: 1 },
      },
      { new: true },
    ).lean();
    if (!claimed) {
      const otp: any = await this.otps.findById(order._id).lean();
      if (otp?.resendAfter > new Date(now)) return waiting(otp); // two requests at once: one SMS
      throw enough();
    }
    try {
      await this.sms.sendOrderAccessOtp(
        phoneNo,
        // No order number here or on the page: next to the code people mix the two up (owner, 2026-12-31).
        `${code} is your OTP to confirm your order. Valid for 10 minutes. amolbooks.com`,
      );
    } catch (_) {
      this.logger.warn(`Order OTP could not be sent for order ${order.orderId}`);
      await this.otps.updateOne({ _id: order._id }, { $pull: { codes: hash } });
      this.release(order);
      throw new ServiceUnavailableException('কোড পাঠানো যায়নি। OTP ছাড়াই এগিয়ে যান, আপনার অর্ডার আমরা পেয়েছি।');
    }
    return waiting(claimed);
  }

  async verify(id: string, code: string) {
    const order = await this.order(id);
    const done = { success: true, data: { confirmed: true } };
    if (order.customerConfirmation?.status === 'confirmed') return done;
    const now = new Date();
    const otp: any = await this.otps
      .findOneAndUpdate(
        { _id: order._id, codeExpiresAt: { $gt: now }, attempts: { $lt: TRIES } },
        { $inc: { attempts: 1 } },
        { new: true },
      )
      .lean();
    if (!otp) throw new BadRequestException('কোডটির মেয়াদ শেষ। নতুন কোড নিন, অথবা OTP ছাড়াই এগিয়ে যান।');
    // Hashed with the order's number as it is now: a code sent to another number does not confirm it.
    const phoneNo = normalizeOrderPhone(order.phoneNo);
    if (!otp.codes.includes(digest(order, phoneNo, code))) throw new BadRequestException('OTP মেলেনি। SMS দেখে আবার লিখুন।');
    const saved = await this.orders.updateOne(
      { _id: order._id, orderStatus: { $nin: [OrderStatus.CANCEL, OrderStatus.REFUND, OrderStatus.RETURN] }, customerCancelledAt: { $exists: false } },
      { $set: { customerConfirmation: { status: 'confirmed', at: now, via: 'otp' } } },
    );
    if (!saved.matchedCount) throw new ConflictException('অর্ডারটি এখন আর কনফার্ম করা যাচ্ছে না। আমাদের ফোন করুন।');
    await this.otps.updateOne({ _id: order._id }, { $unset: { codeExpiresAt: 1 }, $set: { codes: [] } });
    this.release(order);
    return done;
  }

  /** The customer goes on without a code. */
  async skip(id: string) {
    const order = await this.order(id);
    if (await this.otps.exists({ _id: order._id })) this.release(order);
    return { success: true };
  }
}
