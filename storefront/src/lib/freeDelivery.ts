// Orders whose delivery is free. The API decides the bill with the same rules:
// api/src/shared/utils/package-free-delivery.util.ts. Keep the two in step.
export const FREE_DELIVERY_PACKAGE_ID = '6abe2123b1f44997b7ca5950';

/** Any two of these in the cart: the third is offered, and all three travel free. */
export const FREE_DELIVERY_BOOK_SET_IDS = [
  '6a04d8a16272179445d5efb9', // প্রোডাক্টিভ মুসলিম
  '69d4d786f87b62b239b68d48', // ইসলামি অর্থনীতি ও সফল উদ্যোক্তার মাইন্ডম্যাপ
  '6ac36c234a5f9c4fe4453004', // দ্য বারাকাহ ইফেক্ট
];

export const JAHANGIR_SLUGS = [
  'rahe-belayat', 'hadiser-name-jaliyati', 'quran-sunnahr-aloke-poshak-porda-o-deho-sojja',
  'quran-sunnahr-aloke-islami-aqidah', 'ehyaus-sunan', 'al-fiqhul-akbar',
];
export const JAHANGIR_ADDON_SLUGS = ['jiggasa-o-jobab-1', 'jiggasa-o-jobab-2', 'jiggasa-o-jobab-3', 'jiggasa-o-jobab-4', 'jiggasa-o-jobab-5'];
export const SEERAT_SLUGS = ['shamayele-tirmiji', 'are-rahikul-makhtum', 'riyadus-salihin', 'al-adabul-mufrad'];
export const SAHABI_SLUGS = [
  'majlum-sahabi-ihdah', 'Majlum Nari Sahabi', 'sahabider-islam-grohon-ihdah',
  'nari-sahabider-islam-grohon-29', 'sahabider-shahadat-boron-ihdah',
];
export const SAHABI_SET_PRICE = 1250;
export const PORO_SET_SLUG = 'Poro Collection';
export const PORO_VOLUME_SLUGS = ['poro', 'poro-2-89', 'poro-3-85', 'poro-4-56', 'poro-5-97'];
export const PORO_COMPANION_SLUGS = ['Quran Sonkoloner Itihash', 'Shikorer Shondhane'];
export const DUA_SLUGS = ['duwa bishhokosh', 'rukaiyah', 'hisnulmuslim'];
export const DUA_SHELF_SLUGS = ['amolbissokosh', 'quran-bojhar-moja', 'moner moto salat'];
export const AMOL_SLUG = 'amolbissokosh';
export const AMOL_UPSELL_SLUGS = ['moner moto salat'];

export interface DeliveryLine { product: { _id: string; slug: string; isPackage?: boolean }; quantity: number }

export function hasFreeDelivery(lines: DeliveryLine[]): boolean {
  const real = lines.filter((l) => Number.isInteger(l.quantity) && l.quantity > 0);
  if (real.some((l) => l.product.isPackage && l.product._id.toLowerCase() === FREE_DELIVERY_PACKAGE_ID)) return true;
  const books = real.filter((l) => !l.product.isPackage);
  const ids = new Set(books.map((l) => l.product._id.toLowerCase()));
  const slugs = new Set(books.map((l) => l.product.slug));
  const all = (set: string[]) => set.every((slug) => slugs.has(slug));
  const copies = (slug: string) => books.filter((l) => l.product.slug === slug).reduce((n, l) => n + l.quantity, 0);
  return FREE_DELIVERY_BOOK_SET_IDS.every((id) => ids.has(id))
    || slugs.has(PORO_SET_SLUG) || all(PORO_VOLUME_SLUGS) || all(JAHANGIR_SLUGS) || all(SAHABI_SLUGS) || all(SEERAT_SLUGS)
    || copies(DUA_SLUGS[0]) >= 2 || copies(AMOL_SLUG) >= 2;
}
