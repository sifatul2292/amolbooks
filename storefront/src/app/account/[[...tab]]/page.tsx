'use client';

import Link from '@/components/common/Link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Following, Notices, Overview, Reviews } from '@/components/account/AccountViews';
import OrderList from '@/components/account/OrderList';
import PasswordInput from '@/components/account/PasswordInput';
import WishlistBooks from '@/components/account/WishlistBooks';
import Field from '@/components/shop/Field';
import { IcBag, IcBell, IcBook, IcHeart, IcPin, IcStar, IcUser } from '@/components/shop/icons';
import { getAddresses, getProfile, type Address, type UserProfile } from '@/lib/account';
import api from '@/lib/api';
import { cleanPhone } from '@/lib/delivery';
import { useAuthStore } from '@/store/useAuthStore';


const TABS = [
  { id: 'profile', label: 'সারসংক্ষেপ', Icon: IcUser },
  { id: 'orders', label: 'আমার অর্ডার', Icon: IcBag },
  { id: 'review', label: 'আমার রিভিউ', Icon: IcStar },
  { id: 'wishlist', label: 'পছন্দের তালিকা', Icon: IcHeart },
  { id: 'address', label: 'ঠিকানা', Icon: IcPin },
  { id: 'authors', label: 'অনুসরণ করা লেখক', Icon: IcBook },
  { id: 'notification', label: 'নোটিফিকেশন', Icon: IcBell },
  { id: 'basic-info', label: 'আমার তথ্য', Icon: IcUser },
] as const;
const TYPES: Record<string, string> = { home: 'বাসা', office: 'অফিস', other: 'অন্য' };

const BLANK = { name: '', phone: '', address: '', city: '', addressType: 'home' };

function Addresses() {
  const [list, setList] = useState<Address[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(BLANK);
  const [error, setError] = useState('');
  const load = () => getAddresses().then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^01\d{9}$/.test(form.phone)) { setError('নম্বরটি ০১ দিয়ে শুরু ১১ সংখ্যার হতে হবে'); return; }
    if (!form.address.trim()) { setError('ঠিকানা লিখুন'); return; }
    setError('');
    setSaving(true);
    try {
      // The API checks `phoneNo` but stores `phone`, so it needs both.
      const body = { ...form, phoneNo: form.phone };
      const res = editing ? await api.put(`/user/edit-address/${editing}`, body) : await api.post('/user/add-address', body);
      if (!res.data?.success) throw new Error();
      setAdding(false);
      setForm(BLANK);
      await load();
    } catch {
      setError('ঠিকানা রাখা গেল না। আবার চেষ্টা করুন।');
    }
    setSaving(false);
  };

  const open = (id: string, values: typeof BLANK) => { setEditing(id); setForm(values); setError(''); setAdding(true); };
  const edit = (a: Address) => open(a._id, { name: a.name || '', phone: a.phone || '', address: a.address || '', city: a.city || '', addressType: a.addressType || 'home' });
  const makeDefault = async (id: string) => {
    try {
      await api.put(`/user/set-default-address/${id}`, {});
      setList((all) => (all || []).map((a) => ({ ...a, setDefaultAddress: a._id === id })));
    } catch { toast.error('হলো না। আবার চেষ্টা করুন।'); }
  };

  const remove = async (id: string) => {
    if (!confirm('এই ঠিকানা মুছবেন?')) return;
    try {
      await api.delete(`/user/delete-address/${id}`);
      setList((a) => (a || []).filter((x) => x._id !== id));
    } catch { toast.error('মোছা গেল না। আবার চেষ্টা করুন।'); }
  };

  if (!list) return <span className="bk-ghost bk-ghost--row" />;
  return (
    <>
      <ul className="bk-addresses">
        {list.map((a) => (
          <li key={a._id}>
            <b>{TYPES[a.addressType || ''] || 'ঠিকানা'}{a.setDefaultAddress && <small>প্রধান ঠিকানা</small>}</b>
            <p>{a.address}{a.city && `, ${a.city}`}</p>
            <p className="bk-muted">{[a.name, a.phone].filter(Boolean).join(', ')}</p>
            {!a.setDefaultAddress && <button type="button" className="bk-text-btn" onClick={() => makeDefault(a._id)}>প্রধান ঠিকানা করুন</button>}
            <button type="button" className="bk-text-btn" onClick={() => edit(a)}>বদলান</button>
            <button type="button" className="bk-text-btn" onClick={() => remove(a._id)}>মুছুন</button>
          </li>
        ))}
      </ul>
      {list.length === 0 && !adding && <p className="bk-muted">এখনো কোনো ঠিকানা রাখা হয়নি।</p>}
      {adding ? (
        <form className="bk-panel" onSubmit={save} noValidate>
          <h2>{editing ? 'ঠিকানা বদলান' : 'নতুন ঠিকানা'}</h2>
          <Field id="ad-name" label="নাম"><input id="ad-name" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field id="ad-phone" label="মোবাইল নম্বর"><input id="ad-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: cleanPhone(e.target.value) })} /></Field>
          <Field id="ad-address" label="পুরো ঠিকানা"><textarea id="ad-address" rows={3} autoComplete="street-address" placeholder="বাসা, রোড, এলাকা, থানা" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
          <Field id="ad-city" label="জেলা"><input id="ad-city" autoComplete="address-level2" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
          <div className="bk-pills" role="group" aria-label="ঠিকানার ধরন">{Object.entries(TYPES).map(([id, label]) => <button key={id} type="button" aria-pressed={form.addressType === id} onClick={() => setForm({ ...form, addressType: id })}>{label}</button>)}</div>
          {error && <p className="bk-form-error" role="alert">{error}</p>}
          <div className="bk-auth-two"><button type="submit" className="bk-btn bk-btn--go" disabled={saving}>{saving ? 'রাখা হচ্ছে' : 'ঠিকানা রাখুন'}</button><button type="button" className="bk-btn bk-btn--quiet" onClick={() => setAdding(false)}>বাতিল</button></div>
        </form>
      ) : <button type="button" className="bk-btn bk-btn--line" onClick={() => open('', BLANK)}>নতুন ঠিকানা যোগ করুন</button>}
    </>
  );
}

function Settings({ profile, onSaved }: { profile: UserProfile; onSaved: (p: Partial<UserProfile>) => void }) {
  const [form, setForm] = useState({ name: profile.name || '', phoneNo: profile.phoneNo || '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [pw, setPw] = useState({ old: '', next: '' });
  const [busy, setBusy] = useState(false);
  const [pwError, setPwError] = useState('');

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { setError('আপনার নাম লিখুন'); return; }
    setError('');
    setSaving(true);
    try {
      const res = await api.put('/user/update-logged-in-user', form);
      if (!res.data?.success) throw new Error();
      onSaved(form);
      toast.success('তথ্য রাখা হয়েছে');
    } catch { setError('তথ্য রাখা গেল না। আবার চেষ্টা করুন।'); }
    setSaving(false);
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pw.old) { setPwError('এখনকার পাসওয়ার্ড লিখুন'); return; }
    if (pw.next.length < 5 || pw.next.length > 20) { setPwError('নতুন পাসওয়ার্ড ৫ থেকে ২০ অক্ষরের হতে হবে'); return; }
    setPwError('');
    setBusy(true);
    try {
      const res = await api.put('/user/change-logged-in-user-password', { oldPassword: pw.old, password: pw.next });
      if (res.data?.success) {
        toast.success('পাসওয়ার্ড বদলানো হয়েছে');
        setPw({ old: '', next: '' });
      } else setPwError('এখনকার পাসওয়ার্ড মেলেনি।');
    } catch { setPwError('পাসওয়ার্ড বদলানো গেল না। একটু পরে আবার চেষ্টা করুন।'); }
    setBusy(false);
  };

  return (
    <>
      <form className="bk-panel" onSubmit={save} noValidate>
        <h2>নাম ও নম্বর</h2>
        <Field id="pf-name" label="নাম"><input id="pf-name" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field id="pf-phone" label="মোবাইল নম্বর"><input id="pf-phone" type="tel" inputMode="tel" autoComplete="tel" value={form.phoneNo} onChange={(e) => setForm({ ...form, phoneNo: cleanPhone(e.target.value) })} /></Field>
        <Field id="pf-user" label="লগইন করেন যা দিয়ে"><input id="pf-user" value={profile.username || ''} readOnly /></Field>
        {error && <p className="bk-form-error" role="alert">{error}</p>}
        <button type="submit" className="bk-btn bk-btn--go" disabled={saving}>{saving ? 'রাখা হচ্ছে' : 'রাখুন'}</button>
      </form>
      <form className="bk-panel" onSubmit={changePassword} noValidate>
        <h2>পাসওয়ার্ড বদলান</h2>
        <Field id="pw-old" label="এখনকার পাসওয়ার্ড"><PasswordInput id="pw-old" autoComplete="current-password" value={pw.old} onChange={(e) => setPw({ ...pw, old: e.target.value })} /></Field>
        <Field id="pw-new" label="নতুন পাসওয়ার্ড" hint="৫ থেকে ২০ অক্ষর"><PasswordInput id="pw-new" autoComplete="new-password" maxLength={20} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
        {pwError && <p className="bk-form-error" role="alert">{pwError}</p>}
        <button type="submit" className="bk-btn bk-btn--line" disabled={busy}>{busy ? 'একটু অপেক্ষা করুন' : 'পাসওয়ার্ড বদলান'}</button>
      </form>
    </>
  );
}

function ProfileContent() {
  const router = useRouter();
  const wanted = useParams<{ tab?: string[] }>().tab?.[0];
  const tab = TABS.find((t) => t.id === wanted) ?? TABS[0];
  const { logout } = useAuthStore();
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // Read the saved login directly: the first render still has the empty server state.
    if (!useAuthStore.getState().token) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; }
    setReady(true);
    getProfile()
      .then((user) => { if (user) setProfile(user); else setFailed(true); })
      .catch(() => setFailed(true));
  }, [router]);

  if (!ready) return <main className="bk-wrap bk-empty" aria-busy="true"><span className="bk-spin" /></main>;

  const signOut = () => { logout(); toast.success('লগআউট হয়েছে'); router.push('/'); };

  return (
    <main className="bk-wrap bk-page">
      <h1>{profile?.name ? `স্বাগতম, ${profile.name.split(' ')[0]}` : 'আমার অ্যাকাউন্ট'}</h1>
      <div className="bk-acc">
        <nav aria-label="অ্যাকাউন্ট">
          {TABS.map(({ id, label, Icon }) => <Link key={id} href={`/account/${id}`} scroll={false} aria-current={tab.id === id ? 'page' : undefined}><Icon size={20} />{label}</Link>)}
          <button type="button" onClick={signOut}>লগআউট</button>
        </nav>
        <section aria-label={tab.label}>
          {tab.id === 'profile' && <Overview profile={profile} />}
          {tab.id === 'orders' && <OrderList />}
          {tab.id === 'review' && <Reviews />}
          {tab.id === 'authors' && <Following />}
          {tab.id === 'notification' && <Notices />}
          {tab.id === 'wishlist' && <WishlistBooks />}
          {tab.id === 'address' && <Addresses />}
          {tab.id === 'basic-info' && (profile ? <Settings profile={profile} onSaved={(p) => setProfile((old) => (old ? { ...old, ...p } : old))} /> : failed ? <p className="bk-form-error">তথ্য আনা গেল না। পাতাটি আবার খুলুন।</p> : <span className="bk-ghost bk-ghost--row" />)}
        </section>
      </div>
    </main>
  );
}

export default function ProfilePage() {
  return (
    <div className="bk">
      <Header />
      <ProfileContent />
      <Footer />
    </div>
  );
}
