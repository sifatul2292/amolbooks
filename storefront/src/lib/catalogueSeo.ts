// Search titles, descriptions and structured data of the author, publisher and category pages.
import type { Metadata } from 'next';
import { bnNum } from '@/lib/product';
import { SITE_URL, absoluteImage, bookList, crumbs, graph, pageMeta, routePart, stripHtml, summary } from '@/lib/seo';

export type Kind = 'author' | 'publisher' | 'category';
export interface Subject {
  kind: Kind; name: string; nameEn?: string; slug: string; image?: string; description?: string; total: number; page?: number;
  books: { name: string; slug?: string; images?: string[] }[];
}

const KINDS = {
  author: { list: ['লেখক', '/author-list'], type: 'Person', heading: (n: string) => `${n} এর বই`, count: (n: string, c: string) => `${n} এর ${c}টি বই` },
  publisher: { list: ['প্রকাশনী', '/publisher-list'], type: 'Organization', heading: (n: string) => `${n} এর বই`, count: (n: string, c: string) => `${n} প্রকাশিত ${c}টি বই` },
  category: { list: ['বিষয়', '/category-list'], type: 'Thing', heading: (n: string) => `${n} বিষয়ের বই`, count: (n: string, c: string) => `${n} বিষয়ের ${c}টি বই` },
} as const;

/** The page that lists every author, publisher or category. */
export const listJsonLd = (kind: Kind, page: { title: string; path: string; description: string }, items: { name: string; slug: string }[]) => graph(
  {
    '@type': 'CollectionPage', '@id': `${SITE_URL}${page.path}#page`, url: SITE_URL + page.path, name: page.title, description: page.description, inLanguage: 'bn',
    mainEntity: { '@type': 'ItemList', numberOfItems: items.length, itemListElement: items.slice(0, 100).map((v, i) => ({ '@type': 'ListItem', position: i + 1, name: v.name, url: SITE_URL + cataloguePath(kind, v.slug) })) },
  },
  crumbs([page.title, page.path]),
);

export const cataloguePath = (kind: Kind, slug: string, page = 1): string =>
  (kind === 'author' ? `/author-list/author-details/${routePart(slug)}` : `/product-list?${kind === 'publisher' ? 'publisher' : 'categories'}=${encodeURIComponent(slug)}`)
  + (page > 1 ? `&page=${page}` : '');

const english = ({ name, nameEn }: Subject) => (nameEn && nameEn.trim().toLowerCase() !== name.trim().toLowerCase() ? nameEn.trim() : '');
const titleOf = (s: Subject) => `${KINDS[s.kind].heading(s.name)}${english(s) ? ` (${english(s)})` : ''}${(s.page || 1) > 1 ? ` — পৃষ্ঠা ${bnNum(s.page!)}` : ''}`;
const describe = (s: Subject) => summary(s.description)
  || (!s.books.length && `${KINDS[s.kind].heading(s.name)} আমল বুকসে।`)
  || `${KINDS[s.kind].count(s.name, bnNum(s.total))}: ${s.books.slice(0, 3).map((b) => b.name).join(', ')}${s.total > 3 ? ' ও আরও' : ''}। Amolbooks থেকে অনলাইনে অর্ডার করুন।`;

/** A page without books stays out of search results. */
export const catalogueMeta = (s: Subject): Metadata => pageMeta({
  title: titleOf(s), description: describe(s), path: cataloguePath(s.kind, s.slug, s.page), index: s.total > 0,
  image: s.image || s.books[0]?.images?.[0], imageAlt: s.name, type: s.kind === 'author' ? 'profile' : 'website',
});

export const catalogueJsonLd = (s: Subject) => {
  const about = stripHtml(s.description || '', 500);
  const url = SITE_URL + cataloguePath(s.kind, s.slug, s.page);
  return graph(
    {
      '@type': 'CollectionPage', '@id': `${url}#page`, url, name: titleOf(s), description: describe(s), inLanguage: 'bn', isPartOf: { '@id': `${SITE_URL}/#website` },
      about: {
        '@type': KINDS[s.kind].type, name: s.name, ...(english(s) ? { alternateName: english(s) } : {}), ...(about ? { description: about } : {}),
        ...(s.image ? { [s.kind === 'publisher' ? 'logo' : 'image']: absoluteImage(s.image) } : {}),
      },
      mainEntity: bookList(s.books, s.total),
    },
    crumbs(KINDS[s.kind].list as [string, string], [s.name, cataloguePath(s.kind, s.slug)]),
  );
};
