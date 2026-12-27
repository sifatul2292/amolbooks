// Small, rarely-changing shop data for client components. Each request is made
// once per browser session, however many components ask for it.
import api from '@/lib/api';
import { CARD_FIELDS } from '@/lib/catalog';
import type { GiftOffer, Product, ShippingCharge, ShopInfo, SpecialPackage } from '@/types';

const once = <T,>(load: () => Promise<T | null>) => {
  let pending: Promise<T | null> | null = null;
  return () => (pending ??= load().catch(() => null).then((v) => { if (v === null) pending = null; return v; }));
};

export const getShopInfo = once<ShopInfo>(async () => (await api.get('/shop-information/get')).data?.data ?? null);
export const getShipping = once<ShippingCharge>(async () => (await api.get('/shipping-charge/get')).data?.data ?? null);
export const getGiftOffer = once<GiftOffer>(async () => {
  const offer: GiftOffer | null = (await api.get('/order-offer/get')).data?.data ?? null;
  if (!offer?.giftEnabled || !offer.giftProduct?._id) return offer;
  // The picture saved with the offer can be gone; the notebook's own product has the current one.
  const [notebook] = await booksByIds([offer.giftProduct._id]).catch(() => []);
  return notebook?.images?.[0] ? { ...offer, giftProduct: { ...offer.giftProduct, image: notebook.images[0] } } : offer;
});

/** One page of published books, picked by the database rather than in the browser. */
export async function findBooks(
  filter: Record<string, unknown>,
  { limit = 12, sort = { createdAt: -1 }, q = '' }: { limit?: number; sort?: Record<string, 1 | -1>; q?: string } = {},
): Promise<Product[]> {
  const res = await api.post(`/product/get-all${q ? `?q=${encodeURIComponent(q)}` : ''}`, {
    filter: { status: 'publish', ...filter },
    pagination: { pageSize: limit, currentPage: 0 },
    sort,
    select: CARD_FIELDS,
  });
  return Array.isArray(res.data?.data) ? res.data.data : [];
}

/** Books by id, with today's price and stock. Ones no longer on sale are left out. */
export const booksByIds = async (ids: string[]): Promise<Product[]> =>
  (ids.length ? ((await api.post('/product/get-products-by-ids', { ids })).data?.data || []) as Product[] : [])
    .filter((p) => !p.status || p.status === 'publish');

export const findBook = async (slug: string): Promise<Product | null> => (await findBooks({ slug }, { limit: 1 }))[0] ?? null;

export const findPackage = async (id: string): Promise<SpecialPackage | null> =>
  (await api.get(`/special-package/${id}`)).data?.data ?? null;

/** Whether the shop sends order updates on WhatsApp right now. */
export const whatsappUpdatesOn = (): Promise<boolean> =>
  api.get('/whatsapp/public-status').then((res) => res.data?.data?.orderMessages === true).catch(() => false);

/** Tells the shop what was searched for, for the admin's Customer Searches page. The answer is not used. */
export const noteSearch = (q: string): void => {
  api.post(`/product/get-all?q=${encodeURIComponent(q)}`, {
    filter: { status: 'publish' }, pagination: { pageSize: 1, currentPage: 0 }, sort: { priority: -1, totalSold: -1 }, select: { name: 1 },
  }).catch(() => {});
};

