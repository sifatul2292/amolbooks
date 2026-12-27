'use client';

import { useEffect, useState } from 'react';
import BookCard from './BookCard';
import Shelf, { ShelfHead } from './Shelf';
import { recentIds } from '@/lib/recent';
import { booksByIds } from '@/lib/shopData';
import type { Product } from '@/types';

/** Books looked at before, without the ones in `skip`. */
export default function RecentBooks({ skip, title = 'আপনার দেখা বই' }: { skip: string[]; title?: string }) {
  const [books, setBooks] = useState<Product[]>([]);
  useEffect(() => {
    let current = true;
    const ids = recentIds();
    if (ids.length) booksByIds(ids).then((list) => { if (current) setBooks(ids.flatMap((id) => list.find((b) => b._id === id) ?? [])); }).catch(() => {});
    return () => { current = false; };
  }, []);
  const shown = books.filter((b) => !skip.includes(b._id));
  if (shown.length === 0) return null;
  return (
    <section className="bk-sec">
      <ShelfHead title={title} />
      <Shelf label={title}>{shown.map((b) => <BookCard key={b._id} product={b} />)}</Shelf>
    </section>
  );
}
