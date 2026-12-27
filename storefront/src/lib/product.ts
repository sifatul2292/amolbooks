// Display helpers shared by every shopper page. Plain functions, safe on the server.
import type { Product, SpecialPackage } from '@/types';

type Named = { _id?: string; name?: string; slug?: string; image?: string | null };

export const firstOf = (value: unknown): Named | null => {
  const v = Array.isArray(value) ? value[0] : value;
  if (!v) return null;
  return typeof v === 'object' ? (v as Named) : { name: String(v) };
};
export const allOf = (value: unknown): Named[] =>
  (Array.isArray(value) ? value : [value]).filter((v): v is Named => Boolean(v) && typeof v === 'object');

type Priced = Pick<Product, 'salePrice' | 'price' | 'discountAmount' | 'discountType'>;

export const listPrice = (p: Priced): number => p.salePrice || p.price || 0;

/** What the shopper pays for one copy, rounded the way the API bills it. discountType: 1 = percent, 2 = taka. */
export const sellingPrice = (p: Priced): number => {
  const list = listPrice(p);
  const off = p.discountAmount || 0;
  if (p.discountType === 1) return Math.max(0, Math.floor(list - (off / 100) * list));
  if (p.discountType === 2) return Math.max(0, Math.floor(list - off));
  return Math.floor(list);
};

export const discountPercent = (p: Priced): number => {
  const list = listPrice(p);
  return list > 0 ? Math.round(((list - sellingPrice(p)) / list) * 100) : 0;
};

export const taka = (n: number): string => `৳${Math.round(n).toLocaleString('en-IN')}`;
export const bnNum = (n: number | string): string => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);

export const productHref = (p: Pick<Product, '_id' | 'slug' | 'isPackage'>): string =>
  p.isPackage ? packageHref(p._id) : `/product-details/${encodeURIComponent(p.slug || p._id)}`;
export const packageHref = (id: string): string => `/special-package-details/${id}`;

export const coverImage = (p: Pick<Product, 'images'>): string | undefined => (p.images || []).filter(Boolean)[0];

/** Same rule the shop has always used: counted only when tracking is on. */
export const isInStock = (p: Pick<Product, 'trackQuantity' | 'quantity'>): boolean =>
  p.trackQuantity !== true || (p.quantity ?? 0) > 0;

/** Copies left, or null when the shop does not count them. */
export const copiesLeft = (p: Pick<Product, 'trackQuantity' | 'quantity'>): number | null =>
  p.trackQuantity && typeof p.quantity === 'number' ? p.quantity : null;

/** Average of the approved reviews, 0 when there are none. */
export const ratingOf = (p: Pick<Product, 'ratingCount' | 'ratingTotal'>): number =>
  p.ratingTotal ? Math.min(5, Math.round(((p.ratingCount || 0) / p.ratingTotal) * 10) / 10) : 0;

/** Several books sold as one, told by the name: their picture shows all of them, so it is not one book's cover. */
const SEVERAL = /একত্রে|প্যাকেজ|কালেকশন|কম্বো|বান্ডেল|\s\+\s|[২-৯2-9]\s*টি\s+বই|[১1]\s*[-–]\s*[২-৯2-9]|সিরিজ\s*$/;
export const isSeveral = (name: string): boolean => SEVERAL.test(name);

/** A package in the cart and on cards behaves like one book. */
export const packageAsProduct = (pack: SpecialPackage): Product => ({
  _id: pack._id, name: pack.name, slug: pack.slug || pack._id, isPackage: true,
  images: [pack.image, ...(pack.images || [])].filter((v): v is string => Boolean(v)),
  salePrice: packageBooksTotal(pack), discountAmount: pack.discountAmount || 0, discountType: pack.discountType, price: 0,
});

/** The books' own prices added up; the package discount comes off this. */
export const packageBooksTotal = (pack: SpecialPackage): number => {
  const lines = (pack.products || []).filter((l) => l.product && typeof l.product === 'object');
  if (!lines.length) return pack.salePrice || 0;
  return lines.reduce((sum, l) => sum + sellingPrice(l.product) * (l.quantity ?? 1), 0);
};
