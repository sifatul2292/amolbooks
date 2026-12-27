// The six collection pages the shop runs ads to. Their words, photos and clips live in
// landings.data.json; prices, stock and covers come from the shop.
import type { Metadata } from 'next';
import data from './landings.data.json';
import { API_BASE, SITE_URL, bookList, crumbs, faqPage, graph, pageMeta, productNode, summary } from '@/lib/seo';
import type { Product } from '@/types';
import { collectionHref } from '@/lib/subjects';

export interface LandingBook {
  slug: string;
  topic?: string;
  summary?: string;
  /** A cleaner cover than the shop's own photo. */
  cover?: string;
  /** Used when the book itself has no preview of its own. */
  sample?: string;
  gift?: string;
  source?: { name: string; url: string; rating: number; count: number };
  review?: { text: string; by: string };
}
export interface Landing {
  key: string;
  eyebrow: string;
  title: string;
  intro: string;
  image?: string;
  /** The deep colour behind the top of the page, taken from the cover. */
  tone?: string;
  /** Up to three short facts under the title: value, label. */
  stats?: string[][];
  /** One main book, sold in any number of copies. Otherwise: pick from a set. */
  single?: boolean;
  books: LandingBook[];
  free: string;
  setLabel?: string;
  setPrice?: number;
  /** The free notebook does not come with this collection. */
  noGift?: boolean;
  /** Extra volumes that are added all at once. */
  together?: { title: string; note: string; slugs: string[] };
  extras?: { title: string; note: string; books: LandingBook[] };
  /** An extra that gets a place of its own instead of a row in the list. */
  companion?: { slug: string; title: string; note: string; href: string };
  /** The page's own offer: one more book that brings free delivery or a free notebook. {price}, {gift}: from the shop. */
  featured?: {
    slug: string; title: string; hot: string; text: string; roles: string[][];
    yes: string; yesNote?: string;
    /** Used when the free notebook has run out. */
    plain?: string; yesPlain: string;
    freeDelivery?: boolean; gift?: { slug: string; title: string };
  };
  /** Shows the "one for you, one for someone dear" picker. */
  copiesOffer?: boolean;
  /** Said above the order form. */
  closing?: { title: string; note: string };
  person?: { name: string; photo: string; bio: string };
  clips?: { src: string; poster: string; title: string }[];
  clipsNote?: string;
  video?: { src?: string; youtube?: string; poster: string; title: string; note: string };
  topics?: { title: string; note?: string; list: string[][] };
  samples?: { file: string; title: string; note?: string }[];
  samplesNote?: string;
  duas?: { title: string; arabic: string; say: string; meaning: string; page: number }[];
  photos?: { title: string; note: string; files: string[] }[];
  story?: { title: string; text: string[]; image?: string; button?: string };
  facts?: string[][];
  factsTitle?: string;
  factsNote?: string;
  faq?: string[][];
}

const LANDINGS = data as Landing[];

export const findLanding = (key: unknown): Landing | undefined => LANDINGS.find((l) => l.key === key);

/** A file made for these pages; anything that already has an address keeps it. */
export const assetUrl = (file: string): string => (/^(https?:|\/)/.test(file) ? file : `${API_BASE}/api/storefront-assets/${file}`);

export const landingSlugs = (l: Landing): string[] =>
  [...new Set([
    ...[...l.books, ...(l.extras?.books || [])].map((b) => b.slug), ...(l.together?.slugs || []),
    ...[l.featured?.slug, l.featured?.gift?.slug, l.companion?.slug].filter((s): s is string => Boolean(s)),
  ])];

/** Titles these pages already have in search results. The sixth never had one of its own. */
const SEARCH: Record<string, { title: string; description?: string }> = {
  'dua-bishwokosh': {
    title: 'দুআ বিশ্বকোষ (আরবি উচ্চারণসহ) — দাম ও নমুনা',
    description: 'আরবি দুআ, বাংলা উচ্চারণ ও অর্থসহ দুআ বিশ্বকোষ। বইয়ের PDF নমুনা, ভেতরের পাতার ভিডিও ও বর্তমান মূল্য দেখুন। ক্যাশ অন ডেলিভারি বা অনলাইনে অর্ডার করুন।',
  },
  'amol-bissokosh': { title: 'আমল বিশ্বকোষ। ৩৬৫ দিনের আমল একসাথে' },
  'sahabi-series': { title: 'সাহাবি সিরিজ — ৫টি বই ও ফ্রি ডেলিভারি' },
  'abdullah-jahangir': { title: 'ড. খোন্দকার আব্দুল্লাহ জাহাঙ্গীর (রহ.) — নির্বাচিত ৬টি বই' },
  'seerat-sunnah': { title: 'সীরাত, সুন্নাহ ও আদব — ৪টি বই ও ফ্রি ডেলিভারি' },
  'poro-series': { title: 'পড়ো সিরিজ — কুরআনের আলোয় জীবনকে পড়ুন' },
};
const landingPath = (l: Landing) => (l.key === 'sahabi-series' ? '/sahabi-series' : collectionHref(l.key));
const landingTitle = (l: Landing) => SEARCH[l.key]?.title || l.title;
const landingText = (l: Landing) => SEARCH[l.key]?.description || summary(l.intro);

/** `cover`: the main book's photo, for a page without a picture of its own. */
export const landingMetadata = (l: Landing, cover?: string): Metadata => pageMeta({
  title: landingTitle(l), description: landingText(l), path: landingPath(l), imageAlt: l.title,
  image: l.image || cover || (l.books[0].cover && assetUrl(l.books[0].cover)) || (l.video && assetUrl(l.video.poster)),
});

export const landingJsonLd = (l: Landing, products: Product[]) => {
  const url = SITE_URL + landingPath(l);
  const main = l.books.map((b) => products.find((p) => p.slug === b.slug)).filter((p): p is Product => Boolean(p));
  return graph(
    { '@type': l.single ? 'WebPage' : 'CollectionPage', '@id': `${url}#page`, url, name: landingTitle(l), description: landingText(l), inLanguage: 'bn', isPartOf: { '@id': `${SITE_URL}/#website` }, ...(l.single ? {} : { mainEntity: bookList(main) }) },
    ...(l.single && main[0] ? [productNode(main[0], main[0].slug!)] : []),
    crumbs(['বই', '/product-list'], [landingTitle(l), landingPath(l)]),
    ...(l.faq?.length ? [faqPage(l.faq)] : []),
  );
};
