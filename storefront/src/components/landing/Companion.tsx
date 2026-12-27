'use client';

import Link from '@/components/common/Link';
import Book3D from '@/components/shop/Book3D';
import { IcChevron, IcPlus } from '@/components/shop/icons';
import type { Landing } from '@/lib/landings';
import { coverImage, isInStock, listPrice, sellingPrice, taka } from '@/lib/product';
import type { Product } from '@/types';

/** The other encyclopedia, standing next to this one. */
export default function Companion({ words, mainCover, main, product, on, onFlip, onRead }: {
  words: NonNullable<Landing['companion']>; mainCover: string; main: Product; product: Product; on: boolean; onFlip: () => void; onRead?: () => void;
}) {
  const ok = isInStock(product);
  return (
    <section className="bk-sec">
      <div className={`bk-wrap bk-lp-pair${on ? ' is-on' : ''}`}>
        <div className="bk-lp-pair-books" aria-hidden="true">
          <Book3D src={mainCover} title={main.name} pages={main.totalPages} binding={main.currentVersion} sizes="180px" decorative />
          <i><IcPlus size={20} /></i>
          <Book3D src={coverImage(product)} title={product.name} pages={product.totalPages} binding={product.currentVersion} sizes="180px" decorative />
        </div>
        <div className="bk-lp-say">
          <p className="bk-lp-kicker">পাঠের সঙ্গী হোক আরেকটি বিশ্বকোষ</p>
          <h2>{words.title}</h2>
          <p>{words.note}</p>
          <p className="bk-price"><b>{taka(sellingPrice(product))}</b>{listPrice(product) > sellingPrice(product) && <s>{taka(listPrice(product))}</s>}</p>
          <label className="bk-lp-yes"><input type="checkbox" checked={on} disabled={!ok} onChange={onFlip} /><span>{ok ? 'হ্যাঁ, এই বইটিও অর্ডারে যোগ করুন' : 'এই মুহূর্তে বইটি স্টকে নেই'}<small>একই ফর্মে দুই বইয়ের মোট মূল্য দেখুন</small></span></label>
          <p className="bk-lp-links">{onRead && <button type="button" className="bk-text-btn" onClick={onRead}>একটু পড়ে দেখুন</button>}<Link href={words.href}>বইটি সম্পর্কে বিস্তারিত <IcChevron size={15} /></Link></p>
        </div>
      </div>
    </section>
  );
}
