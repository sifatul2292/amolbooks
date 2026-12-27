'use client';

import Link from '@/components/common/Link';
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import BookCard from '@/components/shop/BookCard';
import BookCover from '@/components/shop/BookCover';
import ConfirmDialog, { type Question } from '@/components/shop/ConfirmDialog';
import GiftBooks from '@/components/shop/GiftBooks';
import GiftNote from '@/components/shop/GiftNote';
import RecentBooks from '@/components/shop/RecentBooks';
import Shelf, { ShelfHead } from '@/components/shop/Shelf';
import { IcBag, IcCash, IcCheck, IcGift, IcMinus, IcPlus, IcReturn, IcShield, IcTrash } from '@/components/shop/icons';
import { hasFreeDelivery } from '@/lib/freeDelivery';
import { trackCart, trackRemove } from '@/lib/gtm';
import { onlinePaymentOn } from '@/lib/onlinePayment';
import { bnNum, coverImage, discountPercent, firstOf, isInStock, listPrice, productHref, sellingPrice, taka } from '@/lib/product';
import { findBooks, getShipping } from '@/lib/shopData';
import { useFreshCart } from '@/lib/useFreshCart';
import { useGift } from '@/lib/useGift';
import { cartCount, cartTotal, useCartStore } from '@/store/useCartStore';
import type { Product, ShippingCharge } from '@/types';

/** Best sellers that are not in the cart yet. */
function PopularBooks({ skip }: { skip: string[] }) {
  const [books, setBooks] = useState<Product[]>([]);
  useEffect(() => { findBooks({}, { limit: 24, sort: { totalSold: -1 } }).then((list) => setBooks(list.filter(isInStock))).catch(() => {}); }, []);
  const shown = books.filter((b) => !skip.includes(b._id)).slice(0, 12);
  if (shown.length === 0) return null;
  return (
    <section className="bk-sec">
      <ShelfHead title="জনপ্রিয় কিছু বই দেখুন" href="/product-list?sort=popular" />
      <Shelf label="জনপ্রিয় বই">{shown.map((b) => <BookCard key={b._id} product={b} />)}</Shelf>
    </section>
  );
}

function EmptyCart() {
  return (
    <div className="bk">
      <Header />
      <main className="bk-wrap">
        <div className="bk-empty">
          <IcBag size={34} />
          <h1>কার্টে এখনো কোনো বই নেই</h1>
          <p className="bk-muted">পছন্দের বই কার্টে নিলে এখান থেকে অর্ডার করতে পারবেন।</p>
          <Link href="/product-list" className="bk-btn bk-btn--go">বই দেখুন</Link>
        </div>
        <RecentBooks skip={[]} />
        <PopularBooks skip={[]} />
      </main>
      <Footer />
    </div>
  );
}

export default function CartPage() {
  const { items, updateQuantity, removeItem, clearCart } = useCartStore();
  const [shipping, setShipping] = useState<ShippingCharge | null>(null);
  const [mounted, setMounted] = useState(false);
  const [question, setQuestion] = useState<Question | null>(null);
  const cartTracked = useRef(false);
  const [online, setOnline] = useState(false);
  useFreshCart(mounted);
  const gift = useGift(items);

  useEffect(() => {
    setMounted(true);
    document.title = 'কার্ট | Amolbooks';
    getShipping().then(setShipping).catch(() => {});
    onlinePaymentOn().then(setOnline);
  }, []);

  // Once per visit. The saved cart arrives after the first render when /cart is opened directly.
  useEffect(() => {
    if (!mounted || cartTracked.current) return;
    cartTracked.current = true;
    if (items.length === 0) return;
    trackCart(items);
  }, [mounted, items]);

  if (!mounted) return <div className="bk"><Header /><main className="bk-wrap bk-empty" aria-busy="true"><span className="bk-ghost bk-ghost--page" /></main><Footer /></div>;
  if (items.length === 0) return <EmptyCart />;

  const subtotal = cartTotal(items);
  const freeDelivery = hasFreeDelivery(items);
  const count = cartCount(items);
  const inCart = items.map((i) => i._id);
  const saved = items.reduce((s, i) => s + (listPrice(i.product) - sellingPrice(i.product)) * i.quantity, 0);

  const remove = (product: Product, quantity: number) => {
    removeItem(product._id);
    trackRemove(product, quantity);
    toast.success('কার্ট থেকে সরানো হয়েছে');
  };
  const askRemove = (product: Product, quantity: number) => setQuestion({
    title: 'কার্ট থেকে সরাবেন?', subject: product.name, image: coverImage(product), yes: 'হ্যাঁ, সরান', onYes: () => remove(product, quantity),
  });
  const oneLess = (product: Product, quantity: number) => { updateQuantity(product._id, quantity - 1); trackRemove(product, 1); };
  const askClear = () => setQuestion({
    title: 'কার্টের সব বই সরাবেন?', subject: `${bnNum(count)}টি বই সরে যাবে।`, yes: 'হ্যাঁ, সব সরান',
    onYes: () => { clearCart(); items.forEach((i) => trackRemove(i.product, i.quantity)); },
  });

  return (
    <div className="bk bk-co">
      <Header />
      <main className="bk-wrap">
        <div className="bk-co-head">
          <h1>আপনার কার্ট</h1>
          <Link href="/product-list">আরও কিনুন</Link>
        </div>

        {gift && (
          <section className="bk-gift-box" aria-label="ফ্রি নোটবুক অফার">
            <GiftNote gift={gift} />
            {!gift.earned && <GiftBooks skip={[...inCart, gift.product._id]} />}
          </section>
        )}

        <div className="bk-co-grid bk-co-grid--cart">
          <section className="bk-co-items" aria-label="কার্টের বই">
            <h2>{bnNum(count)}টি বই</h2>
            <ul>
              {items.map(({ product, quantity }) => (
                <li key={product._id} className="bk-cart-row">
                  <Link href={productHref(product)} tabIndex={-1} aria-hidden="true"><BookCover src={coverImage(product)} title={product.name} sizes="90px" decorative /></Link>
                  <div>
                    <Link href={productHref(product)}><b>{product.name}</b></Link>
                    <small>{product.isPackage ? 'বইয়ের প্যাকেজ' : firstOf(product.author)?.name}</small>
                    <p className="bk-price"><b>{taka(sellingPrice(product))}</b>{listPrice(product) > sellingPrice(product) && <><s>{taka(listPrice(product))}</s><span>{bnNum(discountPercent(product))}% ছাড়</span></>}</p>
                    <div>
                      <span className="bk-qty bk-qty--small" role="group" aria-label={`${product.name}, কয়টি`}>
                        <button type="button" onClick={() => (quantity > 1 ? oneLess(product, quantity) : askRemove(product, quantity))} aria-label={quantity > 1 ? 'একটি কমান' : 'সরান'}><IcMinus size={16} /></button>
                        <output aria-live="polite">{bnNum(quantity)}</output>
                        <button type="button" onClick={() => updateQuantity(product._id, quantity + 1)} aria-label="একটি বাড়ান"><IcPlus size={16} /></button>
                      </span>
                      <button type="button" className="bk-remove" onClick={() => askRemove(product, quantity)} aria-label={`${product.name} সরান`}><IcTrash size={18} />সরান</button>
                    </div>
                  </div>
                  <em>{taka(sellingPrice(product) * quantity)}</em>
                </li>
              ))}
              {gift?.earned && (
                <li className="bk-cart-row is-gift">
                  <Link href={productHref(gift.product)} tabIndex={-1} aria-hidden="true"><BookCover src={gift.product.image} title="ফ্রি নোটবুক" sizes="90px" decorative /></Link>
                  <div><Link href={productHref(gift.product)}><b>{gift.product.name}</b></Link><small>ফ্রি উপহার · ৭২ পৃষ্ঠা</small></div>
                  <em>ফ্রি</em>
                </li>
              )}
            </ul>
            <p className="bk-cart-more">
              <Link href="/product-list" className="bk-btn bk-btn--line">আরও কিনুন</Link>
              {items.length > 1 && <button type="button" className="bk-text-btn" onClick={askClear}>সব সরান</button>}
            </p>
          </section>

          <section className="bk-co-total" aria-label="মোট হিসাব">
            <h2>মোট হিসাব</h2>
            <dl>
              {saved > 0 && <div><dt>মুদ্রিত দাম</dt><dd><s>{taka(subtotal + saved)}</s></dd></div>}
              <div><dt>বইয়ের দাম</dt><dd>{taka(subtotal)}</dd></div>
              {freeDelivery && <div><dt>ডেলিভারি, সারাদেশে</dt><dd>ফ্রি</dd></div>}
            </dl>
            {saved > 0 && <p className="bk-saved"><IcCheck size={18} />ছাড়ে {taka(saved)} বেঁচেছে</p>}
            {shipping && !freeDelivery && <p className="bk-note">ডেলিভারি ঢাকায় {taka(shipping.deliveryInDhaka)} থেকে, ঢাকার বাইরে {taka(shipping.deliveryOutsideDhaka)} থেকে। পরের ধাপে ঠিকানা দিলে যোগ হবে।</p>}
            <p className="bk-cod"><IcCash size={24} /><span><b>ক্যাশ অন ডেলিভারি</b>বই হাতে পেয়ে টাকা দেবেন।{online && ' চাইলে বিকাশ, নগদ, রকেট বা কার্ডেও দিতে পারবেন।'}</span></p>
            <div className="bk-paybar">
              <p>{taka(subtotal)}<small>{freeDelivery ? 'ডেলিভারি ফ্রি' : 'ডেলিভারি ছাড়া'}</small></p>
              {online && <Link href="/checkout?gift=1" className="bk-paybar-gift"><IcGift size={20} />গিফট পাঠান</Link>}
              <Link href="/checkout" className="bk-btn bk-btn--go">অর্ডার করতে এগিয়ে যান</Link>
            </div>
            {/* A gift is paid for online, so this needs online payment to be on. */}
            {online && <Link href="/checkout?gift=1" className="bk-gift-start"><IcGift size={22} /><span><b>উপহার হিসেবে পাঠান</b>প্রিয়জনের ঠিকানায়, আপনার নাম ও বার্তাসহ</span></Link>}
            <ul className="bk-trust" aria-label="কেনাকাটার সুবিধা">
              <li><IcCash size={20} />পণ্য হাতে পেয়ে মূল্য পরিশোধের সুবিধা</li>
              <li><IcReturn size={20} />৭ দিনের মধ্যে পণ্য পরিবর্তনের সুযোগ</li>
              <li><IcShield size={20} />ত্রুটিযুক্ত পণ্যে মূল্য ফেরতের নিশ্চয়তা</li>
              <li><IcCheck size={20} />শতভাগ অরিজিনাল পণ্য</li>
            </ul>
          </section>
        </div>
        <PopularBooks skip={inCart} />
        <RecentBooks skip={inCart} />
      </main>
      <ConfirmDialog question={question} onClose={() => setQuestion(null)} />
      <Footer />
    </div>
  );
}
