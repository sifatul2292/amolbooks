'use client';

import Link from '@/components/common/Link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import AuthPage from '@/components/account/AuthPage';
import PasswordInput from '@/components/account/PasswordInput';
import { useCooldown } from '@/components/account/useCooldown';
import Field from '@/components/shop/Field';
import api from '@/lib/api';
import { bnNum } from '@/lib/product';
import { goodPassword, isEmail, nextPath, usernameOf } from '@/lib/signIn';
import { useAuthStore } from '@/store/useAuthStore';

type Name = 'name' | 'who' | 'password';
const EMPTY: Record<Name, string> = { name: '', who: '', password: '' };

/** An error whose words are meant for the shopper. */
class Told extends Error {}

export default function RegisterPage() {
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState(EMPTY);
  const [problem, setProblem] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<'who' | 'code'>('who');
  const [code, setCode] = useState('');
  const [proved, setProved] = useState('');
  const [wait, startWait] = useCooldown();
  const set = (field: Name, value: string) => { setForm((d) => ({ ...d, [field]: value })); setErrors((e) => ({ ...e, [field]: '' })); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const username = usernameOf(form.who);
    const next = {
      name: form.name.trim() ? '' : 'আপনার নাম লিখুন',
      who: username ? '' : 'সঠিক মোবাইল নম্বর বা ইমেইল লিখুন',
      password: goodPassword(form.password) ? '' : 'পাসওয়ার্ড ৫ থেকে ২০ অক্ষরের হতে হবে',
    };
    setErrors(next);
    const bad = (Object.keys(next) as Name[]).find((f) => next[f]);
    if (bad) { document.getElementById(`reg-${bad}`)?.focus(); return; }
    if (step === 'who') sendCode(username); else open(username);
  };

  // As on the shop today: the number or email is proved with a code before the account opens.
  const person = (username: string) => (isEmail(username) ? { email: username } : { phoneNo: username });
  const suffix = (username: string) => (isEmail(username) ? '-with-email' : '');
  const run = async (job: () => Promise<void>, sorry: string) => {
    setProblem('');
    setLoading(true);
    try { await job(); }
    catch (e) {
      const status = (e as { response?: { status?: number } }).response?.status;
      setProblem(e instanceof Told ? e.message : status === 429 ? 'অনেকবার চেষ্টা হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।' : sorry);
    }
    setLoading(false);
  };

  const sendCode = (username: string) => run(async () => {
    const known = await api.post('/user/check-user-for-registration', { username });
    if (known.data?.data?.hasUser) throw new Told('এই নম্বর বা ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে। লগইন করুন।');
    const res = await api.post(`/otp/generate-otp${suffix(username)}`, person(username));
    if (!res.data?.success) throw new Error();
    setStep('code');
    startWait();
  }, 'কোড পাঠানো গেল না। একটু পরে আবার চেষ্টা করুন।');

  const open = (username: string) => {
    if (code.length !== 6) { setProblem('৬ সংখ্যার কোডটি লিখুন'); return; }
    run(async () => {
      // A code works once, so a proved one is not sent again if only the last step failed.
      if (proved !== username) {
        const check = await api.post(`/otp/validate-otp${suffix(username)}`, { ...person(username), code }).catch((e) => {
          if (e.response?.status === 429) throw e;
          return null;
        });
        if (!check?.data?.success) throw new Told('কোডটি মেলেনি বা মেয়াদ শেষ। আবার দেখে লিখুন।');
        setProved(username);
      }
      const res = await api.post('/user/signup-and-login-password', {
        name: form.name.trim(), username, password: form.password, hasAccess: true,
        registrationType: isEmail(username) ? 'email' : 'phone', ...person(username),
      });
      if (!res.data?.success || !res.data.token) throw new Error();
      setAuth(res.data.data || {}, res.data.token);
      toast.success('অ্যাকাউন্ট তৈরি হয়েছে');
      router.push(nextPath());
    }, 'অ্যাকাউন্ট খোলা গেল না। একটু পরে আবার চেষ্টা করুন।');
  };

  const input = (field: Name) => ({
    id: `reg-${field}`, value: form[field], 'aria-invalid': Boolean(errors[field]) || undefined,
    'aria-describedby': errors[field] ? `reg-${field}-note` : undefined,
    onChange: (e: { target: { value: string } }) => set(field, e.target.value),
  });

  return (
    <AuthPage>
      <form onSubmit={submit} noValidate>
        <h1>নতুন অ্যাকাউন্ট</h1>
        <p className="bk-muted">অর্ডার, রিভিউ আর পছন্দের বই এক জায়গায় থাকবে।</p>
        {step === 'who' ? <>
        <Field id="reg-name" label="আপনার নাম" error={errors.name}><input {...input('name')} autoComplete="name" enterKeyHint="next" /></Field>
        <Field id="reg-who" label="মোবাইল নম্বর বা ইমেইল" error={errors.who}><input {...input('who')} autoComplete="username" autoCapitalize="none" enterKeyHint="next" /></Field>
        <Field id="reg-password" label="পাসওয়ার্ড" hint="৫ থেকে ২০ অক্ষর" error={errors.password}><PasswordInput {...input('password')} autoComplete="new-password" maxLength={20} /></Field>
        </> : (
          <Field id="reg-code" label="কোড" hint={`${usernameOf(form.who)}-এ পাঠানো হয়েছে। মেয়াদ ৫ মিনিট।`}><input id="reg-code" className="bk-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/\D/g, ''))} /></Field>
        )}
        {problem && <p className="bk-form-error" role="alert">{problem}</p>}
        <button type="submit" className="bk-btn bk-btn--go" disabled={loading}>{loading ? <><span className="bk-spin" />একটু অপেক্ষা করুন</> : step === 'who' ? 'কোড পাঠান' : 'অ্যাকাউন্ট খুলুন'}</button>
        {step === 'code' && <div className="bk-auth-two"><button type="button" className="bk-text-btn" onClick={() => { setStep('who'); setCode(''); setProblem(''); }}>নম্বর/ইমেইল বদলান</button><button type="button" className="bk-text-btn" disabled={wait > 0 || loading} onClick={() => sendCode(usernameOf(form.who))}>{wait > 0 ? `আবার পাঠান (${bnNum(wait)})` : 'আবার পাঠান'}</button></div>}
        {step === 'who' && <p className="bk-auth-alt">অ্যাকাউন্ট খুললে আপনি আমাদের <Link href="/pages/terms-&-conditions" className="bk-link">শর্তাবলি</Link> মেনে নিচ্ছেন।</p>}
        <p className="bk-auth-alt">অ্যাকাউন্ট আছে? <Link href="/login" className="bk-link">লগইন করুন</Link></p>
      </form>
    </AuthPage>
  );
}
