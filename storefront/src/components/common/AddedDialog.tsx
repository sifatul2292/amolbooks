'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import BookCover from '@/components/shop/BookCover';
import GiftNote from '@/components/shop/GiftNote';
import { IcCheck, IcClose } from '@/components/shop/icons';
import type { Added } from '@/lib/cart';
import { bnNum, coverImage, taka } from '@/lib/product';
import { useGift } from '@/lib/useGift';
import { cartCount, cartTotal, useCartStore } from '@/store/useCartStore';

/** The popup after "add to cart": what went in, what the cart holds now, and the two ways on. */
export default function AddedDialog({ added, onClose }: { added: Added; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const items = useCartStore((s) => s.items);
  const gift = useGift(items);
  useEffect(() => { if (!box.current?.open) box.current?.showModal(); }, []);
  const close = () => box.current?.close();
  const { product, more } = added;

  return (
    <dialog ref={box} className="bk-ask bk-in-cart" aria-labelledby="bk-in-cart-title" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div>
        <button type="button" className="bk-icon" onClick={close} aria-label="বন্ধ করুন"><IcClose size={22} /></button>
        <div className="bk-in-cart-book">
          <BookCover src={coverImage(product)} title={product.name} sizes="84px" decorative />
          <h2 id="bk-in-cart-title">{product.name}{more > 0 && ` ও আরও ${bnNum(more)}টি বই`} <span><IcCheck size={18} />কার্টে যুক্ত হয়েছে</span></h2>
        </div>
        <p className="bk-in-cart-sum"><span>কার্টে {bnNum(cartCount(items))}টি বই</span><b>মোট {taka(cartTotal(items))}</b></p>
        <GiftNote gift={gift} />
        <div className="bk-ask-go">
          <button type="button" className="bk-btn bk-btn--line" onClick={close}>আরও বই কিনুন</button>
          <button type="button" className="bk-btn bk-btn--go" onClick={() => { close(); router.push('/cart'); }} autoFocus>অর্ডার করতে কার্টে যান</button>
        </div>
      </div>
    </dialog>
  );
}
