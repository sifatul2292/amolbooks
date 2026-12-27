'use client';

import { useRef, useState, type FormEvent } from 'react';
import BookCard from './BookCard';
import { trackChoice } from '@/lib/gtm';
import { bnNum } from '@/lib/product';
import { findBooks } from '@/lib/shopData';
import { FINDER_TOPICS, namesASet } from '@/lib/shelves';
import type { Product } from '@/types';

const QUESTIONS = [
  { name: 'topic', title: 'কী বিষয়ে পড়তে চান?', options: FINDER_TOPICS },
  { name: 'reader', title: 'আপনি কেমন পাঠক?', options: [{ value: 'new', label: 'নতুন পাঠক' }, { value: 'regular', label: 'নিয়মিত পাঠক' }] },
  { name: 'count', title: 'কয়টি বই চান?', options: [{ value: '3', label: '৩টি বই' }, { value: '1', label: '১টি বই' }] },
];

/** Three questions, then the best-selling books that fit the answers. */
export default function BookFinder() {
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const [found, setFound] = useState<Product[] | null>(null);

  const started = useRef(false);
  const start = () => { if (!started.current) { started.current = true; trackChoice('ab_home_quiz_start'); } };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const answers = new FormData(e.currentTarget);
    const topic = String(answers.get('topic') || '');
    setState('busy');
    try {
      const books = (await findBooks(topic ? { 'category.name': topic } : {}, { limit: 24, sort: { totalSold: -1 } }))
        .filter((p) => !namesASet(p));
      // Regular readers have most likely read the three best sellers.
      const from = answers.get('reader') === 'regular' && books.length > 3 ? 3 : 0;
      const chosen = [...books.slice(from), ...books.slice(0, from)].slice(0, Number(answers.get('count')) || 3);
      setFound(chosen);
      trackChoice('ab_home_quiz_complete', { topic: topic || 'সব', reader_type: String(answers.get('reader') || 'new'), result_count: chosen.length });
      setState('idle');
    } catch {
      setState('failed');
    }
  };

  return (
    <section className="bk-sec">
      <div className="bk-wrap">
        <div className="bk-finder">
          <div>
            <h2>আপনার জন্য কোন বই?</h2>
            <p>তিনটি উত্তর দিন, সঙ্গে সঙ্গে বই বেছে দিচ্ছি।</p>
          </div>
          <form onSubmit={submit} onChange={start}>
            {QUESTIONS.map((q) => (
              <fieldset key={q.name}>
                <legend>{q.title}</legend>
                <div>
                  {q.options.map((o, i) => (
                    <label key={o.value}><input type="radio" name={q.name} value={o.value} defaultChecked={i === 0} /><span>{o.label}</span></label>
                  ))}
                </div>
              </fieldset>
            ))}
            <button type="submit" className="bk-btn bk-btn--go" disabled={state === 'busy'}>{state === 'busy' ? 'খুঁজছি' : 'আমার জন্য বই খুঁজুন'}</button>
          </form>
          <div className="bk-finder-found" aria-live="polite">
            {state === 'failed' && <p className="bk-form-error">বই আনা গেল না। আবার চেষ্টা করুন।</p>}
            {found && (
              <>
                <h3>{found.length ? `আপনার জন্য এই ${bnNum(found.length)}টি বই` : 'এই বিষয়ে কোনো বই পাওয়া যায়নি'}</h3>
                <div className="bk-grid">{found.map((p) => <BookCard key={p._id} product={p} />)}</div>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
