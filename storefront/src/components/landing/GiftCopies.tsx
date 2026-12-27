'use client';

import { useEffect, useState } from 'react';
import Book3D from '@/components/shop/Book3D';
import { IcGift, IcMinus, IcPlus, IcTruck } from '@/components/shop/icons';
import { bnNum, sellingPrice, taka } from '@/lib/product';
import type { Product } from '@/types';

/** Books drawn on the shelf; more copies are said in words. */
const DRAWN = 3;
const latin = (v: string) => v.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/\D/g, '').slice(0, 3);

/** One copy to keep, one to give: two or more copies travel free. */
export default function GiftCopies({ product, name, cover, copies, max, onCopies }: { product: Product; name: string; cover: string; copies: number; max: number; onCopies: (n: number) => void }) {
  const [typed, setTyped] = useState(String(copies));
  useEffect(() => { setTyped(String(copies)); }, [copies]);
  const wrong = !(Number(typed) >= 1 && Number(typed) <= max);
  const free = copies >= 2;

  return (
    <section className="bk-sec" id="copies">
      <div className="bk-wrap">
        <div className="bk-lp-gift">
          <div className="bk-lp-gift-say">
            <p className="bk-lp-kicker"><IcGift size={19} />প্রিয়জন অফার</p>
            <h2>নিজের জন্য এক কপি, প্রিয়জনের জন্য আরেক কপি</h2>
            <p>{name} একের অধিক কপি নিলে <b>ডেলিভারি চার্জ একদম ফ্রি</b>। নিজে পড়ুন, আর প্রিয়জনকে উপহার দিন।</p>
            <p className="bk-muted">আপনার উপহার দেওয়া বইটি পড়ে যে আমল করবে, আপনার জন্য সেটি সাদাকায়ে জারিয়া হয়ে যাবে, ইনশাআল্লাহ।</p>
          </div>
          <div className="bk-lp-gift-pick">
            <div className={`bk-lp-shelf is-${Math.min(copies, DRAWN)}`} aria-hidden="true">
              {Array.from({ length: Math.min(copies, DRAWN) }, (_, i) => (
                <span key={i}>
                  <Book3D src={cover} title={name} pages={product.totalPages} binding={product.currentVersion} sizes="150px" decorative />
                  {i === 1 && <em>প্রিয়জনের জন্য</em>}
                </span>
              ))}
              {copies > DRAWN && <b>+{bnNum(copies - DRAWN)}</b>}
            </div>
            <div className="bk-lp-count">
              <label htmlFor="lp-copies">কত কপি নেবেন?</label>
              <div className="bk-qty">
                <button type="button" disabled={copies <= 1} onClick={() => onCopies(copies - 1)} aria-label="এক কপি কমান"><IcMinus size={16} /></button>
                <input
                  id="lp-copies"
                  inputMode="numeric"
                  value={bnNum(typed)}
                  aria-invalid={wrong || undefined}
                  aria-describedby="lp-copies-note"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => { const v = latin(e.target.value); setTyped(v); if (Number(v) >= 1 && Number(v) <= max) onCopies(Number(v)); }}
                  onBlur={() => setTyped(String(copies))}
                />
                <button type="button" disabled={copies >= max} onClick={() => onCopies(copies + 1)} aria-label="এক কপি বাড়ান"><IcPlus size={16} /></button>
              </div>
              <p><span>{bnNum(copies)} কপির মূল্য</span><b>{taka(sellingPrice(product) * copies)}</b></p>
            </div>
            <p id="lp-copies-note" role="status" className={wrong ? 'bk-form-error' : `bk-lp-ship${free ? ' is-free' : ''}`}>
              {wrong ? `১ থেকে ${bnNum(max)} এর মধ্যে কপি সংখ্যা দিন।` : <><IcTruck size={20} />{free ? 'ডেলিভারি ফ্রি, প্রিয়জন অফার চালু' : 'আরও ১টি কপি নিলেই ডেলিভারি ফ্রি'}</>}
            </p>
            <a href="#order" className="bk-btn bk-btn--go">অর্ডার করুন</a>
          </div>
        </div>
      </div>
    </section>
  );
}
