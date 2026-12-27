'use client';

import { useEffect, useState } from 'react';
import Link from '@/components/common/Link';
import { usePathname } from 'next/navigation';
import { cartCount, cartTotal, useCartStore } from '@/store/useCartStore';
import BookCover from '@/components/shop/BookCover';
import { IcBag, IcCheck, IcClose, IcGrid, IcHome, IcUser } from '@/components/shop/icons';
import type { Added } from '@/lib/cart';
import { bnNum, coverImage, sellingPrice, taka } from '@/lib/product';
import { OPEN_MENU, SHOW_ADDED } from '@/lib/catalog';
import AddedDialog from './AddedDialog';

const NOTICE_MS = 5000;
/** Pages with their own order button. */
const OWN_BAR = ['/cart', '/checkout'];

/**
 * After an add: a popup with the cart's total and the way on. On phones it opens on the home
 * and book pages only; on lists, where people add one book after another, a short note slides
 * in instead. The cart and checkout pages show the new book themselves. On phones a tab bar
 * keeps home, subjects, account and the order button within thumb reach.
 */
export default function FloatingCart() {
  const items = useCartStore((s) => s.items);
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [notice, setNotice] = useState<(Added & { key: number }) | null>(null);
  const [paused, setPaused] = useState(false);
  const [popup, setPopup] = useState<Added | null>(null);

  useEffect(() => {
    setMounted(true);
    const onAdd = (e: Event) => {
      const { detail } = e as CustomEvent<Added>;
      const path = window.location.pathname;
      if (OWN_BAR.some((p) => path.startsWith(p))) return;
      if (window.innerWidth >= 768 || path === '/' || path.startsWith('/product-details')) { setPopup(detail); return; }
      setPaused(false);
      setNotice({ ...detail, key: Date.now() });
    };
    window.addEventListener(SHOW_ADDED, onAdd);
    return () => window.removeEventListener(SHOW_ADDED, onAdd);
  }, []);

  useEffect(() => {
    if (!notice || paused) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setNotice(null); };
    window.addEventListener('keydown', onKey);
    return () => { clearTimeout(timer); window.removeEventListener('keydown', onKey); };
  }, [notice, paused]);

  useEffect(() => { setNotice(null); setPopup(null); }, [pathname]);

  const count = cartCount(items);
  if (!mounted || OWN_BAR.some((p) => pathname.startsWith(p))) return null;

  return (
    <>
      {popup && <AddedDialog added={popup} onClose={() => setPopup(null)} />}
      {notice && (
        <div
          key={notice.key}
          className="bk-added"
          role="status"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <p><IcCheck size={18} /> কার্টে যোগ হয়েছে</p>
          <button type="button" className="bk-icon" onClick={() => setNotice(null)} aria-label="বন্ধ করুন"><IcClose size={20} /></button>
          <div className="bk-added-book">
            <BookCover src={coverImage(notice.product)} title={notice.product.name} sizes="48px" decorative />
            <span>
              <b>{notice.product.name}</b>
              <small>{notice.more > 0 ? `সাথে আরও ${bnNum(notice.more)}টি বই` : `${bnNum(notice.quantity)}টি × ${taka(sellingPrice(notice.product))}`}</small>
            </span>
          </div>
          <div className="bk-added-go">
            <Link href="/cart" className="bk-btn bk-btn--line">কার্ট দেখুন ({bnNum(count)})</Link>
            <Link href="/checkout" className="bk-btn bk-btn--go">অর্ডার করুন</Link>
          </div>
        </div>
      )}
      <nav className="bk-tabs floating-cart" aria-label="নিচের মেনু">
        <Link href="/" aria-current={pathname === '/' ? 'page' : undefined}><IcHome size={23} />হোম</Link>
        <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_MENU))}><IcGrid size={23} />বিষয়</button>
        <Link href="/account" aria-current={pathname.startsWith('/account') ? 'page' : undefined}><IcUser size={23} />অ্যাকাউন্ট</Link>
        {count > 0
          ? <Link href="/checkout" className="is-order"><b>{count > 99 ? '99+' : count}</b>অর্ডার {taka(cartTotal(items))}</Link>
          : <Link href="/cart"><IcBag size={23} />কার্ট</Link>}
      </nav>
    </>
  );
}
