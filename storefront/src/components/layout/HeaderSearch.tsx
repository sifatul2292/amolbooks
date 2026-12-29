'use client';

import Link from '@/components/common/Link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import BookCover from '@/components/shop/BookCover';
import Face from '@/components/shop/Face';
import { IcCheck, IcChevron, IcPlus, IcSearch } from '@/components/shop/icons';
import { addToCart } from '@/lib/cart';
import { bnNum, coverImage, discountPercent, firstOf, isInStock, listPrice, productHref, sellingPrice, taka } from '@/lib/product';
import { noteSearch } from '@/lib/shopData';
import { noteSearched } from '@/lib/visitor';
import type { Product } from '@/types';

interface Name { kind: 'author' | 'publisher' | 'category'; slug: string; name: string; image?: string; count: number }
interface Found { query: string; books: Product[]; names: Name[]; namesFirst: boolean; total: number; related: string }
const HINTS = ['বই ও লেখক বা প্রকাশনীর নাম লিখুন', 'যেমন: দ্য বারাকাহ ইফেক্ট', 'যেমন: আরিফ আজাদ', 'যেমন: productive muslim'];

const KIND = { author: 'লেখক', publisher: 'প্রকাশনী', category: 'বিষয়' };
const nameHref = ({ kind, slug }: Name) => (kind === 'author' ? `/author-list/author-details/${encodeURIComponent(slug)}` : `/product-list?${kind === 'category' ? 'categories' : kind}=${encodeURIComponent(slug)}`);

/** Answers already seen on this page, so going back a letter is instant. */
const seen = new Map<string, Found>();
async function search(query: string): Promise<Found> {
  const known = seen.get(query);
  if (known) return known;
  const res = await fetch(`/find?q=${encodeURIComponent(query)}`);
  if (!res.ok) throw new Error(`find ${res.status}`);
  const found: Found = await res.json();
  if (seen.size > 80) seen.clear();
  seen.set(query, found);
  return found;
}

/** The search box: popular books on focus, then authors, publishers and books while typing. */
export default function HeaderSearch({ onOpen }: { onOpen: (open: boolean) => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState('');
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef(0);
  const noteTimer = useRef(0);
  const turn = useRef(0);
  // What was typed and not yet told to Customer Journeys (the admin's page), and the answer to it.
  const untold = useRef(false);
  const answer = useRef<Promise<Found> | null>(null);
  const tell = (result: Found | null) => {
    if (!untold.current || !result?.query) return;
    untold.current = false;
    noteSearched(result.query, !result.related && result.books.length + result.names.length > 0);
  };

  useEffect(() => { onOpen(open); }, [open, onOpen]);
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => () => { window.clearTimeout(timer.current); window.clearTimeout(noteTimer.current); }, []);
  useEffect(() => {
    const away = (e: MouseEvent) => { if (!form.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    window.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', away); window.removeEventListener('keydown', key); };
  }, []);

  // The hint in the empty box types itself out, one example after another.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let line = 0;
    let at = HINTS[0].length;
    let wait = 30;
    const id = window.setInterval(() => {
      const el = input.current;
      if (!el || el.value || document.hidden || document.activeElement === el) return;
      if (wait > 0) { wait -= 1; return; }
      if (at >= HINTS[line].length) { line = (line + 1) % HINTS.length; at = 0; }
      at += 1;
      el.placeholder = HINTS[line].slice(0, at);
      if (at >= HINTS[line].length) wait = 28;
    }, 90);
    return () => window.clearInterval(id);
  }, []);

  // One request per pause in typing; late answers to an older query are ignored.
  const look = (value: string, delay: number) => {
    window.clearTimeout(timer.current);
    window.clearTimeout(noteTimer.current);
    const mine = ++turn.current;
    const q = value.trim();
    if (q.length === 1) { setBusy(false); setOpen(false); return; }
    setBusy(true);
    // The shop keeps a list of what customers look for: noted once they stop typing.
    untold.current = Boolean(q && delay);
    if (q && delay) noteTimer.current = window.setTimeout(() => { noteSearch(q); answer.current?.then((result) => { if (mine === turn.current) tell(result); }).catch(() => {}); }, 900);
    timer.current = window.setTimeout(() => {
      answer.current = search(q);
      answer.current.then((result) => { if (mine === turn.current) { setFound(result); setOpen(true); } })
        .catch(() => {}).finally(() => { if (mine === turn.current) setBusy(false); });
    }, delay);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) { input.current?.focus(); return; }
    setOpen(false);
    router.push(`/product-list?searchQuery=${encodeURIComponent(q)}`);
  };
  const add = (book: Product) => {
    tell(found);
    addToCart(book);
    setAdded(book._id);
    window.setTimeout(() => setAdded(''), 1600);
  };
  /** An answer was chosen, perhaps before the pause that tells a search. */
  const close = () => { tell(found); setOpen(false); };
  const nothing = found && !found.books.length && !found.names.length;

  // Arrow keys walk through the answers; up from the first one goes back to the box.
  const walk = (e: ReactKeyboardEvent) => {
    if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || !open) return;
    const links = [...(form.current?.querySelectorAll<HTMLElement>('.bk-results li > a, .bk-results-all') || [])];
    if (!links.length) return;
    e.preventDefault();
    const at = links.findIndex((l) => l === document.activeElement || l.parentElement?.contains(document.activeElement));
    const next = at + (e.key === 'ArrowDown' ? 1 : -1);
    if (next < 0) input.current?.focus(); else links[Math.min(next, links.length - 1)].focus();
  };

  const names = found?.names.map((v) => (
    <li key={v.kind + v.slug} className="is-name">
      <Link href={nameHref(v)} onClick={close}>
        {v.kind === 'category' ? <BookCover src={v.image} title={v.name.slice(0, 1)} sizes="44px" decorative /> : <Face kind={v.kind} name={v.name} image={v.image} sizes="44px" />}
        <span><b>{v.name}</b><small>{KIND[v.kind]} · {bnNum(v.count)}টি বই</small></span>
      </Link>
      <IcChevron size={18} />
    </li>
  ));

  return (
    <form ref={form} className="bk-search" onSubmit={submit} onKeyDown={walk} role="search" data-popover>
      <input
        ref={input}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        placeholder={HINTS[0]}
        aria-label="বই, লেখক বা প্রকাশনী খুঁজুন"
        value={query}
        onChange={(e) => { setQuery(e.target.value); look(e.target.value, 90); }}
        onFocus={() => { if (found && found.query === query.trim()) setOpen(true); else look(query, 0); }}
      />
      <button type="submit" aria-label="খুঁজুন">{busy ? <span className="bk-spin" /> : <IcSearch />}</button>

      {open && found && (
        <div className="bk-results" aria-busy={busy}>
          {nothing && <p>কোনো বই, লেখক বা প্রকাশনী পাওয়া যায়নি।</p>}
          {!nothing && !found.query && <p className="bk-results-note">জনপ্রিয় বই</p>}
          {!nothing && found.related && <p className="bk-results-note">“{found.query}” নামে কোনো বই পাইনি। {found.related === 'popular' ? 'আমাদের জনপ্রিয় বইগুলো দেখুন।' : 'কাছাকাছি বইগুলো দেখুন।'}</p>}
          <ul>
            {found.namesFirst && names}
            {(found.namesFirst ? found.books : found.books.slice(0, found.names.length ? 5 : 8)).map((book) => (
              <li key={book._id}>
                <Link href={productHref(book)} onClick={close}>
                  <BookCover src={coverImage(book)} title={book.name} sizes="44px" decorative />
                  <span>
                    <b>{book.name}</b>
                    <small>{firstOf(book.author)?.name}</small>
                    <em>{taka(sellingPrice(book))}{discountPercent(book) > 0 && <s>{taka(listPrice(book))}</s>}</em>
                  </span>
                </Link>
                {isInStock(book)
                  ? <button type="button" className={added === book._id ? 'is-added' : undefined} onClick={() => add(book)} aria-label={`${book.name} কার্টে যোগ করুন`}>{added === book._id ? <IcCheck size={18} /> : <><IcPlus size={16} />যোগ</>}</button>
                  : <small className="bk-results-out">স্টক শেষ</small>}
              </li>
            ))}
            {!found.namesFirst && names}
          </ul>
          {!nothing && found.query && <button type="submit" className="bk-results-all">{found.total > found.books.length && !found.related ? `সব ${bnNum(found.total)}টি বই দেখুন` : 'সব ফলাফল দেখুন'} <IcChevron size={16} /></button>}
        </div>
      )}
    </form>
  );
}
