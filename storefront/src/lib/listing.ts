// The book list's state is its address: every filter, sort and page is a query
// parameter, so any view can be shared, bookmarked and reached with Back.
export type SortKey = 'featured' | 'popular' | 'newest' | 'price-asc' | 'price-desc' | 'discount';

export interface ListQuery {
  /** Words searched for. */
  q: string;
  tags: string;
  category: string;
  author: string;
  publisher: string;
  /** 0 = no limit. */
  priceMin: number;
  priceMax: number;
  /** 1 = only books with a sample to read. */
  preview: number;
  sort: SortKey;
  page: number;
}

export const SORTS: { value: SortKey; label: string }[] = [
  { value: 'featured', label: 'আমাদের বাছাই আগে' },
  { value: 'popular', label: 'জনপ্রিয় আগে' },
  { value: 'newest', label: 'নতুন বই আগে' },
  { value: 'price-asc', label: 'কম দাম আগে' },
  { value: 'price-desc', label: 'বেশি দাম আগে' },
  { value: 'discount', label: 'বেশি ছাড় আগে' },
];

export const DEFAULT_SORT: SortKey = 'featured';
export const PAGE_SIZE = 24;

type Raw = Record<string, string | string[] | undefined>;

/** Our names for things on the left, the address's on the right. The addresses are the ones the shop's ads and old links use. */
const PARAM: Record<keyof ListQuery, string> = {
  q: 'searchQuery', tags: 'tags', category: 'categories', author: 'author', publisher: 'publisher',
  priceMin: 'priceMin', priceMax: 'priceMax', preview: 'preview', sort: 'sort', page: 'page',
};

export function readListQuery(sp: Raw): ListQuery {
  const text = (key: string) => { const v = sp[key]; return ((Array.isArray(v) ? v[0] : v) || '').trim(); };
  const amount = (key: string) => { const n = Math.floor(Number(text(key))); return Number.isFinite(n) && n > 0 ? n : 0; };
  return {
    q: (text('searchQuery') || text('q')).slice(0, 100),
    tags: text('tags'),
    category: text('categories') || text('category'),
    author: text('author') || text('authors'),
    publisher: text('publisher') || text('publishers'),
    priceMin: amount('priceMin'),
    priceMax: amount('priceMax'),
    preview: amount('preview') ? 1 : 0,
    sort: SORTS.find((s) => s.value === text('sort'))?.value ?? DEFAULT_SORT,
    page: Math.max(1, amount('page')),
  };
}

/** Address of the same list with something changed. Any change but the page starts again at page 1. */
export function listHref(query: ListQuery, change: Partial<ListQuery> = {}): string {
  const next = { ...query, page: 1, ...change };
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(next)) {
    if (!value || (key === 'sort' && value === DEFAULT_SORT) || (key === 'page' && value === 1)) continue;
    params.set(PARAM[key as keyof ListQuery], String(value));
  }
  const search = params.toString();
  return search ? `/product-list?${search}` : '/product-list';
}
