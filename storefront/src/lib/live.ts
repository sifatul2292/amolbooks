// Tells the shop's own server that somebody is here and on which page, for Live Visitors in the
// admin panel (api/src/pages/live-visitors). Random ids only: no name, phone number or address.
// Nothing in the shop waits for this, and every failure is silent.
import api from '@/lib/api';
import { attribution, note, notes, ordering, visitorId } from '@/lib/visitor';
import { cartTotal, useCartStore } from '@/store/useCartStore';

const KEY = 'amol_visit_v1';
const EVERY = 30_000;
/** Back within half an hour is still the same visit, in any tab. */
const PAUSE = 30 * 60_000;

interface Visit { id: string; at: number; s: Record<string, string | number> }

const randomId = () => (typeof crypto?.randomUUID === 'function'
  ? crypto.randomUUID()
  : `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 12)}`);

/** The ad or site behind this page load. An older ad click does not count for a visit that came by itself. */
const source = (): Visit['s'] => {
  const touch = attribution().lastTouch;
  if (!touch || Date.parse(touch.capturedAt || '') < performance.timeOrigin - 1000) return { source: 'direct' };
  const { source: from = 'direct', medium = '', campaign, campaignId, ad, gclid, wbraid, gbraid } = touch;
  return { source: from.slice(0, 80), medium: medium.slice(0, 60), campaign: (campaign || campaignId || '').slice(0, 120), ...(ad ? { ad: ad.slice(0, 120) } : {}), ...(gclid || wbraid || gbraid ? { click: 1 } : {}) };
};

let visit: Visit | null = null;
const current = (): Visit => {
  try { visit = (JSON.parse(localStorage.getItem(KEY) || 'null') as Visit | null) || visit; } catch { /* storage blocked: this page remembers it */ }
  if (!visit?.id || Date.now() - visit.at > PAUSE) visit = { id: randomId(), at: 0, s: source() };
  visit.at = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(visit)); } catch { /* storage blocked */ }
  return visit;
};

/** When the page on screen was opened. */
const page = { path: '', at: 0 };
/** What happened since the last message: at most ten things, each with how long ago it was. */
const message = (told: typeof notes.list, bye?: boolean) => {
  const { id, s } = current();
  const { items } = useCartStore.getState();
  if (page.path !== location.pathname) {
    // This runs some seconds after the first page of a load, and 0.8 seconds after a later one.
    page.at = Date.now() - (page.path ? 800 : Math.round(performance.now()));
    page.path = location.pathname;
  }
  const c = items.slice(0, 10).map((l) => [l._id, l.quantity]);
  const said = { v: id, p: visitorId() || id, u: location.pathname, k: new URLSearchParams(location.search).get('collection') || undefined, t: Date.now() - page.at, c, e: told.length ? told.map(([kind, value, at]) => [kind, value, Date.now() - at]) : undefined };
  return JSON.stringify(bye ? { ...said, g: 1 } : {
    ...said, s, j: 1, a: Math.round(cartTotal(items)), o: ordering.path === location.pathname ? 1 : undefined,
  });
};

const ADDRESS = `${api.defaults.baseURL}/live-visitors/here`;
let started = false;
let stopped = false;
let sentAt = 0;
let next = 0;

/** Says it now, and again 30 seconds after the last time for as long as the page is on screen. */
export function here(): void {
  if (stopped) return;
  if (!started) { started = true; listen(); }
  window.clearTimeout(next);
  if (document.visibilityState !== 'visible') return;
  sentAt = Date.now();
  next = window.setTimeout(here, EVERY);
  // Plain text: the browser then needs no extra request to ask for permission first.
  const told = notes.list.splice(0, 10);
  fetch(ADDRESS, { method: 'POST', body: message(told), headers: { 'Content-Type': 'text/plain' }, credentials: 'omit', keepalive: true })
    .then(async (res) => {
      if (res.status >= 500) throw new Error();
      // Switched off in the panel, or an older API that does not know this address.
      if (res.status === 404 || (res.ok && (await res.json()).on === 0)) stopped = true;
    })
    .catch(() => { notes.list.unshift(...told); }); // told with the next message
}

function listen(): void {
  document.addEventListener('visibilitychange', () => { if (Date.now() - sentAt > 10_000) here(); });
  window.addEventListener('pagehide', () => { try { if (!stopped) navigator.sendBeacon?.(ADDRESS, message(notes.list.splice(0, 10), true)); } catch { /* the next message is simply missing */ } });
  let wait = 0;
  const soon = () => { window.clearTimeout(wait); wait = window.setTimeout(here, 1000); };
  useCartStore.subscribe(soon);
  notes.tell = soon;
  // Orders also come by WhatsApp and phone; and did somebody begin to fill in the order form?
  document.addEventListener('click', (e) => {
    const href = (e.target as Element | null)?.closest?.('a[href]')?.getAttribute('href') || '';
    const kind = /^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(href) ? 'w' : href.startsWith('tel:') ? 't' : null;
    if (!kind) return;
    note(kind);
    here(); // at once: another app is about to cover the shop
  }, { capture: true, passive: true });
  let typed = '';
  document.addEventListener('input', (e) => {
    if (typed === location.pathname || !/^(co|lo)-/.test((e.target as Element | null)?.id || '')) return;
    typed = location.pathname;
    note('i');
  }, { capture: true, passive: true });
}
