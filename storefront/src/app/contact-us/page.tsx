'use client';

import { useEffect, useState } from 'react';
import Field from '@/components/shop/Field';
import PageShell from '@/components/shop/PageShell';
import { IcCheck, IcPhone, IcPin, IcWhatsApp } from '@/components/shop/icons';
import api from '@/lib/api';
import { getShopInfo } from '@/lib/shopData';
import type { ShopInfo } from '@/types';

const EMPTY = { name: '', email: '', phone: '', message: '' };

export default function ContactPage() {
  const [formData, setFormData] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [info, setInfo] = useState<ShopInfo | null>(null);
  useEffect(() => { getShopInfo().then(setInfo); }, []);

  const set = (field: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setFormData((d) => ({ ...d, [field]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.message.trim()) { setError('নাম ও মেসেজ লিখুন'); return; }
    if (!formData.phone.trim() && !formData.email.trim()) { setError('উত্তর দেওয়ার জন্য ফোন বা ইমেইল দিন'); return; }
    setError('');
    setLoading(true);
    try {
      await api.post('/contact/add', formData);
      setSent(true);
      setFormData(EMPTY);
    } catch {
      setError('মেসেজটি পাঠানো গেল না। আবার চেষ্টা করুন বা ফোন করুন।');
    }
    setLoading(false);
  };

  const phone = info?.phones?.[0]?.value;
  const address = info?.addresses?.[0]?.value;
  const email = info?.emails?.[0]?.value;

  return (
    <PageShell title="যোগাযোগ করুন">
      <div className="bk-contact">
        <ul>
          <li><a href="https://wa.me/8801893058682" target="_blank" rel="noopener noreferrer"><IcWhatsApp size={22} /><span><b>WhatsApp</b><small>মেসেজ পাঠান</small></span></a></li>
          {phone && <li><a href={`tel:${phone.replace(/[^+\d]/g, '')}`}><IcPhone size={22} /><span><b>ফোন</b><small>{phone}</small></span></a></li>}
          {address && <li><IcPin size={22} /><span><b>ঠিকানা</b><small>{address}</small></span></li>}
          {email && <li><a href={`mailto:${email}`}><span className="bk-at" aria-hidden="true">@</span><span><b>ইমেইল</b><small>{email}</small></span></a></li>}
        </ul>
        {sent ? (
          <div className="bk-panel" role="status">
            <h2><IcCheck size={22} /> মেসেজ পেয়েছি</h2>
            <p className="bk-muted">আপনার দেওয়া ফোন বা ইমেইলে উত্তর দেব।</p>
            <button type="button" className="bk-text-btn" onClick={() => setSent(false)}>আরেকটি মেসেজ লিখুন</button>
          </div>
        ) : (
          <form className="bk-panel" onSubmit={handleSubmit} noValidate>
            <h2>মেসেজ লিখুন</h2>
            <Field id="ct-name" label="নাম"><input id="ct-name" autoComplete="name" value={formData.name} onChange={set('name')} /></Field>
            <Field id="ct-phone" label="ফোন"><input id="ct-phone" type="tel" inputMode="tel" autoComplete="tel" value={formData.phone} onChange={set('phone')} /></Field>
            <Field id="ct-email" label="ইমেইল (না দিলেও চলবে)"><input id="ct-email" type="email" autoComplete="email" value={formData.email} onChange={set('email')} /></Field>
            <Field id="ct-message" label="মেসেজ" hint="অর্ডার নিয়ে হলে অর্ডার নম্বরটি লিখুন।"><textarea id="ct-message" rows={5} value={formData.message} onChange={set('message')} /></Field>
            {error && <p className="bk-form-error" role="alert">{error}</p>}
            <button type="submit" className="bk-btn bk-btn--go" disabled={loading}>{loading ? 'পাঠানো হচ্ছে' : 'পাঠান'}</button>
          </form>
        )}
      </div>
    </PageShell>
  );
}
