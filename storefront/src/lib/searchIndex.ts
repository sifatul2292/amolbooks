// Server only. Keeps the searchable words of every published book in memory, so a search is
// answered without asking the shop's API each time. Refreshed in the background every minute.
import { getRecords, postBooks } from '@/lib/bookIndex';
import { CARD_FIELDS } from '@/lib/catalog';
import { allOf, coverImage, isInStock, isSeveral } from '@/lib/product';
import { buildSearch, runSearch, type NameKind, type SearchIndex, type SearchName, type SearchResult } from '@/lib/searchEngine';
import { SUBJECTS } from '@/lib/subjects';
import type { Product } from '@/types';

type Row = Product & { translatorName?: unknown; seoKeywords?: unknown; priority?: number };
interface Shelf { index: SearchIndex; books: Map<string, Product>; at: number }

const FRESH_MS = 60_000;
const KINDS: NameKind[] = ['author', 'publisher', 'category'];
const texts = (value: unknown): string[] => (Array.isArray(value) ? value.flatMap(texts) : value && typeof value === 'object' ? texts((value as { name?: unknown }).name) : typeof value === 'string' && value.trim() ? [value] : []);

async function build(): Promise<Shelf> {
  const [{ data }, ...records] = await Promise.all([
    postBooks({ filter: { status: 'publish' }, sort: { createdAt: -1 }, select: { ...CARD_FIELDS, translatorName: 1, seoKeywords: 1, priority: 1 } }),
    ...KINDS.map((kind) => getRecords(kind)),
  ]);
  if (!data.length) throw new Error('search: no books');
  const names: SearchName[] = [];
  KINDS.forEach((kind, k) => {
    const found = new Map<string, SearchName>();
    for (const book of data) {
      for (const v of allOf(book[kind])) {
        if (!v.slug || !v.name) continue;
        const known = found.get(v.slug);
        if (known) { known.count += 1; continue; }
        const record = records[k].find((r) => r.slug === v.slug);
        const label = kind === 'category' ? SUBJECTS.find((s) => s.slug === v.slug)?.label : undefined;
        const latinSlug = /^[a-z][a-z0-9-]+$/.test(v.slug) ? v.slug.replace(/-/g, ' ') : undefined;
        found.set(v.slug, {
          kind, slug: v.slug, name: v.name, count: 1, image: kind === 'category' ? coverImage(book) : record?.image || undefined,
          other: [record?.nameEn, label, latinSlug].filter((t): t is string => Boolean(t)),
        });
      }
    }
    names.push(...found.values());
  });
  const english = new Map(names.map((n) => [`${n.kind}:${n.slug}`, n.other]));
  const books = new Map<string, Product>();
  const docs = (data as Row[]).map((row) => {
    const { translatorName, seoKeywords, priority, ...book } = row;
    books.set(book._id, book as Product);
    const named = (kind: NameKind) => allOf(book[kind]).flatMap((v) => (v.name ? [v.name, ...(english.get(`${kind}:${v.slug}`) || [])] : []));
    return {
      id: book._id, sold: book.totalSold || 0, priority: Number(priority) || 0, inStock: isInStock(book), several: isSeveral(book.name),
      fields: { name: [book.name], nameEn: texts(book.nameEn), author: named('author'), publisher: named('publisher'), category: named('category'), translator: texts(translatorName), keywords: texts(seoKeywords) },
      names: KINDS.flatMap((kind) => allOf(book[kind]).map((v) => `${kind}:${v.slug}`)),
    };
  });
  return { index: buildSearch(docs, names), books, at: Date.now() };
}

let shelf: Shelf | null = null;
let building: Promise<Shelf> | null = null;
async function getShelf(): Promise<Shelf> {
  if (!shelf || Date.now() - shelf.at > FRESH_MS) {
    building ??= build().then((s) => (shelf = s)).finally(() => { building = null; });
    // An older copy answers at once while the new one is made.
    if (!shelf || Date.now() - shelf.at > FRESH_MS * 15) return building.catch((error) => { if (shelf) return shelf; throw error; });
    building.catch(() => {});
  }
  return shelf;
}

export interface Found extends Omit<SearchResult, 'ids'> { query: string; books: Product[]; total: number }

export async function searchShop(query: string, limit?: number): Promise<Found> {
  const { index, books } = await getShelf();
  const { ids, ...rest } = runSearch(index, query);
  return { query, ...rest, total: ids.length, books: ids.slice(0, limit).map((id) => books.get(id)!) };
}
