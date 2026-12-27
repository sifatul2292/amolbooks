'use client';

import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import api from '@/lib/api';

export default function Newsletter() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (state === 'sending') return;
    setState('sending');
    try {
      const res = await api.post('/newsletter/add', { email: email.trim() });
      if (!res.data?.success) throw new Error(res.data?.message);
      setState('done');
    } catch {
      setState('idle');
      toast.error('ইমেইলটি রাখা গেল না। একটু পরে আবার চেষ্টা করুন।');
    }
  };

  return (
    <section className="bk-news">
      <div className="bk-wrap"><div>
        <div>
          <h2>নতুন বই এলে জানুন</h2>
          <p>নতুন বই ও ছাড়ের খবর ইমেইলে পাঠাই।</p>
        </div>
        {state === 'done' ? (
          <p className="bk-news-done" role="status">ধন্যবাদ। নতুন বই এলে ইমেইল পাবেন।</p>
        ) : (
          <form onSubmit={submit}>
            <input type="email" required autoComplete="email" placeholder="আপনার ইমেইল" aria-label="আপনার ইমেইল" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button type="submit" className="bk-btn bk-btn--dark" disabled={state === 'sending'}>{state === 'sending' ? 'পাঠানো হচ্ছে' : 'জানতে চাই'}</button>
          </form>
        )}
      </div></div>
    </section>
  );
}
