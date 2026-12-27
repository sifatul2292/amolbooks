'use client';

import Link from '@/components/common/Link';
import BookCover from '@/components/shop/BookCover';
import { IcCheck, IcPlus } from '@/components/shop/icons';
import type { Landing } from '@/lib/landings';
import { bnNum, coverImage, isInStock, listPrice, productHref, sellingPrice, taka } from '@/lib/product';
import type { Product } from '@/types';

/** Popular books under the order form, each added to the same order with one tap. */
export default function Shelf({ words, books, picked, onFlip }: { words: NonNullable<Landing['extras']>; books: Product[]; picked: string[]; onFlip: (slug: string) => void }) {
  const added = books.filter((p) => picked.includes(p.slug)).length;
  return (
    <section className="bk-sec"><div className="bk-wrap">
      <div className="bk-head"><h2>{words.title}<small>{words.note}</small></h2></div>
      <ul className="bk-lp-more-books">{books.map((p) => {
        const on = picked.includes(p.slug);
        const ok = isInStock(p);
        const publisher = Array.isArray(p.publisher) ? p.publisher[0] : p.publisher;
        return (
          <li key={p.slug}>
            <Link href={productHref(p)} tabIndex={-1} aria-hidden="true"><BookCover src={coverImage(p)} title="" sizes="160px" decorative /></Link>
            <h3><Link href={productHref(p)}>{p.name}</Link></h3>
            <small>{(publisher as { name?: string } | undefined)?.name}</small>
            <p className="bk-price"><b>{taka(sellingPrice(p))}</b>{listPrice(p) > sellingPrice(p) && <s>{taka(listPrice(p))}</s>}</p>
            <button type="button" className={`bk-btn bk-btn--line${on ? ' is-on' : ''}`} aria-pressed={on} disabled={!ok} aria-label={`${p.name}: ${on ? 'অর্ডার থেকে বাদ দিন' : 'এই অর্ডারে যোগ করুন'}`} onClick={() => onFlip(p.slug)}>
              {!ok ? 'স্টক শেষ' : on ? <><IcCheck size={17} />যোগ হয়েছে, বাদ দিন</> : <><IcPlus size={17} />অর্ডারে যোগ করুন</>}
            </button>
          </li>
        );
      })}</ul>
      <p className="bk-lp-more-foot"><span role="status">{added > 0 ? `${bnNum(added)}টি বই অর্ডারে যোগ হয়েছে` : 'যোগ করা বই একই অর্ডারে যাবে'}</span><a href="#summary">অর্ডারের সারাংশ দেখুন</a></p>
    </div></section>
  );
}
