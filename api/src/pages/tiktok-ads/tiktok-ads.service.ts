import { BadGatewayException, BadRequestException, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as moment from 'moment-timezone';
import { Model } from 'mongoose';
import { missingGoogleDays } from '../google-ads/google-ads.util';
import { readAccount, readCost, REPORT_DAYS, TiktokAccess, TiktokError } from './tiktok-ads.api';

const TIME_ZONE = 'Asia/Dhaka';
const HOUR = 60 * 60 * 1000;
const START_MS = 20 * 1000;
const LATE_MS = 3 * HOUR; // it is read every hour
const FIRST_DAYS = 90; // the first time, or after a long silence
const MAX_DAYS = 366;
const DAY_FORM = 'YYYY-MM-DD';

const today = () => moment.tz(TIME_ZONE).format(DAY_FORM);
const addDays = (date: string, days: number) => moment.utc(date).add(days, 'days').format(DAY_FORM);
const realDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && moment.utc(value, DAY_FORM, true).isValid();

/** What the profit report has to know about TikTok for one period. */
export interface TiktokState {
  connected: boolean;
  missingDays: number;
  noRate: boolean;
  /** When the newest cost came in, if that is too long ago for this period. */
  staleSince: Date | null;
}

@Injectable()
export class TiktokAdsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(TiktokAdsService.name);
  private timers: NodeJS.Timeout[] = [];
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    @InjectModel('TiktokAdDay') private readonly days: Model<any>,
    @InjectModel('TiktokAdSetting') private readonly settings: Model<any>,
    @InjectModel('GoogleAdSetting') private readonly googleSettings: Model<any>,
  ) {}

  onApplicationBootstrap() {
    if (!this.access()) return;
    const run = () => void this.syncRecent().catch(() => undefined); // the reason is logged and saved
    this.timers = [setTimeout(run, START_MS), setInterval(run, HOUR)];
    this.timers.forEach((timer) => timer.unref());
  }

  onModuleDestroy() {
    this.timers.forEach((timer) => clearTimeout(timer));
  }

  private access(): TiktokAccess | null {
    const token = (process.env.TIKTOK_ADS_ACCESS_TOKEN || '').trim(), account = (process.env.TIKTOK_ADS_ADVERTISER_ID || '').trim();
    const base = process.env.TIKTOK_ADS_API_BASE || 'https://business-api.tiktok.com'; // only the checks set another one
    return token && /^\d{1,40}$/.test(account) ? { base, token, account } : null;
  }

  private setting(): Promise<any> {
    return this.settings.findById('tiktok').lean() as any;
  }

  /** The newest days again every hour: TikTok still corrects them. */
  syncRecent(): Promise<any> {
    return this.inTurn(async (access) => {
      const [setting, account] = await Promise.all([this.setting(), readAccount(access)]);
      const quiet = setting?.account === access.account && setting.lastAt ? (Date.now() - new Date(setting.lastAt).getTime()) / (24 * HOUR) : Infinity;
      const to = this.accountToday(account.timeZone);
      return this.pull(access, account, addDays(to, 1 - (quiet < REPORT_DAYS - 7 ? REPORT_DAYS : FIRST_DAYS)), to);
    });
  }

  /** The button in the panel: the period on screen. */
  async syncPeriod(body: any): Promise<any> {
    const { startDate, endDate } = body || {};
    if (!this.access()) throw new BadRequestException('TikTok is not connected on the server yet.');
    if (!realDay(startDate) || !realDay(endDate) || startDate > endDate || moment.utc(endDate).diff(moment.utc(startDate), 'days') >= MAX_DAYS)
      throw new BadRequestException('Choose a period of at most one year.');
    try {
      return await this.inTurn(async (access) => {
        const account = await readAccount(access), last = this.accountToday(account.timeZone);
        if (startDate > last) return { success: true, days: 0 };
        return this.pull(access, account, startDate, endDate < last ? endDate : last);
      });
    } catch (error) {
      throw new BadGatewayException(error instanceof TiktokError ? error.message : 'The TikTok cost could not be saved.');
    }
  }

  /** One at a time; a failure is kept, so the panel can say it. */
  private inTurn(work: (access: TiktokAccess) => Promise<any>): Promise<any> {
    const turn = this.queue.then(async () => {
      const access = this.access();
      if (!access) return { success: false };
      try {
        return await work(access);
      } catch (error) {
        const reason = error instanceof TiktokError ? error.message : 'The TikTok cost could not be saved.';
        this.logger.warn('TikTok ad cost: ' + (error instanceof TiktokError ? reason : error?.message));
        await this.settings.updateOne({ _id: 'tiktok' }, { $set: { error: reason, errorAt: new Date() } }, { upsert: true });
        throw error;
      }
    });
    this.queue = turn.catch(() => undefined);
    return turn;
  }

  private accountToday(timeZone: string): string {
    return moment.tz(moment.tz.zone(timeZone) ? timeZone : TIME_ZONE).format(DAY_FORM);
  }

  /** Everything is read before anything is saved. */
  private async pull(access: TiktokAccess, account: any, from: string, to: string): Promise<any> {
    const byDay = new Map<string, any>();
    for (let date = from; date <= to; date = addDays(date, 1)) byDay.set(date, { cost: 0, views: 0, clicks: 0, sales: 0, salesValue: 0, campaigns: [] });
    for (let start = from; start <= to; start = addDays(start, REPORT_DAYS)) {
      const end = addDays(start, REPORT_DAYS - 1);
      for (const { date, ...campaign } of await readCost(access, start, end < to ? end : to)) {
        const day = byDay.get(date);
        day.campaigns.push(campaign);
        for (const field of ['cost', 'views', 'clicks', 'sales', 'salesValue']) day[field] += campaign[field];
      }
    }
    const setting = await this.setting(), now = new Date(), { currency } = account;
    const rate = currency === 'BDT' ? 1 : setting?.rateFor === currency ? setting.rate : null;
    await this.days.bulkWrite(Array.from(byDay, ([date, day]) => ({
      updateOne: { filter: { account: access.account, date }, update: { $set: { ...day, currency, receivedAt: now }, $setOnInsert: { rate } }, upsert: true },
    })));
    const newest = to === this.accountToday(account.timeZone);
    await this.settings.updateOne({ _id: 'tiktok' }, {
      $set: { account: access.account, accountName: account.name, currency, timeZone: account.timeZone, ...(newest ? { lastAt: now } : {}) },
      $unset: { error: 1, errorAt: 1, ...(!newest && setting?.account !== access.account ? { lastAt: 1 } : {}) },
    }, { upsert: true });
    return { success: true, days: byDay.size };
  }

  /** The rate for new days, and for the saved ones from `from` on. */
  async saveRate(body: any): Promise<any> {
    const rate = Number(body?.rate), from = body?.from || today();
    if (typeof body?.rate === 'boolean' || !Number.isFinite(rate) || rate < 1 || rate > 1000)
      throw new BadRequestException('Enter how many taka you pay for one dollar, for example what your bank charges.');
    if (!realDay(from)) throw new BadRequestException('Choose the day from which this rate counts.');
    const { account, currency } = (await this.setting()) || {};
    if (!account) throw new BadRequestException('Connect TikTok first: its account says which money it uses.');
    if (currency === 'BDT') return { success: true };
    const value = Math.round(rate * 10000) / 10000;
    await this.settings.updateOne({ _id: 'tiktok' }, { $set: { rate: value, rateFor: currency } });
    await this.days.updateMany({ account, currency, $or: [{ date: { $gte: from } }, { rate: null }] }, { $set: { rate: value } });
    return { success: true };
  }

  async status(now = Date.now()): Promise<any> {
    const [setting, google]: any[] = await Promise.all([this.setting(), this.googleSettings.findById('google').select('rate rateFor').lean()]);
    const account = setting?.account || null, currency = setting?.currency || null;
    const unpriced: any = account && await this.days.findOne({ account, rate: null, cost: { $gt: 0 } }).sort({ date: 1 }).select('date').lean();
    return {
      success: true,
      data: {
        ready: !!this.access(),
        connected: !!account,
        late: !!account && this.late(setting, now),
        lastAt: setting?.lastAt || null,
        error: setting?.error || null,
        errorAt: setting?.errorAt || null,
        account,
        accountName: setting?.accountName || null,
        currency,
        timeZone: setting?.timeZone || null,
        sameDays: !setting?.timeZone || !moment.tz.zone(setting.timeZone) || moment.tz(now, setting.timeZone).utcOffset() === moment.tz(now, TIME_ZONE).utcOffset(),
        rate: setting?.rateFor === currency ? setting?.rate || null : null,
        // Only offered in the form; it counts after the owner saves it.
        googleRate: google?.rate && (google.rateFor || 'USD') === currency ? google.rate : null,
        needsRate: !!unpriced,
        firstUnpriced: unpriced?.date || null,
        today: today(),
      },
    };
  }

  private late(setting: any, now = Date.now()): boolean {
    return !setting?.lastAt || now - new Date(setting.lastAt).getTime() > LATE_MS;
  }

  /** Days of the connected account only. */
  async costDays(startDate: string, endDate: string): Promise<any[]> {
    const setting = await this.setting();
    return setting?.account ? this.days.find({ account: setting.account, date: { $gte: startDate, $lte: endDate } }).lean() : [];
  }

  /** A campaign of the connected account. */
  async hasCampaign(id: string): Promise<boolean> {
    const setting = await this.setting();
    return !!setting?.account && !!await this.days.exists({ account: setting.account, 'campaigns.id': id });
  }

  async periodState(startDate: string, endDate: string): Promise<TiktokState> {
    const setting = await this.setting();
    if (!setting?.account) return { connected: false, missingDays: 0, noRate: false, staleSince: null };
    const rows: any[] = await this.days.find({ account: setting.account, date: { $gte: startDate, $lte: endDate } }).select('date rate cost').lean();
    const late = this.late(setting), lastDay = setting.lastAt ? moment(setting.lastAt).tz(TIME_ZONE).format(DAY_FORM) : null;
    return {
      connected: true,
      // Today may still come, unless nothing has come for hours.
      missingDays: missingGoogleDays(rows.map((row) => row.date), startDate, startDate, endDate, late ? addDays(today(), 1) : today()).length,
      noRate: rows.some((row) => row.cost > 0 && !row.rate),
      staleSince: late && lastDay && endDate >= lastDay && startDate <= today() ? setting.lastAt : null,
    };
  }
}
