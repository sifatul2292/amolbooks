'use client';

import Link from '@/components/common/Link';
import Book3D from '@/components/shop/Book3D';
import BookCover from '@/components/shop/BookCover';
import { IcCheck, IcPlus, IcTruck } from '@/components/shop/icons';
import type { Landing } from '@/lib/landings';
import { bnNum, coverImage, isInStock, listPrice, productHref, sellingPrice, taka } from '@/lib/product';
import type { Product } from '@/types';

const names = (v: unknown): string => (Array.isArray(v) ? v : [v]).map((x) => (x as { name?: string } | null)?.name).filter(Boolean).join(', ');

/** The page's own offer: one more book, with free delivery or a free notebook for it. */
export default function Featured({ words, main, mainCover, product, gift, giftAdded, on, free, lines, onFlip, onRead }: {
  words: NonNullable<Landing['featured']>; main: Product; mainCover: string; product: Product; gift?: Product;
  /** The server has put the free notebook in this order. */
  giftAdded: boolean; on: boolean;
  /** This choice of books travels free. */
  free: boolean;
  lines: { product: Product; quantity: number }[]; onFlip: () => void; onRead?: () => void;
}) {
  const ok = isInStock(product);
  const promised = !words.gift || Boolean(gift);
  const price = taka(sellingPrice(product));
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  const total = lines.reduce((n, l) => n + sellingPrice(l.product) * l.quantity, 0);
  const list = lines.reduce((n, l) => n + Math.max(listPrice(l.product), sellingPrice(l.product)) * l.quantity, 0);
  const by = [names(product.publisher), product.totalPages ? `${bnNum(product.totalPages)} পৃষ্ঠা` : ''].filter(Boolean).join(', ');

  return (
    <section className="bk-sec" id="offer">
      <div className={`bk-wrap bk-lp-pair${on ? ' is-on' : ''}`}>
        <div className="bk-lp-pair-books" aria-hidden="true">
          <Book3D src={mainCover} title={main.name} pages={main.totalPages} binding={main.currentVersion} sizes="180px" decorative />
          <i>{on ? <IcCheck size={20} /> : <IcPlus size={20} />}</i>
          <Book3D src={coverImage(product)} title={product.name} pages={product.totalPages} binding={product.currentVersion} sizes="180px" decorative />
        </div>
        <div className="bk-lp-say bk-lp-offer">
          <p className="bk-lp-kicker">এই অর্ডারে আরও ১টি বই যোগ করুন</p>
          <h2>{promised ? <>{words.title} <mark>{words.hot.replace('{gift}', gift ? taka(sellingPrice(gift)) : '')}</mark></> : words.plain}</h2>
          <p>{words.text}</p>
          <ol>{words.roles.map(([t, text], i) => <li key={t}><span aria-hidden="true">{bnNum(i + 1)}</span><p><b>{t}</b>{text}</p></li>)}</ol>
          <div className="bk-lp-offer-book">
            <p><Link href={productHref(product)}>{product.name}</Link><small>{names(product.author)}</small><small>{by}</small></p>
            <p className="bk-price"><b>{price}</b>{listPrice(product) > sellingPrice(product) && <s>{taka(listPrice(product))}</s>}</p>
          </div>
          {onRead && <p className="bk-lp-links"><button type="button" className="bk-text-btn" onClick={onRead}>কিছু পৃষ্ঠা পড়ে দেখুন</button></p>}
          <label className="bk-lp-yes"><input type="checkbox" checked={on} disabled={!ok} onChange={onFlip} /><span>{ok ? (promised ? words.yes : words.yesPlain).replace('{price}', price) : 'এই মুহূর্তে বইটি স্টকে নেই'}{promised && words.yesNote && <small>{words.yesNote}</small>}</span></label>
          {gift && words.gift && (
            <div className="bk-lp-note">
              <BookCover src={coverImage(gift)} title="" sizes="60px" decorative />
              <p><b>{words.gift.title}</b><small role="status">{gift.totalPages ? `${bnNum(gift.totalPages)} পৃষ্ঠার আমল নোটবুক। ` : ''}{giftAdded ? 'আপনার অর্ডারে ১টি ফ্রি যোগ হয়েছে ✓' : 'প্রতি যোগ্য অর্ডারে ১টি।'}</small></p>
            </div>
          )}
          <div className="bk-lp-offer-sum" aria-live="polite">
            <p><span>{bnNum(count)}টি বইয়ের দাম</span><b>{taka(total)}</b></p>
            {list > total && <p><span>নিয়মিত দাম <s>{taka(list)}</s></span><span>সাশ্রয় {taka(list - total)}</span></p>}
            <p className="bk-lp-ship"><IcTruck size={20} />{free ? 'এই অর্ডারে ডেলিভারি ফ্রি' : 'ডেলিভারির হিসাব অর্ডার ফর্মে দেখুন'}</p>
          </div>
          <a href="#order" className="bk-btn bk-btn--go">নিচে অর্ডার ফর্ম পূরণ করুন</a>
        </div>
      </div>
    </section>
  );
}
