'use client';

import Link from '@/components/common/Link';
import { useEffect, useState, type FormEvent } from 'react';
import AuthPage from '@/components/account/AuthPage';
import PasswordInput from '@/components/account/PasswordInput';
import { useCooldown } from '@/components/account/useCooldown';
import Field from '@/components/shop/Field';
import api from '@/lib/api';
import { bnNum } from '@/lib/product';
import { goodPassword, isEmail, usernameOf } from '@/lib/signIn';

type Step = 'who' | 'code' | 'password' | 'done';

export default function ResetPasswordPage() {
  const [step, setStep] = useState<Step>('who');
  const [who, setWho] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [proof, setProof] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, startWait] = useCooldown();
  useEffect(() => { document.title = 'পাসওয়ার্ড বদলান | Amolbooks'; }, []);

  const username = usernameOf(who);
  const byEmail = isEmail(username);
  const suffix = byEmail ? '-with-email' : '';
  const person = byEmail ? { email: username } : { phoneNo: username };
  const run = async (job: () => Promise<void>, sorry: string) => {
    setBusy(true);
    setError('');
    try { await job(); }
    catch (e) { setError((e as { response?: { status?: number } }).response?.status === 429 ? 'অনেকবার চেষ্টা হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।' : sorry); }
    setBusy(false);
  };

  const sendCode = () => {
    if (!username) { setError('মোবাইল নম্বর বা ইমেইল ঠিক করে লিখুন'); return; }
    run(async () => {
      const res = await api.post(`/otp/generate-otp${suffix}`, person);
      if (!res.data?.success) throw new Error();
      setStep('code');
      startWait();
    }, 'কোড পাঠানো গেল না। একটু পরে আবার চেষ্টা করুন।');
  };
  const checkCode = () => {
    if (code.length !== 6) { setError('৬ সংখ্যার কোডটি লিখুন'); return; }
    run(async () => {
      const res = await api.post(`/otp/validate-otp${suffix}`, { ...person, code });
      if (!res.data?.success || !res.data.data?.resetToken) throw new Error();
      setProof(res.data.data.resetToken);
      setStep('password');
    }, 'কোডটি মেলেনি বা মেয়াদ শেষ। আবার দেখে লিখুন।');
  };
  const save = () => {
    if (!goodPassword(password)) { setError('পাসওয়ার্ড ৫ থেকে ২০ অক্ষরের হতে হবে'); return; }
    run(async () => {
      const res = await api.put('/user/reset-user-password', { username, password, resetToken: proof });
      if (!res.data?.success) throw new Error();
      setStep('done');
    }, 'পাসওয়ার্ড বদলানো গেল না। এই নম্বর বা ইমেইলে অ্যাকাউন্ট আছে কি না দেখুন।');
  };
  const submit = (e: FormEvent) => { e.preventDefault(); ({ who: sendCode, code: checkCode, password: save, done: () => {} })[step](); };

  if (step === 'done') {
    return <AuthPage><div className="bk-auth-done"><h1>পাসওয়ার্ড বদলানো হয়েছে</h1><Link href="/login" className="bk-btn bk-btn--go">লগইন করুন</Link></div></AuthPage>;
  }
  return (
    <AuthPage>
      <form onSubmit={submit} noValidate>
        <h1>পাসওয়ার্ড ভুলে গেছেন?</h1>
        {step === 'who' && <Field id="rs-who" label="মোবাইল নম্বর বা ইমেইল" hint="এখানে ৬ সংখ্যার একটি কোড যাবে।"><input id="rs-who" autoComplete="username" autoCapitalize="none" value={who} onChange={(e) => setWho(e.target.value)} /></Field>}
        {step === 'code' && <Field id="rs-code" label="কোড" hint={`${username}-এ পাঠানো হয়েছে। মেয়াদ ৫ মিনিট।`}><input id="rs-code" className="bk-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/\D/g, ''))} /></Field>}
        {step === 'password' && <Field id="rs-password" label="নতুন পাসওয়ার্ড" hint="৫ থেকে ২০ অক্ষর"><PasswordInput id="rs-password" autoComplete="new-password" maxLength={20} autoFocus value={password} onChange={(e) => setPassword(e.target.value)} /></Field>}
        {error && <p className="bk-form-error" role="alert">{error}</p>}
        <button type="submit" className="bk-btn bk-btn--go" disabled={busy}>{busy ? 'একটু অপেক্ষা করুন' : { who: 'কোড পাঠান', code: 'কোড মেলান', password: 'পাসওয়ার্ড রাখুন' }[step]}</button>
        {step === 'code' && <div className="bk-auth-two"><button type="button" className="bk-text-btn" onClick={() => { setStep('who'); setCode(''); setError(''); }}>নম্বর/ইমেইল বদলান</button><button type="button" className="bk-text-btn" disabled={wait > 0 || busy} onClick={sendCode}>{wait > 0 ? `আবার পাঠান (${bnNum(wait)})` : 'আবার পাঠান'}</button></div>}
        <p className="bk-auth-alt"><Link href="/login" className="bk-link">লগইন পাতায় ফিরুন</Link></p>
      </form>
    </AuthPage>
  );
}
