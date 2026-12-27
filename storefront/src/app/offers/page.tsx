import Link from '@/components/common/Link';
import BookCard from '@/components/shop/BookCard';
import PageShell from '@/components/shop/PageShell';
import { getBookIndex, getListPage } from '@/lib/bookIndex';
import { readListQuery } from '@/lib/listing';
import { discountPercent, isInStock } from '@/lib/product';
import { COLLECTIONS, OWN_PUBLISHER, collectionHref } from '@/lib/subjects';

export const revalidate = 300;

/** Our own publications only; other publishers' discounts are one tap away. */
export default async function OffersPage() {
  const page = await getBookIndex().then((index) => getListPage(index, readListQuery({ sort: 'discount', publisher: OWN_PUBLISHER }))).catch(() => null);
  const books = (page?.books ?? []).filter((p) => discountPercent(p) > 0 && isInStock(p));

  return (
    <PageShell calm title="মেগা অফারের বই" note="আমল বুকস প্রকাশনীর নিজের বই, সবচেয়ে বেশি টাকা ছাড়ের বইগুলো আগে।">
      <div className="bk-pills bk-pills--links">
        <Link href="/special-package">বইয়ের প্যাকেজ</Link>
        {COLLECTIONS.map((c) => <Link key={c.key} href={collectionHref(c.key)}>{c.label}</Link>)}
      </div>
      {books.length > 0 ? (
        <>
          <div className="bk-grid">{books.map((p, i) => <BookCard key={p._id} product={p} eager={i < 4} />)}</div>
          <p className="bk-more-go"><Link href="/product-list?sort=discount" className="bk-btn bk-btn--line">সব প্রকাশনীর ছাড়ের বই দেখুন</Link></p>
        </>
      ) : (
        <div className="bk-empty"><h2>{page ? 'এখন কোনো ছাড় চলছে না' : 'বইগুলো আনা গেল না'}</h2><Link href="/product-list" className="bk-btn bk-btn--go">সব বই দেখুন</Link></div>
      )}
    </PageShell>
  );
}
