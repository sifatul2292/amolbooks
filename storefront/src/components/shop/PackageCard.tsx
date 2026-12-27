import BookCard from './BookCard';
import { bnNum, packageAsProduct } from '@/lib/product';
import type { SpecialPackage } from '@/types';

/** A package on a shelf: one card, one price, the whole set in one press. */
export default function PackageCard({ pack }: { pack: SpecialPackage }) {
  const count = (pack.products || []).reduce((n, l) => n + (l.quantity ?? 1), 0);
  return <BookCard product={packageAsProduct(pack)} note={count ? `${bnNum(count)}টি বই একসাথে` : 'প্যাকেজ'} />;
}
