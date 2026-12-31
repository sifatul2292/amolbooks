'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from '@/components/common/Link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import OrderBill, { isPaid, paysCash, type FullOrder } from '@/components/account/OrderBill';
import OrderOtp from '@/components/shop/OrderOtp';
import { IcBag, IcCheck, IcPhone } from '@/components/shop/icons';
import api from '@/lib/api';
import { DELIVERY_DAYS } from '@/lib/delivery';
import { sendPurchase } from '@/lib/gtm';
import { ONLINE_PAYMENT, forgetPending, isOrderId, paymentPage } from '@/lib/onlinePayment';
import { askOtp, passOtp } from '@/lib/orderOtp';
import { taka } from '@/lib/product';
import { getShopInfo, whatsappUpdatesOn } from '@/lib/shopData';
import { useCartStore } from '@/store/useCartStore';

/** An order paid online empties the cart here, once: a cart filled later must stay. */
const emptyPaidCart = (id: string) => {
  const key = `paid_cart_${id}`;
  try {
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, '1');
  } catch { /* storage blocked */ }
  forgetPending();
  useCartStore.getState().clearCart();
};

function OrderSuccessContent() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const collection = useSearchParams().get('collection');
  const [order, setOrder] = useState<FullOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState(false);
  // Seconds until another code can be asked for; null when the thank-you page can be shown.
  const [otpWait, setOtpWait] = useState<number | null>(null);
  useEffect(() => { whatsappUpdatesOn().then(setWhatsapp); }, []);

  useEffect(() => { getShopInfo().then((v) => setPhone(v?.phones?.find((p) => p.value)?.value || '')).catch(() => {}); }, []);

  useEffect(() => {
    if (!isOrderId(id)) { setLoading(false); return; }
    let current = true;
    // Not after the order details below: on slow internet people leave before those arrive.
    sendPurchase(false);
    // Asked together with the order, so that nobody waits twice. A slow SMS service does not hold the
    // page: the step opens and the code comes when it comes.
    const otp = Promise.race([askOtp(id), new Promise<number>((done) => { setTimeout(() => done(60), 5000); })]);
    api.get(`/order/${id}`).then(async (res) => {
      const found: FullOrder | null = res.data?.data ?? null;
      if (!current || !found) return;
      if (found.paymentType === ONLINE_PAYMENT) {
        // Not paid is not a sale yet: no thank-you page and no Purchase event.
        if (!isPaid(found)) { router.replace(paymentPage(id, 'pending')); return; }
        // A collection page has its own small form; the cart was not part of that order.
        if (!collection) emptyPaidCart(id);
      }
      sendPurchase(true);
      const wait = paysCash(found) && found.customerConfirmation?.status !== 'confirmed' ? await otp : null;
      if (!current) return;
      setOtpWait(wait);
      setOrder(found);
    }).catch(() => {}).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [id, router, collection]);

  const callUs = phone && <a className="bk-btn bk-btn--line" href={`tel:${phone.replace(/[^\d+]/g, '')}`}><IcPhone size={18} />{phone}</a>;
  if (loading) return <main className="bk-wrap bk-empty" aria-busy="true"><span className="bk-spin" /><p>আপনার অর্ডার আনা হচ্ছে</p></main>;
  if (!order) {
    return (
      <main className="bk-wrap bk-empty">
        <IcBag size={34} />
        <h1>অর্ডারের বিস্তারিত দেখানো গেল না</h1>
        <p className="bk-muted">অর্ডার করে থাকলে আবার করার দরকার নেই। খোঁজ নিতে আমাদের ফোন করুন।</p>
        {callUs}
        <Link href="/product-list" className="bk-btn bk-btn--quiet">বই দেখুন</Link>
      </main>
    );
  }

  if (otpWait !== null) {
    return (
      <OrderOtp id={id} phone={order.phoneNo} firstWait={otpWait} onDone={(confirmed) => {
        if (confirmed) setOrder({ ...order, customerConfirmation: { status: 'confirmed', via: 'otp' } });
        else passOtp(id);
        setOtpWait(null);
        window.scrollTo(0, 0);
      }} />
    );
  }

  const cash = paysCash(order);
  const confirmed = order.customerConfirmation?.status === 'confirmed';
  return (
    <main className="bk-wrap">
      <section className="bk-thanks">
        <span><IcCheck size={34} /></span>
        <h1>{confirmed ? 'ধন্যবাদ, অর্ডার কনফার্ম হয়েছে' : 'ধন্যবাদ, অর্ডারটি পেয়েছি'}</h1>
        <p>অর্ডার নম্বর <b>{order.orderId}</b></p>
        {isPaid(order) && <p className="bk-paid"><IcCheck size={18} />{taka(order.paidAmount || order.grandTotal || 0)} পরিশোধিত{order.paymentFinancialEntity && ` (${order.paymentFinancialEntity})`}</p>}
      </section>

      <div className="bk-co-grid bk-co-grid--done">
        <section className="bk-next">
          <h2>এরপর যা হবে</h2>
          <ol>
            <li><b>{confirmed ? 'অর্ডার কনফার্ম হয়েছে' : 'আমরা যোগাযোগ করব'}</b><span>{confirmed ? 'ফোনে আলাদা করে কনফার্ম করতে হবে না।' : `${order.phoneNo} নম্বরে।`}{whatsapp && ' অর্ডারের আপডেট এই নম্বরের WhatsApp-এ যাবে।'}</span></li>
            <li><b>বই পাঠানো হবে</b><span>ঢাকায় {DELIVERY_DAYS.inside}, ঢাকার বাইরে {DELIVERY_DAYS.outside}।</span></li>
            <li><b>{cash ? 'হাতে পেয়ে টাকা দেবেন' : 'বই হাতে পাবেন'}</b><span>{cash ? `ডেলিভারির সময় ${taka(order.grandTotal || 0)} দেবেন।` : 'টাকা দেওয়া হয়ে গেছে, কুরিয়ারকে আর কিছু দিতে হবে না।'}</span></li>
          </ol>
          <dl className="bk-to">
            <div><dt>নাম</dt><dd>{order.name}</dd></div>
            <div><dt>মোবাইল</dt><dd>{order.phoneNo}</dd></div>
            {order.email && <div><dt>ইমেইল</dt><dd>{order.email}</dd></div>}
            <div><dt>ঠিকানা</dt><dd>{order.shippingAddress}</dd></div>
          </dl>
          {callUs && <p className="bk-to-help">কিছু বদলাতে হলে এখনই জানান {callUs}</p>}
        </section>
        <OrderBill order={order} />
      </div>
      <p className="bk-more-go"><Link href="/order-track" className="bk-btn bk-btn--line">অর্ডারের খোঁজ নিন</Link><Link href="/product-list" className="bk-btn bk-btn--go">আরও বই দেখুন</Link></p>
    </main>
  );
}

export default function OrderSuccessPage() {
  return (
    <div className="bk bk-co">
      <Header />
      <Suspense fallback={<main className="bk-wrap bk-empty" aria-busy="true"><span className="bk-spin" /></main>}>
        <OrderSuccessContent />
      </Suspense>
      <Footer />
    </div>
  );
}
