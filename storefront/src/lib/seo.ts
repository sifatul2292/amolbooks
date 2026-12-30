// Server-side SEO helpers shared by the product routes, homepage and
// collection pages. Keep this file free of client-only imports.
import type { Metadata } from 'next';
import { ratingOf, sellingPrice } from '@/lib/product';
import { serverFetch } from '@/lib/serverApi';
import { stripHtml } from '@/lib/text';

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4010';
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.amolbooks.com').replace(/\/$/, '');
export const SITE_NAME = 'Amol Books';
/** The name search results already know: at the end of every page title. */
export const SHOP = 'Amolbooks';
/** The shop's slogan, in the owner's own spelling. */
export const SLOGAN = 'জনপ্রিয় সব ইসলামিক বই এক প্লাটফর্মে';
const SHARE_IMAGE = `${SITE_URL}/images/amolbooks-share.png`;

export { stripHtml };

export function absoluteImage(image?: string | null): string {
  if (!image) return '';
  return image.startsWith('http') ? image : `${API_BASE}/api/upload/images/${image}`;
}

/** ( and ) are escaped too: the addresses search engines already hold are written that way. */
export const routePart = (slug: string): string => encodeURIComponent(safeDecode(slug)).replace(/\(/g, '%28').replace(/\)/g, '%29');

/** Plain text cut at the end of a sentence or word. */
export function summary(value?: string | null, max = 180): string {
  const text = stripHtml(value || '', 5000).replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const start = text.slice(0, max);
  const sentence = Math.max(...['। ', '. ', '! ', '? '].map((end) => start.lastIndexOf(end)));
  if (sentence >= 40) return start.slice(0, sentence + 1);
  return `${start.slice(0, Math.max(start.lastIndexOf(' '), 60)).trimEnd()}…`;
}

/** Titles typed in the dashboard may already end with the shop's name. */
const SHOP_SUFFIX = /\s*[|–—-]\s*(?:Amol\s?books(?:\.com)?|আমল বুকস)\s*$/i;

export const PRIVATE: Metadata['robots'] = { index: false, follow: true };

/** Everything a page tells search engines and link previews. `path` starts with a slash. */
export function pageMeta({ title: words, description, path, image, imageAlt, keywords, index = true, type = 'website' }: {
  title: string; description: string; path: string; image?: string | null; imageAlt?: string; keywords?: string; index?: boolean; type?: 'website' | 'article' | 'book' | 'profile';
}): Metadata {
  const title = words.replace(SHOP_SUFFIX, '').trim();
  const url = SITE_URL + path;
  // Facebook, WhatsApp and Google do not show SVG previews.
  const picture = image && !/\.svg$/i.test(image) ? { url: absoluteImage(image), alt: imageAlt || title } : { url: SHARE_IMAGE, width: 1200, height: 630, alt: `আমল বুকস — ${SLOGAN}` };
  return {
    title: `${title} | ${SHOP}`,
    description,
    ...(keywords ? { keywords } : {}),
    alternates: { canonical: url },
    robots: index ? { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 } : PRIVATE,
    openGraph: { title, description, url, siteName: SHOP, locale: 'bn_BD', images: [picture], type },
    twitter: { card: 'summary_large_image', title, description, images: [picture] },
  };
}

export const crumbs = (...steps: [name: string, path: string][]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: [['হোম', '/'], ...steps].map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE_URL + path })),
});
export const bookList = (books: { name: string; slug?: string }[], total = books.length) => ({
  '@type': 'ItemList', numberOfItems: total,
  itemListElement: books.filter((b) => b.slug).map((b, i) => ({ '@type': 'ListItem', position: i + 1, name: b.name, url: productUrl(b.slug!) })),
});
export const faqPage = (faq: string[][]) => ({
  '@type': 'FAQPage', mainEntity: faq.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })),
});
export const graph = (...nodes: object[]) => ({ '@context': 'https://schema.org', '@graph': nodes });

/**
 * Canonical product URL, percent-encoded. Not trimmed: a few old slugs contain
 * spaces (even trailing ones) and only resolve verbatim.
 */
export function productUrl(slug: string): string {
  return `${SITE_URL}/product-details/${routePart(slug)}`;
}

function firstNamed(value: any): { name?: string; slug?: string } | null {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] || null;
  if (typeof value === 'object') return value;
  if (typeof value === 'string') return { name: value };
  return null;
}

export function isOutOfStock(product: any): boolean {
  return Boolean(product?.trackQuantity) && Number(product?.quantity || 0) <= 0;
}

export function safeDecode(value: string): string {
  if (!value.includes('%')) return value;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export async function fetchProductBySlug(rawSlug: string, revalidate = 60) {
  // Route params can arrive still percent-encoded (e.g. legacy slugs with
  // spaces); decode once so we never double-encode when calling the API.
  const slug = safeDecode(rawSlug);
  // Try the slug as-is first, then common case variants — handles mixed-case slugs.
  let reached = false;
  const variants = Array.from(new Set([slug, slug.toLowerCase(), slug.charAt(0).toUpperCase() + slug.slice(1)]));
  for (const s of variants) {
    try {
      const res = await serverFetch(`/api/product/get-by-slug/${encodeURIComponent(s)}`, {
        next: { revalidate },
      });
      const data = await res.json();
      if (data?.data) return data.data;
      reached ||= res.status < 500;
    } catch {
      // continue to next variant
    }
  }
  // undefined: the shop's API did not answer, so the book may well exist.
  return reached ? null : undefined;
}

/** Full author records (image + bio) for the product's author(s). */
export async function fetchProductAuthors(product: any, revalidate = 3600): Promise<any[]> {
  const list = Array.isArray(product?.author) ? product.author : product?.author ? [product.author] : [];
  const ids = list.map((a: any) => (typeof a === 'object' ? a?._id : null)).filter(Boolean).slice(0, 3);
  const results = await Promise.all(ids.map(async (id: string) => {
    try {
      const res = await serverFetch(`/api/author/${id}`, { next: { revalidate } });
      const json = await res.json();
      return json?.data || null;
    } catch {
      return null;
    }
  }));
  return results.filter(Boolean);
}

/** An ISBN whose check digit is right; Google rejects the whole book for a wrong one. */
function validIsbn(value?: string): string {
  const isbn = String(value || '').replace(/[-\s]/g, '').toUpperCase();
  const sum = (weight: (i: number) => number) => [...isbn].reduce((n, d, i) => n + (d === 'X' ? 10 : Number(d)) * weight(i), 0);
  if (/^\d{13}$/.test(isbn) && sum((i) => (i % 2 ? 3 : 1)) % 10 === 0) return isbn;
  return /^\d{9}[\dX]$/.test(isbn) && sum((i) => 10 - i) % 11 === 0 ? isbn : '';
}

/** Product + Book structured data and a breadcrumb trail for rich results. */
export function productNode(product: any, slug: string, authors: any[] = [], authorSlug = firstNamed(product.author)?.slug): object {
  const url = productUrl(product.slug || slug);
  const images = (Array.isArray(product.images) ? product.images : [])
    .map((img: string) => absoluteImage(img))
    .filter(Boolean)
    .slice(0, 6);
  const author = firstNamed(product.author);
  const publisher = firstNamed(product.publisher);
  const category = firstNamed(product.category);
  const description = stripHtml(product.seoDescription || product.shortDescription || product.description || '', 500);
  const reviews = Number(product.ratingTotal || 0);
  const rating = ratingOf(product);

  return {
    '@type': ['Product', 'Book'],
    '@id': `${url}#product`,
    name: product.name,
    url,
    ...(description ? { description } : {}),
    ...(images.length ? { image: images } : {}),
    sku: product.sku || product._id,
    ...(validIsbn(product.isbn) ? { isbn: validIsbn(product.isbn) } : {}),
    ...(product.edition ? { bookEdition: String(product.edition) } : {}),
    ...(author?.name ? {
      author: {
        '@type': 'Person',
        name: author.name,
        ...(authorSlug ? { url: `${SITE_URL}/author-list/author-details/${routePart(authorSlug)}` } : {}),
        ...(authors[0]?.image ? { image: absoluteImage(authors[0].image) } : {}),
        ...(authors[0]?.description ? { description: stripHtml(authors[0].description, 300) } : {}),
      },
    } : {}),
    ...(publisher?.name
      ? { publisher: { '@type': 'Organization', name: publisher.name }, brand: { '@type': 'Brand', name: publisher.name } }
      : { brand: { '@type': 'Brand', name: SHOP } }),
    ...(product.totalPages ? { numberOfPages: product.totalPages } : {}),
    ...(category?.name ? { category: category.name } : {}),
    inLanguage: String(product.language || '') === 'English' ? 'en' : 'bn',
    offers: {
      '@type': 'Offer',
      url,
      price: sellingPrice(product),
      priceCurrency: 'BDT',
      itemCondition: 'https://schema.org/NewCondition',
      availability: isOutOfStock(product) ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
      seller: { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: SHOP },
    },
    ...(reviews > 0 && rating > 0
      ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: rating.toFixed(1), reviewCount: reviews } }
      : {}),
  };
}

export function buildProductJsonLd(product: any, slug: string, authors: any[] = [], authorSlug?: string) {
  const category = firstNamed(product.category);
  const url = productUrl(product.slug || slug);
  const cover = absoluteImage(product.images?.[0]);
  return graph(productNode(product, slug, authors, authorSlug), {
    // Which picture stands for the page: other books' covers are on it too.
    '@type': 'WebPage', '@id': `${url}#webpage`, url, name: product.name, inLanguage: 'bn', mainEntity: { '@id': `${url}#product` },
    ...(cover ? { primaryImageOfPage: { '@type': 'ImageObject', url: cover, contentUrl: cover, caption: `${product.name} বইয়ের প্রচ্ছদ` } } : {}),
  }, crumbs(
    ['বই', '/product-list'],
    ...(category?.name && category?.slug ? [[category.name, `/product-list?categories=${encodeURIComponent(category.slug)}`] as [string, string]] : []),
    [product.name, `/product-details/${routePart(product.slug || slug)}`],
  ));
}

/** The book's own search title when the shop has written one, else name, English name and author. */
export function productTitle(product: any): string {
  const name = String(product.name || '').trim();
  const own = stripHtml(product.seoTitle || '', 300).replace(SHOP_SUFFIX, '').trim();
  if (own && own !== name) return own;
  const english = String(product.nameEn || '').trim();
  const authors = (Array.isArray(product.author) ? product.author : [product.author]).map((a: any) => a?.name).filter(Boolean).join(', ');
  return `${name}${english && english.toLowerCase() !== name.toLowerCase() ? ` (${english})` : ''}${authors ? ` — ${authors}` : ''}`;
}

export function buildProductMetadata(product: any, slug: string, fbAppId = ''): Metadata {
  const title = productTitle(product);
  return {
    ...pageMeta({
      title, path: `/product-details/${routePart(product.slug || slug)}`, type: 'book', keywords: product.seoKeywords,
      description: summary(product.seoDescription || product.shortDescription || product.description) || `${title} বইটি আমল বুকস থেকে অর্ডার করুন।`,
      image: product.images?.[0], imageAlt: `${product.name} বইয়ের প্রচ্ছদ`,
    }),
    ...(fbAppId ? { other: { 'fb:app_id': fbAppId } } : {}),
  };
}

/** Escape `<` so JSON-LD can never close the surrounding script tag. */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
