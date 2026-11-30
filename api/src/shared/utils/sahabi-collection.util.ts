// Existing catalogue slugs: do not create duplicate products for this landing page.
export const SAHABI_COLLECTION_SLUGS = [
  'majlum-sahabi-ihdah',
  'Majlum Nari Sahabi',
  'sahabider-islam-grohon-ihdah',
  'nari-sahabider-islam-grohon-29',
  'sahabider-shahadat-boron-ihdah',
];
export const SAHABI_BUNDLE_PRICE = 1250;

export function hasFreeDeliverySahabiSet(items: any[]): boolean {
  const slugs = (Array.isArray(items) ? items : [])
    .filter((item) => item && item.cartType !== 1 &&
      Number.isInteger(Number(item.selectedQty)) && Number(item.selectedQty) > 0)
    .map((item) => item.product?.slug);
  return SAHABI_COLLECTION_SLUGS.every((slug) => slugs.includes(slug));
}

// Only the full, one-copy landing-page order gets the bundle price. Allocate the
// saving to its real book lines so invoices, refunds and profit totals agree.
export function applySahabiBundlePrice(order: any): void {
  const items = order.orderedItems;
  if (items.length !== SAHABI_COLLECTION_SLUGS.length ||
    !SAHABI_COLLECTION_SLUGS.every((slug) => items.some((item) => item.slug === slug && item.quantity === 1))) return;
  const prices = items.map((item) => Number(item.salePrice));
  const original = prices.reduce((sum, value) => sum + value, 0);
  const target = Math.min(SAHABI_BUNDLE_PRICE, original);
  let cumulative = 0, allocated = 0;
  items.forEach((item, index) => {
    cumulative += prices[index];
    const next = original > 0 ? Math.round(target * cumulative / original) : 0;
    // Whole-taka line prices keep the storefront confirmation sum exact.
    item.salePrice = item.unitPrice = next - allocated;
    item.discountType = 2;
    item.discountAmount = Math.round((item.regularPrice - item.salePrice) * 100) / 100;
    allocated = next;
  });
  order.deliveryCharge = 0;
  order.weightBasedDeliveryCharge = 0;
  order.grandTotal = target;
  order.discount = (order.subTotal - order.grandTotal).toFixed(2);
  order.totalSave = Number(order.discount);
  order.couponDiscount = 0;
  order.discountTypes = [{ productDiscount: order.discount }];
}
