import type { MetadataRoute } from 'next';
import { getRecords, getShelfmarks, getSitemapBooks } from '@/lib/bookIndex';
import { cataloguePath, type Kind } from '@/lib/catalogueSeo';
import { GUIDES, GUIDES_UPDATED } from '@/lib/guides';
import { getPackages } from '@/lib/packages';
import { packageHref } from '@/lib/product';
import { API_BASE, SITE_URL, absoluteImage, productUrl } from '@/lib/seo';
import { getShopPage } from '@/lib/shopPage';
import { COLLECTIONS, collectionHref } from '@/lib/subjects';

export const revalidate = 3600;

// The shop's API has no list of these.
const TEXT_PAGES = ['about-us', 'how-to-order-website', 'method-of-payment', 'delivery-policy', 'refund-policy', 'return-&-refund-policy', 'privacy-policy', 'terms-&-conditions'];

interface Row { _id: string; slug?: string; updatedAt?: string }
async function rows(endpoint: string): Promise<Row[]> {
  try {
    const list = (await (await fetch(`${API_BASE}/api/${endpoint}`, { next: { revalidate } })).json())?.data;
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// `&` must be written as an entity in XML; Next leaves that to us.
const xml = (url: string) => url.replace(/&(?!amp;)/g, '&amp;');
const entry = (path: string, updatedAt?: string | Date) => ({ url: xml(SITE_URL + path), ...(updatedAt ? { lastModified: new Date(updatedAt) } : {}) });

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // When the shop's API is down this throws, and the last good sitemap stays up. Only a build must not fail on it.
  const books = await getSitemapBooks().catch((error) => { if (process.env.NEXT_PHASE === 'phase-production-build') return []; throw error; });
  const kinds: Kind[] = ['category', 'author', 'publisher'];
  const [packages, blogs, pages, ...shelves] = await Promise.all([
    getPackages(), rows('blog/get-all-basic'), Promise.all(TEXT_PAGES.map(async (slug) => ((await getShopPage(slug)) ? slug : ''))), ...kinds.map((k) => getShelfmarks(k)),
  ]);
  const newest = books.map((b) => b.updatedAt || '').sort().pop();

  const all: MetadataRoute.Sitemap = [
    entry('/', newest), entry('/product-list', newest),
    ...COLLECTIONS.map((c) => entry(c.key === 'sahabi-series' ? '/sahabi-series' : collectionHref(c.key))),
    ...['/offers', '/special-package', '/category-list', '/author-list', '/publisher-list', '/blogs', '/contact-us', '/manuscript-submission', '/find-book-location'].map((p) => entry(p)),
    ...GUIDES.map((g) => entry(g.path, GUIDES_UPDATED)),
    ...books.filter((b) => b.slug).map((b) => ({
      ...entry('', b.updatedAt), url: xml(productUrl(b.slug!)), images: (b.images || []).slice(0, 1).map((i) => absoluteImage(i)).filter((i): i is string => Boolean(i)).map((i) => xml(encodeURI(decodeURI(i)))),
    })),
    ...packages.map((p) => entry(packageHref(p._id))),
    ...shelves.flatMap((list, i) => list.map((s) => entry(cataloguePath(kinds[i], s.slug)))),
    ...blogs.map((b) => entry(`/blogs/blog-details/${b._id}`, b.updatedAt)),
    ...pages.filter(Boolean).map((slug) => entry(`/pages/${encodeURIComponent(slug)}`)),
  ];
  return [...new Map(all.map((e) => [e.url, e])).values()];
}
