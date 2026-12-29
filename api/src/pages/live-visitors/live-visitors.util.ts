// What a shop address and an ad source mean, in the words the panel shows.

export const STEP = { VISITED: 1, BOOK: 2, CART: 3, CHECKOUT: 4, ORDERED: 5 };

const PAGES: Record<string, string> = {
  '/': 'Homepage',
  '/product-list': 'Book list',
  '/cart': 'Cart',
  '/checkout': 'Checkout',
  '/offers': 'Offers',
  '/author-list': 'Authors',
  '/publisher-list': 'Publishers',
  '/category-list': 'Categories',
  '/special-package': 'Book sets',
  '/islamic-books': 'Islamic books',
  '/sahabi-series': 'Sahabi series',
  '/blogs': 'Blog',
  '/login': 'Sign in',
  '/registration': 'Sign up',
  '/account': 'Their account',
  '/order-track': 'Order tracking',
  '/order-details': 'Their order',
  '/contact-us': 'Contact',
  '/compare': 'Compare books',
  '/payment': 'Online payment',
  '/pages/order-review': 'Review page',
};
const COLLECTIONS: Record<string, string> = {
  'abdullah-jahangir': 'Abdullah Jahangir books',
  'seerat-sunnah': 'Seerat & Sunnah',
  'sahabi-series': 'Sahabi series',
  'poro-series': 'Poro series',
  'dua-bishwokosh': 'Dua Bishwokosh',
  'amol-bissokosh': 'Amol Bissokosh',
};

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch (_error) {
    return value;
  }
};

/**
 * The address without anything private: no search words, order numbers or tokens. A collection page
 * keeps its key, because the shop runs ads to those pages.
 */
export function cleanPath(raw: unknown, collection?: unknown): string {
  const path = decode(String(raw || '/').split(/[?#]/)[0]).replace(/[\u0000-\u001f<>"'`\\]/g, '').replace(/\/+$/, '').slice(0, 220) || '/';
  if (!path.startsWith('/')) return '/';
  if (path === '/product-list' && COLLECTIONS[String(collection)]) return '/product-list/' + collection;
  if (path.startsWith('/checkout/order-success')) return '/checkout/order-success';
  for (const base of ['/order-details', '/order-track', '/account', '/payment', '/reset-password', '/complete-registration']) {
    if (path === base || path.startsWith(base + '/')) return base;
  }
  return path;
}

export const orderIdIn = (raw: unknown): string => /^\/checkout\/order-success\/([a-f0-9]{24})\b/.exec(String(raw || ''))?.[1] || '';

export type Named = 'book' | 'package' | 'author' | 'blog';
const NAMED: [string, Named][] = [
  ['/product-details/', 'book'], ['/special-package-details/', 'package'], ['/author-list/author-details/', 'author'], ['/blogs/blog-details/', 'blog'],
];
/** The page of one book, set, author or blog post: its name has to be looked up by this key (slug or id). */
export function namedIn(path: string): { kind: Named; key: string } | null {
  const found = NAMED.find(([base]) => path.startsWith(base) && path.length > base.length);
  return found ? { kind: found[1], key: path.slice(found[0].length) } : null;
}

export function stepOf(path: string, cart: number, ordering: boolean): number {
  if (path === '/checkout' ? cart > 0 : ordering) return STEP.CHECKOUT;
  if (cart > 0) return STEP.CART;
  const landing = path === '/sahabi-series' || path.startsWith('/product-list/');
  return landing || ['book', 'package'].includes(namedIn(path)?.kind) ? STEP.BOOK : STEP.VISITED;
}

/** `names`: by slug or id. */
export function pageLabel(path: string, names: Map<string, { name: string }>): string {
  if (path === '/checkout/order-success') return 'Thank-you page';
  const one = namedIn(path);
  if (one) {
    const name = names.get(one.key)?.name || (one.kind === 'blog' ? '' : one.key.replace(/-/g, ' '));
    return { book: name, package: 'Book set: ' + name, author: 'Author: ' + name, blog: name ? 'Blog: ' + name : 'Blog post' }[one.kind];
  }
  if (path.startsWith('/product-list/')) return COLLECTIONS[path.slice(14)] || 'Book list';
  if (/^\/(guides|pages)\/./.test(path) && !PAGES[path]) return 'Info: ' + path.split('/')[2].replace(/-/g, ' ');
  return PAGES[path] || path;
}

const SOURCES: [RegExp, string][] = [
  [/^(ig|instagram)$|(^|\.)instagram\.com$/, 'Instagram'],
  [/^(fb|facebook|meta|facebook_ads?|msg|messenger|an|audience_network)$|(^|\.)(facebook|fb|messenger)\.com$|^m\.me$/, 'Facebook'],
  [/^(wa|whatsapp)$|(^|\.)(whatsapp\.com|wa\.me|wl\.co)$/, 'WhatsApp'],
  [/^(google|gads|adwords)$|(^|\.)google\.[a-z.]+$/, 'Google'],
  [/^(yt|youtube)$|(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/^tiktok$|(^|\.)tiktok\.com$/, 'TikTok'],
  [/^bing$|(^|\.)bing\.com$/, 'Bing'],
  [/^(chatgpt|openai)$|(^|\.)(chatgpt|openai)\.com$/, 'ChatGPT'],
  [/^(sms|email|newsletter)$/, 'Messages we sent'],
];

/** The panel's name for a source as an ad link or a website gives it; '' when it is not one we know. */
export const knownSource = (raw: unknown): string => {
  const source = String(raw ?? '').trim().toLowerCase();
  return SOURCES.find(([test]) => test.test(source))?.[1] || '';
};

const text = (value: unknown, length: number) =>
  String(value ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, length);

/** The browser inside an app often does not say which site it came from, but it names the app. */
const APPS: [RegExp, string][] = [
  [/Instagram/, 'Instagram'], [/FBAN|FBAV|FB_IAB|Messenger/, 'Facebook'], [/musical_ly|Bytedance|TikTok/i, 'TikTok'], [/WhatsApp/, 'WhatsApp'],
];

export function sourceOf(touch: any, agent = ''): { source: string; paid: boolean; campaign: string; ad: string } {
  const raw = text(touch?.source, 80).toLowerCase();
  const campaign = text(touch?.campaign, 120);
  const ad = text(touch?.ad, 120);
  if (!raw || raw === 'direct') return { source: APPS.find(([test]) => test.test(agent))?.[1] || 'Direct', paid: false, campaign, ad };
  const known = knownSource(raw);
  const paid = !!campaign || !!touch?.click || /cpc|ppc|paid|(^|[^a-z])ads?([^a-z]|$)/i.test(text(touch?.medium, 60));
  return { source: known || text(raw, 40), paid, campaign, ad };
}
