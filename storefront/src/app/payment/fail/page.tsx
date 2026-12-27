'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from '@/components/common/Link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { IcCash, IcPhone } from '@/components/shop/icons';
import { getPaymentStatus, isOrderId, payStateOf, retryPayment, type PayState, type PaymentStatus } from '@/lib/onlinePayment';
import { taka } from '@/lib/product';
import { getShopInfo } from '@/lib/shopData';

type OpenState = Exclude<PayState, 'paid'>;

const TEXT: Record<OpenState, { title: string; body: string; retry: boolean }> = {
  failed: { title: 'পেমেন্ট সম্পন্ন হয়নি', body: 'অর্ডারটি আমাদের কাছে আছে, কিন্তু টাকা পরিশোধ হয়নি। আবার চেষ্টা করুন, অথবা আমরা ফোন করে অর্ডারটি নিশ্চিত করব।', retry: true },
  cancelled: { title: 'পেমেন্ট বাতিল করা হয়েছে', body: 'অর্ডারটি আমাদের কাছে আছে, কিন্তু টাকা পরিশোধ হয়নি। চাইলে এখনই আবার পেমেন্ট করুন, অথবা আমরা ফোন করে অর্ডারটি নিশ্চিত করব।', retry: true },
  init_failed: { title: 'পেমেন্ট পেজ খোলা যায়নি', body: 'অর্ডারটি আমাদের কাছে আছে। একটু পরে আবার পেমেন্ট করুন, অথবা আমরা ফোন করে অর্ডারটি নিশ্চিত করব।', retry: true },
  pending: { title: 'পেমেন্ট যাচাই করা হচ্ছে', body: 'টাকা কেটে গিয়ে থাকলে চিন্তা করবেন না। পেমেন্ট নিশ্চিত হলেই এই পেজ নিজে থেকে বদলে যাবে।', retry: false },
  review: { title: 'পেমেন্টটি আমরা মিলিয়ে দেখছি', body: 'আপনার পেমেন্টের তথ্য মিলিয়ে দেখা হচ্ছে। শিগগিরই আমরা আপনার সঙ্গে যোগাযোগ করব।', retry: false },
};

const CHECK_EVERY_MS = 5000;
const MAX_CHECKS = 24;

function PaymentResult() {
  const router = useRouter();
  const params = useSearchParams();
  const orderId = params.get('order');
  const asked = params.get('state') as OpenState;
  const [state, setState] = useState<OpenState>(TEXT[asked] ? asked : 'failed');
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [slow, setSlow] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [phone, setPhone] = useState('');

  useEffect(() => { getShopInfo().then((v) => setPhone(v?.phones?.find((p) => p.value)?.value || '')).catch(() => {}); }, []);

  // The address only says how the shopper came back; the server knows whether it was paid.
  useEffect(() => {
    if (!isOrderId(orderId)) return;
    let timer = 0;
    let checks = 0;
    let gone = false;
    const check = async () => {
      let current: OpenState | null = null;
      try {
        const next = await getPaymentStatus(orderId);
        if (gone) return;
        const now = payStateOf(next);
        if (now === 'paid') { router.replace(`/checkout/order-success/${orderId}?payment=paid`); return; }
        current = now;
        setStatus(next);
        setState(now);
      } catch { if (gone) return; }
      checks += 1;
      if (current && current !== 'pending') return;
      if (checks < MAX_CHECKS) timer = window.setTimeout(check, CHECK_EVERY_MS);
      else setSlow(true);
    };
    check();
    return () => { gone = true; window.clearTimeout(timer); };
  }, [orderId, router]);

  // Coming back with the browser's Back button must not leave the button stuck.
  useEffect(() => {
    const back = (e: PageTransitionEvent) => { if (e.persisted) setOpening(false); };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

  const payAgain = async () => {
    if (!isOrderId(orderId)) return;
    setOpening(true);
    setError('');
    try {
      await retryPayment(orderId);
    } catch (err) {
      setOpening(false);
      setError((err as { response?: { status?: number } }).response?.status === 429 ? 'অনেকবার চেষ্টা হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।' : 'এখন পেমেন্ট পেজ খোলা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন, অথবা আমাদের ফোন করুন।');
    }
  };

  const text = TEXT[state];
  // Still 'initiated' after two minutes: the shopper left the payment page without paying.
  const leftUnpaid = slow && status?.paymentGatewayStatus === 'initiated';
  const canRetry = (text.retry || leftUnpaid) && isOrderId(orderId);
  return (
    <main className="bk-wrap bk-empty bk-payresult" data-state={state}>
      {state === 'pending' && !slow ? <span className="bk-spin" /> : <IcCash size={34} />}
      <div role="status">
        <h1>{text.title}</h1>
        {status && <p className="bk-payresult-order">অর্ডার নম্বর <b>{status.orderId}</b>, মোট <b>{taka(status.amount || 0)}</b></p>}
        <p className="bk-muted">{slow && state === 'pending' ? 'যাচাই শেষ হতে সময় লাগছে। নিশ্চিত হলে আমরা আপনাকে জানাব। দরকার হলে ফোন করুন।' : text.body}</p>
      </div>
      {canRetry && (
        <button type="button" className="bk-btn bk-btn--go" onClick={payAgain} disabled={opening}>
          {opening ? <><span className="bk-spin" />পেমেন্ট পেজ খোলা হচ্ছে</> : 'আবার পেমেন্ট করুন'}
        </button>
      )}
      {error && <p className="bk-payresult-error" role="alert">{error}</p>}
      {phone && <a className="bk-btn bk-btn--line" href={`tel:${phone.replace(/[^\d+]/g, '')}`}><IcPhone size={18} />{phone}</a>}
      <Link href="/" className="bk-btn bk-btn--quiet">হোমে ফিরে যান</Link>
    </main>
  );
}

export default function PaymentFailPage() {
  return (
    <div className="bk">
      <Header />
      <Suspense fallback={<main className="bk-wrap bk-empty" aria-busy="true"><span className="bk-spin" /></main>}>
        <PaymentResult />
      </Suspense>
      <Footer />
    </div>
  );
}
