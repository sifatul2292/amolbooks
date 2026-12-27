export const DUA_UPSELL_SLUG = 'the-power-of-dua';
export const DUA_LEGACY_UPSELL_SLUG = 'rukaiyah';

// Older payment records can still be identified by this original set of books.
export const DUA_COLLECTION_SLUGS = ['duwa bishhokosh', DUA_LEGACY_UPSELL_SLUG, 'hisnulmuslim'];
export const DUA_SHELF_SLUGS = ['amolbissokosh', 'quran-bojhar-moja', 'moner moto salat'];
export const DUA_COLLECTION_CHECKOUT_SLUGS = [...DUA_COLLECTION_SLUGS, DUA_UPSELL_SLUG, ...DUA_SHELF_SLUGS];
