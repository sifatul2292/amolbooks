'use client';

import Link from '@/components/common/Link';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import Field from '@/components/shop/Field';
import { IcCheck } from '@/components/shop/icons';
import api from '@/lib/api';
import { cleanPhone, isMobile } from '@/lib/delivery';

const EMPTY = {
  name: '', birthDayDate: '', profession: '', phone: '', email: '', address: '',
  manuScriptName: '', manuScriptWords: '', manuScriptContents: '', targrtReaderClasses: '', manuScriptLink: '', manuScriptSummery: '', manuScriptComment: '',
};
type Name = keyof typeof EMPTY;
const NEEDED: Partial<Record<Name, string>> = { name: 'আপনার নাম লিখুন', birthDayDate: 'জন্মতারিখ দিন', phone: 'নম্বরটি ০১ দিয়ে শুরু ১১ সংখ্যার হতে হবে', address: 'আপনার ঠিকানা লিখুন' };
const READERS = ['সাধারণ মানের', 'মধ্যম মানের', 'অগ্রসর মানের', 'কিশোর-তরুণ', 'শিশু'];
const FILE_MAX = 10 * 1000 * 1000;

export default function ManuscriptForm() {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<Name, string>>>({});
  const [file, setFile] = useState<File | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [sent, setSent] = useState(false);

  const set = (name: Name) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const value = name === 'phone' ? cleanPhone(e.target.value) : e.target.value;
    setForm((d) => ({ ...d, [name]: value }));
    setErrors((x) => ({ ...x, [name]: '' }));
  };
  const input = (name: Name) => ({ id: `ms-${name}`, value: form[name], onChange: set(name), 'aria-invalid': Boolean(errors[name]) || undefined, 'aria-describedby': errors[name] ? `ms-${name}-note` : undefined });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = Object.fromEntries(Object.entries(NEEDED).map(([k, text]) => [k, (k === 'phone' ? isMobile(form.phone) : form[k as Name].trim()) ? '' : text])) as Partial<Record<Name, string>>;
    setErrors(next);
    const bad = Object.keys(next).find((k) => next[k as Name]);
    if (bad) { document.getElementById(`ms-${bad}`)?.focus(); return; }
    if (!file && !form.manuScriptLink.trim()) { setProblem('পাণ্ডুলিপির ফাইল বা লিংক দিন'); return; }
    if (file && file.size > FILE_MAX) { setProblem('ফাইলটি ১০ MB-র চেয়ে বড়। লিংক দিন।'); return; }
    if (!agreed) { setProblem('শর্তাবলিতে সম্মতি দিন'); return; }
    setProblem('');
    setBusy(true);
    try {
      let docFile: string | undefined;
      if (file) {
        const body = new FormData();
        body.append('fileMulti', file);
        const res = await api.post('/upload/multiple-file', body, { headers: { 'Content-Type': 'multipart/form-data' } });
        docFile = res.data?.[0]?.url;
        if (!docFile) throw new Error();
      }
      const filled = Object.fromEntries(Object.entries(form).filter(([, v]) => v.trim()));
      const res = await api.post('/manuscript/add', { ...filled, ...(docFile ? { docFile } : {}) });
      if (!res.data?.success) throw new Error();
      setSent(true);
    } catch { setProblem('জমা দেওয়া গেল না। আবার চেষ্টা করুন, অথবা ফাইলের বদলে লিংক দিন।'); }
    setBusy(false);
  };

  if (sent) return <div className="bk-panel" role="status"><h2><IcCheck size={22} /> পাণ্ডুলিপি পেয়েছি</h2><p className="bk-muted">পড়ে দেখে আপনার সঙ্গে যোগাযোগ করব।</p></div>;

  return (
    <form className="bk-panel bk-manuscript" onSubmit={submit} noValidate>
      <h2>আপনার পরিচয়</h2>
      <div className="bk-two">
        <Field id="ms-name" label="নাম" error={errors.name}><input {...input('name')} autoComplete="name" /></Field>
        <Field id="ms-birthDayDate" label="জন্মতারিখ" error={errors.birthDayDate}><input {...input('birthDayDate')} type="date" autoComplete="bday" /></Field>
        <Field id="ms-phone" label="মোবাইল নম্বর" error={errors.phone}><input {...input('phone')} type="tel" inputMode="tel" autoComplete="tel" /></Field>
        <Field id="ms-email" label="ইমেইল (না দিলেও চলবে)"><input {...input('email')} type="email" autoComplete="email" /></Field>
        <Field id="ms-profession" label="পেশা (না দিলেও চলবে)"><input {...input('profession')} /></Field>
        <Field id="ms-address" label="ঠিকানা" error={errors.address}><input {...input('address')} autoComplete="street-address" /></Field>
      </div>
      <h2>পাণ্ডুলিপি</h2>
      <div className="bk-two">
        <Field id="ms-manuScriptName" label="পাণ্ডুলিপির নাম"><input {...input('manuScriptName')} /></Field>
        <Field id="ms-manuScriptWords" label="মোট শব্দ"><input {...input('manuScriptWords')} inputMode="numeric" /></Field>
        <Field id="ms-manuScriptContents" label="বিষয়"><input {...input('manuScriptContents')} /></Field>
        <Field id="ms-targrtReaderClasses" label="কাদের জন্য লেখা"><select {...input('targrtReaderClasses')}><option value="">বেছে নিন</option>{READERS.map((r) => <option key={r}>{r}</option>)}</select></Field>
      </div>
      <Field id="ms-manuScriptSummery" label="সংক্ষেপে লেখাটি কী নিয়ে" hint="২০০ অক্ষরের মধ্যে"><textarea {...input('manuScriptSummery')} rows={3} maxLength={200} /></Field>
      <Field id="ms-manuScriptComment" label="আর কিছু বলতে চাইলে" hint="২০০ অক্ষরের মধ্যে"><textarea {...input('manuScriptComment')} rows={2} maxLength={200} /></Field>
      <Field id="ms-file" label="ফাইল" hint="PDF বা Word, ১০ MB পর্যন্ত"><input id="ms-file" type="file" accept=".pdf,.doc,.docx" onChange={(e) => setFile(e.target.files?.[0] || null)} /></Field>
      <Field id="ms-manuScriptLink" label="অথবা লিংক" hint="Google Drive বা এ রকম কোথাও রাখা থাকলে"><input {...input('manuScriptLink')} type="url" /></Field>
      <label className="bk-check"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /><span><Link href="/pages/terms-&-conditions" className="bk-link">শর্তাবলি</Link> পড়েছি এবং মানছি</span></label>
      {problem && <p className="bk-form-error" role="alert">{problem}</p>}
      <button type="submit" className="bk-btn bk-btn--go" disabled={busy}>{busy ? 'পাঠানো হচ্ছে' : 'জমা দিন'}</button>
    </form>
  );
}
