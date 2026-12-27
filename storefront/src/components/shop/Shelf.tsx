'use client';

import Link from '@/components/common/Link';
import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { IcChevron } from './icons';

export function ShelfHead({ title, note, href, linkLabel = 'সব দেখুন' }: { title: string; note?: string; href?: string; linkLabel?: string }) {
  return (
    <div className="bk-head">
      <h2>{title}{note && <small>{note}</small>}</h2>
      {href && <Link href={href} aria-label={`${title}: ${linkLabel}`}>{linkLabel} <IcChevron size={16} /></Link>}
    </div>
  );
}

/** Swipeable row (arrow buttons with a mouse). Native scrolling, so it works before JS loads. */
export default function Shelf({ label, children, kind = 'books' }: { label: string; children: ReactNode; kind?: 'books' | 'subjects' | 'banners' }) {
  const track = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });

  const measure = useCallback(() => {
    const el = track.current;
    if (el) setEdge({ start: el.scrollLeft < 16, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  const move = (dir: 1 | -1) => {
    const el = track.current;
    el?.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' });
  };

  return (
    <div className={`bk-shelf bk-shelf--${kind}`}>
      <ul ref={track} onScroll={measure} aria-label={label}>
        {Children.map(children, (child) => <li>{child}</li>)}
      </ul>
      {!edge.start && <button type="button" className="bk-shelf-nav is-prev" onClick={() => move(-1)} aria-label={`${label}: আগের বই`}><IcChevron /></button>}
      {!edge.end && <button type="button" className="bk-shelf-nav" onClick={() => move(1)} aria-label={`${label}: পরের বই`}><IcChevron /></button>}
    </div>
  );
}
