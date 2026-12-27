'use client';

import Link from '@/components/common/Link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import BookCard from '@/components/shop/BookCard';
import BookCover from '@/components/shop/BookCover';
import Field from '@/components/shop/Field';
import { ShelfHead } from '@/components/shop/Shelf';
import { IcCheck } from '@/components/shop/icons';
import { bnNum } from '@/lib/product';
import { API_BASE } from '@/lib/seo';
import type { Product } from '@/types';

interface Written { rating: number; review: string; images?: string[]; approved: boolean; earlier?: boolean }
interface Book { product: string; name: string; slug: string; image: string; author: string; hints: { label: string; starter: string }[]; review: Written | null }
interface Page { orderId: string; name: string; expired: boolean; rewardOffered: boolean; reward: string; books: Book[]; more: Product[] }

const WORDS = ['', 'খুব খারাপ', 'ভালো লাগেনি', 'মোটামুটি', 'ভালো', 'অসাধারণ'];

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}/api/order-review/${path}`, {
    method: body ? 'POST' : 'GET', cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    const said = typeof data.message === 'string' && /[\u0980-\u09ff]/.test(data.message) ? data.message : '';
    throw new Error(said || (res.status === 429 ? 'একটু পরে আবার চেষ্টা করুন।' : 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।'));
  }
  return data.data;
}

/** Phone photos are large: a 1280 px JPEG is plenty. */
async function smaller(file: File): Promise<Blob> {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error())), 'image/jpeg', 0.82));
}

function BookReview({ book, token, name, onSaved }: { book: Book; token: string; name: string; onSaved: (review: Written, reward?: string) => void }) {
  const [editing, setEditing] = useState(!book.review);
  const [rating, setRating] = useState(book.review?.rating || 0);
  const [text, setText] = useState(book.review?.review || '');
  const [image, setImage] = useState(book.review?.images?.[0] || '');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const id = `or-${book.product}`;

  const addPhoto = async (file?: File) => {
    if (!file) return;
    setError('');
    setBusy('ছবি যাচ্ছে');
    try {
      const body = new FormData();
      body.append('image', await smaller(file), 'review.jpg');
      const res = await fetch(`${API_BASE}/api/upload/single-image`, { method: 'POST', body });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error();
      setImage(data.url);
    } catch { setError('ছবিটি যোগ করা গেল না। আবার চেষ্টা করুন।'); }
    setBusy('');
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!rating) { setError('তারায় চাপ দিয়ে রেটিং দিন।'); return; }
    if (text.trim().length < 2) { setError('বইটি নিয়ে অন্তত এক লাইন লিখুন।'); return; }
    setError('');
    setBusy('পাঠানো হচ্ছে');
    const images = image ? [image] : [];
    try {
      const saved = await call<{ already?: boolean; reward?: string }>(encodeURIComponent(token), { product: book.product, rating, review: text.trim(), name, images });
      setEditing(false);
      onSaved({ rating, review: text.trim(), images, approved: Boolean(saved?.already) }, saved?.reward);
    } catch (err) { setError((err as Error).message); }
    setBusy('');
  };

  const useHint = (starter: string) => {
    setText((t) => (t.trimEnd() ? `${t.trimEnd()}\n${starter}` : starter));
    box.current?.focus();
  };

  return (
    <article className="bk-panel bk-or-book">
      <BookCover src={book.image} title={book.name} sizes="80px" decorative />
      <div>
        <h2>{book.name}</h2>
        <p className="bk-muted">{book.author}</p>
        {!editing && book.review ? (
          <>
            <p className="bk-or-done"><IcCheck size={18} />{book.review.earlier ? 'আগের অর্ডারে রিভিউ দিয়েছেন' : 'রিভিউ পাঠানো হয়েছে'} <span aria-label={`৫-এর মধ্যে ${bnNum(book.review.rating)}`}>{'★'.repeat(book.review.rating)}</span></p>
            <p>{book.review.review}</p>
            {book.review.approved ? <Link className="bk-link" href={`/product-details/${encodeURIComponent(book.slug)}`}>বইয়ের পাতায় দেখুন</Link>
              : !book.review.earlier && <><p className="bk-muted">প্রকাশের আগে আমরা একবার দেখে নিই।</p><button type="button" className="bk-text-btn" onClick={() => setEditing(true)}>রিভিউ বদলান</button></>}
          </>
        ) : (
          <form onSubmit={send} noValidate>
            <fieldset className="bk-or-stars">
              <legend>রেটিং</legend>
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className={rating >= n ? 'is-on' : undefined}><input type="radio" name={`${id}-rating`} checked={rating === n} onChange={() => setRating(n)} aria-label={`${bnNum(n)} তারা, ${WORDS[n]}`} />★</label>
              ))}
              <span>{WORDS[rating] || 'তারায় চাপ দিন'}</span>
            </fieldset>
            {book.hints?.length > 0 && <div className="bk-chips" role="group" aria-label="লেখার আইডিয়া">{book.hints.map((h) => <button key={h.label} type="button" onClick={() => useHint(h.starter)}>{h.label}</button>)}</div>}
            <Field id={id} label="বইটি নিয়ে আপনার মতামত"><textarea ref={box} id={id} rows={4} maxLength={1500} value={text} placeholder="কেমন লাগলো, কাদের পড়া উচিত, ছাপা ও বাঁধাই কেমন" onChange={(e) => setText(e.target.value)} /></Field>
            <div className="bk-or-photo">
              {image ? <><img src={image} alt="আপনার ছবি" width={72} height={72} /><button type="button" className="bk-text-btn" onClick={() => setImage('')}>ছবি বাদ দিন</button></>
                : <label className="bk-btn bk-btn--line">ছবি যোগ করুন<input type="file" accept="image/*" className="bk-sr" disabled={Boolean(busy)} onChange={(e) => { addPhoto(e.target.files?.[0]); e.target.value = ''; }} /></label>}
            </div>
            {error && <p className="bk-form-error" role="alert">{error}</p>}
            <button type="submit" className="bk-btn bk-btn--go" disabled={Boolean(busy)}>{busy || 'রিভিউ পাঠান'}</button>
          </form>
        )}
      </div>
    </article>
  );
}

export default function OrderReview({ token }: { token: string }) {
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState(token ? '' : 'WhatsApp মেসেজের লিংকটি আবার খুলুন।');
  const [name, setName] = useState('');

  useEffect(() => {
    if (!token) return;
    call<Page>(encodeURIComponent(token)).then((p) => { setPage(p); setName(p.name); }).catch((e: Error) => setError(e.message));
  }, [token]);

  if (error) return <div className="bk-empty"><h2>লিংকটি খোলা যাচ্ছে না</h2><p className="bk-muted">{error}</p><Link href="/product-list" className="bk-btn bk-btn--go">বই দেখুন</Link></div>;
  if (!page) return <span className="bk-ghost bk-ghost--row" aria-busy="true" />;

  const saved = (id: string, review: Written, reward?: string) => {
    toast.success('রিভিউ পাঠানো হয়েছে');
    setPage((p) => p && { ...p, reward: reward || p.reward, books: p.books.map((b) => (b.product === id ? { ...b, review } : b)) });
  };
  const wrote = page.books.some((b) => b.review && !b.review.earlier);

  return (
    <div className="bk-or">
      {page.reward && (
        <section className="bk-panel bk-or-reward"><h2>ধন্যবাদ! আপনার জন্য একটি কুপন</h2><p>পরের অর্ডারে কাজে লাগবে।</p>
          <p><b>{page.reward}</b><button type="button" className="bk-text-btn" onClick={() => navigator.clipboard.writeText(page.reward).then(() => toast.success('কপি হয়েছে')).catch(() => {})}>কপি করুন</button></p></section>
      )}
      {page.expired ? <div className="bk-empty"><h2>এই লিংকের মেয়াদ শেষ</h2><p className="bk-muted">বইয়ের পাতায় গিয়েও রিভিউ দিতে পারেন।</p></div> : (
        <>
          {page.rewardOffered && !page.reward && <p className="bk-note">রিভিউ দিলে পরের অর্ডারে ছাড়ের কুপন পাবেন।</p>}
          <Field id="or-name" label="রিভিউতে আপনার নাম যেভাবে দেখাবে"><input id="or-name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          {page.books.map((b) => <BookReview key={b.product} book={b} token={token} name={name.trim()} onSaved={(r, reward) => saved(b.product, r, reward)} />)}
          {wrote && <p className="bk-note">আগের অর্ডার দেখতে চাইলে <Link href="/order-track" className="bk-link">মোবাইল নম্বর দিয়ে খুঁজুন</Link>।</p>}
        </>
      )}
      {page.more?.length > 0 && <section><ShelfHead title="আপনার জন্য আরও বই" /><div className="bk-grid">{page.more.slice(0, 10).map((p) => <BookCard key={p._id} product={p} />)}</div></section>}
    </div>
  );
}
