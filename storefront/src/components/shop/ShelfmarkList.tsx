'use client';

import Link from '@/components/common/Link';
import { useDeferredValue, useState } from 'react';
import type { Shelfmark } from '@/lib/bookIndex';
import { bnNum } from '@/lib/product';
import BookCover from './BookCover';
import Face from './Face';
import { IcSearch } from './icons';

const LABEL = { author: 'লেখকের নাম লিখুন', publisher: 'প্রকাশনীর নাম লিখুন', category: 'বিষয়ের নাম লিখুন' };
const hrefOf = (kind: keyof typeof LABEL, slug: string) =>
  (kind === 'author' ? `/author-list/author-details/${encodeURIComponent(slug)}` : `/product-list?${kind === 'category' ? 'categories' : kind}=${encodeURIComponent(slug)}`);

/** Authors, publishers or categories, with a box that narrows the list as you type. */
export default function ShelfmarkList({ kind, items }: { kind: 'author' | 'publisher' | 'category'; items: Shelfmark[] }) {
  const [text, setText] = useState('');
  const wanted = useDeferredValue(text.trim().toLowerCase());
  const shown = wanted ? items.filter((i) => i.name.toLowerCase().includes(wanted)) : items;
  const label = LABEL[kind];

  if (items.length === 0) return <div className="bk-empty"><h2>তালিকাটি আনা গেল না</h2><p className="bk-muted">একটু পরে পাতাটি আবার খুলুন।</p><Link href="/product-list" className="bk-btn bk-btn--go">সব বই দেখুন</Link></div>;

  return (
    <>
      {items.length > 12 && (
        <label className="bk-find">
          <IcSearch size={20} />
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={label} aria-label={label} />
        </label>
      )}
      <ul className="bk-marks">
        {shown.map((i) => (
          <li key={i.slug}>
            <Link href={hrefOf(kind, i.slug)} prefetch={false}>
              {kind === 'category' ? <span><BookCover src={i.image || i.cover} title={i.name} sizes="60px" decorative /></span> : <Face kind={kind} name={i.name} image={i.image} sizes="68px" />}
              <b>{i.name}<small>{bnNum(i.count)}টি বই</small></b>
            </Link>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="bk-muted" role="status">এই নামে কেউ নেই। বানান বদলে দেখুন।</p>}
    </>
  );
}
