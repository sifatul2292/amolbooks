import { AMOL_COLLECTION_SLUGS } from './amol-collection.util';
import { DUA_COLLECTION_SLUGS, DUA_UPSELL_SLUG } from './dua-collection.util';
import { PORO_COLLECTION_SLUGS, PORO_VOLUME_SLUGS } from './poro-collection.util';
import { hasFreeDeliverySahabiSet } from './sahabi-collection.util';

// This bundle grants free delivery to the entire website order, with no expiry.
export const FREE_DELIVERY_PACKAGE_ID = '6abe2123b1f44997b7ca5950';

// All three of these books in one order also make the whole order's delivery free.
// With any two in the cart, gtm-snippets/book-pair-offer.html offers the third.
export const FREE_DELIVERY_BOOK_SET_IDS = [
  '6a04d8a16272179445d5efb9', // প্রোডাক্টিভ মুসলিম
  '69d4d786f87b62b239b68d48', // ইসলামি অর্থনীতি ও সফল উদ্যোক্তার মাইন্ডম্যাপ
  '6ac36c234a5f9c4fe4453004', // দ্য বারাকাহ ইফেক্ট
];

export const JAHANGIR_COLLECTION_SLUGS = [
  'rahe-belayat', 'hadiser-name-jaliyati',
  'quran-sunnahr-aloke-poshak-porda-o-deho-sojja',
  'quran-sunnahr-aloke-islami-aqidah', 'ehyaus-sunan', 'al-fiqhul-akbar',
];

export const JAHANGIR_ADDON_SLUGS = [
  'jiggasa-o-jobab-1', 'jiggasa-o-jobab-2', 'jiggasa-o-jobab-3',
  'jiggasa-o-jobab-4', 'jiggasa-o-jobab-5',
];

export const JAHANGIR_CHECKOUT_SLUGS = [...JAHANGIR_COLLECTION_SLUGS, ...JAHANGIR_ADDON_SLUGS];

export const SEERAT_COLLECTION_SLUGS = [
  'shamayele-tirmiji', 'are-rahikul-makhtum', 'riyadus-salihin', 'al-adabul-mufrad',
];

export function hasFreeDeliverySeeratSet(items: any[]): boolean {
  const slugs = (Array.isArray(items) ? items : [])
    .filter((item) => item && item.cartType !== 1 && hasQuantity(item))
    .map((item) => item.product?.slug);
  return SEERAT_COLLECTION_SLUGS.every((slug) => slugs.includes(slug));
}

export function hasFreeDeliveryJahangirSet(items: any[]): boolean {
  const slugs = (Array.isArray(items) ? items : [])
    .filter((item) => item && item.cartType !== 1 && hasQuantity(item))
    .map((item) => item.product?.slug);
  return JAHANGIR_COLLECTION_SLUGS.every((slug) => slugs.includes(slug));
}

// Whole copies only, so a fractional quantity of a book cannot unlock the offer.
function hasQuantity(item: any): boolean {
  return Number.isInteger(Number(item?.selectedQty)) && Number(item.selectedQty) > 0;
}

export function hasFreeDeliveryPackage(items: any[]): boolean {
  return (Array.isArray(items) ? items : []).some((item) =>
    item?.cartType === 1 &&
    String(item?.product?._id || '').toLowerCase() === FREE_DELIVERY_PACKAGE_ID &&
    hasQuantity(item),
  );
}

export function hasFreeDeliveryBookSet(items: any[]): boolean {
  const ids = (Array.isArray(items) ? items : [])
    .filter((item) => item && item.cartType !== 1 && hasQuantity(item))
    .map((item) => String(item?.product?._id || '').toLowerCase());
  return FREE_DELIVERY_BOOK_SET_IDS.every((id) => ids.includes(id));
}

export function hasFreeDeliveryDuaSet(items: any[]): boolean {
  const books = (Array.isArray(items) ? items : [])
    .filter((item) => item && item.cartType !== 1 && hasQuantity(item));
  const mainBooks = books.filter((item) => item.product?.slug === DUA_COLLECTION_SLUGS[0]);
  const copies = mainBooks
    .reduce((sum, item) => sum + Number(item.selectedQty), 0);
  return copies >= 2 || (
    mainBooks.some((item) => item.collectionSource === 'dua-bishwokosh') &&
    books.some((item) => item.collectionSource === 'dua-bishwokosh' && item.product?.slug === DUA_UPSELL_SLUG)
  );
}

export function hasFreeDeliveryAmolSet(items: any[]): boolean {
  const copies = (Array.isArray(items) ? items : [])
    .filter((item) => item && item.cartType !== 1 && hasQuantity(item) && item.product?.slug === AMOL_COLLECTION_SLUGS[0])
    .reduce((sum, item) => sum + Number(item.selectedQty), 0);
  return copies >= 2;
}

export function hasFreeDeliveryPoroSet(items: any[]): boolean {
  const slugs = (Array.isArray(items) ? items : [])
    .filter((item) => item && item.cartType !== 1 && hasQuantity(item))
    .map((item) => item.product?.slug);
  return slugs.includes(PORO_COLLECTION_SLUGS[0]) ||
    PORO_VOLUME_SLUGS.every((slug) => slugs.includes(slug));
}

export function hasFreeDelivery(items: any[]): boolean {
  return hasFreeDeliveryPoroSet(items) || hasFreeDeliveryPackage(items) || hasFreeDeliveryBookSet(items) || hasFreeDeliveryJahangirSet(items) || hasFreeDeliverySahabiSet(items) || hasFreeDeliverySeeratSet(items) || hasFreeDeliveryDuaSet(items) || hasFreeDeliveryAmolSet(items);
}
