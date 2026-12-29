'use client';

import PublisherHead from './PublisherHead';
import Link from '@/components/common/Link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type FormEvent, type MouseEvent, type ReactNode } from 'react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import BookCard from '@/components/shop/BookCard';
import Shelf, { ShelfHead } from '@/components/shop/Shelf';
import { IcBook, IcChevron, IcClose, IcFilter, IcSearch, IcWhatsApp } from '@/components/shop/icons';
import { trackSearch } from '@/lib/gtm';
import { noteSearch } from '@/lib/shopData';
import { DEFAULT_SORT, listHref, PAGE_SIZE, SORTS, type ListQuery, type SortKey } from '@/lib/listing';
import { bnNum, taka } from '@/lib/product';
import { OWN_PUBLISHER, SUBJECTS, subjectHref } from '@/lib/subjects';
import type { Choice, Facets } from '@/lib/bookIndex';
import type { Product } from '@/types';

interface Props {
  query: ListQuery;
  /** null when the shop's API could not be reached. */
  page: { books: Product[]; total: number; /** 'similar' or 'popular' when nothing matched the search itself. */ related: string } | null;
  facets: Facets;
  /** Name of the subject, author or publisher being shown. */
  collectionName: string;
  suggestions: Product[];
}

type Go = (href: string) => void;

/** A real link that keeps the list on screen while the next one loads. */
function Pick({ href, go, children, ...rest }: { href: string; go: Go; children: ReactNode; className?: string; 'aria-current'?: 'page' | 'true'; 'aria-label'?: string; rel?: string }) {
  const onClick = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    go(href);
  };
  return <Link href={href} onClick={onClick} prefetch={false} {...rest}>{children}</Link>;
}

function ChoiceList({ title, choices, selected, hrefFor, go, moreHref, all = false }: {
  title: string;
  choices: Choice[];
  selected: string;
  /** '' clears the choice. */
  hrefFor: (slug: string) => string;
  go: Go;
  moreHref?: string;
  /** Short list: shown whole, without a search box. */
  all?: boolean;
}) {
  const [find, setFind] = useState('');
  const needle = find.trim().toLowerCase();
  const shown = needle ? choices.filter((c) => c.name.toLowerCase().includes(needle)) : choices;
  if (choices.length === 0) return null;
  return (
    <section className={`bk-pick${all ? ' bk-pick--all' : ''}`}>
      <h3>{title}</h3>
      {!all && choices.length > 10 && (
        <label className="bk-pick-find"><IcSearch size={17} /><input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="নাম লিখুন" aria-label={`${title} খুঁজুন`} /></label>
      )}
      <ul>
        {shown.map((c) => {
          const on = c.slug === selected;
          return (
            <li key={c.slug}>
              <Pick href={hrefFor(on ? '' : c.slug)} go={go} className={on ? 'is-on' : undefined} aria-current={on ? 'true' : undefined} rel="nofollow">
                <span>{c.name}</span>{on ? <IcClose size={16} /> : <small>{bnNum(c.count)}</small>}
              </Pick>
            </li>
          );
        })}
        {shown.length === 0 && <li className="bk-muted">এই নামে কেউ নেই</li>}
      </ul>
      {moreHref && <Link href={moreHref} className="bk-pick-more">সবাইকে দেখুন <IcChevron size={15} /></Link>}
    </section>
  );
}

function PriceForm({ query, go }: { query: ListQuery; go: Go }) {
  const [min, setMin] = useState(query.priceMin ? String(query.priceMin) : '');
  const [max, setMax] = useState(query.priceMax ? String(query.priceMax) : '');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    let [a, b] = [Math.max(0, Math.floor(Number(min)) || 0), Math.max(0, Math.floor(Number(max)) || 0)];
    if (a && b && a > b) [a, b] = [b, a];
    go(listHref(query, { priceMin: a, priceMax: b }));
  };
  return (
    <section className="bk-pick">
      <h3>দাম</h3>
      <div className="bk-pick-quick">
        {[250, 300, 400].map((limit) => {
          const on = query.priceMax === limit && !query.priceMin;
          return <Pick key={limit} go={go} rel="nofollow" className={on ? 'is-on' : undefined} aria-current={on ? 'true' : undefined} href={listHref(query, { priceMin: 0, priceMax: on ? 0 : limit })}>{taka(limit)}-এর মধ্যে</Pick>;
        })}
      </div>
      <form onSubmit={submit}>
        <input type="number" inputMode="numeric" min="0" placeholder="কম" aria-label="সর্বনিম্ন দাম, টাকা" value={min} onChange={(e) => setMin(e.target.value)} />
        <input type="number" inputMode="numeric" min="0" placeholder="বেশি" aria-label="সর্বোচ্চ দাম, টাকা" value={max} onChange={(e) => setMax(e.target.value)} />
        <button type="submit" className="bk-btn bk-btn--line">দেখুন</button>
      </form>
    </section>
  );
}

function Pages({ query, total, go }: { query: ListQuery; total: number; go: Go }) {
  const last = Math.ceil(total / PAGE_SIZE);
  if (last < 2) return null;
  const now = Math.min(query.page, last);
  const wanted = new Set([1, last, now - 1, now, now + 1].filter((n) => n >= 1 && n <= last));
  const numbers = [...wanted].sort((a, b) => a - b);
  const href = (page: number) => listHref(query, { page });
  return (
    <nav className="bk-pages" aria-label="পাতা">
      {now > 1 && <Pick href={href(now - 1)} go={go} className="is-step is-prev" aria-label="আগের পাতা"><IcChevron size={18} /></Pick>}
      {numbers.map((n, i) => (
        <span key={n}>
          {i > 0 && n - numbers[i - 1] > 1 && <i>…</i>}
          <Pick href={href(n)} go={go} aria-current={n === now ? 'page' : undefined} aria-label={`পাতা ${bnNum(n)}`}>{bnNum(n)}</Pick>
        </span>
      ))}
      {now < last && <Pick href={href(now + 1)} go={go} className="is-step" aria-label="পরের পাতা"><IcChevron size={18} /></Pick>}
    </nav>
  );
}

export default function ProductsClient({ query, page, facets, collectionName, suggestions }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [sheet, setSheet] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const total = page?.total ?? 0;
  const books = page?.books ?? [];

  const go: Go = (href) => startTransition(() => router.push(href, { scroll: !sheet }));
  const closeSheet = () => { setSheet(false); window.scrollTo({ top: 0 }); openRef.current?.focus({ preventScroll: true }); };

  // Search event once per search term, not again on every sort, filter or page.
  const trackedSearch = useRef('');
  useEffect(() => {
    if (!query.q || !page || trackedSearch.current === query.q) return;
    trackedSearch.current = query.q;
    trackSearch(query.q, page.total > 0 && !page.related);
    noteSearch(query.q);
  }, [query.q, page]);

  useEffect(() => {
    if (!sheet) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSheet(false); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = before; window.removeEventListener('keydown', onKey); };
  }, [sheet]);

  const headKey = query.q ? 'q' : query.tags ? 'tags' : query.category ? 'category' : query.author ? 'author' : query.publisher ? 'publisher' : '';
  const heading = query.q ? `“${query.q}”` : collectionName || (query.priceMax && !query.priceMin ? `${taka(query.priceMax)}-এর মধ্যে বই` : 'সব বই');
  const kind = query.q ? 'খোঁজার ফল' : query.author && headKey === 'author' ? 'লেখক' : headKey === 'publisher' ? 'প্রকাশনী' : '';

  // An old link can carry the category's name in place of its slug.
  const subject = facets.category.find((c) => c.slug === query.category || c.name === query.category)?.slug || query.category;
  const nameIn = (list: Choice[], slug: string) => list.find((c) => c.slug === slug || c.name === slug)?.name || slug.replace(/-/g, ' ');
  const chips = [
    { key: 'tags', label: query.tags && query.tags.replace(/-/g, ' '), clear: { tags: '' } },
    { key: 'preview', label: query.preview ? 'পড়ে দেখা যায়' : '', clear: { preview: 0 } },
    { key: 'category', label: query.category && nameIn(facets.category, query.category), clear: { category: '' } },
    { key: 'author', label: query.author && nameIn(facets.author, query.author), clear: { author: '' } },
    { key: 'publisher', label: query.publisher && nameIn(facets.publisher, query.publisher), clear: { publisher: '' } },
    {
      key: 'price',
      label: query.priceMin && query.priceMax ? `${taka(query.priceMin)} – ${taka(query.priceMax)}` : query.priceMax ? `${taka(query.priceMax)}-এর মধ্যে` : query.priceMin ? `${taka(query.priceMin)} থেকে` : '',
      clear: { priceMin: 0, priceMax: 0 },
    },
  ].filter((c) => c.label);
  const extraChips = chips.filter((c) => c.key !== headKey);

  return (
    <div className="bk">
      <Header />
      <main className="bk-wrap bk-calm">
        <nav className="bk-crumbs" aria-label="Breadcrumb">
          <Link href="/">হোম</Link>
          <IcChevron size={14} />
          {headKey ? <Link href={headKey === 'author' ? '/author-list' : headKey === 'publisher' ? '/publisher-list' : '/product-list'}>{headKey === 'author' ? 'লেখক' : headKey === 'publisher' ? 'প্রকাশনী' : 'সব বই'}</Link> : <span>সব বই</span>}
        </nav>
        <div className="bk-list-head">
          <h1>{kind && <small>{kind}</small>}{heading}</h1>
          <p className="bk-muted" role="status">{page ? `${bnNum(total)}টি বই` : ''}</p>
        </div>
        {query.q && page?.related && <p className="bk-related" role="status">“{query.q}” নামে কোনো বই পাইনি। {page.related === 'popular' ? 'আমাদের জনপ্রিয় বইগুলো দেখুন।' : 'কাছাকাছি বইগুলো দেখুন।'}</p>}
        {headKey === 'publisher' && <PublisherHead slug={query.publisher} />}
        {headKey === 'publisher' && query.publisher === OWN_PUBLISHER && (
          <p className="bk-own">আমল বুকসের নিজস্ব প্রকাশনার বই। সরাসরি প্রকাশকের কাছ থেকে কিনুন।</p>
        )}

        {!query.q && !query.author && !query.publisher && (
          <nav className="bk-pills bk-pills--links" aria-label="বিষয়">
            <Pick href="/product-list" go={go} aria-current={!headKey ? 'page' : undefined}>সব</Pick>
            {SUBJECTS.map((s) => (
              <Pick key={s.slug} href={subjectHref(s.slug)} go={go} aria-current={subject === s.slug ? 'page' : undefined}>{s.label}</Pick>
            ))}
          </nav>
        )}

        <div className="bk-list">
          <div className={`bk-scrim${sheet ? ' is-open' : ''}`} onClick={closeSheet} aria-hidden="true" />
          <aside className={`bk-filters${sheet ? ' is-open' : ''}`} aria-label="বই বাছাই" {...(sheet ? { role: 'dialog', 'aria-modal': true } : {})}>
            <div className="bk-filters-head">
              <h2>বই বাছাই করুন</h2>
              <button ref={closeRef} type="button" className="bk-icon" onClick={closeSheet} aria-label="বন্ধ করুন"><IcClose size={24} /></button>
            </div>
            <div className="bk-filters-body">
              <ChoiceList all title="বিষয়" choices={facets.category} selected={subject} go={go} hrefFor={(slug) => listHref(query, { category: slug, tags: '' })} />
              <section className="bk-pick">
                <h3>আগে পড়ে দেখুন</h3>
                <div className="bk-pick-quick">
                  <Pick go={go} rel="nofollow" className={query.preview ? 'is-on' : undefined} aria-current={query.preview ? 'true' : undefined} href={listHref(query, { preview: query.preview ? 0 : 1 })}>কয়েক পাতা পড়া যায়</Pick>
                </div>
              </section>
              <PriceForm key={`${query.priceMin}-${query.priceMax}`} query={query} go={go} />
              <ChoiceList title="লেখক" choices={facets.author} selected={query.author} go={go} hrefFor={(slug) => listHref(query, { author: slug })} moreHref="/author-list" />
              <ChoiceList title="প্রকাশনী" choices={facets.publisher} selected={query.publisher} go={go} hrefFor={(slug) => listHref(query, { publisher: slug })} moreHref="/publisher-list" />
            </div>
            <div className="bk-filters-foot">
              <Pick href={query.q ? listHref({ ...query, tags: '', preview: 0, category: '', author: '', publisher: '', priceMin: 0, priceMax: 0 }) : '/product-list'} go={go} className="bk-btn bk-btn--quiet">সব মুছুন</Pick>
              <button type="button" className="bk-btn bk-btn--go" onClick={closeSheet}>{pending ? <span className="bk-spin" /> : `${bnNum(total)}টি বই দেখুন`}</button>
            </div>
          </aside>

          <div className="bk-list-main" aria-busy={pending}>
            <div className="bk-list-bar">
              <button ref={openRef} type="button" className="bk-list-filter" onClick={() => setSheet(true)} aria-haspopup="dialog" aria-expanded={sheet}>
                <IcFilter size={19} /> ফিল্টার{chips.length > 0 && <b>{bnNum(chips.length)}</b>}
              </button>
              {extraChips.length > 0 && (
                <div className="bk-list-chips">
                  {extraChips.map((c) => <Pick key={c.key} href={listHref(query, c.clear)} go={go} aria-label={`${c.label} বাদ দিন`}>{c.label}<IcClose size={15} /></Pick>)}
                </div>
              )}
              <label className="bk-sort">
                <span>সাজান</span>
                <select value={query.sort} onChange={(e) => go(listHref(query, { sort: e.target.value as SortKey }))}>
                  {SORTS.map((s) => <option key={s.value} value={s.value}>{query.q && s.value === DEFAULT_SORT ? 'সবচেয়ে বেশি মিল আগে' : s.label}</option>)}
                </select>
              </label>
            </div>

            {!page ? (
              <div className="bk-empty">
                <IcBook size={34} />
                <h2>বই দেখানো গেল না</h2>
                <p className="bk-muted">ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।</p>
                <button type="button" className="bk-btn bk-btn--go" onClick={() => startTransition(() => router.refresh())}>আবার চেষ্টা করুন</button>
              </div>
            ) : books.length === 0 ? (
              <div className="bk-empty">
                <IcSearch size={34} />
                {total > 0 ? (
                  <><h2>এই পাতায় আর বই নেই</h2><Link href={listHref(query)} className="bk-btn bk-btn--go">প্রথম পাতায় যান</Link></>
                ) : (
                  <>
                    <h2>{query.q ? `“${query.q}” পাওয়া যায়নি` : 'এমন কোনো বই পাওয়া যায়নি'}</h2>
                    <p className="bk-muted">{query.q ? 'বানান বদলে, ইংরেজিতে বা লেখকের নামে খুঁজে দেখুন। বইটি আনতে পারি কি না, আমাদের জিজ্ঞেসও করতে পারেন।' : 'একটি বা দুটি ফিল্টার বাদ দিয়ে দেখুন।'}</p>
                    {query.q
                      ? <a className="bk-btn bk-btn--line" target="_blank" rel="noopener noreferrer" href={`https://wa.me/8801893058682?text=${encodeURIComponent(`এই বইটি খুঁজছি: ${query.q}`)}`}><IcWhatsApp /> WhatsApp-এ জিজ্ঞেস করুন</a>
                      : <Link href="/product-list" className="bk-btn bk-btn--go">সব বই দেখুন</Link>}
                  </>
                )}
              </div>
            ) : (
              <div className={`bk-grid bk-grid--side${pending ? ' is-pending' : ''}`}>
                {books.map((book, i) => <BookCard key={book._id} product={book} eager={i < 4} />)}
              </div>
            )}
            <Pages query={query} total={total} go={go} />
          </div>
        </div>

        {suggestions.length > 0 && (
          <section className="bk-sec">
            <ShelfHead title="বেস্টসেলার" href="/product-list?sort=popular" />
            <Shelf label="বেস্টসেলার">{suggestions.map((b) => <BookCard key={b._id} product={b} />)}</Shelf>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
