// This browser's anonymous id, the ad or site that brought it, and (hashed) the details
// typed at checkout. Same storage keys and formats as the shop has always used, so the
// link between an ad click, its visits and the order survives.
const ID = 'amol_analytics_anonymous_id';
const ATTRIBUTION = 'amol_attribution_v1';
const CUSTOMER = 'ab_meta_customer';
const NINETY_DAYS = 90 * 24 * 60 * 60;

type Touch = Record<string, string>;
export interface Attribution { anonymousId: string; gaClientId?: string; gaSessionId?: string; firstTouch: Touch | null; lastTouch: Touch | null }

const readJson = <T,>(key: string): Partial<T> => {
  try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { return {}; }
};
const save = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked */ } };

const cookie = (name: string): string => {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : '';
};

export function visitorId(): string {
  try {
    const saved = localStorage.getItem(ID);
    if (saved) return saved;
    const id = typeof crypto?.randomUUID === 'function'
      ? crypto.randomUUID()
      : `anon-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(ID, id);
    return id;
  } catch { return ''; }
}

/** The page on which this shopper began an order form (lib/gtm.ts sets it, lib/live.ts reads it). */
export const ordering = { path: '' };

/**
 * Small things the shop's own server cannot see: a search, a look inside a book, trouble with the
 * order form. They wait here until lib/live.ts sends them. Never anything typed into the form.
 */
export const notes = { list: [] as [kind: string, value: string, at: number][], tell: () => {} };
export function note(kind: 's' | 'n' | 'l' | 'd' | 'e' | 'o' | 'x' | 'i' | 'w' | 't', value = ''): void {
  try {
    if (notes.list.length >= 30) return;
    notes.list.push([kind, value.slice(0, 60), Date.now()]);
    notes.tell();
  } catch { /* nothing in the shop depends on it */ }
}

/** A search, and whether the shop has a book by that name. The search box and the page of results may both tell. */
let searched = '';
export function noteSearched(words: string, found: boolean): void {
  const same = words.trim().toLowerCase();
  if (!same || same === searched) return;
  searched = same;
  note(found ? 's' : 'n', words.trim());
}

/** Once per page load. A direct visit never replaces an earlier ad click. */
export function captureVisit(): void {
  const params = new URLSearchParams(location.search);
  const get = (...names: string[]) => (names.map((n) => params.get(n)).find(Boolean) || '').slice(0, 500);
  const fbclid = get('fbclid');
  if (fbclid && cookie('_fbc').split('.').slice(3).join('.') !== fbclid) {
    const live = /(^|\.)amolbooks\.com$/.test(location.hostname);
    document.cookie = `_fbc=${encodeURIComponent(`fb.1.${Date.now()}.${fbclid}`)}; path=/; max-age=${NINETY_DAYS}; SameSite=Lax${live ? '; domain=.amolbooks.com; Secure' : ''}`;
  }
  let outside = '';
  try { if (document.referrer && new URL(document.referrer).hostname !== location.hostname) outside = document.referrer; } catch { /* not an address */ }
  const google = { gclid: get('gclid'), wbraid: get('wbraid'), gbraid: get('gbraid') };
  const source = get('utm_source') || (fbclid && 'facebook') || (Object.values(google).some(Boolean) && 'google') || (get('ttclid') && 'tiktok')
    || (outside && new URL(outside).hostname.replace(/^www\./, '')) || '';
  const all: Touch = {
    source: source || 'direct', medium: get('utm_medium') || (get('ttclid') ? 'cpc' : outside ? 'referral' : 'none'),
    campaign: get('utm_campaign', 'campaign'), campaignId: get('campaign_id', 'utm_id'),
    adSet: get('adset', 'adset_name'), adSetId: get('adset_id'), ad: get('ad', 'ad_name', 'utm_content'), adId: get('ad_id'),
    landingPage: location.href.slice(0, 500), referrer: outside.slice(0, 500), fbclid, ...google,
    fbc: cookie('_fbc'), fbp: cookie('_fbp'), capturedAt: new Date().toISOString(),
  };
  const touch: Touch = Object.fromEntries(Object.entries(all).filter(([, v]) => v));
  const saved = readJson<Attribution>(ATTRIBUTION);
  if (!saved.firstTouch) saved.firstTouch = touch;
  if (!saved.lastTouch || source) saved.lastTouch = touch;
  save(ATTRIBUTION, saved);
}

/** Google Analytics' own visitor and visit numbers, so an order can be joined to its visit there. */
const gaIds = (): { gaClientId?: string; gaSessionId?: string } => {
  const client = cookie('_ga').split('.');
  const session = cookie('_ga_5VZPVFL0X9');
  return {
    ...(client.length >= 2 ? { gaClientId: client.slice(-2).join('.').slice(0, 120) } : {}),
    ...((id) => (id ? { gaSessionId: id } : {}))(session.match(/(?:^|[.$])s(\d+)(?:[.$]|$)/)?.[1] || (/^\d+$/.test(session.split('.')[2] || '') ? session.split('.')[2] : '')),
  };
};

const currentFbc = (): string => {
  const live = cookie('_fbc');
  if (live) return live;
  const { lastTouch, firstTouch } = readJson<Attribution>(ATTRIBUTION);
  for (const touch of [lastTouch, firstTouch]) {
    if (touch?.fbc) return touch.fbc;
    const at = Date.parse(touch?.capturedAt || '');
    if (touch?.fbclid && at && Date.now() - at < NINETY_DAYS * 1000) return `fb.1.${at}.${touch.fbclid}`;
  }
  return '';
};

export function attribution(): Attribution {
  const saved = readJson<Attribution>(ATTRIBUTION);
  const fbc = currentFbc();
  const fbp = cookie('_fbp');
  const withIds = (touch?: Touch | null): Touch | null =>
    (touch ? { ...touch, ...(fbc ? { fbc } : {}), ...(fbp ? { fbp } : {}) } : null);
  return { anonymousId: visitorId(), ...gaIds(), firstTouch: withIds(saved.firstTouch), lastTouch: withIds(saved.lastTouch || saved.firstTouch) };
}

export const metaIds = () => ({ fbc: currentFbc(), fbp: cookie('_fbp') });

const sha256 = async (text: string): Promise<string> => {
  if (!crypto?.subtle) return '';
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text.trim().toLowerCase()));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
};

type Hashes = Partial<Record<'ph' | 'em' | 'fn' | 'ln' | 'ct', string>>;

/** Keeps only hashes of what was typed at checkout, so later events can be matched to this person. */
export async function rememberCustomer(d: { name?: string; phone?: string; email?: string; city?: string }): Promise<void> {
  const [first, ...rest] = (d.name || '').trim().split(/\s+/).filter(Boolean);
  const plain: Hashes = {
    ph: /^01\d{9}$/.test(d.phone || '') ? `88${d.phone}` : '',
    em: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((d.email || '').trim()) ? d.email : '',
    fn: first, ln: rest.join(''), ct: (d.city || '').toLowerCase().replace(/[^a-z]/g, ''),
  };
  const saved: Hashes & { savedAt?: string } = readJson<Hashes>(CUSTOMER);
  for (const [key, value] of Object.entries(plain) as [keyof Hashes, string | undefined][]) {
    if (value) saved[key] = (await sha256(value)) || saved[key];
  }
  save(CUSTOMER, { ...saved, savedAt: new Date().toISOString() });
}

export const customerHashes = (): Hashes => readJson<Hashes>(CUSTOMER);
