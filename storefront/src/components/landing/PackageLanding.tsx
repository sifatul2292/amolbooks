'use client';

import Link from '@/components/common/Link';
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import BookReader from '@/components/common/BookReader';
import Book3D from '@/components/shop/Book3D';
import BookCover from '@/components/shop/BookCover';
import BookSet from '@/components/shop/BookSet';
import { IcBag, IcBook, IcChevron, IcGift, IcMinus, IcPlus, IcTruck } from '@/components/shop/icons';
import LandingOrder from './LandingOrder';
import PeekBook, { type Sample } from './PeekBook';
import Reel from './Reel';
import { readDraft, saveDraft } from './draft';
import { clipsFor } from '@/lib/bookVideos';
import { addToCart } from '@/lib/cart';
import { firstPageUrl } from '@/lib/catalog';
import { hasFreeDelivery } from '@/lib/freeDelivery';
import { giftState } from '@/lib/gift';
import { trackView } from '@/lib/gtm';
import type { Words } from '@/lib/packageWords';
import { bnNum, coverImage, firstOf, listPrice, productHref, sellingPrice, taka } from '@/lib/product';
import type { GiftOffer, Product } from '@/types';

export interface PackBook { product: Product; quantity: number; words: Words }

/** The pages of a sample, as the open book shows them: two at a time. */
const spreads = (book: Product): Sample[] => {
  const page = firstPageUrl(book.pdfFile);
  return page ? [2, 4, 6, 8].map((n) => ({ left: `${page}?page=${n}`, file: `${page}?page=${n + 1}`, title: `নমুনার পাতা ${bnNum(n)} ও ${bnNum(n + 1)}` })) : [];
};

/** Turns through real sample pages of whichever book of the package is picked. */
function Inside({ books, onRead }: { books: Product[]; onRead: (book: Product) => void }) {
  const [at, setAt] = useState(0);
  const [missing, setMissing] = useState<string[]>([]);
  const book = books[at];
  const pages = spreads(book).filter((s) => !missing.includes(s.file));
  return (
    <section className="bk-sec bk-lp-inside" id="inside">
      <div className="bk-wrap">
        <div className="bk-lp-say is-mid"><h2>কেনার আগে ভেতরটা দেখে নিন</h2><p>বই বেছে নিন, আসল পাতাগুলো উল্টে দেখুন।</p></div>
        <PeekBook
          key={`${book._id}-${pages.length}`}
          cover={coverImage(book) || ''}
          title={book.name}
          samples={pages.length ? pages : [{ file: firstPageUrl(book.pdfFile)!, title: 'নমুনার প্রথম পাতা' }]}
          onMissing={(file) => { if (pages.length) setMissing((m) => [...m, file]); }}
          onRead={() => onRead(book)}
          side={(
            <ol className="bk-pk-tabs">
              {books.map((b, i) => (
                <li key={b._id}><button type="button" aria-pressed={i === at} onClick={() => setAt(i)}><BookCover src={coverImage(b)} title="" sizes="44px" decorative /><span><b>{b.name}</b><small>{firstOf(b.author)?.name}</small></span></button></li>
              ))}
            </ol>
          )}
        />
      </div>
    </section>
  );
}

/** A special package as a page of its own: its books, a look inside them, the offer and the order form. */
export default function PackageLanding({ pack, books, words, offer, notebook, tone, children }: {
  /** The package as the cart and the order know it. */
  pack: Product;
  books: PackBook[];
  words: Words;
  offer: GiftOffer | null;
  /** Picture of the free notebook. */
  notebook?: string;
  tone?: string;
  /** Other packages, after the order form. */
  children?: ReactNode;
}) {
  const [copies, setCopies] = useState(1);
  const [reading, setReading] = useState<{ title: string; file: string } | null>(null);
  const draftKey = `ab_package_copies_${pack._id}`;

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { trackView(pack); }, [pack._id]);
  useEffect(() => { const old = Number(readDraft<number>(draftKey)); if (old >= 1 && old <= 100) setCopies(Math.floor(old)); }, [draftKey]);
  const setCount = (n: number) => { setCopies(n); saveDraft(draftKey, n); };

  // On phones the order bar takes the place of the tab bar, as on a book's own page.
  useEffect(() => {
    document.body.classList.add('has-buybar');
    return () => document.body.classList.remove('has-buybar');
  }, []);

  const lines = useMemo(() => [{ product: pack, quantity: copies }], [pack, copies]);
  const price = sellingPrice(pack);
  const list = books.reduce((n, b) => n + Math.max(listPrice(b.product), sellingPrice(b.product)) * b.quantity, 0);
  const count = books.reduce((n, b) => n + b.quantity, 0);
  const pages = books.reduce((n, b) => n + (Number(b.product.totalPages) || 0) * b.quantity, 0);
  const free = hasFreeDelivery(lines);
  const gift = giftState(offer, [{ _id: pack._id, product: pack, quantity: 1 }])?.earned ? offer?.giftProduct : undefined;
  const all = books.map((b) => b.product);
  const readable = all.filter((p) => p.pdfFile);
  const clips = all.flatMap((p) => clipsFor(p.slug));
  const read = (p: Product) => setReading({ title: p.name, file: p.pdfFile! });
  const ship = free ? 'সারাদেশে ডেলিভারি ফ্রি' : 'সারাদেশে ডেলিভারি, বই হাতে পেয়ে টাকা দিন';

  return (
    <main className="bk-calm" style={tone ? ({ '--tone': tone } as CSSProperties) : undefined}>
      <section className="bk-lp-hero is-set">
        <div className="bk-wrap">
          <div className="bk-lp-title">
            <p>{bnNum(count)}টি বইয়ের প্যাকেজ</p>
            <h1>{pack.name}</h1>
          </div>
          <div className="bk-lp-book bk-pk-stage">
            <BookSet books={all} sizes="(max-width: 899px) 38vw, 280px" onPick={read} />
            {readable.length > 0 && <p className="bk-pk-hint"><svg viewBox="0 0 34 30" width="26" height="23" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 27C5 16 10 9 24 5M15 3l10 1-4 9" /></svg>যেকোনো বইয়ে চাপুন, একটু পড়ে দেখুন</p>}
          </div>
          <div className="bk-lp-lead">
            <p className="bk-lp-intro">{words.lead}</p>
            <p className="bk-price"><b>{taka(price)}</b>{list > price && <><s>{taka(list)}</s><span>{taka(list - price)} সাশ্রয়</span></>}</p>
            <div className="bk-lp-do"><a href="#order" className="bk-btn bk-btn--white">অর্ডার করুন</a><button type="button" className="bk-btn is-ghost" onClick={(e) => addToCart(pack, copies, e.currentTarget)}><IcBag size={20} />কার্টে নিন</button></div>
            <ul className="bk-pk-with">
              <li><IcTruck size={20} />{ship}</li>
              {gift && <li><IcGift size={20} />সঙ্গে Amol Notebook ফ্রি</li>}
            </ul>
          </div>
        </div>
      </section>

      <section className="bk-sec" id="books">
        <div className="bk-wrap">
          <div className="bk-lp-say is-mid"><h2>প্যাকেজের {bnNum(count)}টি বই</h2>{pages > 0 && <p>সব মিলিয়ে {bnNum(pages)} পৃষ্ঠা। কোন বইয়ে কী আছে, দেখে নিন।</p>}</div>
          <ol className="bk-pk-books">
            {books.map(({ product: p, quantity, words: say }) => (
              <li key={p._id}>
                <Link href={productHref(p)} className="bk-pk-cover" tabIndex={-1} aria-hidden="true"><Book3D src={coverImage(p)} title={p.name} pages={p.totalPages} binding={p.currentVersion} sizes="(max-width: 767px) 30vw, 190px" decorative /></Link>
                <div>
                  <h3><Link href={productHref(p)}>{p.name}</Link>{quantity > 1 && ` × ${bnNum(quantity)}`}</h3>
                  <small>{[firstOf(p.author)?.name, p.totalPages ? `${bnNum(p.totalPages)} পৃষ্ঠা` : '', p.currentVersion].filter(Boolean).join(', ')}</small>
                </div>
                <div className="bk-pk-say">
                  {say.lead && <p>{say.lead}</p>}
                  {say.more.length > 0 && <details><summary>আরও পড়ুন</summary>{say.more.map((t) => <p key={t}>{t}</p>)}</details>}
                  <div className="bk-pk-do">
                    {p.pdfFile && <button type="button" className="bk-btn bk-btn--line" onClick={() => read(p)}><IcBook size={19} />একটু পড়ে দেখুন</button>}
                    <Link href={productHref(p)}>বইয়ের পেজ <IcChevron size={15} /></Link>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {readable.length > 0 && <Inside books={readable} onRead={read} />}

      {clips.length > 0 && <Reel clips={clips} />}

      <section className="bk-sec bk-lp-band" id="offer">
        <div className="bk-wrap bk-pk-offer">
          <div className="bk-lp-say">
            <h2>এক প্যাকেজে যা যা পাচ্ছেন</h2>
            {words.more.length > 0 ? words.more.map((t) => <p key={t}>{t}</p>) : <p>{bnNum(count)}টি বই এক অর্ডারে, একসাথে হাতে পাবেন।</p>}
            {gift && (
              <div className="bk-lp-note">
                {notebook && <BookCover src={notebook} title="" sizes="60px" decorative />}
                <p><b>Amol Notebook ফ্রি</b><small>৭২ পৃষ্ঠার নোটবুক, অর্ডারের সঙ্গে নিজে থেকেই যোগ হবে</small></p>
              </div>
            )}
          </div>
          <div className="bk-pk-bill">
            <dl>
              {books.map(({ product: p, quantity }) => <div key={p._id}><dt>{p.name}{quantity > 1 && ` × ${bnNum(quantity)}`}</dt><dd>{taka(Math.max(listPrice(p), sellingPrice(p)) * quantity)}</dd></div>)}
              {list > price && <div className="is-off"><dt>প্যাকেজে সাশ্রয়</dt><dd>−{taka(list - price)}</dd></div>}
              {gift && <div><dt>Amol Notebook</dt><dd>ফ্রি</dd></div>}
              <div><dt>ডেলিভারি</dt><dd>{free ? 'ফ্রি' : 'ঠিকানা অনুযায়ী'}</dd></div>
              <div className="is-sum"><dt>প্যাকেজের দাম</dt><dd>{taka(price)}</dd></div>
            </dl>
            <a href="#order" className="bk-btn bk-btn--go">অর্ডার করুন</a>
            <button type="button" className="bk-btn bk-btn--line" onClick={(e) => addToCart(pack, copies, e.currentTarget)}><IcBag size={20} />কার্টে নিন, আরও বই দেখি</button>
          </div>
        </div>
      </section>

      <section className="bk-land-order bk-pk-order" id="order">
        <div className="bk-wrap">
          <LandingOrder pack landing={{ key: `package-${pack._id}`, single: true, free: ship }} lines={lines}>
            <div className="bk-land-copies">
              <p><b>কয়টি প্যাকেজ নেবেন?</b></p>
              <div className="bk-qty">
                <button type="button" disabled={copies <= 1} onClick={() => setCount(copies - 1)} aria-label="একটি কমান"><IcMinus size={16} /></button>
                <output aria-live="polite">{bnNum(copies)}</output>
                <button type="button" disabled={copies >= 100} onClick={() => setCount(copies + 1)} aria-label="একটি বাড়ান"><IcPlus size={16} /></button>
              </div>
            </div>
          </LandingOrder>
        </div>
      </section>

      {children}

      {reading && <BookReader key={reading.file} {...reading} onClose={() => setReading(null)} />}
    </main>
  );
}
