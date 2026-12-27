// The free notebook. The server decides and adds it to the order; this only tells the shopper.
import { cartTotal, type CartLine } from '@/store/useCartStore';
import type { GiftOffer, Product } from '@/types';

/** These books never bring the per-book gift. */
const EXCLUDED = ['699306ee0d6f5e6e26335390', '699309020d6f5e6e263353ea', '69d4b8c8f87b62b239b68b19'];

/** Copies of this book that bring the gift by themselves, or 0 when it has no such offer. */
export function giftCopies(offer: GiftOffer | null, product: Pick<Product, '_id' | 'slug'>): number {
  if (!offer?.giftEnabled || !offer.giftProduct?._id || product._id === offer.giftProduct._id || EXCLUDED.includes(product._id)) return 0;
  const own = offer.giftBookOffers?.find((o) => o.enabled && o.bookSlug === product.slug);
  if (own) return Math.max(1, own.quantity || 1);
  if (offer.giftBuyXProductSlug && offer.giftBuyXProductSlug === product.slug) return Math.max(1, offer.giftBuyXQty || 2);
  return 0;
}

export function giftState(offer: GiftOffer | null, items: CartLine[]): { earned: boolean; left: number } | null {
  const gift = offer?.giftProduct?._id;
  if (!gift || !offer?.giftEnabled) return null;
  const paid = items.filter((l) => l._id !== gift);
  const byBook = paid.some((l) => { const n = giftCopies(offer, l.product); return n > 0 && l.quantity >= n; });
  const min = offer!.giftMinAmount || 0;
  const total = cartTotal(paid);
  if (byBook || (min > 0 && total >= min)) return { earned: true, left: 0 };
  return min > 0 ? { earned: false, left: min - total } : null;
}
