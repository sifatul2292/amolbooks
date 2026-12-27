/**
 * "Which books do customers take together with this one?" (owner, 2026-12-27), counted from real
 * orders. One customer counts once per pair, however often they order, so a single repeat buyer
 * cannot decide what everyone sees. Free gifts are not a choice and are left out.
 */
export const BOUGHT_WITH_DAYS = 180;
/** Fewer customers than this is chance, not a habit. */
export const BOUGHT_WITH_MIN_CUSTOMERS = 3;
/** More books than this in one order is a shop or a library stocking up. */
const MAX_BOOKS_IN_ORDER = 15;

export interface BoughtWithOrder {
  phoneNo?: string;
  orderedItems?: { _id?: any; isGift?: boolean }[];
}

/** Book id → the books taken with it, most customers first. */
export type BoughtWithTable = Map<string, string[]>;

const customerOf = (phone: any): string => String(phone || '').replace(/\D/g, '').slice(-11);

export function buildBoughtWith(orders: BoughtWithOrder[], minCustomers = BOUGHT_WITH_MIN_CUSTOMERS): BoughtWithTable {
  const pairs = new Map<string, Map<string, Set<string>>>();
  orders.forEach((order, n) => {
    const books = [...new Set((order.orderedItems || []).filter((item) => item?._id && item.isGift !== true).map((item) => String(item._id)))];
    if (books.length < 2 || books.length > MAX_BOOKS_IN_ORDER) return;
    const customer = customerOf(order.phoneNo) || `order-${n}`;
    for (const book of books) {
      const others = pairs.get(book) || new Map<string, Set<string>>();
      pairs.set(book, others);
      for (const other of books) {
        if (other === book) continue;
        const customers = others.get(other) || new Set<string>();
        others.set(other, customers);
        customers.add(customer);
      }
    }
  });
  const table: BoughtWithTable = new Map();
  pairs.forEach((others, book) => {
    const ranked = [...others]
      .filter(([, customers]) => customers.size >= minCustomers)
      .sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))
      .map(([id]) => id);
    if (ranked.length) table.set(book, ranked);
  });
  return table;
}

const plain = (name: any): string => String(name || '').normalize('NFC').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

/** A set that holds the book, or a book of the set, is not something to take with it. */
export function holdsSameBook(a: any, b: any): boolean {
  const [one, two] = [plain(a), plain(b)];
  return Boolean(one && two) && (one.includes(two) || two.includes(one));
}
