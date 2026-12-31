'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useCooldown } from '@/components/account/useCooldown';
import Field from '@/components/shop/Field';
import { askAgain, confirmOtp } from '@/lib/orderOtp';
import { bnNum } from '@/lib/product';

const digits = (raw: string) => raw.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/\D/g, '').slice(0, 4);

/** Between placing a cash order and the thank-you page. Leaving it without a code is always possible. */
export default function OrderOtp({ id, phone, firstWait, onDone }: { id: string; phone?: string; firstWait: number; onDone: (confirmed: boolean) => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [wait, startWait] = useCooldown();
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { startWait(firstWait); window.scrollTo(0, 0); box.current?.focus({ preventScroll: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const check = async (typed: string) => {
    if (busy) return;
    if (typed.length !== 4) { setError('SMS-এ পাওয়া ৪ সংখ্যার OTP লিখুন'); box.current?.focus(); return; }
    setBusy(true);
    setError('');
    try { await confirmOtp(id, typed); onDone(true); }
    catch (e) { setError((e as Error).message); setBusy(false); box.current?.select(); }
  };
  const again = async () => {
    setBusy(true);
    setError('');
    try { startWait(await askAgain(id)); setCode(''); }
    catch (e) { setError((e as Error).message); }
    setBusy(false);
    box.current?.focus();
  };

  return (
    <main className="bk-wrap">
      <form className="bk-panel bk-otp" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); check(code); }}>
        <h1>অর্ডার কনফার্ম করতে OTP দিন</h1>
        <p>আপনার অর্ডার আমরা পেয়েছি। <b>{phone}</b> নম্বরে SMS-এ ৪ সংখ্যার একটি কোড পাঠানো হয়েছে।</p>
        <Field id="otp-code" label="OTP কোড" error={error}>
          <input
            ref={box} id="otp-code" className="bk-code" inputMode="numeric" autoComplete="one-time-code" enterKeyHint="done"
            value={code} readOnly={busy} aria-invalid={Boolean(error) || undefined} aria-describedby={error ? 'otp-code-note' : undefined}
            onChange={(e) => { const next = digits(e.target.value); setCode(next); setError(''); if (next.length === 4 && next !== code) check(next); }}
          />
        </Field>
        <button type="submit" className="bk-btn bk-btn--go" disabled={busy}>{busy ? <><span className="bk-spin" />একটু অপেক্ষা করুন</> : 'অর্ডার কনফার্ম করুন'}</button>
        <div className="bk-auth-two">
          <button type="button" className="bk-text-btn" disabled={wait > 0 || busy} onClick={again}>{wait > 0 ? `আবার পাঠান (${bnNum(wait)})` : 'কোড আবার পাঠান'}</button>
          <button type="button" className="bk-text-btn" onClick={() => onDone(false)}>OTP ছাড়াই এগিয়ে যান</button>
        </div>
      </form>
    </main>
  );
}
