'use client';

import Link from '@/components/common/Link';
import { useEffect, useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import OrderSteps from '@/components/account/OrderSteps';
import { useCooldown } from '@/components/account/useCooldown';
import ConfirmDialog, { type Question } from '@/components/shop/ConfirmDialog';
import Field from '@/components/shop/Field';
import { cleanPhone, isMobile } from '@/lib/delivery';
import { cancelGuestOrder, endSession, GuestError, listGuestOrders, requestCode, savedSession, saveSession, verifyCode, type GuestOrder, type GuestSession } from '@/lib/guestOrders';
import { dayOf, statusOf } from '@/lib/orderStatus';
import { bnNum, taka } from '@/lib/product';

const digits = (raw: string) => raw.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/\D/g, '').slice(0, 6);

export default function TrackOrders() {
  const [session, setSession] = useState<GuestSession | null>(null);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [orders, setOrders] = useState<GuestOrder[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [wait, startWait] = useCooldown();

  const leave = () => { saveSession(null); setSession(null); setOrders(null); setSent(false); setCode(''); };
  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try { await job(); }
    catch (e) {
      setError(e instanceof Error ? e.message : '');
      if (e instanceof GuestError && e.status === 401 && session) leave();
    }
    setBusy(false);
  };
  const load = (s: GuestSession, cursor?: string | null) => run(async () => {
    const page = await listGuestOrders(s, cursor);
    setOrders((before) => (cursor ? [...(before || []), ...page.data] : page.data));
    setNext(page.nextCursor);
  });

  useEffect(() => {
    const s = savedSession();
    if (s) { setSession(s); load(s); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const askCode = () => {
    if (!isMobile(phone)) { setError('নম্বরটি ০১ দিয়ে শুরু ১১ সংখ্যার হতে হবে'); return; }
    run(async () => {
      const res = await requestCode(phone);
      setSent(true);
      startWait();
      // Only a test server sends the code back.
      if (res.developmentCode) setCode(res.developmentCode);
    });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!sent) { askCode(); return; }
    if (code.length !== 6) { setError('SMS-এ পাওয়া ৬ সংখ্যার কোডটি লিখুন'); return; }
    run(async () => {
      const s = await verifyCode(phone, code);
      saveSession(s);
      setSession(s);
      await load(s);
    });
  };
  const askCancel = (o: GuestOrder) => setQuestion({
    title: 'অর্ডারটি বাতিল করবেন?', subject: `অর্ডার নম্বর ${o.orderId}`, yes: 'হ্যাঁ, বাতিল করুন',
    onYes: () => run(async () => { await cancelGuestOrder(session!, o._id, 'Customer request'); toast.success('অর্ডার বাতিল হয়েছে'); await load(session!); }),
  });

  if (!session) {
    return (
      <form className="bk-panel bk-track" onSubmit={submit} noValidate>
        {!sent ? (
          <Field id="tr-phone" label="মোবাইল নম্বর" hint="এই নম্বরে একটি কোড যাবে।"><input id="tr-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" value={phone} onChange={(e) => setPhone(cleanPhone(e.target.value))} /></Field>
        ) : (
          <Field id="tr-code" label="কোড" hint={`${phone} নম্বরে পাঠানো হয়েছে। মেয়াদ ৫ মিনিট।`}><input id="tr-code" className="bk-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(digits(e.target.value))} /></Field>
        )}
        {error && <p className="bk-form-error" role="alert">{error}</p>}
        <button type="submit" className="bk-btn bk-btn--go" disabled={busy}>{busy ? 'একটু অপেক্ষা করুন' : sent ? 'অর্ডার দেখুন' : 'কোড পাঠান'}</button>
        {sent && (
          <div className="bk-auth-two">
            <button type="button" className="bk-text-btn" onClick={() => { setSent(false); setCode(''); setError(''); }}>নম্বর বদলান</button>
            <button type="button" className="bk-text-btn" disabled={wait > 0 || busy} onClick={askCode}>{wait > 0 ? `আবার পাঠান (${bnNum(wait)})` : 'আবার পাঠান'}</button>
          </div>
        )}
      </form>
    );
  }

  return (
    <>
      <p className="bk-track-who">{session.phoneNo} নম্বরের অর্ডার <button type="button" className="bk-text-btn" onClick={() => { endSession(session); leave(); }}>অন্য নম্বর দেখুন</button></p>
      {error && <p className="bk-form-error" role="alert">{error}</p>}
      {!orders && <span className="bk-ghost bk-ghost--row" />}
      {orders?.length === 0 && <div className="bk-empty"><h2>এই নম্বরে কোনো অর্ডার নেই</h2><Link href="/product-list" className="bk-btn bk-btn--go">বই দেখুন</Link></div>}
      <div className="bk-track-list">
        {orders?.map((o) => {
          const status = statusOf(o.orderStatus);
          return (
            <article key={o._id} className="bk-panel">
              <h2>অর্ডার {o.orderId} <em className={`bk-badge is-${status.tone}`}>{status.label}</em></h2>
              <OrderSteps status={o.orderStatus} />
              <ul>{o.items.map((i, n) => <li key={n}>{i.name} × {bnNum(i.quantity || 1)}</li>)}</ul>
              <p><b>মোট {taka(o.grandTotal)}</b> <span className="bk-muted">ডেলিভারি {taka(o.deliveryCharge || 0)} সহ, {dayOf(o.createdAt)}</span></p>
              {o.refundReviewRequired && <p className="bk-note">টাকা ফেরতের জন্য আমাদের সঙ্গে যোগাযোগ করুন। ফেরত এখনো নিশ্চিত হয়নি।</p>}
              {o.canCancel && <button type="button" className="bk-text-btn" disabled={busy} onClick={() => askCancel(o)}>অর্ডার বাতিল করুন</button>}
            </article>
          );
        })}
      </div>
      {next && <button type="button" className="bk-btn bk-btn--line" disabled={busy} onClick={() => load(session, next)}>আরও অর্ডার দেখুন</button>}
      <ConfirmDialog question={question} onClose={() => setQuestion(null)} />
    </>
  );
}
