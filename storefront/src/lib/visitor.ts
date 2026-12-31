// This browser's anonymous id, the ad or site that brought it, and (hashed) the details
// typed at checkout. Same storage keys and formats as the shop has always used, so the
// link between an ad click, its visits and the order survives.
const ID = 'amol_analytics_anonymous_id';
const ATTRIBUTION = 'amol_attribution_v1';
const CUSTOMER = 'ab_meta_customer';
const NINETY_DAYS = 90 * 24 * 60 * 60;
const THIRTY_DAYS = 30 * 24 * 60 * 60;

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
  // TikTok's click id (its pixel makes the `ttclid` cookie). Kept whole: half an id is worth nothing. The saved
  // address goes without it, because that is cut short and the server's tag would believe the address first.
  const ttclid = (params.get('ttclid') || '').slice(0, 1000);
  const landing = location.href.replace(/([?&])ttclid=[^&#]*&?/, '$1').replace(/[?&](?=#|$)/, '');
  let outside = '';
  try { if (document.referrer && new URL(document.referrer).hostname !== location.hostname) outside = document.referrer; } catch { /* not an address */ }
  const google = { gclid: get('gclid'), wbraid: get('wbraid'), gbraid: get('gbraid') };
  const source = get('utm_source') || (fbclid && 'facebook') || (Object.values(google).some(Boolean) && 'google') || (ttclid && 'tiktok')
    || (outside && new URL(outside).hostname.replace(/^www\./, '')) || '';
  const all: Touch = {
    source: source || 'direct', medium: get('utm_medium') || (ttclid ? 'cpc' : outside ? 'referral' : 'none'),
    campaign: get('utm_campaign', 'campaign'), campaignId: get('campaign_id', 'utm_id'),
    adSet: get('adset', 'adset_name'), adSetId: get('adset_id'), ad: get('ad', 'ad_name', 'utm_content'), adId: get('ad_id'),
    landingPage: landing.slice(0, 500), referrer: outside.slice(0, 500), fbclid, ttclid, ...google,
    fbc: cookie('_fbc'), fbp: cookie('_fbp'), ttp: cookie('_ttp'), capturedAt: new Date().toISOString(),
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

/** The last TikTok ad click, for as long as TikTok counts it. */
const currentTtclid = (): string => {
  const live = cookie('ttclid');
  if (live) return live;
  const { lastTouch, firstTouch } = readJson<Attribution>(ATTRIBUTION);
  const click = [lastTouch, firstTouch].find((t) => t?.ttclid && Date.now() - Date.parse(t.capturedAt || '') < THIRTY_DAYS * 1000);
  return click?.ttclid || '';
};

export function attribution(): Attribution {
  const saved = readJson<Attribution>(ATTRIBUTION);
  const fbc = currentFbc();
  // Also on a touch from elsewhere: the click still belongs to this buyer.
  const ids = Object.fromEntries(Object.entries({ fbc, fbp: cookie('_fbp'), ttclid: currentTtclid(), ttp: cookie('_ttp') }).filter(([, v]) => v));
  const withIds = (touch?: Touch | null): Touch | null => (touch ? { ...touch, ttclid: '', ...ids } : null);
  return { anonymousId: visitorId(), ...gaIds(), firstTouch: withIds(saved.firstTouch), lastTouch: withIds(saved.lastTouch || saved.firstTouch) };
}

export const metaIds = () => ({ fbc: currentFbc(), fbp: cookie('_fbp') });

const sha256 = async (text: string): Promise<string> => {
  if (!crypto?.subtle) return '';
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text.trim().toLowerCase()));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
};

/** Meta's names, and `tt`: the phone number the way TikTok hashes it, with a leading +. */
type Hashes = Partial<Record<'ph' | 'em' | 'fn' | 'ln' | 'ct' | 'st' | 'tt', string>>;

/** Keeps only hashes of what was typed at checkout, so later events can be matched to this person. */
export async function rememberCustomer(d: { name?: string; phone?: string; email?: string; city?: string; region?: string }): Promise<void> {
  const [first, ...rest] = (d.name || '').trim().split(/\s+/).filter(Boolean);
  const plain: Hashes = {
    ph: /^01\d{9}$/.test(d.phone || '') ? `88${d.phone}` : '',
    em: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((d.email || '').trim()) ? d.email : '',
    fn: first, ln: rest.join(''), ct: (d.city || '').toLowerCase().replace(/[^a-z]/g, ''), st: d.region,
  };
  if (plain.ph) plain.tt = `+${plain.ph}`;
  const before = customerHashes();
  const phone = plain.ph && (await sha256(plain.ph));
  // Another number is another person: nothing of the last one may be mixed in.
  const saved: Hashes & { savedAt?: string } = phone && before.ph && before.ph !== phone ? {} : before;
  for (const [key, value] of Object.entries(plain) as [keyof Hashes, string | undefined][]) {
    if (value) saved[key] = (await sha256(value)) || saved[key];
  }
  save(CUSTOMER, { ...saved, savedAt: new Date().toISOString() });
  (window.dataLayer ||= []).push({ user_data: { ...NO_CUSTOMER, ...tagCustomer() } });
}

export const customerHashes = (): Hashes => readJson<Hashes>(CUSTOMER);

/** "bd", hashed the way Meta asks for it. */
export const BD = '5e657ff6158d3e2a6d23e2a523917a2305acee9423365e268695c4b7b8919f4c';
// TikTok's own tag reads `phone_number` first and `sha256_phone_number` after it, so Meta's hash must not stand
// under `phone_number`: TikTok could never match it. The container's phone variable reads `phone` as well.
const TAG_NAMES = { ph: 'phone', tt: 'sha256_phone_number', em: 'email_address', fn: 'first_name', ln: 'last_name', ct: 'city', st: 'region' } as const;

/** Who this is, for the tag container: always the visitor id, and the hashes of a shopper who has ordered before. */
export function tagCustomer(): Record<string, string> {
  const h = customerHashes();
  const known = (Object.keys(TAG_NAMES) as (keyof typeof TAG_NAMES)[]).filter((k) => h[k]).map((k) => [TAG_NAMES[k], h[k] as string]);
  return { customer_id: visitorId(), ...(known.length ? { ...Object.fromEntries(known), country: BD } : {}) };
}
/** Empties the tags' customer details, also the typed number of a purchase; the visitor id stays. */
export const NO_CUSTOMER = Object.fromEntries([...Object.values(TAG_NAMES), 'phone_number', 'country'].map((name) => [name, undefined]));

/** tagCustomer() again, for the page's head: the container reports the page view before the shop's own code runs.
 * TikTok's tag takes the visitor id from `tt_external_id`; its pixel sends that on as it is, so it is hashed here.
 * The hash is ready just after the container's first event is queued, so the pixel's own tag reads `amolTikTokId`. */
export const KNOWN_VISITOR = `(function(w){try{var s=localStorage,i=s.getItem('${ID}'),c=w.crypto;if(!i){i=c&&c.randomUUID?c.randomUUID():'anon-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12);s.setItem('${ID}',i)}
var u={customer_id:i},n=${JSON.stringify(TAG_NAMES)},h={},k;try{h=JSON.parse(s.getItem('${CUSTOMER}'))||{}}catch(e){}
for(k in n)if(h[k]){u[n[k]]=h[k];u.country='${BD}'}(w.dataLayer=w.dataLayer||[]).push({user_data:u});
c.subtle.digest('SHA-256',new TextEncoder().encode(i)).then(function(b){w.amolTikTokId=Array.from(new Uint8Array(b),function(x){return('0'+x.toString(16)).slice(-2)}).join('');w.dataLayer.push({tt_external_id:w.amolTikTokId})})}catch(e){}})(window);`;
