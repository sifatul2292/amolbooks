// What the page tells Google Tag Manager. The container's tags listen for the `*_stape`
// names, so every shop event is pushed under its plain name and then under that one.
import api from '@/lib/api';
import { firstOf, sellingPrice } from '@/lib/product';
import { customerHashes, metaIds, note, noteSearched, ordering, visitorId } from '@/lib/visitor';
import type { CartLine } from '@/store/useCartStore';
import type { Product } from '@/types';

type Queue = ((...args: unknown[]) => void) & { q?: unknown[] };
declare global { interface Window { dataLayer: object[]; clarity?: Queue; fbq?: (...args: unknown[]) => void } }

const META_PIXEL = '1294682478263474';
/** "bd", hashed the way Meta asks for it. */
const BD = '5e657ff6158d3e2a6d23e2a523917a2305acee9423365e268695c4b7b8919f4c';

/** Same id as the tag loader in app/layout.tsx. */
export const GTM_ID = 'GTM-NNZV54QJ';

interface Item { item_id: string; item_name: string; item_category?: string; price: number; quantity: number }
interface Shop { value: number; items: Item[]; [key: string]: unknown }

export const itemOf = (product: Product, quantity = 1): Item => ({
  item_id: product._id, item_name: product.name, item_category: firstOf(product.category)?.name || '',
  price: sellingPrice(product), quantity,
});
const total = (items: Item[]) => items.reduce((sum, i) => sum + i.price * i.quantity, 0);
const linesOf = (lines: CartLine[]): Item[] => lines.map((l) => itemOf(l.product, l.quantity));

const push = (message: object) => { (window.dataLayer ||= []).push(message); };

// The container's tags take event_id and ecommerce from the last entries of the dataLayer. Events
// pushed before it has loaded would all go out with the last one's id, so they wait here for it.
const ready = () => Boolean((window as { google_tag_manager?: Record<string, unknown> }).google_tag_manager?.[GTM_ID]);
const held: object[][] = [];
const release = (since: number) => {
  if (ready() || Date.now() - since > 10000) held.shift()?.forEach(push);
  if (held.length) window.setTimeout(() => release(since), 50);
};
const send = (...messages: object[]) => {
  if (typeof window === 'undefined') return;
  if (ready() && !held.length) { messages.forEach(push); return; }
  held.push(messages);
  if (held.length === 1) release(Date.now());
};

const newId = (event: string) => `amol_${event}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const shopEvent = (name: string, shop: Shop, { plain = true, customer = false } = {}) => {
  const ecommerce = { currency: 'BDT', ...shop };
  const event = `${name}_stape`;
  const user = customer ? customerData() : null;
  send(
    { ecommerce: null },
    ...(plain ? [{ event: name, ecommerce }, { ecommerce: null }] : []),
    { event, ecommerce, event_id: newId(event), __stape: true, ...(user ? { user_data: user } : {}) },
    // GA4 would otherwise send the hashes on as raw customer data with the next event.
    ...(user ? [{ user_data: Object.fromEntries(Object.keys(user).map((k) => [k, undefined])) }] : []),
  );
};

function customerData(): Record<string, string> | null {
  const h = customerHashes();
  const data = Object.fromEntries(Object.entries({
    phone_number: h.ph, email_address: h.em, first_name: h.fn, last_name: h.ln, city: h.ct,
  }).filter(([, v]) => v)) as Record<string, string>;
  return Object.keys(data).length ? { ...data, country: BD, customer_id: visitorId() } : null;
}

// The shop's own server keeps a copy of these three events for its reports.
const tellServer = (path: string, name: string, custom_data: object) => {
  const user_data = Object.fromEntries(Object.entries({ external_id: visitorId(), ...metaIds(), ...customerHashes(), savedAt: undefined, country: BD }).filter(([, v]) => v));
  api.post(`/gtag/${path}`, {
    event_name: name, event_time: Math.floor(Date.now() / 1000), event_id: newId(name), action_source: 'website',
    event_source_url: location.href, custom_data, user_data,
  }).catch(() => {});
};
const contentsOf = (items: Item[]) => items.map((i) => ({ id: i.item_id, quantity: i.quantity, item_price: i.price }));

let pages = 0;
export const trackPage = () => {
  if (typeof window === 'undefined') return;
  push({ event: 'page_view', page_location: location.href, page_title: document.title, page_referrer: document.referrer });
  // The first page of a visit is counted by PostHog in the browser; later ones are counted here.
  if (pages++) tellServer('track-theme-page-view', 'PageView', { page_url: location.href, page_title: document.title, referrer: document.referrer || 'N/A' });
};
export const trackView = (product: Product) => {
  const items = [itemOf(product)];
  shopEvent('view_item', { value: total(items), items });
  tellServer('track-theme-view-content', 'ViewContent', {
    contents: contentsOf(items), content_type: 'product', content_name: product.name, content_category: items[0].item_category,
    value: total(items), currency: 'BDT', num_items: 1,
  });
};
/** The container turns this into GA4's view_item_list and reads collection_id. */
export const trackCollection = (id: string, name: string, products: Product[]) => {
  const items = products.map((p, index) => ({ ...itemOf(p), index, item_list_id: id, item_list_name: name }));
  if (items.length) shopEvent('view_collection', { value: total(items), items, collection_id: id, item_list_id: id, item_list_name: name }, { plain: false });
};
export const trackSelect = (list: string, product: Product) => {
  const items = [{ ...itemOf(product), item_list_id: list, item_list_name: list }];
  send({ ecommerce: null }, { event: 'select_item', ecommerce: { currency: 'BDT', value: total(items), item_list_id: list, item_list_name: list, items } });
};
/** Small choices on the page: the book finder, the goal links, a finished box in an order form. */
export const trackChoice = (event: string, details: object = {}) => send({ event, ...details });
export const trackAdd = (...lines: { product: Product; quantity: number }[]) => {
  const items = lines.map((l) => itemOf(l.product, l.quantity));
  if (items.length) shopEvent('add_to_cart', { value: total(items), items });
};
export const trackRemove = (product: Product, quantity: number) => {
  const items = [itemOf(product, quantity)];
  shopEvent('remove_from_cart', { value: total(items), items }, { plain: false });
};
export const trackCart = (lines: CartLine[]) => {
  const items = linesOf(lines);
  shopEvent('view_cart', { value: total(items), items });
};
export const trackCheckout = (lines: CartLine[]) => {
  ordering.path = location.pathname;
  const items = linesOf(lines);
  shopEvent('begin_checkout', { value: total(items), items }, { plain: false, customer: true });
  // Clarity may load later; it replays what waits in this queue.
  window.clarity ||= Object.assign((...args: unknown[]) => { (window.clarity!.q ||= []).push(args); }, { q: [] as unknown[] });
  window.clarity('event', 'begin_checkout');
  tellServer('track-theme-initial-checkout', 'InitiateCheckout', { content_ids: items.map((i) => i.item_id), value: total(items), num_items: items.length, currency: 'BDT' });
};
/** Name, number and address are complete, so the delivery is known. */
export const trackShipping = (lines: CartLine[], area: 'inside' | 'outside', free: boolean) => {
  note('d');
  const items = linesOf(lines);
  shopEvent('add_shipping_info', { value: total(items), items, shipping_tier: free ? 'Free delivery' : area === 'inside' ? 'Inside Dhaka' : 'Outside Dhaka' }, { plain: false });
};
export const trackPayment = (lines: CartLine[], online: boolean) => {
  const items = linesOf(lines);
  shopEvent('add_payment_info', { value: total(items), items, payment_type: online ? 'Online Payment' : 'Cash on Delivery' }, { plain: false, customer: true });
};

/** The words are already in the address, so only once per search. */
export const trackSearch = (term: string, found: boolean) => {
  try {
    if (sessionStorage.getItem('ab_search_tracked') === location.href) return;
    sessionStorage.setItem('ab_search_tracked', location.href);
  } catch { /* storage blocked */ }
  noteSearched(term, found);
  send({ ecommerce: null }, { event: 'search_submitted_stape', ecommerce: { search_term: term }, event_id: newId('search_submitted_stape'), __stape: true });
};

// ── Purchase: prepared when the order is placed, sent from the thank-you page. ──
const PENDING = '_pendingPurchase';
interface Placed { orderId: string; grandTotal: number; shipping: number; items: Item[]; name: string; phone: string; email?: string; city?: string; online: boolean }

export const preparePurchase = (order: Placed) => {
  const [first = '', ...rest] = order.name.trim().toLowerCase().split(/\s+/);
  const { fbc, fbp } = metaIds();
  const payload = {
    online: order.online, event: 'purchase_stape', event_id: `order_${order.orderId}`, __stape: true,
    ecommerce: { currency: 'BDT', value: order.grandTotal, shipping: order.shipping, transaction_id: order.orderId, items: order.items },
    user_data: {
      country: 'bd', phone_number: order.phone ? `88${order.phone}` : undefined, first_name: first, last_name: rest.join(' ') || undefined,
      email_address: order.email?.trim().toLowerCase() || undefined, city: order.city || undefined,
      fbc: fbc || undefined, fbp: fbp || undefined, external_id: visitorId(), customer_id: visitorId(),
    },
  };
  try { sessionStorage.setItem(PENDING, JSON.stringify(payload)); } catch { /* storage blocked */ }
};
export const forgetPurchase = () => { try { sessionStorage.removeItem(PENDING); } catch { /* storage blocked */ } };

interface Purchase { online?: boolean; event_id: string; ecommerce: { value: number; transaction_id: string; items: Item[] } }

// Meta hears of the sale from the browser as well as from the server. Both carry the same event id,
// so it counts once. The pixel comes with the tag container, which may still be loading.
const metaPurchase = ({ event_id, ecommerce }: Purchase, tries = 0) => {
  const key = `amol_meta_purchase_${event_id}`;
  try { if (sessionStorage.getItem(key)) return; } catch { /* storage blocked */ }
  if (typeof window.fbq !== 'function') {
    if (tries < 40) window.setTimeout(() => metaPurchase({ event_id, ecommerce }, tries + 1), 500);
    return;
  }
  window.fbq('trackSingle', META_PIXEL, 'Purchase', {
    currency: 'BDT', value: ecommerce.value, content_type: 'product', content_ids: ecommerce.items.map((i) => i.item_id),
    contents: contentsOf(ecommerce.items), order_id: ecommerce.transaction_id,
  }, { eventID: event_id });
  try { sessionStorage.setItem(key, '1'); } catch { /* storage blocked */ }
};

/** A cash order is a sale as soon as it is placed; one paid online only once the server says `paid`. */
export const sendPurchase = (paid: boolean) => {
  let saved: Purchase | null = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(PENDING) || 'null');
    if (!saved || (saved.online !== false && !paid)) return;
    sessionStorage.removeItem(PENDING);
  } catch { /* storage blocked */ }
  if (!saved) return;
  const { online: _online, ...payload } = saved;
  send({ ecommerce: null }, payload);
  metaPurchase(payload);
  // Tells the shop's server the browser reported this order, so it does not send it a second time.
  api.post('/order/purchase-fired', { orderId: payload.ecommerce.transaction_id, eventId: payload.event_id }).catch(() => {});
};
