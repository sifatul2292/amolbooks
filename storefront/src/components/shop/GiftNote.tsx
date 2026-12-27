'use client';

import Link from '@/components/common/Link';
import BookCover from './BookCover';
import { productHref, taka } from '@/lib/product';
import type { Gift } from '@/lib/useGift';

/** The free notebook: earned, or how much more brings it, with a bar that fills up. */
export default function GiftNote({ gift }: { gift: Gift | null }) {
  if (!gift) return null;
  const { product, earned, left, percent } = gift;
  return (
    <div className={`bk-gift${earned ? ' is-earned' : ''}`} role="status">
      <Link href={productHref(product)} aria-label={`${product.name} দেখুন`}><BookCover src={product.image} title="ফ্রি নোটবুক" sizes="64px" decorative /></Link>
      <div>
        <p>
          {earned
            ? <><b>অভিনন্দন!</b> আপনার অর্ডারের সঙ্গে <b>৭২ পৃষ্ঠার ফ্রি নোটবুক</b> উপহার হিসেবে যুক্ত হয়েছে।</>
            : <>আর মাত্র <b>{taka(Math.ceil(left))}</b> টাকার বই যোগ করুন, পেয়ে যান <b>৭২ পৃষ্ঠার ফ্রি নোটবুক</b>!</>}
        </p>
        <span className="bk-gift-bar" aria-hidden="true"><i style={{ width: `${percent}%` }} /></span>
      </div>
    </div>
  );
}
