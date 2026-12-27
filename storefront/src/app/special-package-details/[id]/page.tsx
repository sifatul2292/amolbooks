import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import PackageLanding, { type PackBook } from '@/components/landing/PackageLanding';
import PackageCard from '@/components/shop/PackageCard';
import { ShelfHead } from '@/components/shop/Shelf';
import { getBooksBySlugs } from '@/lib/bookIndex';
import { PACKAGE_TONES, getGiftOfferNow, getPackage, getPackages } from '@/lib/packages';
import { bookWords, packWords } from '@/lib/packageWords';
import { bnNum, coverImage, packageAsProduct, packageHref, sellingPrice } from '@/lib/product';
import { SITE_URL, SHOP, absoluteImage, crumbs, graph, jsonLdString, pageMeta, productUrl, safeDecode, summary } from '@/lib/seo';
import type { Product } from '@/types';

type Props = { params: Promise<{ id: string }> };

/** Used when the shop has written nothing about a package. */
const intro = (names: string[]) => `এই প্যাকেজে একসাথে পাচ্ছেন ${names.slice(0, -1).join(', ')} ও ${names.at(-1)}।`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const pack = await getPackage(safeDecode((await params).id));
  if (!pack) return {};
  const books = (pack.products || []).length;
  return pageMeta({
    title: `${pack.name} — ${bnNum(books)}টি বইয়ের বিশেষ প্যাকেজ`, path: packageHref(pack._id),
    description: summary(pack.description) || `${pack.name}: ${intro((pack.products || []).map((l) => l.product.name))} নমুনা পড়ে দেখুন, ক্যাশ অন ডেলিভারিতে অর্ডার করুন।`,
    image: coverImage(packageAsProduct(pack)), imageAlt: pack.name, index: pack.status !== 'draft',
  });
}

export default async function PackagePage({ params }: Props) {
  const [pack, all, offer] = await Promise.all([params.then((p) => getPackage(safeDecode(p.id))), getPackages(), getGiftOfferNow()]);
  if (!pack || pack.status === 'draft') notFound();
  const product = packageAsProduct(pack);
  const lines = (pack.products || []).filter((l) => l.product && typeof l.product === 'object');
  const price = sellingPrice(product);
  // A package's own record leaves out the samples, so each book's comes from the book itself.
  const giftSlug = offer?.giftProduct?.slug;
  const records = await getBooksBySlugs([...lines.map((l) => l.product.slug), ...(giftSlug ? [giftSlug] : [])]);
  const said = packWords(pack.name, pack.description);
  const books: PackBook[] = lines.map(({ product: p, quantity = 1 }) => {
    const words = bookWords(p.name, p.shortDescription || p.description);
    const own = said.of(p.name);
    // Only what the page shows goes to the browser.
    const { _id, name, slug, images, author, totalPages, currentVersion, salePrice, discountAmount, discountType } = p;
    return {
      product: { _id, name, slug, images, author, totalPages, currentVersion, salePrice, discountAmount, discountType, pdfFile: records.find((r) => r._id === _id)?.pdfFile } as Product,
      quantity, words: own ? { lead: own, more: [words.lead, ...words.more].filter(Boolean) } : words,
    };
  });
  const notebook = records.find((r) => r.slug === giftSlug)?.images?.[0] || offer?.giftProduct?.image;
  const others = all.filter((p) => p._id !== pack._id).slice(0, 5);
  const jsonLd = graph({
    '@type': 'Product', '@id': `${SITE_URL}${packageHref(pack._id)}#product`, name: pack.name, description: summary(pack.description, 500) || pack.name, sku: pack._id, brand: { '@type': 'Brand', name: SHOP },
    isRelatedTo: lines.filter((l) => l.product.slug).map((l) => ({ '@type': 'Book', name: l.product.name, url: productUrl(l.product.slug!) })), image: (product.images || []).map((i) => absoluteImage(i)),
    offers: { '@type': 'Offer', price, priceCurrency: 'BDT', itemCondition: 'https://schema.org/NewCondition', availability: 'https://schema.org/InStock', url: SITE_URL + packageHref(pack._id) },
  }, crumbs(['বইয়ের প্যাকেজ', '/special-package'], [pack.name, packageHref(pack._id)]));

  return (
    <div className="bk bk-land">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <Header />
      <PackageLanding pack={product} books={books} words={{ lead: said.lead || intro(lines.map((l) => l.product.name)), more: said.more }} offer={offer} notebook={notebook} tone={PACKAGE_TONES[pack._id]}>
        {others.length > 0 && <section className="bk-sec"><div className="bk-wrap"><ShelfHead title="আরও প্যাকেজ" href="/special-package" /><div className="bk-grid">{others.map((p) => <PackageCard key={p._id} pack={p} />)}</div></div></section>}
      </PackageLanding>
      <Footer />
    </div>
  );
}
