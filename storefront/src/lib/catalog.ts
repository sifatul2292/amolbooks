// Plain constants shared by server pages and client components.


/** Fields a book card needs. */
export const CARD_FIELDS = {
  name: 1, nameEn: 1, slug: 1, images: 1, salePrice: 1, discountAmount: 1, discountType: 1, afterDiscountPrice: 1,
  author: 1, publisher: 1, category: 1, quantity: 1, trackQuantity: 1, weight: 1, totalPages: 1, currentVersion: 1,
  ratingCount: 1, ratingTotal: 1, totalSold: 1, pdfFile: 1, createdAt: 1,
} as const;

/** Picture of a sample PDF's first page (app/first-page). */
export const firstPageUrl = (pdf?: string | null) => {
  const file = pdf?.split('/').pop();
  return file && /\.pdf$/i.test(file) ? `/first-page/${encodeURIComponent(file)}` : undefined;
};

/** Window event: the phone tab bar asks the header to open its menu. */
export const OPEN_MENU = 'bk:menu';

/** Window event: a book just went into the cart (detail: Added, see lib/cart.ts). */
export const CART_ADDED = 'bk:added';

/** Window event: show the "added to cart" popup (same detail). Sent once it is clear no set offer opens instead. */
export const SHOW_ADDED = 'bk:show-added';
