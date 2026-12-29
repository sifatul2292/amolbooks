// The steps of one visit in the order they happened, and what they say about it.
import { namedIn, STEP } from './live-visitors.util';

/** Seconds since the visit began, what happened, with what, how many. */
export type Step = [number, Kind, string?, number?];
/**
 * p page opened · h was already in the cart when the visit began · a put in the cart · r taken out
 * f began an order form on a landing page · i typed in the order form · d name, phone and address filled in
 * e pressed Order with mistakes in these boxes · o pressed Order · x the order failed · b ordered (order number)
 * s searched · n searched, but the shop has no book by that name · l looked inside a book · w tapped WhatsApp · t tapped the phone number
 */
export type Kind = 'p' | 'h' | 'a' | 'r' | 'f' | 'i' | 'd' | 'e' | 'o' | 'x' | 'b' | 's' | 'n' | 'l' | 'w' | 't';
export interface CartLine { id: string; quantity: number }

export const THANKS = '/checkout/order-success';
/** The steps kept per visit. */
export const MAX_STEPS = 120;
/** What the shop may report by itself; everything else is worked out here. */
const NOTES = 'ideoxsnlwt';
const MAX_CART = 10; // the shop sends no more lines than this

/** Search words may hold a phone number or an email address; those are not kept. */
const clean = (value: unknown) => String(value ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f<>]/g, ' ')
  .replace(/\S*@\S*/g, ' ').replace(/[+\d০-৯][\d০-৯\s-]{5,}/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

/** [what, with what, milliseconds ago] from the shop. */
export function notesIn(raw: unknown, now: number): { at: number; kind: Kind; value: string }[] {
  return (Array.isArray(raw) ? raw : []).slice(0, 10)
    .filter((note) => Array.isArray(note) && typeof note[0] === 'string' && note[0].length === 1 && NOTES.includes(note[0]))
    .map(([kind, value, ago]) => ({ kind, value: clean(value), at: now - Math.min(10 * 60000, Math.max(0, Math.round(Number(ago)) || 0)) }));
}

/** What changed in the cart between two messages. */
export function cartSteps(before: CartLine[], after: CartLine[], first: boolean): { kind: Kind; value: string; quantity: number }[] {
  if (first) return after.map((line) => ({ kind: 'h', value: line.id, quantity: line.quantity }));
  // A full list may have been cut off: a line that comes into view is not a new one.
  if (before.length >= MAX_CART || after.length >= MAX_CART) return [];
  const count = (lines: CartLine[], id: string) => lines.find((line) => line.id === id)?.quantity || 0;
  return Array.from(new Set([...before, ...after].map((line) => line.id))).map((id) => {
    const change = count(after, id) - count(before, id);
    return { kind: (change > 0 ? 'a' : 'r') as Kind, value: id, quantity: Math.abs(change) };
  }).filter((step) => step.quantity);
}

/** The cart as the steps left it. */
export function cartOf(trail: Step[]): CartLine[] {
  const cart = new Map<string, number>();
  trail.forEach(([, kind, id, quantity]) => {
    if (kind === 'h' || kind === 'a') cart.set(id, (cart.get(id) || 0) + quantity);
    if (kind === 'r') cart.set(id, (cart.get(id) || 0) - quantity);
    if (kind === 'b') cart.clear();
  });
  return Array.from(cart, ([id, quantity]) => ({ id, quantity })).filter((line) => line.quantity > 0);
}

/** The shop empties the cart when an order is placed: those are not books somebody took out. */
export function forgetEmptying(trail: Step[]) {
  if (cartOf(trail).length) return;
  const kinds = trail.map(([, kind]) => kind);
  const from = Math.max(kinds.lastIndexOf('o'), kinds.lastIndexOf('p'));
  for (let i = trail.length - 1; i > from; i--) if (trail[i][1] === 'r') trail.splice(i, 1);
}

export type After = '' | 'direct' | 'added' | 'looked' | 'left' | 'kept';
export type Stuck = '' | 'opened' | 'typed' | 'details' | 'mistake' | 'pressed' | 'failed';

/** Words still being typed are one search: "prod", then "productive". Null: nothing to keep. */
export function mergeSearch(last: Step | undefined, second: number, kind: Kind, value: string): Step | 'new' | null {
  if (!value) return null;
  if (!last || !'sn'.includes(last[1]) || second - last[0] > 20) return 'new';
  const before = last[2].toLowerCase(), now = value.toLowerCase();
  if (before.startsWith(now)) return null; // the same again, or on the way to other words
  return now.startsWith(before) ? [last[0], kind, value] : 'new';
}

/** What shoppers may do before the first book goes in the cart, to compare buyers with the others. */
export const DID = ['inside', 'read', 'several', 'search', 'list', 'set', 'computer'] as const;
export type Did = typeof DID[number];
/** Longer than this on one book page is reading, not glancing. */
const READING = 60;

function didBefore(trail: Step[], seconds: number, phone: boolean): Did[] {
  const at = trail.findIndex(([, kind]) => 'afob'.includes(kind));
  const before = at < 0 ? trail : trail.slice(0, at), end = at < 0 ? seconds : trail[at][0];
  const pages = before.filter(([, kind]) => kind === 'p'), kinds = new Set(before.map(([, kind]) => kind));
  const isBook = (path: string) => namedIn(path)?.kind === 'book';
  const did: Record<Did, boolean> = {
    inside: kinds.has('l'),
    read: pages.some(([from, , path], index) => isBook(path) && (pages[index + 1]?.[0] ?? end) - from >= READING),
    several: new Set(pages.map(([, , path]) => path).filter(isBook)).size > 1,
    search: kinds.has('s') || kinds.has('n'),
    list: pages.some(([, , path]) => ['/product-list', '/offers', '/islamic-books', '/category-list'].includes(path) || /^\/(author|publisher)-list/.test(path)),
    set: pages.some(([, , path]) => firstOf(path) === 'landing' || path === '/special-package'),
    computer: !phone,
  };
  return DID.filter((key) => did[key]);
}

/** Every search of a visit once: the words, 1 if the shop had nothing by that name, and 1 opened or 2 added a book after it. */
function searchesOf(trail: Step[]) {
  const found = new Map<string, { w: string; n: number; d: number }>();
  let now: { w: string; n: number; d: number } | null = null;
  trail.forEach(([, kind, value]) => {
    if (kind === 's' || kind === 'n') {
      const w = value.toLowerCase();
      now = found.get(w) || { w, n: 0, d: 0 };
      if (kind === 'n') now.n = 1;
      if (found.size < 10) found.set(w, now);
    } else if (now && kind === 'a') now.d = 2;
    else if (now && kind === 'p' && ['book', 'package'].includes(namedIn(value)?.kind)) now.d = Math.max(now.d, 1);
  });
  return Array.from(found.values());
}

/** Few words about a visit, saved with it, so that thousands of visits can be counted quickly. */
export function digest(trail: Step[], step: number, notes: boolean, seconds: number, phone: boolean) {
  const kinds = new Set(trail.map(([, kind]) => kind));
  const added = Array.from(new Set(trail.filter(([, kind]) => kind === 'a').map(([, , id]) => id)));

  // What came after the first book went into the cart.
  let after: After = kinds.has('h') ? 'kept' : '';
  const first = trail.findIndex(([, kind]) => kind === 'a');
  if (first > -1) {
    const rest = trail.slice(first + 1).filter(([, kind, value]) => (kind === 'p' && value !== THANKS) || (kind === 'a' && value !== trail[first][2]) || kind === 'f');
    if (!rest.length) after = 'left';
    else if (rest[0][1] === 'f' || (rest[0][1] === 'p' && ['/cart', '/checkout'].includes(rest[0][2]))) after = 'direct';
    else after = added.length > 1 ? 'added' : 'looked';
  }

  // How far the order form got, for those who opened it and did not order. An older shop does not tell.
  let stuck: Stuck = '';
  if (step === STEP.CHECKOUT && notes) {
    stuck = kinds.has('x') ? 'failed' : kinds.has('o') ? 'pressed' : kinds.has('e') ? 'mistake' : kinds.has('d') ? 'details' : kinds.has('i') || kinds.has('f') ? 'typed' : 'opened';
  }
  const mistakes = Array.from(new Set(trail.filter(([, kind]) => kind === 'e').flatMap(([, , boxes]) => String(boxes || '').split(',')))).filter((box) => /^[A-Za-z]{2,20}$/.test(box)).slice(0, 8);
  return { after, stuck, added, mistakes, asked: kinds.has('w') || kinds.has('t'), ...(notes ? { did: didBefore(trail, seconds, phone), searches: searchesOf(trail) } : {}) };
}

/* ---------- Names for the numbers ---------- */

/** How a visit ended, by the furthest step. */
export const ENDS = ['once', 'looked', 'cart', 'checkout', 'ordered'] as const;
export type End = typeof ENDS[number];
export const endOf = (step: number, pages: number): End =>
  step >= STEP.ORDERED ? 'ordered' : step === STEP.CHECKOUT ? 'checkout' : step === STEP.CART ? 'cart' : pages > 1 ? 'looked' : 'once';
export const endFilter: Record<End, object> = {
  ordered: { step: STEP.ORDERED },
  checkout: { step: STEP.CHECKOUT },
  cart: { step: STEP.CART },
  looked: { step: { $lt: STEP.CART }, pages: { $gt: 1 } },
  once: { step: { $lt: STEP.CART }, pages: { $lte: 1 } },
};

/** The kind of page a visit began on. */
export const FIRSTS = ['book', 'landing', 'home', 'list', 'other'] as const;
export type First = typeof FIRSTS[number];
export function firstOf(entry: string): First {
  if (entry === '/') return 'home';
  if (namedIn(entry)?.kind === 'book') return 'book';
  if (entry === '/sahabi-series' || entry.startsWith('/product-list/') || namedIn(entry)?.kind === 'package') return 'landing';
  return entry === '/product-list' ? 'list' : 'other';
}
const BOOK = '^/product-details/.', LANDING = '^/(sahabi-series$|product-list/.|special-package-details/.)';
export const firstFilter: Record<First, object> = {
  home: { entry: '/' },
  list: { entry: '/product-list' },
  book: { entry: { $regex: BOOK } },
  landing: { entry: { $regex: LANDING } },
  other: { entry: { $nin: ['/', '/product-list'], $not: new RegExp(`${BOOK}|${LANDING}`) } },
};

/* ---------- What to try first ---------- */

/** Below this many visits a share says little. */
export const ENOUGH = 30;
export interface Finding { key: string; share: number; of: number; count: number; name?: string; extra?: number; filter?: Record<string, string> }

/** Is the difference between two shares more than chance would easily make? */
export function differs(a: number, of: number, b: number, ofB: number): boolean {
  const both = (a + b) / (of + ofB), spread = Math.sqrt(both * (1 - both) * (1 / of + 1 / ofB));
  return spread > 0 && Math.abs(a / of - b / ofB) / spread >= 2;
}

/**
 * The places that lose the most shoppers who were already interested. Only counts; the panel page
 * has the words. `visits` in every row is what the share is taken from.
 */
export function findings(data: {
  ends: Record<End, number>; after: { key: string; visits: number; ordered: number }[]; stuck: { key: string; visits: number }[];
  mistakes: { box: string; visits: number }[]; books: { path: string; name: string; opened: number; added: number }[];
  entries: { path: string; name: string; visits: number; once: number }[];
  searches: { name: string; visits: number; none: number }[]; ads: { name: string; visits: number; cart: number; weak: boolean; filter: Record<string, string> }[];
}): Finding[] {
  const { ends } = data;
  const found: (Finding & { lost: number })[] = [];
  const add = (row: Omit<Finding, 'share'>, lost = row.count) => { if (row.of >= ENOUGH && row.count > 0) found.push({ ...row, share: row.count / row.of, lost }); };
  const carts = ends.cart + ends.checkout + ends.ordered;
  const checkouts = ends.checkout + ends.ordered;
  // Somebody who came far is worth more than somebody who only looked.
  add({ key: 'cart', count: ends.cart, of: carts, filter: { end: 'cart' } }, ends.cart * 3);
  add({ key: 'checkout', count: ends.checkout, of: checkouts, filter: { end: 'checkout' } }, ends.checkout * 5);
  const failed = data.stuck.find((row) => row.key === 'failed');
  if (failed?.visits) found.push({ key: 'failed', count: failed.visits, of: checkouts, share: failed.visits / Math.max(1, checkouts), lost: 1e6, filter: { stuck: 'failed' } });
  const box = data.mistakes[0];
  if (box && checkouts >= ENOUGH && box.visits >= 5 && box.visits / checkouts >= 0.1) add({ key: 'mistake', name: box.box, count: box.visits, of: checkouts, filter: { mistake: box.box } }, box.visits * 5);

  // One book that many open and few take, compared with all books together.
  const opened = data.books.reduce((sum, row) => sum + row.opened, 0), taken = data.books.reduce((sum, row) => sum + Math.min(row.added, row.opened), 0);
  const usual = opened ? taken / opened : 0;
  const weak = data.books.filter((row) => row.path && row.opened >= ENOUGH && row.added / row.opened < usual * 0.6)
    .sort((a, b) => (usual * b.opened - b.added) - (usual * a.opened - a.added))[0];
  if (weak) add({ key: 'book', name: weak.name, count: weak.opened - weak.added, of: weak.opened, extra: usual, filter: { page: weak.path } }, (usual * weak.opened - weak.added) * 3);

  const all = data.entries.reduce((sum, row) => sum + row.visits, 0), gone = data.entries.reduce((sum, row) => sum + row.once, 0);
  const normal = all ? gone / all : 0;
  const door = data.entries.filter((row) => row.visits >= ENOUGH && row.once / row.visits > Math.min(0.95, normal * 1.2))
    .sort((a, b) => (b.once - normal * b.visits) - (a.once - normal * a.visits))[0];
  if (door) add({ key: 'door', name: door.name, count: door.once, of: door.visits, extra: normal, filter: { entry: door.path } }, door.once - normal * door.visits);

  // Somebody asked for a book by name and did not get it.
  const missing = data.searches.filter((row) => row.none >= 5).sort((a, b) => b.none - a.none)[0];
  if (missing) found.push({ key: 'search', name: missing.name, count: missing.none, of: missing.visits, share: missing.none / missing.visits, lost: missing.none * 3, filter: { search: missing.name } });
  const ad = data.ads.filter((row) => row.weak).sort((a, b) => b.visits - a.visits)[0];
  if (ad) {
    const visits = data.ads.reduce((sum, row) => sum + row.visits, 0), share = data.ads.reduce((sum, row) => sum + row.cart, 0) / visits;
    add({ key: 'ad', name: ad.name, count: ad.visits - ad.cart, of: ad.visits, extra: share, filter: ad.filter }, (share * ad.visits - ad.cart) * 3);
  }
  return found.sort((a, b) => b.lost - a.lost).slice(0, 8).map(({ lost: _lost, ...row }) => row);
}
