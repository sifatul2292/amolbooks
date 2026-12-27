'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from '@/components/common/Link';
import { usePathname, useRouter } from 'next/navigation';
import { cartTotal, useCartStore } from '@/store/useCartStore';
import HeaderSearch from './HeaderSearch';
import { useAuthStore } from '@/store/useAuthStore';
import { GiftOffer, ShippingCharge, ShopInfo } from '@/types';
import { imgUrl } from '@/lib/api';
import { getGiftOffer, getShipping, getShopInfo } from '@/lib/shopData';
import { CART_ADDED, OPEN_MENU } from '@/lib/catalog';
import { COLLECTIONS, OWN_PUBLISHER, SUBJECTS, collectionHref, subjectHref } from '@/lib/subjects';
import { taka } from '@/lib/product';
import { IcBag, IcChevron, IcClose, IcDown, IcMenu, IcPhone, IcUser } from '@/components/shop/icons';
import toast from 'react-hot-toast';

// The header remounts on every page (it lives inside each page component), so
// remember what it already loaded: no logo flash, no repeated API calls.
let shopInfoMemo: ShopInfo | null = null;
let shippingMemo: ShippingCharge | null = null;
let offerMemo: GiftOffer | null = null;

const TOP_LINKS = [
  { label: 'বেস্টসেলার', href: '/product-list?sort=popular' },
  { label: 'সব বই', href: '/product-list' },
  { label: 'প্যাকেজ', href: '/special-package' },
];
const COLLECTION_LINKS = COLLECTIONS.map((c) => ({ label: c.label, href: collectionHref(c.key) }));
const MORE_LINKS = [
  { label: 'ছাড়ের বই', href: '/offers' },
  { label: 'আমল বুকসের বই', href: `/product-list?publisher=${encodeURIComponent(OWN_PUBLISHER)}` },
  { label: 'লেখক', href: '/author-list' },
  { label: 'প্রকাশনী', href: '/publisher-list' },
  { label: 'অর্ডার ট্র্যাক', href: '/order-track' },
  { label: 'ব্লগ', href: '/blogs' },
  { label: 'পাণ্ডুলিপি জমা', href: '/manuscript-submission' },
  { label: 'যোগাযোগ', href: '/contact-us' },
];

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const [shopInfo, setShopInfo] = useState<ShopInfo | null>(shopInfoMemo);
  const [shipping, setShipping] = useState<ShippingCharge | null>(shippingMemo);
  const [offer, setOffer] = useState<GiftOffer | null>(offerMemo);
  const [searching, setSearching] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [subjectsOpen, setSubjectsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [hidden, setHidden] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const items = useCartStore((s) => s.items);
  const { user, token, logout } = useAuthStore();

  useEffect(() => {
    setMounted(true);
    getShopInfo().then((v) => { if (v) { shopInfoMemo = v; setShopInfo(v); } });
    getShipping().then((v) => { if (v) { shippingMemo = v; setShipping(v); } });
    getGiftOffer().then((v) => { if (v) { offerMemo = v; setOffer(v); } });
  }, []);

  // Tucks away while scrolling down, returns on the first scroll up.
  useEffect(() => {
    let lastY = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        if (y < 200) setHidden(false);
        else if (y - lastY > 6) setHidden(true);
        else if (y - lastY < -6) setHidden(false);
        lastY = y;
        ticking = false;
      });
    };
    // The cart comes back into view when a book goes into it.
    const onAdd = () => setHidden(false);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener(CART_ADDED, onAdd);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener(CART_ADDED, onAdd); };
  }, []);

  const closeAll = () => { setSubjectsOpen(false); setAccountOpen(false); setDrawerOpen(false); };

  // Escape, a click elsewhere or a navigation closes whatever is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeAll(); };
    const onDown = (e: MouseEvent) => {
      if (rootRef.current?.contains(e.target as Node) && (e.target as Element).closest('[data-popover]')) return;
      setSubjectsOpen(false); setAccountOpen(false);
    };
    const onMenu = () => setDrawerOpen(true);
    window.addEventListener(OPEN_MENU, onMenu);
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => { window.removeEventListener(OPEN_MENU, onMenu); window.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
  }, []);
  useEffect(closeAll, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [drawerOpen]);

  const handleLogout = () => {
    logout();
    closeAll();
    toast.success('লগআউট সফল হয়েছে');
    router.push('/');
  };

  const logo = imgUrl(shopInfo?.navLogo || shopInfo?.siteLogo);
  const phone = shopInfo?.phones?.find((p) => p.value)?.value;
  const offers = [
    offer?.giftEnabled && offer.giftProduct && offer.giftMinAmount ? `${taka(offer.giftMinAmount)}+ অর্ডারে ৭২ পৃষ্ঠার নোটবুক ফ্রি` : '',
    shipping ? `ঢাকায় ডেলিভারি ${taka(shipping.deliveryInDhaka)} থেকে` : '',
    shipping ? `ঢাকার বাইরে ${taka(shipping.deliveryOutsideDhaka)} থেকে` : '',
    'হাতে পেয়ে টাকা দিন',
  ].filter(Boolean);
  const cartCount = mounted ? items.reduce((n, i) => n + i.quantity, 0) : 0;
  const loggedIn = mounted && Boolean(token);

  const logoLink = (
    <Link href="/" className="bk-logo" aria-label={`${shopInfo?.siteName || 'Amol Books'} হোম`} onClick={() => setDrawerOpen(false)}>
      {logo ? <img src={logo} alt={shopInfo?.siteName || 'Amol Books'} width="148" height="180" /> : <span>Amol Books</span>}
    </Link>
  );

  return (
    <>
      <div className="bk-strip">
        <b>বিশেষ অফার</b>
        <div>
          {/* The second copy only keeps the loop seamless. */}
          {[false, true].map((copy) => <ul key={String(copy)} aria-hidden={copy || undefined}>{offers.map((text) => <li key={text}>{text}</li>)}</ul>)}
        </div>
      </div>

      <header ref={rootRef} className={`bk-top${hidden && !searching && !subjectsOpen && !accountOpen ? ' is-hidden' : ''}`}>
        <div className="bk-wrap bk-top-row">
          <button type="button" className="bk-icon bk-phone-only" onClick={() => setDrawerOpen(true)} aria-label="মেনু খুলুন"><IcMenu size={24} /></button>
          {logoLink}

          <HeaderSearch onOpen={setSearching} />

          <div className="bk-actions">
            {phone && <a className="bk-icon bk-ask-us" href={`tel:${phone.replace(/[^\d+]/g, '')}`} aria-label={`প্রশ্ন জিজ্ঞাসা, ফোন ${phone}`}><IcPhone size={21} /><span>প্রশ্ন জিজ্ঞাসা</span></a>}
            {loggedIn ? (
              <div className="bk-account" data-popover>
                <button type="button" className="bk-icon" onClick={() => setAccountOpen((v) => !v)} aria-expanded={accountOpen} aria-label="অ্যাকাউন্ট">
                  <IcUser size={22} /><span>{user?.name?.split(' ')[0] || 'অ্যাকাউন্ট'}</span>
                </button>
                {accountOpen && (
                  <div className="bk-menu">
                    <Link href="/account">অ্যাকাউন্ট</Link>
                    <Link href="/account/orders">আমার অর্ডার</Link>
                    <Link href="/account/wishlist">পছন্দের তালিকা</Link>
                    <button type="button" onClick={handleLogout}>লগআউট</button>
                  </div>
                )}
              </div>
            ) : (
              <Link href="/login" className="bk-icon" aria-label="লগইন"><IcUser size={22} /><span>লগইন</span></Link>
            )}
            <Link href="/cart" className="bk-icon bk-cart" aria-label={`কার্ট${cartCount ? `, ${cartCount}টি পণ্য` : ''}`}>
              <IcBag size={23} />
              {cartCount > 0 && <b key={cartCount}>{cartCount > 99 ? '99+' : cartCount}</b>}
              <span>{cartCount > 0 ? taka(cartTotal(items)) : 'কার্ট'}</span>
            </Link>
          </div>
        </div>

        <nav className="bk-nav" aria-label="বইয়ের বিষয়">
          <div className="bk-wrap">
            <div className="bk-nav-all bk-desk-only" data-popover>
              <button type="button" onClick={() => setSubjectsOpen((v) => !v)} aria-expanded={subjectsOpen}><IcMenu size={18} /> সব বিষয় <IcDown size={16} /></button>
              <div className="bk-mega" hidden={!subjectsOpen}>
                <div><b>বিষয়</b>{SUBJECTS.map((s) => <Link key={s.slug} href={subjectHref(s.slug)} onClick={closeAll}>{s.label}</Link>)}</div>
                <div><b>বিশেষ সংগ্রহ</b>{COLLECTION_LINKS.map((l) => <Link key={l.href} href={l.href} onClick={closeAll}>{l.label}</Link>)}</div>
                <div><b>আরও</b>{MORE_LINKS.map((l) => <Link key={l.href} href={l.href} onClick={closeAll}>{l.label}</Link>)}</div>
              </div>
            </div>
            <ul>
              {TOP_LINKS.map((l) => <li key={l.href}><Link href={l.href} aria-current={pathname === l.href ? 'page' : undefined}>{l.label}</Link></li>)}
              {SUBJECTS.map((s) => <li key={s.slug}><Link href={subjectHref(s.slug)}>{s.label}</Link></li>)}
            </ul>
          </div>
        </nav>
      </header>

      {/* Outside <header>: its hide-on-scroll transform must not contain the fixed drawer. */}
      <div className={`bk-scrim${drawerOpen ? ' is-open' : ''}`} onClick={() => setDrawerOpen(false)} aria-hidden="true" />
      <div className={`bk-drawer mobile-drawer${drawerOpen ? ' is-open' : ''}`} role="dialog" aria-modal="true" aria-label="মেনু" inert={!drawerOpen}>
        <div className="bk-drawer-head">
          {logoLink}
          <button type="button" className="bk-icon" onClick={() => setDrawerOpen(false)} aria-label="মেনু বন্ধ করুন"><IcClose size={24} /></button>
        </div>
        <nav aria-label="মোবাইল মেনু" onClick={(e) => { if ((e.target as Element).closest('a')) setDrawerOpen(false); }}>
          {TOP_LINKS.map((l) => <Link key={l.href} href={l.href} className="is-main">{l.label}<IcChevron size={16} /></Link>)}
          <b>বিষয়</b>
          <div className="bk-drawer-grid">{SUBJECTS.map((s) => <Link key={s.slug} href={subjectHref(s.slug)}>{s.label}</Link>)}</div>
          <b>বিশেষ সংগ্রহ</b>
          <div className="bk-drawer-grid">{COLLECTION_LINKS.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}</div>
          <b>আরও</b>
          <div className="bk-drawer-more">
            {MORE_LINKS.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}
            <Link href="/find-book-location">বই কোথায় পাবেন</Link>
          </div>
        </nav>
        <div className="bk-drawer-foot">
          {loggedIn ? (
            <>
              <Link href="/account/orders" className="bk-btn bk-btn--line">আমার অর্ডার</Link>
              <button type="button" onClick={handleLogout} className="bk-btn bk-btn--quiet">লগআউট</button>
            </>
          ) : (
            <>
              <Link href="/login" className="bk-btn bk-btn--line">লগইন</Link>
              <Link href="/registration" className="bk-btn bk-btn--quiet">নতুন অ্যাকাউন্ট</Link>
            </>
          )}
        </div>
      </div>
    </>
  );
}
