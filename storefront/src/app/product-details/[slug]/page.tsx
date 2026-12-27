import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ProductDetailPage from './ProductDetailClient';
import { getBoughtWith } from '@/lib/bookIndex';
import { sellingPrice } from '@/lib/product';
import { isOutOfStock } from '@/lib/seo';
import { buildProductJsonLd, buildProductMetadata, fetchProductAuthors, fetchProductBySlug, jsonLdString, SHOP } from '@/lib/seo';

const FB_APP_ID = process.env.NEXT_PUBLIC_FB_APP_ID || '';

export async function generateMetadata(
  { params }: { params: Promise<{ slug: string }> }
): Promise<Metadata> {
  const { slug } = await params;
  const product = await fetchProductBySlug(slug);
  if (!product) return product === null ? {} : { title: SHOP };
  return buildProductMetadata(product, slug, FB_APP_ID);
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await fetchProductBySlug(slug);
  // null: there is no such book. undefined: the shop's API did not answer, so the page tries again in the browser.
  if (product === null) notFound();
  const [authors, boughtWith] = product ? await Promise.all([fetchProductAuthors(product), getBoughtWith(product._id)]) : [[], []];
  // The server lookup tolerates letter-case differences (e.g. /products/edventure);
  // hand the client the stored slug so its refetch — and view_item — succeed too.
  const resolvedParams = Promise.resolve({ slug: product?.slug || slug });

  return (
    <>
      {product && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdString(buildProductJsonLd(product, product.slug || slug, authors)) }}
        />
      )}
      <ProductDetailPage params={resolvedParams} initialProduct={product || undefined} initialAuthors={authors} boughtWith={boughtWith} />
      {/* Last on purpose: React moves these into <head>, and Next scrolls a new page to its first element. */}
      {product && (
        <>
          <meta property="product:price:amount" content={String(sellingPrice(product))} />
          <meta property="product:price:currency" content="BDT" />
          <meta property="product:availability" content={isOutOfStock(product) ? 'out of stock' : 'in stock'} />
        </>
      )}
    </>
  );
}
