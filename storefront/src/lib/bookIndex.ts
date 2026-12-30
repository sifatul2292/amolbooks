// Server only. A light index of every published book (which subject, author and
// publisher it belongs to, and its price), used for filter counts and for the
// author and publisher pages. The books themselves are always paged by the API.
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { CARD_FIELDS } from '@/lib/catalog';
import { DEFAULT_SORT, PAGE_SIZE, type ListQuery, type SortKey } from '@/lib/listing';
import { coverImage } from '@/lib/product';
import { serverFetch } from '@/lib/serverApi';
import { searchShop } from '@/lib/searchIndex';
import { OWN_PUBLISHER, publisherImage } from '@/lib/subjects';
import type { Product } from '@/types';

type Dim = 'category' | 'author' | 'publisher';
type Row = Record<Dim | 'tag', string[]> & { price: number; preview: boolean };
interface Group { name: string; count: number; cover?: string; /** Every slug saved for this name; the first is the one we link to. */ slugs: string[] }
interface BookIndex { rows: Row[]; groups: Record<Dim, Group[]> }
export interface Choice { slug: string; name: string; count: number }
export type Facets = Record<Dim, Choice[]>;

const EMPTY: BookIndex = { rows: [], groups: { category: [], author: [], publisher: [] } };
const DIMS: Dim[] = ['category', 'author', 'publisher'];
const MAX_CHOICES = 400;

export async function postBooks(body: object, revalidate?: number): Promise<{ data: Product[]; count: number }> {
  const res = await serverFetch(`/api/product/get-all`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    ...(revalidate ? { next: { revalidate } } : { cache: 'no-store' as const }),
  });
  if (!res.ok) throw new Error(`product/get-all ${res.status}`);
  const json = await res.json();
  if (!Array.isArray(json?.data)) throw new Error('product/get-all: no data');
  return { data: json.data, count: json.count || 0 };
}

const list = (value: unknown): { slug?: string; name?: string }[] =>
  (Array.isArray(value) ? value : [value]).filter((v) => v && typeof v === 'object' && v.slug);

const buildIndex = unstable_cache(async (q: string): Promise<BookIndex> => {
  const wanted = q ? (await searchShop(q)).books.map((b) => b._id) : null;
  const { data: every } = await postBooks({
    filter: { status: 'publish' },
    sort: { createdAt: -1 },
    select: { category: 1, tags: 1, author: 1, publisher: 1, images: 1, afterDiscountPrice: 1, pdfFile: 1 },
  });
  const data = wanted ? every.filter((b) => wanted.includes(b._id)) : every;

  // The same author can be saved twice under two slugs; shoppers see one name.
  const byName = Object.fromEntries(DIMS.map((d) => [d, new Map<string, Group & { per: Map<string, number> }>()])) as Record<Dim, Map<string, Group & { per: Map<string, number> }>>;
  const nameOf = (v: { slug?: string; name?: string }) => (v.name || v.slug!).trim();
  for (const book of data) {
    for (const dim of DIMS) {
      for (const v of list(book[dim])) {
        const name = nameOf(v);
        const group = byName[dim].get(name) ?? { name, count: 0, slugs: [], per: new Map<string, number>() };
        group.count += 1;
        group.cover ??= coverImage(book);
        group.per.set(v.slug!, (group.per.get(v.slug!) || 0) + 1);
        byName[dim].set(name, group);
      }
    }
  }
  const groups = Object.fromEntries(DIMS.map((d) => [d, [...byName[d].values()].map(({ per, ...g }) => ({
    ...g, slugs: [...per].sort((a, b) => b[1] - a[1]).map(([slug]) => slug),
  }))])) as Record<Dim, Group[]>;
  const main = Object.fromEntries(DIMS.map((d) => [d, new Map(groups[d].map((g) => [g.name, g.slugs[0]]))])) as Record<Dim, Map<string, string>>;

  return {
    groups,
    rows: data.map((book) => ({
      category: list(book.category).map((v) => main.category.get(nameOf(v))!),
      author: list(book.author).map((v) => main.author.get(nameOf(v))!),
      publisher: list(book.publisher).map((v) => main.publisher.get(nameOf(v))!),
      tag: list(book.tags).map((v) => v.slug!),
      price: book.afterDiscountPrice ?? 0,
      preview: Boolean(book.pdfFile),
    })),
  };
}, ['amol-book-index-v2'], { revalidate: 600 });

export const getBookIndex = cache(async (q = ''): Promise<BookIndex> => {
  try { return await buildIndex(q); } catch { return EMPTY; }
});

const groupFor = (index: BookIndex, dim: Dim, slug: string) => index.groups[dim].find((g) => g.slugs.includes(slug) || g.name === slug);

/** Choices for each filter, counted against the other filters so none leads to an empty page. */
export function facetsFor(index: BookIndex, query: ListQuery): Facets {
  const chosen = Object.fromEntries(DIMS.map((d) => [d, query[d] ? groupFor(index, d, query[d])?.slugs[0] ?? query[d] : ''])) as Record<Dim, string>;
  const fits = (row: Row, skip: Dim) =>
    (!query.tags || row.tag.includes(query.tags))
    && (!query.preview || row.preview)
    && (!query.priceMin || row.price >= query.priceMin)
    && (!query.priceMax || row.price <= query.priceMax)
    && DIMS.every((d) => d === skip || !chosen[d] || row[d].includes(chosen[d]));
  return Object.fromEntries(DIMS.map((dim) => {
    const counts = new Map<string, number>();
    for (const row of index.rows) if (fits(row, dim)) for (const slug of row[dim]) counts.set(slug, (counts.get(slug) || 0) + 1);
    const choices = index.groups[dim]
      .map((g) => ({ slug: g.slugs[0], name: g.name, count: counts.get(g.slugs[0]) || 0 }))
      .filter((c) => c.count > 0 || c.slug === chosen[dim])
      .sort((a, b) => Number(b.slug === chosen[dim]) - Number(a.slug === chosen[dim]) || b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, MAX_CHOICES);
    return [dim, choices];
  })) as Facets;
}

/** The shop's name for an author, publisher or category slug. */
export const nameForSlug = (index: BookIndex, dim: Dim, slug: string): string => (slug && groupFor(index, dim, slug)?.name) || '';

/** An author, publisher or category as search engines should see it: one address per name. */
export function entryForSlug(index: BookIndex, dim: Dim, slug: string): { name: string; slug: string; count: number; cover?: string } | null {
  const g = slug ? groupFor(index, dim, slug) : undefined;
  return g ? { name: g.name, slug: g.slugs[0], count: g.count, cover: g.cover } : null;
}

const SORT: Record<SortKey, Record<string, 1 | -1>> = {
  // The order the owner sets by hand in the admin, then the newest.
  featured: { priority: -1, createdAt: -1 },
  popular: { totalSold: -1, _id: -1 },
  newest: { createdAt: -1, _id: -1 },
  'price-asc': { afterDiscountPrice: 1, _id: -1 },
  'price-desc': { afterDiscountPrice: -1, _id: -1 },
  discount: { discountAmount: -1, _id: -1 },
};

/** One page of the list, or null when the shop's API cannot be reached. */
export async function getListPage(index: BookIndex, query: ListQuery): Promise<{ books: Product[]; total: number; related: string } | null> {
  const filter: Record<string, unknown> = { status: 'publish' };
  if (query.tags) filter['tags.slug'] = query.tags;
  if (query.preview) filter.pdfFile = { $gt: '' };
  for (const dim of DIMS) if (query[dim]) filter[`${dim}.slug`] = { $in: groupFor(index, dim, query[dim])?.slugs ?? [query[dim]] };
  if (query.priceMin || query.priceMax) {
    filter.afterDiscountPrice = { ...(query.priceMin ? { $gte: query.priceMin } : {}), ...(query.priceMax ? { $lte: query.priceMax } : {}) };
  }
  try {
    const from = (query.page - 1) * PAGE_SIZE;
    const found = query.q ? await searchShop(query.q) : null;
    if (found) {
      // Everything found that passes the filters, best answer first unless another order was picked.
      filter.slug = { $in: found.books.map((b) => b.slug) };
      const { data } = await postBooks({ filter, sort: SORT[query.sort], select: CARD_FIELDS }, 120);
      const place = new Map(found.books.map((b, i) => [b._id, i]));
      if (query.sort === DEFAULT_SORT) data.sort((a, b) => (place.get(a._id) ?? 999) - (place.get(b._id) ?? 999));
      return { books: data.slice(from, from + PAGE_SIZE), total: data.length, related: found.related };
    }
    const { data, count } = await postBooks({
      filter,
      pagination: { pageSize: PAGE_SIZE, currentPage: query.page - 1 },
      sort: SORT[query.sort],
      select: CARD_FIELDS,
    }, 120);
    return { books: data, total: count, related: '' };
  } catch {
    return null;
  }
}

/** Books customers most often take with this one, counted by the shop from its orders. Empty when too few did, or when the API is older. */
export async function getBoughtWith(id: string): Promise<Product[]> {
  try {
    const res = await serverFetch(`/api/product/bought-with/${encodeURIComponent(id)}`, { next: { revalidate: 1800 } });
    const list = res.ok ? (await res.json())?.data : null;
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * More books by the author and in the subject, for the first HTML of a book's page, so search engines
 * find these links without running scripts. Same picks as the page makes itself in the browser.
 */
export async function getShelvesFor(product: Product): Promise<{ byAuthor: Product[]; bySubject: Product[] }> {
  const slugOf = (value: unknown) => list(value)[0]?.slug;
  const author = slugOf(product.author);
  const subject = slugOf(product.category);
  const pick = async (filter: object, pageSize: number, sort: Record<string, 1 | -1>): Promise<Product[]> => {
    try {
      const { data } = await postBooks({ filter: { status: 'publish', ...filter }, pagination: { pageSize, currentPage: 0 }, sort, select: CARD_FIELDS }, 600);
      return data.filter((p) => p._id !== product._id);
    } catch {
      return [];
    }
  };
  const [byAuthor, bySubject] = await Promise.all([
    author ? pick({ 'author.slug': author }, 9, { createdAt: -1 }) : [],
    pick(subject ? { 'category.slug': subject } : {}, 13, { totalSold: -1 }),
  ]);
  return { byAuthor, bySubject };
}

/** Books to offer when a search finds nothing. */
export async function getBestsellers(limit = 12): Promise<Product[]> {
  try {
    return (await postBooks({
      filter: { status: 'publish' }, pagination: { pageSize: limit, currentPage: 0 }, sort: SORT.popular, select: CARD_FIELDS,
    }, 300)).data;
  } catch {
    return [];
  }
}

/** Every published book, as cards. The homepage builds its shelves from this. */
export const getAllBooks = cache(async (): Promise<Product[]> => {
  try {
    return (await postBooks({ filter: { status: 'publish' }, sort: { createdAt: -1 }, select: CARD_FIELDS }, 300)).data;
  } catch {
    return [];
  }
});

export interface NameRecord { name: string; nameEn?: string; slug: string; image?: string; description?: string; status?: string }
/** The shop's own record of every author, publisher or category. (`get-all-basic` gives only ten.) */
export const getRecords = cache(async (dim: Dim): Promise<NameRecord[]> => {
  try {
    const res = await serverFetch(`/api/${dim}/get-all`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, next: { revalidate: 600 },
      body: JSON.stringify({ pagination: { pageSize: 2000, currentPage: 0 }, sort: { name: 1 }, select: { name: 1, nameEn: 1, slug: 1, image: 1, description: 1, status: 1 } }),
    });
    return ((await res.json())?.data || []).filter((v: NameRecord) => v.slug).map((v: NameRecord) => (dim === 'publisher' ? { ...v, image: publisherImage(v.image) } : v));
  } catch {
    return [];
  }
});

async function getPictures(dim: Dim): Promise<Map<string, string>> {
  if (dim === 'category') return new Map();
  return new Map((await getRecords(dim)).filter((v) => v.image).map((v) => [v.slug, v.image!]));
}

/** Every published book with what a sitemap needs. */
export async function getSitemapBooks(): Promise<(Product & { updatedAt?: string })[]> {
  return (await postBooks({ filter: { status: 'publish' }, sort: { createdAt: -1 }, select: { name: 1, slug: 1, images: 1, author: 1, publisher: 1, category: 1, updatedAt: 1 } }, 3600)).data;
}

export interface Shelfmark { slug: string; name: string; count: number; cover?: string; /** Portrait or logo. */ image?: string }
/** Everyone with at least one published book, most books first. */
export async function getShelfmarks(dim: Dim): Promise<Shelfmark[]> {
  const [{ groups }, pictures] = await Promise.all([getBookIndex(), getPictures(dim)]);
  return groups[dim]
    .map((g) => ({ slug: g.slugs[0], name: g.name, count: g.count, cover: g.cover, image: g.slugs.map((slug) => pictures.get(slug)).find(Boolean) }))
    .sort((a, b) => Number(b.slug === OWN_PUBLISHER) - Number(a.slug === OWN_PUBLISHER) || b.count - a.count || a.name.localeCompare(b.name));
}

/** Published books for a landing page, in the order given. `extra` adds fields that cards do not carry. */
export async function getBooksBySlugs(slugs: string[], extra: Record<string, 1> = {}): Promise<Product[]> {
  try {
    const { data } = await postBooks({
      filter: { status: 'publish', slug: { $in: slugs } },
      pagination: { pageSize: slugs.length, currentPage: 0 },
      sort: { createdAt: -1 },
      select: { ...CARD_FIELDS, ...extra },
    }, 120);
    return slugs.map((slug) => data.find((p) => p.slug === slug)).filter((p): p is Product => Boolean(p));
  } catch {
    return [];
  }
}
