'use client';

import Link from '@/components/common/Link';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Book3D from './Book3D';
import { coverImage, discountPercent, listPrice, productHref, sellingPrice, taka } from '@/lib/product';
import type { Product } from '@/types';

const TURN_MS = 3600;

/** The best sellers, taking turns at the front. Stops for good once the shopper picks one. */
export default function BestDeck({ books, label = 'বেস্টসেলার বই', tag }: { books: Product[]; label?: string; /** The line above the title of the book in front. */ tag?: (book: Product) => string | undefined }) {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(true);
  const held = useRef(false);
  const touch = useRef<number | null>(null);
  const deck = useRef<HTMLDivElement>(null);
  const count = books.length;

  useEffect(() => {
    if (!playing || count < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setPlaying(false); return; }
    let seen = true;
    const watch = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; });
    if (deck.current) watch.observe(deck.current);
    const timer = setInterval(() => { if (seen && !held.current && !document.hidden) setAt((n) => (n + 1) % count); }, TURN_MS);
    return () => { clearInterval(timer); watch.disconnect(); };
  }, [playing, count]);

  const pick = (i: number) => { setPlaying(false); setAt((i + count) % count); };
  /** Place in the row: 0 in front, negative to its left, positive to its right. */
  const place = (i: number) => ((i - at + count + Math.floor(count / 2)) % count) - Math.floor(count / 2);
  const front = books[at];
  if (!front) return null;

  return (
    <div
      ref={deck}
      className="bk-deck"
      role="group"
      aria-label={label}
      onMouseEnter={() => { held.current = true; }}
      onMouseLeave={() => { held.current = false; }}
      onFocus={() => { held.current = true; }}
      onBlur={() => { held.current = false; }}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - (touch.current ?? 0);
        if (touch.current !== null && Math.abs(dx) > 36) pick(at + (dx < 0 ? 1 : -1));
        touch.current = null;
      }}
    >
      <ul>
        {books.map((p, i) => {
          const spot = place(i);
          return (
            <li key={p._id} className={spot === 0 ? 'is-front' : Math.abs(spot) > 2 ? 'is-away' : undefined} style={{ '--p': spot, '--a': Math.abs(spot) } as CSSProperties}>
              <Book3D src={coverImage(p)} title={p.name} pages={p.totalPages} binding={p.currentVersion} sizes="(max-width: 899px) 34vw, 200px" eager decorative />
              {spot === 0
                ? <Link href={productHref(p)} aria-label={p.name} />
                : <button type="button" onClick={() => pick(i)} aria-label={`${p.name} সামনে আনুন`} />}
            </li>
          );
        })}
      </ul>
      <div className="bk-deck-note">
        <p key={front._id}>
          {tag && <span>{tag(front)}</span>}
          <Link href={productHref(front)}>{front.name}</Link>
          <b>{taka(sellingPrice(front))}{discountPercent(front) > 0 && <s>{taka(listPrice(front))}</s>}</b>
        </p>
        {count > 1 && (
          <button type="button" onClick={() => setPlaying((v) => !v)} aria-label={playing ? 'বই বদলানো থামান' : 'বই বদলানো চালু করুন'}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{playing ? <path d="M6 4h4v16H6zM14 4h4v16h-4z" /> : <path d="M7 4v16l13-8z" />}</svg>
          </button>
        )}
      </div>
    </div>
  );
}
