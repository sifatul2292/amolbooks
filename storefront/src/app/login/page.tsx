'use client';

import Link from '@/components/common/Link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import AuthPage from '@/components/account/AuthPage';
import PasswordInput from '@/components/account/PasswordInput';
import Field from '@/components/shop/Field';
import api from '@/lib/api';
import { nextPath, usernameOf } from '@/lib/signIn';
import { useAuthStore } from '@/store/useAuthStore';

export default function LoginPage() {
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [who, setWho] = useState('');
  const [password, setPassword] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const username = usernameOf(who);
    if (!username) { setError('মোবাইল নম্বর বা ইমেইল ঠিক করে লিখুন'); return; }
    if (!password) { setError('পাসওয়ার্ড লিখুন'); return; }
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/user/login', { username, password });
      if (res.data?.success && res.data?.token) {
        setAuth(res.data.data || {}, res.data.token);
        toast.success('লগইন হয়েছে');
        router.push(nextPath());
        return;
      }
      setError('নম্বর/ইমেইল বা পাসওয়ার্ড মেলেনি। আবার দেখে লিখুন।');
    } catch {
      setError('লগইন করা গেল না। একটু পরে আবার চেষ্টা করুন।');
    }
    setLoading(false);
  };

  return (
    <AuthPage>
      <form onSubmit={submit} noValidate>
        <h1>লগইন করুন</h1>
        <p className="bk-muted">অর্ডার করতে অ্যাকাউন্ট লাগে না।</p>
        <Field id="login-who" label="মোবাইল নম্বর বা ইমেইল"><input id="login-who" autoComplete="username" autoCapitalize="none" enterKeyHint="next" value={who} onChange={(e) => setWho(e.target.value)} /></Field>
        <Field id="login-password" label="পাসওয়ার্ড"><PasswordInput id="login-password" autoComplete="current-password" enterKeyHint="go" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {error && <p className="bk-form-error" role="alert">{error}</p>}
        <button type="submit" className="bk-btn bk-btn--go" disabled={loading}>{loading ? <><span className="bk-spin" />দেখা হচ্ছে</> : 'লগইন'}</button>
        <p className="bk-auth-alt"><Link href="/reset-password" className="bk-link">পাসওয়ার্ড ভুলে গেছেন?</Link></p>
        <p className="bk-auth-alt">অ্যাকাউন্ট নেই? <Link href="/registration" className="bk-link">নতুন অ্যাকাউন্ট খুলুন</Link></p>
        <p className="bk-auth-alt">লগইন ছাড়া অর্ডার করেছিলেন? <Link href="/order-track" className="bk-link">অর্ডারের খোঁজ নিন</Link></p>
      </form>
    </AuthPage>
  );
}
