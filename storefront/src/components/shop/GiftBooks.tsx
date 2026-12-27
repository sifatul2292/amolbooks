'use client';

import Link from '@/components/common/Link';
import { useEffect, useMemo, useState } from 'react';
import BookCover from './BookCover';
import { IcPlus } from './icons';
import { addToCart } from '@/lib/cart';
import { coverImage, discountPercent, firstOf, isInStock, listPrice, productHref, sellingPrice, taka } from '@/lib/product';
import { findBooks } from '@/lib/shopData';
import type { Product } from '@/types';

const SHOWN = 3;

/** Small popular books (৳100–200), each on another subject, that bring the free notebook closer. */
export default function GiftBooks({ skip }: { skip: string[] }) {
  const [books, setBooks] = useState<Product[]>([]);
  const [seed] = useState(() => Math.random());
  useEffect(() => {
    findBooks({ afterDiscountPrice: { $gte: 100, $lte: 200 } }, { limit: 40, sort: { totalSold: -1 } })
      .then((list) => setBooks(list.filter((b) => isInStock(b) && sellingPrice(b) >= 100 && sellingPrice(b) <= 200))).catch(() => {});
  }, []);
  const shown = useMemo(() => {
    // Starts at another book on every visit, so regulars see new ones.
    const start = Math.floor(seed * Math.min(12, books.length));
    const subjects = new Set<string>();
    return [...books.slice(start), ...books.slice(0, start)].filter((b) => {
      const subject = firstOf(b.category)?.name || '';
      if (skip.includes(b._id) || !subject || subjects.has(subject) || subjects.size >= SHOWN) return false;
      subjects.add(subject);
      return true;
    });
  }, [books, seed, skip]);
  if (shown.length === 0) return null;
  return (
    <div className="bk-gift-books">
      <h3>এই অফারটি পেতে আরও বই যোগ করুন</h3>
      <ul>
        {shown.map((b) => (
          <li key={b._id}>
            <Link href={productHref(b)}>
              <BookCover src={coverImage(b)} title={b.name} sizes="52px" decorative />
              <span><b>{b.name}</b><em>{taka(sellingPrice(b))}{discountPercent(b) > 0 && <s>{taka(listPrice(b))}</s>}</em></span>
            </Link>
            <button type="button" onClick={() => addToCart(b)} aria-label={`${b.name} কার্টে যোগ করুন`}><IcPlus size={16} />যোগ</button>
          </li>
        ))}
      </ul>
      <Link href="/product-list" className="bk-link">সব বই দেখুন</Link>
    </div>
  );
}
