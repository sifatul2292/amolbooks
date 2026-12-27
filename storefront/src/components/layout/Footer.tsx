'use client';

import Link from '@/components/common/Link';
import { useState, useEffect } from 'react';
import { ShopInfo } from '@/types';
import { imgUrl } from '@/lib/api';
import { getShopInfo } from '@/lib/shopData';
import { onlinePaymentOn } from '@/lib/onlinePayment';
import { SUBJECTS, subjectHref } from '@/lib/subjects';
import { IcWhatsApp } from '@/components/shop/icons';
import { FaFacebookF, FaYoutube, FaInstagram } from 'react-icons/fa';

// Footer remounts with every page; keep its data for the session.
let shopMemo: ShopInfo | null = null;

const QUICK_LINKS = [
  { href: '/product-list', label: 'সকল বই' },
  { href: '/special-package', label: 'বইয়ের প্যাকেজ' },
  { href: '/islamic-books', label: 'বই বাছাইয়ের সহায়িকা' },
  { href: '/offers', label: 'ছাড়ের বই' },
  { href: '/author-list', label: 'লেখক' },
  { href: '/publisher-list', label: 'প্রকাশনী' },
  { href: '/blogs', label: 'ব্লগ' },
  { href: '/account/wishlist', label: 'উইশলিস্ট' },
  { href: '/activities', label: 'আমাদের কার্যক্রম' },
  { href: '/manuscript-submission', label: 'পাণ্ডুলিপি জমা দিন' },
];

const SERVICE_LINKS = [
  { href: '/order-track', label: 'অর্ডার ট্র্যাক করুন' },
  { href: '/pages/how-to-order-website', label: 'কীভাবে অর্ডার করবেন?' },
  { href: '/pages/about-us', label: 'আমাদের সম্পর্কে' },
  { href: '/pages/delivery-policy', label: 'ডেলিভারি নীতি' },
  { href: '/pages/method-of-payment', label: 'মূল্য পরিশোধ পদ্ধতি' },
  { href: '/pages/return-&-refund-policy', label: 'পণ্য ফেরত ও পরিবর্তন নীতি' },
  { href: '/pages/refund-policy', label: 'মূল্য ফেরতনীতি' },
  { href: '/pages/privacy-policy', label: 'তথ্য সংরক্ষণ নীতি' },
  { href: '/pages/terms-&-conditions', label: 'ব্যবহারের শর্তাবলি' },
  { href: '/find-book-location', label: 'বই কোথায় পাবেন' },
];

const mainValue = (list?: { value: string }[]) => list?.[0]?.value;

export default function Footer() {
  const [shopInfo, setShopInfo] = useState<ShopInfo | null>(shopMemo);

  useEffect(() => {
    getShopInfo().then((v) => { if (v) { shopMemo = v; setShopInfo(v); } });
  }, []);

  const [online, setOnline] = useState(false);
  useEffect(() => { onlinePaymentOn().then(setOnline); }, []);
  const phone = mainValue(shopInfo?.phones);
  const email = mainValue(shopInfo?.emails);
  const address = mainValue(shopInfo?.addresses);
  const social = (name: string) => shopInfo?.socialLinks?.find((s) => s.value?.includes(name))?.value;
  const siteName = shopInfo?.siteName || 'Amol Books';
  const logo = shopInfo?.navLogo || shopInfo?.siteLogo;
  const socials = [
    { href: social('facebook'), label: 'Facebook', Icon: FaFacebookF },
    { href: social('youtube'), label: 'YouTube', Icon: FaYoutube },
    { href: social('instagram'), label: 'Instagram', Icon: FaInstagram },
  ].filter((s) => s.href);
  return (
    <footer className="bk-foot">
      <div className="bk-wrap bk-foot-grid">
        <div className="bk-foot-brand">
          <Link href="/" className="bk-logo" aria-label={`${siteName} হোম`}>
            {logo ? <img src={imgUrl(logo)!} alt={siteName} width="148" height="180" loading="lazy" /> : <span>{siteName}</span>}
          </Link>
          {shopInfo?.shortDescription && <p>{shopInfo.shortDescription}</p>}
          {socials.length > 0 && (
            <div className="bk-social">
              {socials.map(({ href, label, Icon }) => <a key={label} href={href!} target="_blank" rel="noopener noreferrer" aria-label={label}><Icon /></a>)}
            </div>
          )}
        </div>
        <div>
          <h3>বিষয়</h3>
          <ul>{SUBJECTS.slice(0, 7).map((s) => <li key={s.slug}><Link href={subjectHref(s.slug)}>{s.label}</Link></li>)}</ul>
        </div>
        <div>
          <h3>দোকান</h3>
          <ul>{QUICK_LINKS.map((l) => <li key={l.href}><Link href={l.href}>{l.label}</Link></li>)}</ul>
        </div>
        <div>
          <h3>গ্রাহক সেবা</h3>
          <ul>{SERVICE_LINKS.map((l) => <li key={l.href}><Link href={l.href}>{l.label}</Link></li>)}</ul>
        </div>
        <div>
          <h3>যোগাযোগ</h3>
          <ul>
            {phone && <li><a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a></li>}
            <li><a href="https://wa.me/8801893058682" target="_blank" rel="noopener noreferrer" className="bk-foot-wa"><IcWhatsApp size={17} /> WhatsApp</a></li>
            {email && <li><a href={`mailto:${email}`}>{email}</a></li>}
            {address && <li>{address}</li>}
            <li><Link href="/contact-us">মেসেজ পাঠান</Link></li>
          </ul>
        </div>
      </div>
      <div className="bk-wrap bk-foot-end"><p>© {new Date().getFullYear()} {siteName}. সর্বস্বত্ব সংরক্ষিত।</p><p className="bk-foot-pay">ক্যাশ অন ডেলিভারি{online && <img src="/images/eps-pay-with.png" width={264} height={48} alt="বিকাশ, নগদ, রকেট, Visa, Mastercard ও American Express" loading="lazy" />}</p></div>
    </footer>
  );
}
