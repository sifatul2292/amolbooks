// Tells the shop's own server that somebody is here and on which page, for Live Visitors in the
// admin panel (api/src/pages/live-visitors). Random ids only: no name, phone number or address.
// Nothing in the shop waits for this, and every failure is silent.
import api from '@/lib/api';
import { attribution, ordering, visitorId } from '@/lib/visitor';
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
  const { source: from = 'direct', medium = '', campaign, campaignId, gclid, wbraid, gbraid } = touch;
  return { source: from.slice(0, 80), medium: medium.slice(0, 60), campaign: (campaign || campaignId || '').slice(0, 120), ...(gclid || wbraid || gbraid ? { click: 1 } : {}) };
};

let visit: Visit | null = null;
const current = (): Visit => {
  try { visit = (JSON.parse(localStorage.getItem(KEY) || 'null') as Visit | null) || visit; } catch { /* storage blocked: this page remembers it */ }
  if (!visit?.id || Date.now() - visit.at > PAUSE) visit = { id: randomId(), at: 0, s: source() };
  visit.at = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(visit)); } catch { /* storage blocked */ }
  return visit;
};

const message = (bye?: boolean) => {
  const { id, s } = current();
  const { items } = useCartStore.getState();
  const page = { v: id, p: visitorId() || id, u: location.pathname, k: new URLSearchParams(location.search).get('collection') || undefined };
  return JSON.stringify(bye ? { ...page, g: 1 } : {
    ...page, s, c: items.slice(0, 10).map((l) => [l._id, l.quantity]), a: Math.round(cartTotal(items)), o: ordering.path === location.pathname ? 1 : undefined,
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
  fetch(ADDRESS, { method: 'POST', body: message(), headers: { 'Content-Type': 'text/plain' }, credentials: 'omit', keepalive: true })
    .then(async (res) => {
      // Switched off in the panel, or an older API that does not know this address.
      if (res.status === 404 || (res.ok && (await res.json()).on === 0)) stopped = true;
    })
    .catch(() => {});
}

function listen(): void {
  document.addEventListener('visibilitychange', () => { if (Date.now() - sentAt > 10_000) here(); });
  window.addEventListener('pagehide', () => { try { if (!stopped) navigator.sendBeacon?.(ADDRESS, message(true)); } catch { /* the next message is simply missing */ } });
  let wait = 0;
  useCartStore.subscribe(() => { window.clearTimeout(wait); wait = window.setTimeout(here, 1000); });
}
