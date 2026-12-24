// Independent of the Meta feed. RSS uses Google's namespace; g:id maps to TikTok sku_id.
export const ORIGIN = 'https://www.amolbooks.com';
export const REQUIRED = ['id', 'title', 'description', 'availability', 'condition', 'price', 'link', 'image_link', 'brand'];
export type CatalogItem = Record<string, string>;

export function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  const plain = value.replace(/<[^>]*>/g, ' ').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (match, token) => {
    if (token[0] !== '#') return entities[token.toLowerCase()] || match;
    const code = token[1].toLowerCase() === 'x' ? parseInt(token.slice(2), 16) : Number(token.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
  return Array.from(plain.replace(/[\x00-\x1f\x7f-\x9f\uFFFE\uFFFF]/g, ' ')
    .replace(/[\uD800-\uDFFF]/gu, '') // lone surrogates only, with Unicode mode
    .replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|[\uFE0F\u200B\u202A-\u202E\u2066-\u2069\uFEFF]/gu, '')
    .replace(/\s+/g, ' ').trim()).slice(0, max).join('');
}

export function escapeXml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function isbn13(value: unknown): string | undefined {
  if (typeof value !== 'string') return;
  let isbn = value.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(isbn)) {
    const check = Array.from(isbn).reduce((sum, d, i) => sum + (d === 'X' ? 10 : Number(d)) * (10 - i), 0);
    if (check % 11) return;
    isbn = '978' + isbn.slice(0, 9);
    const sum = Array.from(isbn).reduce((n, d, i) => n + Number(d) * (i % 2 ? 3 : 1), 0);
    isbn += String((10 - sum % 10) % 10);
  }
  if (!/^97[89]\d{10}$/.test(isbn)) return;
  return Array.from(isbn).reduce((n, d, i) => n + Number(d) * (i % 2 ? 3 : 1), 0) % 10 === 0 ? isbn : undefined;
}

export function productFields(p: any, warn: (code: string) => void): CatalogItem {
  const id = String(p._id ?? '');
  if (!/^[a-f0-9]{24}$/.test(id)) throw new Error('invalid-id');
  if (p.status !== 'publish') throw new Error('unpublished');
  if (p.hasVariations) throw new Error('variant-pricing-not-verified');
  if (typeof p.slug !== 'string' || !p.slug.trim() || p.slug !== p.slug.trim() || /[/?#\\\x00-\x1f]/.test(p.slug) || ['.', '..'].includes(p.slug)) throw new Error('invalid-slug');
  const title = cleanText(p.name, 150) || cleanText(p.nameEn, 150);
  const description = cleanText(p.shortDescription, 5000) || cleanText(p.description, 5000) || cleanText(p.seoDescription, 5000);
  const brand = cleanText(p.publisher?.name, 100) || cleanText(p.brand?.name, 100);
  if (!title || !description || !brand) throw new Error('missing-title-description-or-brand');
  const regular = p.salePrice;
  if (typeof regular !== 'number' || !Number.isFinite(regular) || regular <= 0 || regular > 100000000) throw new Error('invalid-price');
  const stored = p.afterDiscountPrice;
  const discount = p.discountAmount ?? 0;
  const type = p.discountType ?? 0;
  if (!Number.isFinite(discount) || discount < 0 || (discount > 0 && ![1, 2].includes(type))) throw new Error('invalid-discount');
  const computed = discount > 0 ? Math.floor(type === 1 ? regular - regular * discount / 100 : regular - discount) : regular;
  // Match the storefront and product JSON-LD: stored positive effective price takes precedence.
  if (stored != null && (!Number.isFinite(stored) || stored < 0 || stored > regular)) throw new Error('invalid-stored-sale-price');
  const effective = stored > 0 ? stored : computed;
  if (stored > 0 && Math.abs(computed - stored) > 0.01) warn('stored-discount-differs-from-rule');
  if (effective <= 0 || effective > regular || Number(effective.toFixed(2)) <= 0 || Math.abs(Number(regular.toFixed(2)) - regular) > 1e-8 || Math.abs(Number(effective.toFixed(2)) - effective) > 1e-8) throw new Error('invalid-effective-price');
  if (!Number.isFinite(p.quantity) || p.quantity < 0) throw new Error('invalid-storefront-quantity');
  // Quantity is the public storefront/JSON-LD inventory source. Manual stock is independent.
  if (p.stock != null && (Number(p.stock) > 0) !== (p.quantity > 0)) warn('manual-stock-differs-from-storefront');
  if (p.isPreOrder) warn('preorder-flag-review-storefront');
  const item: CatalogItem = {
    id, title, description, brand, condition: 'new',
    availability: p.quantity > 0 ? 'in stock' : 'out of stock',
    price: regular.toFixed(2) + ' BDT',
    link: ORIGIN + '/product-details/' + encodeURIComponent(p.slug),
    google_product_category: 'Media > Books',
  };
  if (effective < regular) item.sale_price = effective.toFixed(2) + ' BDT';
  const category = cleanText(p.category?.[0]?.name || p.category?.[0]?.nameEn, 200);
  if (category) item.product_type = category;
  const gtin = isbn13(p.isbn);
  if (gtin) item.gtin = gtin;
  else if (p.isbn) warn('invalid-isbn');
  // The database SKU is not the event ID; retain it as an optional catalog label.
  const sku = cleanText(p.sku, 100);
  if (sku) item.custom_label_0 = sku;
  return item;
}

export function renderFeed(items: CatalogItem[]) {
  const seen = new Set<string>();
  for (const item of items) {
    if (REQUIRED.some(key => !item[key]) || seen.has(item.id)) throw new Error('invalid-feed-item');
    seen.add(item.id);
  }
  const rows = items.map(item => '    <item>\n' + Object.entries(item)
    .map(([key, value]) => '      <g:' + key + '>' + escapeXml(value) + '</g:' + key + '>').join('\n') + '\n    </item>');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n  <channel>\n    <title>Amol Books TikTok Catalog</title>\n    <link>' + ORIGIN + '</link>\n    <description>Amol Books product catalog</description>\n' + rows.join('\n') + '\n  </channel>\n</rss>\n';
}
