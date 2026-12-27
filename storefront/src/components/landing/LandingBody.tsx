'use client';

import Link from '@/components/common/Link';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import BookReader from '@/components/common/BookReader';
import BookCover from '@/components/shop/BookCover';
import BestDeck from '@/components/shop/BestDeck';
import BookStage from '@/components/shop/BookStage';
import { IcBook, IcCheck, IcChevron, IcMinus, IcPlus, IcTruck } from '@/components/shop/icons';
import Companion from './Companion';
import Featured from './Featured';
import GiftCopies from './GiftCopies';
import LandingOrder from './LandingOrder';
import PeekBook from './PeekBook';
import Reel from './Reel';
import Shelf from './Shelf';
import { readDraft, saveDraft } from './draft';
import { firstPageUrl } from '@/lib/catalog';
import { trackCollection, trackView } from '@/lib/gtm';
import { assetUrl, type Landing, type LandingBook } from '@/lib/landings';
import { bnNum, coverImage, isInStock, listPrice, productHref, sellingPrice, taka } from '@/lib/product';
import type { Product } from '@/types';

/** Volume 2's record still points at volume 1's preview. */
const WRONG_SAMPLE: Record<string, string> = { 'poro-2-89': '-boimate-2391.pdf' };
const sampleOf = (book: LandingBook, product?: Product): string => {
  const own = product?.pdfFile;
  if (own && !(WRONG_SAMPLE[book.slug] && own.endsWith(WRONG_SAMPLE[book.slug]))) return own;
  return book.sample ? assetUrl(book.sample) : '';
};

/** One drawing for each weekly topic, in the order of the list. */
const TOPIC_ICONS = [
  'M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14',
  'M7 3h12v15a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a2 2 0 0 1 4 0v10a1 1 0 0 0 2 0v-2h10M11 7h5m-5 4h5',
  'M4 13V9a2 2 0 0 1 4 0v3m12 1V9a2 2 0 0 0-4 0v3M3 11l5 3 2 4v3m11-10-5 3-2 4v3M12 3v3M8 4l1 2m7-2-1 2',
  'M10 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M4 9a2 2 0 1 0 4 0 2 2 0 1 0-4 0M3 15a2 2 0 1 0 4 0 2 2 0 1 0-4 0M8 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0M17 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0m1-6 2-3m-2 3 3 1',
  'M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM8 3v4m8-4v4M4 10h16m-12 5 3 3 5-5',
  'M12 3v18M5 7h14M7 7l-4 7h8L7 7Zm10 0-4 7h8l-4-7ZM8 21h8',
  'm12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3ZM12 8v5m0 3h.01',
  'M4 21h16M6 21V10a6 6 0 0 1 12 0v11M10 21v-7a2 2 0 0 1 4 0v7M12 1v3',
];

function Video({ video }: { video: NonNullable<Landing['video']> }) {
  const [on, setOn] = useState(false);
  return (
    <section className="bk-sec">
      <div className="bk-wrap bk-land-video">
        <div><h2>{video.title}</h2><p className="bk-muted">{video.note}</p></div>
        <div className={`bk-land-frame${video.youtube ? ' is-tube' : ''}`}>
          {!on ? (
            <button type="button" onClick={() => setOn(true)} aria-label={`${video.title}: ভিডিও চালান`}>
              <img src={assetUrl(video.poster)} alt="" loading="lazy" /><i aria-hidden="true">▶</i>
            </button>
          ) : video.youtube ? (
            <iframe src={`https://www.youtube-nocookie.com/embed/${video.youtube}?autoplay=1&rel=0`} title={video.title} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
          ) : <video src={assetUrl(video.src!)} poster={assetUrl(video.poster)} controls autoPlay playsInline />}
        </div>
      </div>
    </section>
  );
}

export default function LandingBody({ landing, products }: { landing: Landing; products: Product[] }) {
  const bySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);
  const canBuy = (slug: string) => { const p = bySlug.get(slug); return Boolean(p && isInStock(p)); };
  const main = landing.books.map((b) => b.slug);
  const ready = main.filter(canBuy);
  const [picked, setPicked] = useState<string[]>(ready);
  const [copies, setCopies] = useState(1);
  const [reading, setReading] = useState<{ title: string; file: string; coming?: boolean } | null>(null);
  const [giftAdded, setGiftAdded] = useState(false);
  const [restored, setRestored] = useState(false);
  const seen = useRef(false);

  useEffect(() => {
    if (seen.current) return;
    seen.current = true;
    const books = main.map((s) => bySlug.get(s)).filter((p): p is Product => Boolean(p));
    trackCollection(landing.key, landing.title, books);
    if (landing.single && books[0]) trackView(books[0]); // this page is the book's own page for the ads
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // On phones the order bar takes the place of the tab bar, as on a book's own page.
  useEffect(() => {
    if (ready.length === 0) return;
    document.body.classList.add('has-buybar');
    return () => document.body.classList.remove('has-buybar');
  }, [ready.length]);

  const maxCopies = Math.min(100, bySlug.get(main[0])?.trackQuantity ? Number(bySlug.get(main[0])?.quantity) || 1 : 100);
  // The choice of books survives a reload, as long as the books can still be bought.
  const draftKey = `ab_landing_books_${landing.key}`;
  useEffect(() => {
    const old = readDraft<{ picked?: string[]; copies?: number }>(draftKey);
    if (Array.isArray(old?.picked)) setPicked(old.picked.filter(canBuy));
    if (Number(old?.copies) >= 1) setCopies(Math.min(maxCopies, Math.floor(Number(old!.copies))));
    setRestored(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);
  useEffect(() => { if (restored) saveDraft(draftKey, { picked, copies }); }, [restored, draftKey, picked, copies]);

  const together = landing.together?.slugs || [];
  const togetherReady = together.length > 0 && together.every(canBuy);
  const togetherOn = togetherReady && together.every((s) => picked.includes(s));
  const flip = (slugs: string[]) => setPicked((now) => (slugs.every((s) => now.includes(s)) ? now.filter((s) => !slugs.includes(s)) : [...now, ...slugs.filter((s) => !now.includes(s))]));

  // In page order, so the same choice always sends the same request.
  const order = [...new Set([...main, landing.featured?.slug, landing.companion?.slug, ...together, ...(landing.extras?.books || []).map((b) => b.slug)])].filter((s): s is string => Boolean(s && picked.includes(s)));
  const lines = order.map((slug) => ({ product: bySlug.get(slug)!, quantity: landing.single && slug === main[0] ? copies : 1 }));

  const setBooks = ready.map((s) => bySlug.get(s)!);
  const whole = ready.length === main.length;
  const sum = setBooks.reduce((n, p) => n + sellingPrice(p), 0);
  const setPrice = whole && landing.setPrice ? Math.min(landing.setPrice, sum) : sum;
  const setList = setBooks.reduce((n, p) => n + listPrice(p), 0);
  const first = landing.books[0];
  const firstSample = landing.single ? sampleOf(first, bySlug.get(first.slug)) : '';
  const readFirst = () => setReading({ title: bySlug.get(first.slug)?.name || landing.title, file: firstSample });
  const cover = (b: LandingBook) => (b.cover ? assetUrl(b.cover) : coverImage(bySlug.get(b.slug) || {}));
  const mainBook = bySlug.get(first.slug);
  const [name, ...rest] = landing.title.split('। ');
  const companion = landing.companion && bySlug.get(landing.companion.slug);
  const extras = (landing.extras?.books || []).filter((b) => bySlug.has(b.slug) && !(companion && b.slug === landing.companion!.slug));

  const featured = landing.featured && bySlug.get(landing.featured.slug);
  const notebook = landing.featured?.gift && bySlug.get(landing.featured.gift.slug);

  const row = (b: LandingBook) => {
    const p = bySlug.get(b.slug);
    if (!p) return null;
    const on = picked.includes(b.slug);
    const ok = isInStock(p);
    const sample = sampleOf(b, p);
    return (
      <li key={b.slug} className={`bk-land-book${on ? ' is-on' : ''}`}>
        <Link href={productHref(p)} className="bk-land-cover" tabIndex={-1} aria-hidden="true"><BookCover src={cover(b)} title={p.name} sizes="120px" /></Link>
        <div>
          {b.topic && <small>{b.topic}</small>}
          <h3><Link href={productHref(p)}>{p.name}</Link></h3>
          {b.summary && <p>{b.summary}</p>}
          {b.gift && <p className="bk-land-gift">{b.gift}</p>}
          <p className="bk-price"><b>{taka(sellingPrice(p))}</b>{listPrice(p) > sellingPrice(p) && <s>{taka(listPrice(p))}</s>}</p>
          <div className="bk-land-do">
            <label className="bk-land-pick"><input type="checkbox" checked={on} disabled={!ok} onChange={() => flip([b.slug])} />{ok ? (on ? 'নেওয়া হয়েছে' : 'এই বইটি নেব') : 'স্টক শেষ'}</label>
            {sample && <button type="button" className="bk-text-btn" onClick={() => setReading({ title: p.name, file: sample })}>একটু পড়ে দেখুন</button>}
          </div>
        </div>
      </li>
    );
  };

  if (ready.length === 0) {
    return <main className="bk-wrap bk-empty"><IcBook size={34} /><h1>{landing.title}</h1><p className="bk-muted">বইগুলো এই মুহূর্তে পাওয়া যাচ্ছে না।</p><Link href="/product-list" className="bk-btn bk-btn--go">সব বই দেখুন</Link></main>;
  }

  return (
    <main className="bk-calm" style={landing.tone ? ({ '--tone': landing.tone } as CSSProperties) : undefined}>
      <section className={`bk-lp-hero${landing.single ? '' : ' is-set'}`}>
        <div className="bk-wrap">
          <div className="bk-lp-title">
            <p>{landing.eyebrow}</p>
            <h1>{name}{rest.length > 0 && <span>{rest.join('। ').replace(/।$/, '')}</span>}</h1>
          </div>
          <div className="bk-lp-book">
            {landing.single && mainBook ? (
              <BookStage
                cover={cover(first)}
                src={cover(first)}
                title={mainBook.name}
                pages={mainBook.totalPages}
                binding={mainBook.currentVersion}
                inside={firstPageUrl(firstSample)}
                reading={Boolean(reading && !reading.coming && reading.file === firstSample)}
                onOpening={() => setReading({ title: mainBook.name, file: firstSample, coming: true })}
                onRead={firstSample ? readFirst : undefined}
              />
            ) : (
              <BestDeck
                books={landing.books.flatMap((b) => { const p = bySlug.get(b.slug); return p ? [{ ...p, images: [cover(b) || ''] }] : []; })}
                label={landing.title}
                tag={(p) => landing.books.find((b) => b.slug === p.slug)?.topic || 'এই সংগ্রহের বই'}
              />
            )}
          </div>
          <div className="bk-lp-lead">
            <p className="bk-lp-intro">{landing.intro}</p>
            {landing.stats && <dl className="bk-lp-stats">{landing.stats.map(([v, k]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
            <p className="bk-price"><b>{taka(setPrice)}</b>{setList > setPrice && <><s>{taka(setList)}</s><span>{taka(setList - setPrice)} সাশ্রয়</span></>}</p>
            {!landing.single && <small>{whole ? landing.setLabel : `মজুত আছে ${bnNum(ready.length)}টি বই`}</small>}
            <div className="bk-lp-do"><a href="#order" className="bk-btn bk-btn--white">অর্ডার করুন</a>{firstSample ? <button type="button" className="bk-btn is-ghost" onClick={readFirst}>একটু পড়ে দেখুন</button> : <a href="#books" className="bk-btn is-ghost">বই বেছে নিন</a>}</div>
            <p className="bk-lp-ship"><IcTruck size={20} />{landing.free}</p>
          </div>
        </div>
      </section>

      {landing.samples && (
        <section className="bk-sec bk-lp-inside">
          <div className="bk-wrap">
            <div className="bk-lp-say is-mid"><h2>ভেতরের পাতাই বলুক বাকি কথা</h2>{landing.samplesNote && <p>{landing.samplesNote}</p>}</div>
            <PeekBook cover={cover(first) || ''} title={mainBook?.name || landing.title} samples={landing.samples} onRead={firstSample ? readFirst : undefined} />
          </div>
        </section>
      )}

      {landing.single && landing.clips && <Reel clips={landing.clips} note={landing.clipsNote} />}

      {landing.video && <Video video={landing.video} />}

      {!landing.single && (
        <section className="bk-sec" id="books">
          <div className="bk-wrap">
            <div className="bk-head"><h2>বই বেছে নিন<small>শুরুতে সব কটি বই নেওয়া আছে। চাইলে বাদ দিন।</small></h2>{!ready.every((s) => picked.includes(s)) && <button type="button" className="bk-text-btn" onClick={() => setPicked((now) => [...new Set([...now, ...ready])])}>সবগুলো নিন</button>}</div>
            <ul className="bk-land-list">{landing.books.map(row)}</ul>
          </div>
        </section>
      )}

      {togetherReady && landing.together && (
        <section className="bk-sec">
          <div className="bk-wrap bk-land-more">
            <div><h2>{landing.together.title}</h2><p>{landing.together.note}</p><p className="bk-price"><b>{taka(together.reduce((n, s) => n + sellingPrice(bySlug.get(s)!), 0))}</b></p>
              <button type="button" className={`bk-btn ${togetherOn ? 'bk-btn--dark' : 'bk-btn--go'}`} aria-pressed={togetherOn} onClick={() => flip(together)}>{togetherOn ? <><IcCheck size={18} />৫ খণ্ড যোগ হয়েছে</> : '৫ খণ্ড নেব'}</button></div>
            <div className="bk-land-covers is-5" aria-hidden="true">{together.map((s) => <BookCover key={s} src={coverImage(bySlug.get(s)!)} title="" sizes="120px" decorative />)}</div>
          </div>
        </section>
      )}

      {!landing.single && landing.clips && <Reel clips={landing.clips} note={landing.clipsNote} />}

      {landing.topics && (
        <section className="bk-sec bk-lp-band"><div className="bk-wrap">
          <div className="bk-lp-say is-mid"><h2>{landing.topics.title}</h2>{landing.topics.note && <p>{landing.topics.note}</p>}</div>
          <ul className="bk-lp-topics">{landing.topics.list.map(([t, text], i) => (
            <li key={t}>
              {TOPIC_ICONS[i] && <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TOPIC_ICONS[i]} /></svg>}
              <div><h3>{t}</h3><p>{text}</p></div>
            </li>
          ))}</ul>
        </div></section>
      )}

      {landing.duas && (
        <section className="bk-sec bk-lp-band"><div className="bk-wrap">
          <div className="bk-lp-say is-mid"><h2>বইয়ের দুআ যেভাবে পাবেন</h2><p>আরবি দুআ, বাংলা উচ্চারণ ও অর্থ, একসাথে</p></div>
          <ul className="bk-lp-duas" aria-label="বই থেকে নেওয়া দুআ">{landing.duas.map((d) => (
            <li key={d.title}>
              <h3>{d.title}</h3>
              <p lang="ar" dir="rtl">{d.arabic}</p>
              <p><b>উচ্চারণ</b>{d.say}</p>
              <p><b>অর্থ</b>{d.meaning}</p>
              {d.page && <small>মুদ্রিত পৃষ্ঠা {bnNum(d.page)}</small>}
            </li>
          ))}</ul>
          {firstSample && <p className="bk-lp-center"><button type="button" className="bk-btn bk-btn--line" onClick={readFirst}>আরও নমুনা পড়ে দেখুন</button></p>}
        </div></section>
      )}

      {landing.story?.image && (
        <section className="bk-sec"><div className="bk-wrap bk-lp-tracker">
          <button type="button" onClick={readFirst} disabled={!firstSample} aria-label={landing.story.button || landing.story.title}><img src={assetUrl(landing.story.image)} alt="" loading="lazy" width={648} height={1000} /></button>
          <div className="bk-lp-say"><h2>{landing.story.title}</h2>{landing.story.text.map((t) => <p key={t}>{t}</p>)}{firstSample && landing.story.button && <button type="button" className="bk-btn bk-btn--line" onClick={readFirst}>{landing.story.button}</button>}</div>
        </div></section>
      )}

      {landing.single && landing.facts && (
        <section className="bk-sec"><div className="bk-wrap bk-lp-facts">
          <div className="bk-lp-say"><h2>{landing.factsTitle || 'বইয়ের তথ্য'}</h2>{landing.factsNote && <p>{landing.factsNote}</p>}{mainBook && <Link href={productHref(mainBook)} className="bk-lp-more">বইটির পেজ দেখুন <IcChevron size={15} /></Link>}</div>
          <dl className="bk-facts-list">{landing.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        </div></section>
      )}

      {((landing.story && !landing.story.image) || landing.person || (landing.facts && !landing.single)) && (
        <section className="bk-sec"><div className="bk-wrap bk-land-about">
          {landing.person && <div className="bk-land-person"><img src={assetUrl(landing.person.photo)} alt={landing.person.name} width={96} height={96} loading="lazy" /><div><h2>{landing.person.name}</h2><p>{landing.person.bio}</p></div></div>}
          {landing.story && !landing.story.image && <div><h2>{landing.story.title}</h2>{landing.story.text.map((t) => <p key={t}>{t}</p>)}</div>}
          {landing.facts && !landing.single && <dl className="bk-facts-list">{landing.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
        </div></section>
      )}

      {landing.photos?.map((g) => (
        <section key={g.title} className="bk-sec"><div className="bk-wrap"><div className="bk-head"><h2>{g.title}<small>{g.note}</small></h2></div>
          <ul className="bk-land-photos">{g.files.map((f, i) => <li key={f}><a href={assetUrl(f)} target="_blank" rel="noopener"><img src={assetUrl(f)} alt={`${g.title} ${bnNum(i + 1)}`} width={650} height={650} loading="lazy" /></a></li>)}</ul></div></section>
      ))}

      {landing.books.some((b) => b.review) && (
        <section className="bk-sec"><div className="bk-wrap"><div className="bk-head"><h2>পাঠকরা কী বলছেন<small>অন্য বইয়ের দোকানে প্রকাশিত মতামত, উৎসসহ</small></h2></div>
          <ul className="bk-land-reviews">{landing.books.filter((b) => b.review).map((b) => (
            <li key={b.slug}><p>{b.review!.text}</p><b>{b.review!.by}</b><small>{bySlug.get(b.slug)?.name}</small>{b.source && <a href={b.source.url} target="_blank" rel="noopener nofollow">★ {bnNum(b.source.rating)} ({bnNum(b.source.count)}), {b.source.name}</a>}</li>
          ))}</ul></div></section>
      )}

      {!landing.single && extras.length > 0 && landing.extras && (
        <section className="bk-sec"><div className="bk-wrap"><div className="bk-head"><h2>{landing.extras.title}<small>{landing.extras.note}</small></h2></div>
          <ul className="bk-land-list">{extras.map(row)}</ul></div></section>
      )}

      {landing.copiesOffer && mainBook && <GiftCopies product={mainBook} name={name.replace(/।$/, '')} cover={cover(first) || ''} copies={copies} max={maxCopies} onCopies={setCopies} />}

      {featured && mainBook && (
        <Featured
          words={landing.featured!}
          main={mainBook}
          mainCover={cover(first) || ''}
          product={featured}
          gift={notebook && isInStock(notebook) ? notebook : undefined}
          giftAdded={giftAdded}
          on={picked.includes(featured.slug)}
          free={copies >= 2 || Boolean(landing.featured!.freeDelivery && picked.includes(featured.slug))}
          lines={lines}
          onFlip={() => flip([featured.slug])}
          onRead={featured.pdfFile ? () => setReading({ title: featured.name, file: featured.pdfFile! }) : undefined}
        />
      )}

      <section className="bk-land-order" id="order">
        <div className="bk-wrap">
          {landing.closing && <div className="bk-lp-say is-mid"><h2>{landing.closing.title}</h2><p>{landing.closing.note}</p></div>}
          <LandingOrder landing={landing} lines={lines} onGift={setGiftAdded}>
            {landing.single && (
              <div className="bk-land-copies">
                <p><b>কত কপি নেবেন?</b></p>
                <div className="bk-qty">
                  <button type="button" disabled={copies <= 1} onClick={() => setCopies((n) => n - 1)} aria-label="এক কপি কমান"><IcMinus size={16} /></button>
                  <output aria-live="polite">{bnNum(copies)}</output>
                  <button type="button" disabled={copies >= maxCopies} onClick={() => setCopies((n) => n + 1)} aria-label="এক কপি বাড়ান"><IcPlus size={16} /></button>
                </div>
              </div>
            )}
          </LandingOrder>
        </div>
      </section>

      {companion && mainBook && (
        <Companion
          words={landing.companion!}
          mainCover={cover(first) || ''}
          main={mainBook}
          product={companion}
          on={picked.includes(companion.slug)}
          onFlip={() => flip([companion.slug])}
          onRead={companion.pdfFile ? () => setReading({ title: companion.name, file: companion.pdfFile! }) : undefined}
        />
      )}

      {landing.single && extras.length > 0 && landing.extras && <Shelf words={landing.extras} books={extras.map((b) => bySlug.get(b.slug)!)} picked={picked} onFlip={(slug) => flip([slug])} />}

      {landing.faq && landing.faq.length > 0 && (
        <section className="bk-sec"><div className="bk-wrap bk-land-faq"><h2>আপনার প্রশ্নের উত্তর</h2>{landing.faq.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
      )}

      {reading && <BookReader key={reading.file} {...reading} onClose={() => setReading(null)} />}
    </main>
  );
}
