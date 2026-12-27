'use client';

import Link from '@/components/common/Link';
import { useEffect, useRef, useState } from 'react';
import BookCover from './BookCover';
import { IcBag, IcCheck } from './icons';
import WishButton from './WishButton';
import ReadSample from '@/components/common/ReadSample';
import { addToCart } from '@/lib/cart';
import { coverImage, discountPercent, firstOf, isInStock, bnNum, listPrice, productHref, ratingOf, sellingPrice, taka } from '@/lib/product';
import type { Product } from '@/types';

/** A book standing on its shelf, with its price on the shelf edge. */
export default function BookCard({ product, eager = false, note, onUnwish }: { product: Product; eager?: boolean; /** A short line in the author's place, e.g. what a package holds. */ note?: string; /** On the wishlist the heart takes the book off the list. */ onUnwish?: () => void }) {
  const [added, setAdded] = useState(false);
  const card = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const href = productHref(product);
  const author = firstOf(product.author)?.name;
  const line = note || author;
  const rating = ratingOf(product);
  const off = discountPercent(product);
  const available = isInStock(product);

  const add = () => {
    addToCart(product, 1, card.current);
    setAdded(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), 1600);
  };

  return (
    <article ref={card} className="bk-card">
      <div className="bk-card-top">
        <Link href={href} className="bk-card-stand" tabIndex={-1} aria-hidden="true">
          <BookCover src={coverImage(product)} title={product.name} sizes="(max-width: 640px) 42vw, 190px" eager={eager} />
        </Link>
        <ReadSample product={product} />
      </div>
      {!product.isPackage && (
        <WishButton product={product} onUnwish={onUnwish} />
      )}
      <h3 className="bk-card-title"><Link href={href}>{product.name}</Link></h3>
      {line && <p className="bk-card-author">{line}</p>}
      {rating > 0 && <p className="bk-card-rate" aria-label={`৫-এর মধ্যে ${bnNum(rating)}`}><span aria-hidden="true">★</span> {bnNum(rating)} <small>({bnNum(product.ratingTotal || 0)})</small></p>}
      <div className="bk-card-buy">
        <p className="bk-price">
          <b>{taka(sellingPrice(product))}</b>
          {off > 0 && <s>{taka(listPrice(product))}</s>}
          {off > 0 && <span>{bnNum(off)}% ছাড়</span>}
        </p>
        {available ? (
          <button type="button" className={`bk-add${added ? ' is-added' : ''}`} onClick={add} aria-label={`${product.name} কার্টে যোগ করুন`}>
            {added ? <IcCheck size={18} /> : <IcBag size={18} />}
            <span>{added ? 'যোগ হয়েছে' : 'কার্টে নিন'}</span>
          </button>
        ) : (
          <span className="bk-sold">স্টক শেষ</span>
        )}
      </div>
    </article>
  );
}
