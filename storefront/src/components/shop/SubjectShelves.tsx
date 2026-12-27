'use client';

import { useEffect, useRef, useState } from 'react';
import BookCard from './BookCard';
import Shelf, { ShelfHead } from './Shelf';
import { allOf, isInStock } from '@/lib/product';
import { findBooks } from '@/lib/shopData';
import { SUBJECTS, subjectHref } from '@/lib/subjects';
import type { Product } from '@/types';

const SHELVES = 7;
const BOOKS = 6;

/** Popular books subject by subject, this book's own subject first. Loads when the reader gets near. */
export default function SubjectShelves({ first, skip }: { first: string[]; skip: string }) {
  const [books, setBooks] = useState<Product[]>([]);
  const spot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = spot.current;
    if (!el) return;
    let current = true;
    const near = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      near.disconnect();
      findBooks({}, { limit: 200, sort: { totalSold: -1 } }).then((list) => { if (current) setBooks(list.filter((b) => isInStock(b) && b._id !== skip)); }).catch(() => {});
    }, { rootMargin: '900px' });
    near.observe(el);
    return () => { current = false; near.disconnect(); };
  }, [skip]);

  const used = new Set<string>();
  const order = [...SUBJECTS.filter((s) => first.includes(s.slug)), ...SUBJECTS.filter((s) => !first.includes(s.slug))];
  const shelves = order.flatMap((subject) => {
    const list = books.filter((b) => !used.has(b._id) && allOf(b.category).some((c) => c.slug === subject.slug)).slice(0, BOOKS);
    if (list.length < 3) return [];
    list.forEach((b) => used.add(b._id));
    return [{ subject, list }];
  }).slice(0, SHELVES);

  return (
    <div ref={spot}>
      {shelves.length > 0 && (
        <section className="bk-sec bk-by-subject">
          <div className="bk-wrap">
            <h2>বিষয়ভিত্তিক জনপ্রিয় বই</h2>
            {shelves.map(({ subject, list }) => (
              <div key={subject.slug} className="bk-subject-band">
                <ShelfHead title={`${subject.label} বিষয়ের বই`} note={subject.note} href={subjectHref(subject.slug)} />
                <Shelf label={`${subject.label} বিষয়ের বই`}>{list.map((b) => <BookCard key={b._id} product={b} />)}</Shelf>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
