import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import * as moment from 'moment-timezone';
import { Model } from 'mongoose';
import { OrderStatus } from '../../enum/order.enum';
import { googleAdsScript } from './google-ads.script';

const TIME_ZONE = 'Asia/Dhaka';
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 120;
const LATE_MS = 6 * 60 * 60 * 1000; // the script runs every hour, but Google may skip a few
/** Agreed with the owner on 29 December 2026: look again when a campaign passes one of these. */
export const STOP_AT = { spendWithoutSale: 10, takaPerSale: 200 };

const hash = (key: string) => createHash('sha256').update(key).digest();
const text = (value: unknown, length: number) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, length);
const amount = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value < 1e9 ? value : null;
const realDay = (value: unknown): value is string =>
  typeof value === 'string' && DAY.test(value) && moment.utc(value, 'YYYY-MM-DD', true).isValid();
const today = () => moment.tz(TIME_ZONE).format('YYYY-MM-DD');

@Injectable()
export class GoogleAdsService {
  constructor(
    @InjectModel('GoogleAdDay') private readonly days: Model<any>,
    @InjectModel('GoogleAdSetting') private readonly settings: Model<any>,
    @InjectModel('Order') private readonly orders: Model<any>,
  ) {}

  private setting(): Promise<any> {
    return this.settings.findById('google').lean() as any;
  }

  private rateIn(value: unknown): number {
    const rate = Number(value);
    if (typeof value === 'boolean' || !Number.isFinite(rate) || rate < 1 || rate > 1000)
      throw new BadRequestException('Enter how many taka you pay for one dollar, for example what your bank charges.');
    return Math.round(rate * 10000) / 10000;
  }

  /** A new script with a new key. The script made before stops working. */
  async makeScript(body: any): Promise<any> {
    const before = await this.setting();
    const rate = body?.rate == null || body.rate === '' ? before?.rate : this.rateIn(body.rate);
    if (!rate) this.rateIn(undefined);
    const address = String(body?.address || '');
    if (!/^https?:\/\/[a-z0-9.-]+(:\d+)?\/api\/google-ads\/cost$/i.test(address)) throw new BadRequestException('Reload the page and try again.');
    const key = randomBytes(24).toString('hex');
    await this.settings.updateOne(
      { _id: 'google' },
      { $set: { keyHash: hash(key).toString('hex'), keyAt: new Date(), rate }, $unset: { account: 1, accountName: 1 } },
      { upsert: true },
    );
    return { success: true, data: { script: googleAdsScript(address, key) } };
  }

  /** The rate for new days, and for the saved ones from `from` on. */
  async saveRate(body: any): Promise<any> {
    const rate = this.rateIn(body?.rate);
    const from = body?.from || today();
    if (!realDay(from)) throw new BadRequestException('Choose the day from which this rate counts.');
    const { currency = 'USD' } = (await this.setting()) || {};
    await this.settings.updateOne({ _id: 'google' }, { $set: { rate, rateFor: currency } }, { upsert: true });
    if (currency !== 'BDT') {
      await this.days.updateMany({ date: { $gte: from }, currency: { $ne: 'BDT' } }, { $set: { rate } });
      await this.days.updateMany({ rate: null }, { $set: { rate } });
    }
    return { success: true };
  }

  /** Called by the script in Google Ads: every day from `from` to `to`; a day without rows cost nothing. */
  async receive(key: unknown, body: any): Promise<any> {
    const setting = await this.setting();
    const given = hash(typeof key === 'string' ? key : '');
    if (!setting?.keyHash || !timingSafeEqual(given, Buffer.from(setting.keyHash, 'hex')))
      throw new UnauthorizedException('This script is no longer valid. Make a new one in the panel: Profit & Growth, Google ads.');

    const account = text(body?.account, 40), currency = text(body?.currency, 3).toUpperCase(), { from, to, rows } = body || {};
    const last = moment.tz(TIME_ZONE).add(1, 'day').format('YYYY-MM-DD'); // the ads account may live in a later time zone
    const count = realDay(from) && realDay(to) ? moment.utc(to).diff(moment.utc(from), 'days') + 1 : 0;
    if (!account || !/^[A-Z]{3}$/.test(currency) || count < 1 || count > MAX_DAYS || to > last || !Array.isArray(rows) || rows.length > 20000)
      throw new BadRequestException('The message is not complete.');
    if (setting.account && setting.account !== account)
      throw new ConflictException('This script belongs to another Google Ads account. Make a new one in the panel for this account.');

    const byDay = new Map<string, any>();
    for (let index = 0; index < count; index++) {
      const date = moment.utc(from).add(index, 'days').format('YYYY-MM-DD');
      byDay.set(date, { cost: 0, views: 0, clicks: 0, sales: 0, salesValue: 0, campaigns: [] });
    }
    for (const row of rows) {
      const [date, id, name, ...numbers] = Array.isArray(row) ? row : [];
      const [cost, views, clicks, sales, salesValue] = numbers.map(amount);
      const day = byDay.get(date);
      if (!day || !/^\d{1,40}$/.test(String(id)) || numbers.length !== 5 || [cost, views, clicks, sales, salesValue].includes(null))
        throw new BadRequestException('A row of the message is not right.');
      const campaign = { id: String(id), name: text(name, 200) || String(id), cost, views, clicks, sales, salesValue };
      day.campaigns.push(campaign);
      for (const field of ['cost', 'views', 'clicks', 'sales', 'salesValue']) day[field] += campaign[field];
    }

    const now = new Date();
    const rate = currency === 'BDT' ? 1 : (setting.rateFor || 'USD') === currency ? setting.rate : null;
    await this.days.bulkWrite(Array.from(byDay, ([date, day]) => ({
      updateOne: { filter: { date }, update: { $set: { ...day, currency, receivedAt: now }, $setOnInsert: { rate } }, upsert: true },
    })));
    await this.settings.updateOne({ _id: 'google' }, {
      $set: { account, accountName: text(body.name, 120), currency, timeZone: text(body.timeZone, 60), lastAt: now },
    });
    return { success: true, days: count, rows: rows.length };
  }

  async status(now = Date.now()): Promise<any> {
    const setting = await this.setting();
    const [first, unpriced, campaigns] = await Promise.all([
      this.days.findOne({ cost: { $gt: 0 } }).sort({ date: 1 }).select('date').lean() as any,
      this.days.exists({ rate: null, cost: { $gt: 0 } }),
      this.running(),
    ]);
    return {
      success: true,
      data: {
        ready: !!setting?.keyHash,
        connected: !!setting?.keyHash && !!setting?.account,
        late: !!setting?.lastAt && now - new Date(setting.lastAt).getTime() > LATE_MS,
        lastAt: setting?.lastAt || null,
        account: setting?.account || null,
        accountName: setting?.accountName || null,
        currency: setting?.currency || 'USD',
        timeZone: setting?.timeZone || null,
        sameDays: !setting?.timeZone || moment.tz(now, setting.timeZone).utcOffset() === moment.tz(now, TIME_ZONE).utcOffset(),
        rate: setting?.rate || null,
        needsRate: !!unpriced,
        firstCost: first?.date || null,
        today: today(),
        ...campaigns,
      },
    };
  }

  /** Campaigns that showed ads since yesterday, everything they cost so far, and the orders they brought. */
  private async running(): Promise<any> {
    const since = moment.tz(TIME_ZONE).subtract(1, 'day').format('YYYY-MM-DD');
    const rows: any[] = await this.days.find({ 'campaigns.0': { $exists: true } }).sort({ date: 1 }).select('date rate currency campaigns').lean();
    const all = new Map<string, any>();
    rows.forEach((day) => day.campaigns.forEach((one: any) => {
      if (!(one.cost > 0 || one.views > 0)) return;
      const total = all.get(one.id) || { id: one.id, first: day.date, cost: 0, taka: 0, priced: true, clicks: 0, orders: 0 };
      if (one.cost > 0 && !day.rate) total.priced = false;
      Object.assign(total, { name: one.name, last: day.date, currency: day.currency, cost: total.cost + one.cost, taka: total.taka + one.cost * (day.rate || 0), clicks: total.clicks + one.clicks });
      all.set(one.id, total);
    }));
    const now = Array.from(all.values()).filter((one) => one.last >= since);
    if (!now.length) return { campaigns: [], ordersWithoutCampaign: 0 };

    const start = now.map((one) => one.first).sort()[0];
    const orders: any[] = await this.orders.find({
      createdAt: { $gte: moment.tz(start, TIME_ZONE).toDate() },
      $or: ['gclid', 'wbraid', 'gbraid'].map((code) => ({ ['attribution.lastTouch.' + code]: { $gt: '' } }))
        .concat([{ 'attribution.lastTouch.campaignId': { $in: now.map((one) => one.id) } } as any]),
    }).select('createdAt orderStatus courierStatus.status attribution.lastTouch').lean();
    let ordersWithoutCampaign = 0;
    orders.forEach((order) => {
      const courier = String(order.courierStatus?.status || '').trim().toLowerCase();
      if ([OrderStatus.CANCEL, OrderStatus.REFUND, OrderStatus.RETURN].includes(Number(order.orderStatus)) || ['cancelled', 'canceled', 'returned', 'refunded'].includes(courier)) return;
      const touch = order.attribution.lastTouch;
      const day = moment(order.createdAt).tz(TIME_ZONE).format('YYYY-MM-DD');
      const id = touch.campaignId || touch.campaign;
      if (!id) ordersWithoutCampaign++;
      // With one campaign on, an ad click without a campaign can only be from that one.
      const one = id ? all.get(String(id)) : now.length === 1 && day >= now[0].first ? now[0] : null;
      if (one) one.orders++;
    });
    return {
      ordersWithoutCampaign,
      campaigns: now.sort((a, b) => b.cost - a.cost).map((one) => {
        const perSale = one.orders && one.priced ? one.taka / one.orders : null;
        const certain = !ordersWithoutCampaign || now.length === 1;
        return {
          id: one.id, name: one.name, first: one.first, cost: one.cost, taka: one.priced ? one.taka : null, currency: one.currency, clicks: one.clicks, orders: one.orders, perSale,
          alert: !certain ? null
            : !one.orders && one.currency === 'USD' && one.cost >= STOP_AT.spendWithoutSale ? 'no-sale'
              : perSale > STOP_AT.takaPerSale ? 'too-dear' : null,
        };
      }),
      stopAt: STOP_AT,
    };
  }
}
