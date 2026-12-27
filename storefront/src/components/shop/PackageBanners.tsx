import Link from '@/components/common/Link';
import BookCover from './BookCover';
import Shelf, { ShelfHead } from './Shelf';
import { FREE_DELIVERY_PACKAGE_ID } from '@/lib/freeDelivery';
import { packageAsProduct, packageHref, sellingPrice, taka } from '@/lib/product';
import type { SpecialPackage } from '@/types';

/** The shop's own package banners, two at a time on wide screens. */
export default function PackageBanners({ packages }: { packages: SpecialPackage[] }) {
  const shown = packages.filter((p) => p.image);
  if (shown.length === 0) return null;
  return (
    <section className="bk-sec">
      <div className="bk-wrap">
        <ShelfHead title="স্পেশাল প্যাকেজ" href="/special-package" />
        <Shelf label="স্পেশাল প্যাকেজ" kind="banners">
          {shown.map((p) => (
            <Link key={p._id} href={packageHref(p._id)} className="bk-pack-banner">
              <BookCover src={p.image} title={p.name} sizes="(max-width: 767px) 82vw, 600px" decorative />
              <span><b>{p.name}</b><em>{taka(sellingPrice(packageAsProduct(p)))}</em></span>
              {p._id === FREE_DELIVERY_PACKAGE_ID && <i>ফ্রি ডেলিভারি + ফ্রি নোটবুক</i>}
            </Link>
          ))}
        </Shelf>
      </div>
    </section>
  );
}
