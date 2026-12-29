import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as moment from 'moment-timezone';
import { Model } from 'mongoose';
import { DID, Did, differs, End, ENOUGH, endFilter, endOf, ENDS, findings, First, firstFilter, firstOf, FIRSTS, Step } from './journey.util';
import { LiveVisitorsService } from './live-visitors.service';
import { namedIn, STEP } from './live-visitors.util';

const PERIODS = [1, 7, 30];
const ROWS = 25;
const SOURCES = 7; // the rest is "Other" in the picture
const AFTER = ['direct', 'added', 'looked', 'left', 'kept'];
const STUCK = ['opened', 'typed', 'details', 'mistake', 'pressed', 'failed'];
/** In a filter: ads without a campaign or ad name. */
const NONE = '(none)';
const none = { $in: ['', null] };
const day = () => moment().tz('Asia/Dhaka').format('YYYY-MM-DD');
const text = (value: unknown, length: number) => (typeof value === 'string' ? value.slice(0, length) : '');
const FIELDS = 'visitor source paid campaign ad phone entry step pages seen order startedAt lastAt trail';

/** What single visitors did, and what all of them together did. */
@Injectable()
export class JourneysService {
  private readonly shared = new Map<number, { at: number; day: string; value: Promise<any> }>();

  constructor(
    @InjectModel('ShopVisit') private readonly visits: Model<any>,
    @InjectModel('Order') private readonly orders: Model<any>,
    private readonly live: LiveVisitorsService,
  ) {}

  private period(value: unknown) {
    const days = PERIODS.includes(Number(value)) ? Number(value) : 1;
    return { days, from: moment.tz(day(), 'Asia/Dhaka').subtract(days - 1, 'days').format('YYYY-MM-DD') };
  }

  /* ---------- One by one ---------- */

  /** Visits, the newest first. Every filter is optional; `before` is the `next` of the answer before. */
  async list(query: Record<string, unknown>) {
    const { days, from } = this.period(query.days);
    const and: any[] = [{ day: { $gte: from } }];
    const source = text(query.source, 60), page = text(query.page, 220), entry = text(query.entry, 220), before = text(query.before, 100);
    if (source) and.push({ source, paid: query.paid === '1' });
    if (FIRSTS.includes(query.first as First)) and.push(firstFilter[query.first as First]);
    if (ENDS.includes(query.end as End)) and.push(endFilter[query.end as End]);
    if (AFTER.includes(query.after as string)) and.push({ after: query.after });
    if (STUCK.includes(query.stuck as string)) and.push({ stuck: query.stuck, step: STEP.CHECKOUT });
    if (/^[A-Za-z]{2,20}$/.test(text(query.mistake, 20))) and.push({ mistakes: query.mistake });
    if (query.asked === '1') and.push({ asked: true });
    if (DID.includes(query.did as Did)) and.push({ did: query.did, step: { $gte: STEP.BOOK } });
    const search = text(query.search, 60), campaign = text(query.campaign, 400), ad = text(query.ad, 120);
    if (search) and.push({ 'searches.w': search.toLowerCase() });
    if (campaign) {
      await this.live.learnCampaigns();
      and.push({ paid: true, campaign: campaign === NONE ? none : { $in: this.live.campaignKeys(campaign) } });
    }
    if (ad) and.push({ ad: ad === NONE ? none : ad });
    if (page) and.push({ seen: page });
    if (entry) and.push({ entry });
    const [time, id] = [Number(before.split('_')[0]), before.slice(before.indexOf('_') + 1)];
    await this.live.save();
    const older = before && time ? [{ $or: [{ startedAt: { $lt: new Date(time) } }, { startedAt: new Date(time), _id: { $lt: id } }] }] : [];
    const [rows, total]: any[] = await Promise.all([
      this.visits.find({ $and: [...and, ...older] }).sort({ startedAt: -1, _id: -1 }).limit(ROWS + 1).select(FIELDS).lean(),
      older.length ? null : this.visits.countDocuments({ $and: and }),
    ]);
    const shown = rows.slice(0, ROWS), last = shown[shown.length - 1];
    return {
      success: true,
      data: { days, total, visits: await this.told(shown), next: rows.length > ROWS ? `${last.startedAt.getTime()}_${last._id}` : '' },
    };
  }

  /** All visits of the person who made this one, the oldest first. */
  async person(id: string) {
    await this.live.save();
    const visit: any = await this.visits.findById(String(id).slice(0, 64)).select('visitor').lean();
    if (!visit) return { success: true, data: { visits: [], more: false } };
    const rows: any[] = await this.visits.find({ visitor: visit.visitor }).sort({ startedAt: -1 }).limit(51).select(FIELDS).lean();
    return { success: true, data: { visits: await this.told(rows.slice(0, 50).reverse()), more: rows.length > 50 } };
  }

  private async told(rows: any[]) {
    if (!rows.length) return [];
    const trail = (row: any): Step[] => row.trail || [];
    const [others, orders]: any[] = await Promise.all([
      this.visits.aggregate([{ $match: { visitor: { $in: Array.from(new Set(rows.map((row) => row.visitor))) } } }, { $sort: { startedAt: 1 } }, { $group: { _id: '$visitor', visits: { $push: '$_id' } } }]),
      this.orders.find({ orderId: { $in: rows.map((row) => row.order).filter(Boolean) } }).select('orderId grandTotal orderedItems.name orderedItems.quantity').lean(),
      this.live.learnCampaigns(),
      this.live.learnNames(
        rows.flatMap((row) => [...(row.seen || []), row.entry, ...trail(row).filter((step) => step[1] === 'p').map((step) => step[2])]),
        rows.flatMap((row) => trail(row).filter((step) => 'har'.includes(step[1])).map((step) => step[2])),
      ),
    ]);
    const visitsOf = new Map<string, string[]>(others.map((row: any) => [row._id, row.visits]));
    const orderOf = new Map<string, any>(orders.map((row: any) => [String(row.orderId), row]));
    return rows.map((row) => {
      const all = visitsOf.get(row.visitor) || [row._id], order = row.order && orderOf.get(row.order);
      return {
        id: row._id, at: row.startedAt.getTime(), seconds: Math.max(0, Math.round((row.lastAt - row.startedAt) / 1000)), here: this.live.isHere(row._id),
        source: row.source, paid: row.paid, campaign: this.live.campaignName(row.campaign || ''), ad: row.ad || '', phone: row.phone,
        pages: row.pages, end: endOf(row.step, row.pages), nth: all.indexOf(row._id) + 1, of: all.length,
        order: row.order ? { number: row.order, total: order?.grandTotal || 0, books: (order?.orderedItems || []).map((item: any) => ({ name: item.name, quantity: item.quantity })) } : null,
        // Visits from before the steps were kept: only which pages, without times.
        rough: !row.trail,
        steps: (row.trail ? trail(row) : (row.seen || []).map((path: string): Step => [0, 'p', path])).map(([at, kind, value, quantity]) => ({
          at, kind, quantity,
          ...(kind === 'p' ? { path: value, name: this.live.label(value) } : 'har'.includes(kind) ? { name: this.live.bookName(value), path: this.live.bookPath(value) } : { name: value || '' }),
        })),
      };
    });
  }

  /* ---------- All together ---------- */

  async summary(value: unknown) {
    const { days, from } = this.period(value), today = day();
    let entry = this.shared.get(days);
    // Many rows are read, so every open page shares one answer for a while.
    if (!entry || entry.day !== today || Date.now() - entry.at > { 1: 15000, 7: 120000, 30: 600000 }[days]) {
      entry = { at: Date.now(), day: today, value: this.count(days, from) };
      const mine = entry;
      this.shared.set(days, mine);
      mine.value.catch(() => { if (this.shared.get(days) === mine) this.shared.delete(days); });
    }
    return { success: true, data: await entry.value };
  }

  private async count(days: number, from: string) {
    await this.live.save();
    const match = { $match: { day: { $gte: from } } };
    const ordered = { $sum: { $cond: [{ $gte: ['$step', STEP.ORDERED] }, 1, 0] } };
    const checkout = { $sum: { $cond: [{ $gte: ['$step', STEP.CHECKOUT] }, 1, 0] } };
    const cart = { $sum: { $cond: [{ $gte: ['$step', STEP.CART] }, 1, 0] } };
    const [groups, after, stuck, mistakes, asked, opened, added, people, firstRow, did, clicks, words]: any[] = await Promise.all([
      this.visits.aggregate([match, { $group: { _id: { source: '$source', paid: '$paid', entry: '$entry', step: '$step', once: { $lte: ['$pages', 1] } }, visits: { $sum: 1 } } }]),
      this.visits.aggregate([match, { $match: { after: { $in: AFTER } } }, { $group: { _id: '$after', visits: { $sum: 1 }, checkout, ordered } }]),
      this.visits.aggregate([match, { $match: { step: STEP.CHECKOUT, stuck: { $in: STUCK } } }, { $group: { _id: '$stuck', visits: { $sum: 1 } } }]),
      this.visits.aggregate([match, { $match: { 'mistakes.0': { $exists: true } } }, { $unwind: '$mistakes' }, { $group: { _id: '$mistakes', visits: { $sum: 1 }, ordered } }, { $sort: { visits: -1, _id: 1 } }]),
      this.visits.aggregate([match, { $match: { asked: true } }, { $group: { _id: null, visits: { $sum: 1 }, ordered } }]),
      this.visits.aggregate([match, { $project: { seen: 1 } }, { $unwind: '$seen' }, { $match: { seen: { $regex: '^/(product-details|special-package-details)/.' } } }, { $group: { _id: '$seen', visits: { $sum: 1 } } }, { $sort: { visits: -1, _id: 1 } }, { $limit: 400 }]),
      this.visits.aggregate([match, { $match: { 'added.0': { $exists: true } } }, { $unwind: '$added' }, { $group: { _id: '$added', visits: { $sum: 1 }, ordered } }, { $sort: { visits: -1, _id: 1 } }, { $limit: 400 }]),
      this.visits.aggregate([match, { $group: { _id: '$visitor', visits: { $sum: 1 }, ordered } }, { $group: { _id: { again: { $gt: ['$visits', 1] } }, people: { $sum: 1 }, ordered: { $sum: { $cond: [{ $gt: ['$ordered', 0] }, 1, 0] } } } }]),
      this.visits.findOne({ trail: { $exists: true } }).sort({ day: 1 }).select('day').lean(),
      // Who never saw a book cannot be compared with a buyer.
      this.visits.aggregate([match, { $match: { step: { $gte: STEP.BOOK }, did: { $exists: true } } }, { $group: { _id: { did: '$did', ordered: { $gte: ['$step', STEP.ORDERED] } }, visits: { $sum: 1 } } }]),
      this.visits.aggregate([match, { $match: { paid: true } }, { $group: {
        _id: { source: '$source', campaign: '$campaign', ad: { $ifNull: ['$ad', ''] } }, visits: { $sum: 1 }, cart, checkout, ordered,
        once: { $sum: { $cond: [{ $and: [{ $lt: ['$step', STEP.CART] }, { $lte: ['$pages', 1] }] }, 1, 0] } },
      } }]),
      this.visits.aggregate([match, { $match: { 'searches.0': { $exists: true } } }, { $project: { searches: 1, step: 1 } }, { $unwind: '$searches' }, { $group: {
        _id: '$searches.w', visits: { $sum: 1 }, none: { $sum: '$searches.n' }, opened: { $sum: { $cond: [{ $gte: ['$searches.d', 1] }, 1, 0] } }, added: { $sum: { $cond: [{ $eq: ['$searches.d', 2] }, 1, 0] } }, ordered,
      } }, { $sort: { visits: -1, _id: 1 } }, { $limit: 500 }]),
      this.live.learnCampaigns(),
    ]);
    await this.live.learnNames([...opened.map((row: any) => row._id), ...groups.map((row: any) => row._id.entry)], added.map((row: any) => row._id));

    const ends = Object.fromEntries(ENDS.map((end) => [end, 0])) as Record<End, number>;
    const sources = new Map<string, number>(), flow = new Map<string, any>(), entries = new Map<string, any>();
    const keyOf = (id: any) => id.source + (id.paid ? '|ad' : '|');
    groups.forEach((row: any) => sources.set(keyOf(row._id), (sources.get(keyOf(row._id)) || 0) + row.visits));
    const big = new Set(Array.from(sources).sort((a, b) => b[1] - a[1]).slice(0, sources.size > SOURCES ? SOURCES - 1 : SOURCES).map(([key]) => key));
    groups.forEach(({ _id, visits }: any) => {
      const end = endOf(_id.step, _id.once ? 1 : 2), first = firstOf(_id.entry), known = big.has(keyOf(_id));
      ends[end] += visits;
      const source = known ? _id.source : '', paid = known && _id.paid, key = [source, paid, first, end].join('|');
      const cell = flow.get(key) || { source, paid, first, end, visits: 0 };
      cell.visits += visits;
      flow.set(key, cell);
      const door = entries.get(_id.entry) || { path: _id.entry, name: this.live.label(_id.entry), visits: 0, once: 0, cart: 0, ordered: 0 };
      door.visits += visits;
      if (end === 'once') door.once += visits;
      if (_id.step >= STEP.CART) door.cart += visits;
      if (end === 'ordered') door.ordered += visits;
      entries.set(_id.entry, door);
    });

    // A book is opened by its address and put in the cart by its number.
    const books = new Map<string, any>();
    opened.forEach((row: any) => {
      const id = this.live.bookId(namedIn(row._id)?.key) || row._id;
      const book = books.get(id) || { path: row._id, name: this.live.label(row._id), opened: 0, added: 0, ordered: 0 };
      book.opened += row.visits;
      books.set(id, book);
    });
    added.forEach((row: any) => {
      const book = books.get(row._id) || { path: this.live.bookPath(row._id), name: this.live.bookName(row._id), opened: 0, added: 0, ordered: 0 };
      books.set(row._id, Object.assign(book, { added: row.visits, ordered: row.ordered }));
    });
    const inOrder = (keys: string[], rows: any[]) => keys.map((key) => rows.find((row) => row._id === key)).filter(Boolean).map(({ _id, ...row }) => ({ key: _id, ...row }));
    const of = (again: boolean) => { const row = people.find((one: any) => one._id.again === again); return { people: row?.people || 0, ordered: row?.ordered || 0 }; };
    const data = {
      ends, after: inOrder(AFTER, after), stuck: inOrder(STUCK, stuck),
      mistakes: mistakes.map((row: any) => ({ box: row._id, visits: row.visits, ordered: row.ordered })),
      books: Array.from(books.values()).sort((a, b) => b.opened - a.opened || b.added - a.added).slice(0, 200),
      entries: Array.from(entries.values()).sort((a, b) => b.visits - a.visits).slice(0, 100),
      ads: this.ads(clicks), searches: words.map(({ _id, ...row }: any) => ({ name: _id, ...row })), buyers: this.buyers(did),
    };
    return {
      days, from, at: Date.now(), since: firstRow?.day || '', visits: ENDS.reduce((sum, end) => sum + ends[end], 0),
      flow: Array.from(flow.values()), asked: { visits: asked[0]?.visits || 0, ordered: asked[0]?.ordered || 0 },
      once: of(false), again: of(true), findings: findings(data), ...data,
    };
  }

  /** How many buyers, and how many of the others, did each thing. */
  private buyers(groups: any[]) {
    const count = (test: (row: any) => boolean) => groups.reduce((sum, row) => sum + (test(row) ? row.visits : 0), 0);
    const buyers = count((row) => row._id.ordered), others = count((row) => !row._id.ordered);
    return {
      buyers, others,
      did: DID.map((key) => {
        const b = count((row) => row._id.ordered && row._id.did.includes(key)), o = count((row) => !row._id.ordered && row._id.did.includes(key));
        return { key, buyers: b, others: o, sure: buyers >= 20 && others >= 20 && differs(b, buyers, o, others) };
      }).filter((row) => row.buyers + row.others >= ENOUGH),
    };
  }

  /** One row per campaign, whichever of its apps (Facebook, Instagram …) showed the ad, with its ads. */
  private ads(groups: any[]) {
    const KEYS = ['visits', 'once', 'cart', 'checkout', 'ordered'];
    const rows = new Map<string, any>();
    const add = (row: any, group: any) => KEYS.forEach((key) => { row[key] = (row[key] || 0) + group[key]; });
    groups.forEach((group) => {
      const { source, campaign, ad } = group._id, name = this.live.campaignName(campaign || ''), key = name || '|' + source;
      const row = rows.get(key) || { name, sources: [], ads: new Map<string, any>(), filter: name ? { campaign: name } : { campaign: NONE, source, paid: '1' } };
      rows.set(key, row);
      if (!row.sources.includes(source)) row.sources.push(source);
      add(row, group);
      const one = row.ads.get(ad) || { name: ad, filter: { ...row.filter, ad: ad || NONE } };
      add(one, group);
      row.ads.set(ad, one);
    });
    const all = Array.from(rows.values()), visits = all.reduce((sum, row) => sum + row.visits, 0), cart = all.reduce((sum, row) => sum + row.cart, 0);
    // Clearly fewer books in the cart than the other ads bring.
    const weak = (row: any) => row.visits >= 100 && visits > row.visits && row.cart / row.visits < (0.7 * (cart - row.cart)) / (visits - row.visits) && differs(row.cart, row.visits, cart - row.cart, visits - row.visits);
    const most = (a: any, b: any) => b.visits - a.visits || (a.name < b.name ? -1 : 1);
    return all.map((row) => {
      const ads = Array.from(row.ads.values()).sort(most) as any[];
      return { ...row, sources: row.sources.sort(), weak: weak(row), ads: ads.length > 1 || ads[0].name ? ads.slice(0, 20).map((one) => ({ ...one, weak: weak(one) })) : [] };
    }).sort(most).slice(0, 100);
  }
}
