'use client';

import Link from '@/components/common/Link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import BookCover from '@/components/shop/BookCover';
import { IcCheck, IcTruck } from '@/components/shop/icons';
import { addToCart } from '@/lib/cart';
import { CART_ADDED, SHOW_ADDED } from '@/lib/catalog';
import { FREE_DELIVERY_BOOK_SET_IDS } from '@/lib/freeDelivery';
import { coverImage, discountPercent, isInStock, listPrice, productHref, sellingPrice, taka } from '@/lib/product';
import { booksByIds } from '@/lib/shopData';
import { useCartStore } from '@/store/useCartStore';
import type { Product } from '@/types';

const ASKED_AT_CHECKOUT = 'ab_pair_offer_checkout';

/** With two books of the set in the cart, offers the third: all three travel free. */
export default function BookSetOffer() {
  const pathname = usePathname();
  const box = useRef<HTMLDialogElement>(null);
  const [offer, setOffer] = useState<{ book: Product; have: string[] } | null>(null);
  const [done, setDone] = useState(false);
  const atCheckout = pathname === '/checkout';

  useEffect(() => {
    let live = true;
    let timer = 0;
    const look = async (added?: unknown) => {
      // This offer's own "add": the popup is open and says so itself.
      if (box.current?.open) return;
      const cart = useCartStore.getState().items.filter((l) => FREE_DELIVERY_BOOK_SET_IDS.includes(l._id));
      const missing = cart.length === 2 && FREE_DELIVERY_BOOK_SET_IDS.find((id) => !cart.some((l) => l._id === id));
      const [book] = missing ? await booksByIds([missing]).catch(() => []) : [];
      if (!live) return;
      if (!book || !isInStock(book)) {
        if (added) window.dispatchEvent(new CustomEvent(SHOW_ADDED, { detail: added }));
        return;
      }
      setDone(false);
      setOffer({ book, have: cart.map((l) => l.product.name) });
    };
    const later = (ms: number, added?: unknown) => { window.clearTimeout(timer); timer = window.setTimeout(() => look(added), ms); };
    // After the book has flown to the cart.
    const onAdd = (e: Event) => later(650, (e as CustomEvent).detail);
    window.addEventListener(CART_ADDED, onAdd);
    if (atCheckout) {
      try {
        if (!sessionStorage.getItem(ASKED_AT_CHECKOUT)) { sessionStorage.setItem(ASKED_AT_CHECKOUT, '1'); later(700); }
      } catch { /* storage blocked: do not ask at every visit */ }
    }
    return () => { live = false; window.clearTimeout(timer); window.removeEventListener(CART_ADDED, onAdd); };
  }, [atCheckout]);

  useEffect(() => { if (offer && !box.current?.open) box.current?.showModal(); }, [offer]);
  useEffect(() => { box.current?.close(); }, [pathname]);

  if (!offer) return null;
  const { book, have } = offer;
  const close = () => box.current?.close();
  const add = () => { addToCart(book); setDone(true); };

  return (
    <dialog ref={box} className="bk-ask bk-offer" aria-labelledby="bk-offer-title" onClose={() => setOffer(null)} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      {done ? (
        <div>
          <IcCheck size={34} />
          <h2 id="bk-offer-title">বইটি কার্টে যোগ হয়েছে</h2>
          <p>এই অর্ডারে আপনার ডেলিভারি এখন ফ্রি।</p>
          <div className="bk-ask-go">
            {atCheckout
              ? <button type="button" className="bk-btn bk-btn--go" onClick={close}>ঠিক আছে</button>
              : <><button type="button" className="bk-btn bk-btn--line" onClick={close}>আরও বই দেখুন</button><Link href="/checkout" className="bk-btn bk-btn--go">অর্ডার করুন</Link></>}
          </div>
        </div>
      ) : (
        <div>
          <p className="bk-offer-tag"><IcTruck size={18} /> ফ্রি ডেলিভারি অফার</p>
          <BookCover src={coverImage(book)} title={book.name} sizes="110px" decorative />
          <h2 id="bk-offer-title">এই বইটি সাথে নিন, ডেলিভারি একদম ফ্রি</h2>
          <p>আপনার কার্টে {have.join(' ও ')} আছে। সাথে “{book.name}” নিলে পুরো অর্ডারের ডেলিভারি চার্জ লাগবে না।</p>
          <p className="bk-price"><b>{taka(sellingPrice(book))}</b>{discountPercent(book) > 0 && <s>{taka(listPrice(book))}</s>}</p>
          <div className="bk-ask-go">
            <button type="button" className="bk-btn bk-btn--line" onClick={close}>না, ধন্যবাদ</button>
            <button type="button" className="bk-btn bk-btn--go" onClick={add}>কার্টে যোগ করুন</button>
          </div>
          <Link href={productHref(book)} className="bk-text-btn">বইটি সম্পর্কে দেখুন</Link>
        </div>
      )}
    </dialog>
  );
}
