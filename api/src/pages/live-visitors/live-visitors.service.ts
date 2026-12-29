import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash } from 'crypto';
import * as moment from 'moment-timezone';
import { Model } from 'mongoose';
import { CartLine, cartOf, cartSteps, digest, forgetEmptying, Kind, MAX_STEPS, mergeSearch, notesIn, Step, THANKS } from './journey.util';
import { cleanPath, Named, namedIn, orderIdIn, pageLabel, sourceOf, STEP, stepOf } from './live-visitors.util';

const MINUTE = 60 * 1000;
/** The shop sends a message every 30 seconds; two may get lost before somebody counts as gone. */
export const HERE_MS = 75 * 1000;
/** A closed page is often followed by the next one. */
const NEXT_PAGE_MS = 8 * 1000;
/** The bars of the last half hour, one per minute, the running minute included. At most 30: they are the bits of one number. */
const MINUTES = 30;
const minuteOf = (time: number) => Math.floor(time / MINUTE);
/** The minutes somebody was here, moved on by `by` minutes. */
const moved = (marks: number, by: number) => (by >= MINUTES ? 0 : (marks << Math.max(0, by)) & (2 ** MINUTES - 1));
/** A visit that is silent for longer than this leaves the memory (the row in the database stays). */
const FORGET_MS = 35 * MINUTE;
const SAVE_MS = 45 * 1000;
/** Ceilings, so a flood can fill neither the memory nor the database. */
export const MAX_VISITS = 5000;
export const MAX_VISITS_A_DAY = 100000;
const MAX_PAGES = 40;
/** Per address and minute. Generous: phone companies put many people behind one address. */
export const MAX_MESSAGES = 1200;
export const MAX_NEW_VISITS = 200;
/** People shown one by one; the numbers above the list count everybody. */
const LIST = 100;
/** Rows in the list of visited pages, and the periods it can show. */
const PAGE_ROWS = 200;
export const PERIODS = [0, 1, 7, 30]; // days; 0 is the last 30 minutes

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|pagespeed|python|curl|wget|httpclient|monitor|scan/i;
const ID = /^[A-Za-z0-9-]{8,64}$/;
const OBJECT_ID = /^[a-f0-9]{24}$/;
/** Text only: a RegExp also accepts the words "undefined" or ["..."] made from other values. */
const fits = (test: RegExp, value: unknown): value is string => typeof value === 'string' && test.test(value);

const cartIn = (raw: unknown): CartLine[] => (Array.isArray(raw) ? raw : []).slice(0, 10)
  .filter((line: any) => Array.isArray(line) && fits(OBJECT_ID, line[0]))
  .map((line: any) => ({ id: line[0], quantity: Math.min(999, Math.max(1, Math.round(Number(line[1])) || 1)) }));

interface Visit {
  id: string;
  day: string;
  visitor: string;
  source: string;
  paid: boolean;
  campaign: string;
  phone: boolean;
  entry: string;
  path: string;
  pathSince: number;
  step: number;
  /** Where this shopper is at this moment; `step` is the furthest of the visit. */
  stepNow: number;
  /** Pages since the last save: the database adds them up, also over a restart of the API. */
  newPages: number;
  pages: number;
  /** The pages opened, and when each was last on screen. */
  seen: Map<string, number>;
  cart: { id: string; quantity: number }[];
  cartValue: number;
  order: string;
  orderAsked: string;
  startedAt: number;
  lastAt: number;
  /** See the schema. */
  marks: number;
  trail: Step[];
  /** The shop also tells about the order form, searches and so on (it does since 29 December 2026). */
  notes: boolean;
  ad: string;
  /** When the page was closed; 0 while it is open. */
  leftAt: number;
  unsaved: boolean;
}

/**
 * Who is in the shop now, and what today's visits came to. The messages come from
 * storefront/src/lib/live.ts. They only touch the memory; the database gets them in batches.
 */
@Injectable()
export class LiveVisitorsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LiveVisitorsService.name);
  private readonly visits = new Map<string, Visit>();
  private readonly addresses = new Map<string, { messages: number; visits: number }>();
  private readonly names = new Map<string, { name: string; at: number; id?: string; path?: string }>();
  private campaigns: { at: number; names: Map<string, string> } = { at: 0, names: new Map() };
  private newToday = { day: '', count: 0 };
  private on = true;
  private timers: NodeJS.Timeout[] = [];
  private saving: Promise<void> = Promise.resolve();
  private readonly pagesShared = new Map<number, { at: number; day: string; value: Promise<any> }>();
  private todayShared: { at: number; day: string; value: Promise<any> } | null = null;

  constructor(
    @InjectModel('ShopVisit') private readonly shopVisits: Model<any>,
    @InjectModel('LiveVisitorSetting') private readonly settings: Model<any>,
    @InjectModel('Order') private readonly orders: Model<any>,
    @InjectModel('Product') private readonly products: Model<any>,
    @InjectModel('SpecialPackage') private readonly packages: Model<any>,
    @InjectModel('Author') private readonly authors: Model<any>,
    @InjectModel('Blog') private readonly blogs: Model<any>,
    @InjectModel('MetaAdSpend') private readonly adSpend: Model<any>,
    @InjectModel('GoogleAdDay') private readonly googleAdDays: Model<any>,
  ) {}

  async onModuleInit() {
    this.timers = [
      setInterval(() => this.save(), SAVE_MS),
      setInterval(() => this.addresses.clear(), MINUTE),
    ];
    this.timers.forEach((timer) => timer.unref?.());
    try {
      this.on = (await this.settings.findById('live-visitors').lean() as any)?.on !== false;
      if (this.on) await this.remember();
    } catch (error) {
      this.logger.warn(`Setting not read: ${error?.message || error}`);
    }
  }

  /** After a restart: the visits of the last half hour, so its bars do not begin empty. */
  private async remember(now = Date.now()) {
    const from = now - MINUTES * MINUTE;
    const day = (time: number) => moment(time).tz('Asia/Dhaka').format('YYYY-MM-DD');
    // A visit keeps the day it began on, and may have begun yesterday.
    const rows: any[] = await this.shopVisits.find({ day: { $in: [day(now), day(now - 24 * 60 * MINUTE)] }, lastAt: { $gte: new Date(from) } })
      .sort({ lastAt: -1 }).limit(MAX_VISITS).lean();
    rows.forEach((row) => {
      const lastAt = row.lastAt.getTime();
      this.visits.set(row._id, {
        id: row._id, day: row.day, visitor: row.visitor, source: row.source, paid: row.paid, campaign: row.campaign, phone: row.phone, entry: row.entry,
        path: '', pathSince: lastAt, step: row.step, stepNow: STEP.VISITED, newPages: 0, pages: Math.max(0, row.pages - 1),
        seen: new Map((row.seen || []).map((path: string) => [path, lastAt])), cart: cartOf(row.trail || []), cartValue: 0, order: row.order || '', orderAsked: '',
        startedAt: row.startedAt.getTime(), lastAt, marks: row.marks || 1, trail: row.trail || [], notes: !!row.stuck || !!row.did, ad: row.ad || '', leftAt: 1, unsaved: false, // gone, until the next message
      });
    });
  }

  async onModuleDestroy() {
    this.timers.forEach(clearInterval);
    await this.save();
  }

  /**
   * One message from a shopper's browser. Never throws and never waits for the database.
   * False tells the browser to stop sending.
   */
  hear(raw: unknown, headers: Record<string, any>, address: string, now = Date.now()): boolean {
    if (!this.on) return false;
    try {
      const agent = String(headers['user-agent'] || '');
      if (!agent || BOT.test(agent)) return false;
      const seen = this.addresses.get(address) || { messages: 0, visits: 0 };
      this.addresses.set(address, seen);
      if (++seen.messages > MAX_MESSAGES) return true;
      const message = typeof raw === 'string' ? JSON.parse(raw) : null;
      if (!message || !fits(ID, message.v) || !fits(ID, message.p)) return true;

      const path = cleanPath(message.u, message.k);
      let visit = this.visits.get(message.v);
      const notes = notesIn(message.e, now);
      if (message.g) {
        if (visit && visit.path === path) {
          // Its last words: also a book put in the cart just before.
          const cart = Array.isArray(message.c) && path !== THANKS ? cartIn(message.c) : visit.cart;
          this.walked(visit, [...cartSteps(visit.cart, cart, false).map((step) => ({ ...step, at: now })), ...notes]);
          visit.cart = cart;
          visit.unsaved = true;
        }
        // The page closes. Another tab of the same visit may still be open on another page.
        if (visit && visit.path === path) visit.leftAt = now;
        return true;
      }
      if (!visit) {
        if (!this.mayAdd(seen, now)) return true;
        const { source, paid, campaign, ad } = sourceOf(message.s, agent);
        visit = {
          id: message.v, day: moment(now).tz('Asia/Dhaka').format('YYYY-MM-DD'),
          visitor: createHash('sha256').update('shop-visitor|' + message.p).digest('hex').slice(0, 20),
          source, paid, campaign, phone: /mobi|android|iphone/i.test(agent), entry: path,
          path: '', pathSince: now, step: STEP.VISITED, stepNow: STEP.VISITED, newPages: 0, pages: 0, seen: new Map(),
          cart: [], cartValue: 0, order: '', orderAsked: '', startedAt: now, lastAt: now, marks: 1, trail: [], notes: false, ad, leftAt: 0, unsaved: true,
        };
        this.visits.set(visit.id, visit);
      }
      const first = !visit.trail.length, turned = visit.path !== path, cartBefore = visit.cart;
      // After a restart of this server, still on the same page.
      const back = !visit.path && [...visit.trail].reverse().find(([, kind]) => kind === 'p')?.[2] === path;
      if (turned) {
        visit.path = path;
        visit.pathSince = now;
        visit.pages++;
        visit.newPages++;
      }
      if (visit.seen.has(path) || visit.seen.size < MAX_PAGES) visit.seen.set(path, now);
      visit.cart = cartIn(message.c);
      visit.cartValue = visit.cart.length ? Math.min(1e6, Math.max(0, Math.round(Number(message.a)) || 0)) : 0;
      if (message.j) visit.notes = true;
      const opened = Number.isFinite(message.t) ? Math.min(10 * MINUTE, Math.max(0, message.t)) : 800;
      if (path === THANKS) forgetEmptying(visit.trail);
      const ordering = message.o === 1 && path !== '/checkout' && !visit.trail.some(([, kind]) => kind === 'f');
      this.walked(visit, [
        // The shop waits a moment before it tells. Just after a step to another page, the cart was changed on the page before.
        ...(path === THANKS ? [] : cartSteps(cartBefore, visit.cart, first).map((step) => ({ ...step, at: first ? now : turned && opened <= 1000 ? now - opened - 1 : now - 1000 }))),
        ...(turned && !back ? [{ kind: 'p' as Kind, value: path, at: first ? 0 : now - opened }] : []),
        ...(ordering ? [{ kind: 'f' as Kind, value: '', at: Math.min(now, ...notes.map((one) => one.at)) - 1 }] : []),
        ...notes,
      ]);
      visit.stepNow = stepOf(path, visit.cart.length, message.o === 1);
      visit.step = Math.max(visit.step, visit.stepNow);
      visit.marks = moved(visit.marks, minuteOf(now) - minuteOf(visit.lastAt)) | 1;
      visit.lastAt = now;
      visit.leftAt = 0;
      visit.unsaved = true;
      const order = orderIdIn(message.u);
      if (order && visit.orderAsked !== order) this.checkOrder(visit, order, now);
      return true;
    } catch (_error) {
      return true; // not one of our messages
    }
  }

  /** Adds what happened to the visit's steps, in the order of time. */
  private walked(visit: Visit, steps: { at: number; kind: Kind; value: string; quantity?: number }[]) {
    [...steps].sort((a, b) => a.at - b.at).forEach(({ at, kind, value, quantity }) => {
      const last = visit.trail[visit.trail.length - 1];
      const second = Math.max(last ? last[0] : 0, Math.round((at - visit.startedAt) / 1000));
      if (visit.trail.length >= MAX_STEPS && kind !== 'b') return;
      if (kind === 's' || kind === 'n') {
        const search = mergeSearch(last, second, kind, value);
        if (!search) return;
        if (search !== 'new') { visit.trail[visit.trail.length - 1] = search; return; }
      }
      // The same note twice: the answer to the message before did not reach the browser.
      if (last && last[1] === kind && last[2] === value && !quantity && second - last[0] < 3) return;
      visit.trail.push(quantity ? [second, kind, value, quantity] : [second, kind, value]);
    });
  }

  private mayAdd(address: { visits: number }, now: number): boolean {
    if (this.visits.size >= MAX_VISITS || ++address.visits > MAX_NEW_VISITS) return false;
    const day = moment(now).tz('Asia/Dhaka').format('YYYY-MM-DD');
    if (this.newToday.day !== day) this.newToday = { day, count: 0 };
    return ++this.newToday.count <= MAX_VISITS_A_DAY;
  }

  /** A thank-you page counts as an order only when that order is really in the shop. */
  private checkOrder(visit: Visit, id: string, now: number) {
    visit.orderAsked = id;
    this.orders.findOne({ _id: id, createdAt: { $gte: new Date(now - 24 * 60 * MINUTE) } }).select('orderId').lean()
      .then((order: any) => {
        if (!order) return;
        const number = String(order.orderId || '');
        if (visit.order !== number) {
          forgetEmptying(visit.trail);
          this.walked(visit, [{ kind: 'b', value: number, at: now }]);
        }
        visit.order = number;
        visit.step = STEP.ORDERED;
        visit.unsaved = true;
      })
      .catch(() => { visit.orderAsked = ''; }); // asked again with the next message
  }

  /** Writes what is new, one batch at a time, and forgets who left long ago. */
  save(): Promise<void> {
    this.saving = this.saving.then(async () => {
      const rows = Array.from(this.visits.values()).filter((visit) => visit.unsaved);
      const pages = rows.map((visit) => visit.newPages);
      if (rows.length) {
        const writes = rows.map((visit) => ({
          updateOne: {
            filter: { _id: visit.id },
            update: {
              $setOnInsert: {
                day: visit.day, visitor: visit.visitor, source: visit.source, paid: visit.paid, campaign: visit.campaign,
                phone: visit.phone, entry: visit.entry, startedAt: new Date(visit.startedAt),
              },
              $set: {
                lastAt: new Date(visit.lastAt), marks: visit.marks, ...(visit.order ? { order: visit.order } : {}),
                trail: visit.trail, ...digest(visit.trail, visit.step, visit.notes, Math.round((visit.lastAt - visit.startedAt) / 1000), visit.phone), ...(visit.ad ? { ad: visit.ad } : {}),
              },
              $max: { step: visit.step },
              $inc: { pages: visit.newPages },
              $addToSet: { seen: { $each: Array.from(visit.seen.keys()) } },
            },
            upsert: true,
          },
        }));
        rows.forEach((visit) => { visit.unsaved = false; visit.newPages = 0; });
        try {
          await this.shopVisits.bulkWrite(writes as any, { ordered: false });
        } catch (error) {
          rows.forEach((visit, index) => { visit.unsaved = true; visit.newPages += pages[index]; });
          this.logger.warn(`Visits not saved, trying again: ${error?.message || error}`);
        }
      }
      const old = Date.now() - FORGET_MS;
      this.visits.forEach((visit) => { if (visit.lastAt < old) this.visits.delete(visit.id); });
    });
    return this.saving;
  }

  async setOn(on: boolean, admin: any) {
    await this.settings.updateOne({ _id: 'live-visitors' }, { $set: { on, by: String(admin?.name || admin?.username || ''), at: new Date() } }, { upsert: true });
    this.on = on;
    if (!on) {
      await this.save();
      this.visits.clear();
    }
    return { success: true, message: on ? 'Counting visitors' : 'Counting stopped', data: { on } };
  }

  /** People per minute, the oldest first, and where the people of this half hour came from. */
  private halfHour(now: number, here: Visit[]) {
    const people = new Map<string, { marks: number; source: string; paid: boolean; startedAt: number }>();
    const add = (visit: Visit, marks: number) => {
      if (!marks) return;
      const { visitor, source, paid, startedAt } = visit;
      const one = people.get(visitor);
      // Two visits of one person are one person, from where the newer visit came.
      if (!one) people.set(visitor, { marks, source, paid, startedAt });
      else Object.assign(one, { marks: one.marks | marks }, startedAt > one.startedAt ? { source, paid, startedAt } : {});
    };
    this.visits.forEach((visit) => add(visit, moved(visit.marks, minuteOf(now) - minuteOf(visit.lastAt))));
    // Who is here may not have sent this minute's message yet; without them every new bar would begin low.
    here.forEach((visit) => add(visit, 1));
    const minutes: number[] = new Array(MINUTES).fill(0);
    const sources = new Map<string, { name: string; paid: boolean; people: number }>();
    people.forEach(({ marks, source, paid }) => {
      for (let back = 0; back < MINUTES; back++) minutes[MINUTES - 1 - back] += (marks >> back) & 1;
      const key = source + (paid ? '|ad' : '|');
      const row = sources.get(key) || { name: source, paid, people: 0 };
      row.people++;
      sources.set(key, row);
    });
    return { people: people.size, minutes, sources: Array.from(sources.values()).sort((a, b) => b.people - a.people || a.name.localeCompare(b.name)).slice(0, 20) };
  }

  /** Everything the panel page shows. */
  async report() {
    const now = Date.now();
    const here = Array.from(this.visits.values())
      .filter((visit) => this.isHere(visit.id, now))
      .sort((a, b) => b.startedAt - a.startedAt);
    // Those who are closest to an order come first when not everybody fits.
    const shown = (here.length > LIST ? [...here].sort((a, b) => b.step - a.step || b.startedAt - a.startedAt) : here).slice(0, LIST);
    const [today] = await Promise.all([this.today(), this.learnNames(shown.map((visit) => visit.path), shown.flatMap((visit) => visit.cart.map((line) => line.id))), this.learnCampaigns()]);
    const names = this.names;
    return {
      success: true,
      data: {
        at: now,
        on: this.on,
        now: {
          people: here.length,
          phones: here.filter((visit) => visit.phone).length,
          cart: here.filter((visit) => visit.cart.length).length,
          cartValue: here.reduce((sum, visit) => sum + visit.cartValue, 0),
          checkout: here.filter((visit) => visit.stepNow === STEP.CHECKOUT).length,
        },
        halfHour: this.halfHour(now, here),
        visitors: shown.map((visit) => ({
          id: visit.id,
          page: pageLabel(visit.path, names),
          path: visit.path,
          pageSeconds: Math.round((now - visit.pathSince) / 1000),
          visitSeconds: Math.round((now - visit.startedAt) / 1000),
          pages: visit.pages,
          phone: visit.phone,
          source: visit.source,
          paid: visit.paid,
          campaign: this.campaignName(visit.campaign),
          step: visit.step,
          stepNow: visit.stepNow,
          cart: visit.cart.map((line) => ({ name: names.get(line.id)?.name || 'A book', quantity: line.quantity })),
          cartValue: visit.cartValue,
          order: visit.order,
        })),
        today: { ...today, sources: today.sources.map((row: any) => ({ ...row, campaigns: row.campaigns.map((c: any) => ({ ...c, name: this.campaignName(c.name) })) })) },
      },
    };
  }

  /** Today's numbers from the database; every open panel page shares one answer for ten seconds. */
  private today(): Promise<any> {
    const day = moment().tz('Asia/Dhaka').format('YYYY-MM-DD');
    if (this.todayShared && this.todayShared.day === day && Date.now() - this.todayShared.at < 10000) return this.todayShared.value;
    const entry = { at: Date.now(), day, value: this.readToday(day) };
    this.todayShared = entry;
    entry.value.catch(() => { if (this.todayShared === entry) this.todayShared = null; });
    return entry.value;
  }

  private async readToday(day: string) {
    await this.save();
    const from = moment.tz(day, 'Asia/Dhaka').toDate();
    const reached = (step: number) => ({ $sum: { $cond: [{ $gte: ['$step', step] }, 1, 0] } });
    const [groups, people, webOrders] = await Promise.all([
      this.shopVisits.aggregate([
        { $match: { day } },
        { $group: { _id: { source: '$source', paid: '$paid', campaign: '$campaign' }, visits: { $sum: 1 }, book: reached(2), cart: reached(3), checkout: reached(4), ordered: reached(5) } },
      ]),
      this.shopVisits.aggregate([{ $match: { day } }, { $group: { _id: '$visitor' } }, { $count: 'count' }]),
      this.orders.countDocuments({ createdAt: { $gte: from }, orderFrom: 'Website' }),
    ]);
    const sum = (rows: any[], key: string) => rows.reduce((total, row) => total + row[key], 0);
    const numbers = (rows: any[]) => ({ visits: sum(rows, 'visits'), book: sum(rows, 'book'), cart: sum(rows, 'cart'), checkout: sum(rows, 'checkout'), ordered: sum(rows, 'ordered') });
    const sources = new Map<string, any[]>();
    groups.forEach((row: any) => {
      const key = row._id.source + (row._id.paid ? '|ad' : '|');
      sources.set(key, [...(sources.get(key) || []), row]);
    });
    return {
      ...numbers(groups),
      people: people[0]?.count || 0,
      webOrders,
      sources: Array.from(sources.values())
        .map((rows) => ({
          name: rows[0]._id.source, paid: rows[0]._id.paid, ...numbers(rows),
          campaigns: rows.filter((row) => row._id.campaign).map((row) => ({ name: row._id.campaign, ...numbers([row]) }))
            .sort((a, b) => b.visits - a.visits).slice(0, 8),
        }))
        .sort((a, b) => b.visits - a.visits).slice(0, 20),
    };
  }

  /** The most visited pages of the last 30 minutes (0), today, the last 7 or the last 30 days (today included). */
  async pages(period: number) {
    const days = PERIODS.includes(period) ? period : 1;
    const day = moment().tz('Asia/Dhaka').format('YYYY-MM-DD');
    let entry = this.pagesShared.get(days);
    // One answer for every open panel page: the long periods have many rows to read.
    if (!entry || entry.day !== day || Date.now() - entry.at > ({ 0: 5, 1: 20 }[days] || 60) * 1000) {
      entry = { at: Date.now(), day, value: days ? this.readPages(days, day) : this.recentPages(day) };
      const mine = entry;
      this.pagesShared.set(days, mine);
      mine.value.catch(() => { if (this.pagesShared.get(days) === mine) this.pagesShared.delete(days); });
    }
    return { success: true, data: await entry.value };
  }

  /** From the memory: the database does not know when a page was open. */
  private async recentPages(day: string) {
    const first = minuteOf(Date.now()) - MINUTES + 1;
    const rows = new Map<string, { visits: number; ordered: number }>();
    let visits = 0;
    this.visits.forEach((visit) => {
      if (minuteOf(visit.lastAt) < first) return;
      visits++;
      visit.seen.forEach((at, path) => {
        if (minuteOf(at) < first) return;
        const row = rows.get(path) || { visits: 0, ordered: 0 };
        row.visits++;
        if (visit.step >= STEP.ORDERED) row.ordered++;
        rows.set(path, row);
      });
    });
    const all = Array.from(rows.entries()).sort((a, b) => b[1].visits - a[1].visits || (a[0] < b[0] ? -1 : 1));
    const shown = all.slice(0, PAGE_ROWS);
    await this.learnNames(shown.map(([path]) => path));
    return {
      days: 0, from: day, visits, since: day, more: all.length > PAGE_ROWS,
      pages: shown.map(([path, row]) => ({ path, page: pageLabel(path, this.names), ...row })),
    };
  }

  private async readPages(days: number, day: string) {
    await this.save();
    const from = moment.tz(day, 'Asia/Dhaka').subtract(days - 1, 'days').format('YYYY-MM-DD');
    const match = { $match: { day: { $gte: from } } };
    const [rows, visits, first]: any[] = await Promise.all([
      this.shopVisits.aggregate([
        match,
        { $project: { _id: 0, seen: 1, ordered: { $cond: [{ $gte: ['$step', STEP.ORDERED] }, 1, 0] } } },
        { $unwind: '$seen' },
        { $group: { _id: '$seen', visits: { $sum: 1 }, ordered: { $sum: '$ordered' } } },
        { $sort: { visits: -1, _id: 1 } },
        { $limit: PAGE_ROWS + 1 },
      ]),
      this.shopVisits.countDocuments({ day: { $gte: from } }),
      this.shopVisits.findOne({}).sort({ startedAt: 1 }).select('day').lean(),
    ]);
    const shown = rows.slice(0, PAGE_ROWS);
    await this.learnNames(shown.map((row: any) => row._id));
    return {
      days, from, visits,
      since: first?.day || day, // the first day that was counted
      more: rows.length > PAGE_ROWS,
      pages: shown.map((row: any) => ({ path: row._id, page: pageLabel(row._id, this.names), visits: row.visits, ordered: row.ordered })),
    };
  }

  /** Names for the pages and carts on screen, kept for ten minutes. `ids` are of books or sets in a cart. */
  async learnNames(paths: string[], cartIds: string[] = []) {
    const old = Date.now() - 10 * MINUTE;
    const missing = (key: string) => key && !((this.names.get(key)?.at || 0) > old);
    const ids = Array.from(new Set(cartIds)).filter(missing);
    const keys: Record<Named, string[]> = { book: [], package: [], author: [], blog: [] };
    new Set(paths).forEach((path) => {
      const one = namedIn(path);
      if (one && missing(one.key)) keys[one.kind].push(one.key);
    });
    const read = async (model: Model<any>, wanted: string[], base: string): Promise<any[]> => {
      if (!wanted.length) return [];
      const byId = wanted.filter((key) => OBJECT_ID.test(key));
      const rows: any[] = await model.find({ $or: [{ slug: { $in: wanted } }, { _id: { $in: byId } }] }).select('name slug').lean();
      return rows.map((row) => ({ name: row.name, slug: row.slug, id: String(row._id), path: base + (row.slug || row._id) }));
    };
    const all = [...ids, ...Object.values(keys).flat()];
    if (!all.length) return;
    if (this.names.size > 5000) this.names.clear();
    try {
      const found: any[] = (await Promise.all([
        read(this.products, [...keys.book, ...ids], '/product-details/'), read(this.packages, [...keys.package, ...ids], '/special-package-details/'),
        read(this.authors, keys.author, ''), read(this.blogs, keys.blog, ''),
      ])).flat();
      const at = Date.now();
      all.forEach((key) => this.names.set(key, { name: '', at })); // a deleted page is not looked up again and again
      found.forEach(({ name, slug, id, path }) => [slug, id].forEach((key) => key && this.names.set(key, { name, at, id, path })));
    } catch (error) {
      this.logger.warn(`Names not read: ${error?.message || error}`);
    }
  }

  /** These read what learnNames() found. */
  label(path: string): string { return pageLabel(path, this.names); }
  bookName(id: string): string { return this.names.get(id)?.name || 'A book'; }
  bookPath(id: string): string { return this.names.get(id)?.path || ''; }
  bookId(key = ''): string { return this.names.get(key)?.id || ''; }

  isHere(id: string, now = Date.now()): boolean {
    const visit = this.visits.get(id);
    return !!visit && now - visit.lastAt < HERE_MS && (!visit.leftAt || now - visit.leftAt < NEXT_PAGE_MS);
  }

  /** Ads often carry only the campaign's number; the ad cost rows know its name. */
  async learnCampaigns() {
    if (Date.now() - this.campaigns.at < 10 * MINUTE) return;
    this.campaigns.at = Date.now();
    try {
      const [rows, google]: any[][] = await Promise.all([
        this.adSpend.find({}).sort({ date: -1 }).limit(30).select('breakdown.campaignId breakdown.campaignName').lean(),
        this.googleAdDays.find({ 'campaigns.0': { $exists: true } }).sort({ date: -1 }).limit(30).select('campaigns.id campaigns.name').lean(),
      ]);
      google.reverse().forEach((row) => row.campaigns.forEach((one: any) => this.campaigns.names.set(String(one.id), one.name)));
      rows.reverse().forEach((row) => (row.breakdown || []).forEach((ad: any) => ad.campaignName && this.campaigns.names.set(String(ad.campaignId), ad.campaignName)));
    } catch (error) {
      this.logger.warn(`Campaign names not read: ${error?.message || error}`);
    }
  }

  /** Everything a visit may hold for the campaign with this name. */
  campaignKeys(name: string): string[] {
    return [name, ...Array.from(this.campaigns.names).filter(([, one]) => one === name).map(([id]) => id)];
  }

  campaignName(campaign: string): string {
    return this.campaigns.names.get(campaign) || campaign;
  }
}
