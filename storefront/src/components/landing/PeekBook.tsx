'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import BookCover from '@/components/shop/BookCover';
import { IcBook } from '@/components/shop/icons';
import { assetUrl } from '@/lib/landings';
import { bnNum } from '@/lib/product';

const OPENS_AFTER = 500;
const TURN_MS = 4600;

export interface Sample { file: string; title: string; note?: string; /** The page facing it. Without one, its title is written there. */ left?: string }

/**
 * The book itself, opened. It opens its cover when the reader gets to it and turns through the
 * real sample pages; picking a page, or swiping, stops the turning. Pressing a page opens the
 * whole sample.
 */
export default function PeekBook({ cover, title, samples, tone, side, onRead, onMissing }: { cover: string; title: string; samples: Sample[]; tone?: string; /** Goes beside the book in place of the list of pages. */ side?: ReactNode; onRead?: () => void; /** A page that could not be shown. */ onMissing?: (file: string) => void }) {
  /** -1 is the closed book, 0 the first page. */
  const [at, setAt] = useState(-1);
  const [playing, setPlaying] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const touch = useRef<number | null>(null);
  const swiped = useRef(false);
  const last = samples.length - 1;

  useEffect(() => {
    const el = box.current;
    if (!el || !playing) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setAt((n) => Math.max(0, n)); setPlaying(false); return; }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const next = (wait: number) => { timer = setTimeout(() => { setAt((n) => (n >= last ? 0 : n + 1)); next(TURN_MS); }, wait); };
    const watch = new IntersectionObserver(([entry]) => {
      clearTimeout(timer);
      if (entry.isIntersecting) next(OPENS_AFTER);
    }, { threshold: 0.45 });
    watch.observe(el);
    return () => { clearTimeout(timer); watch.disconnect(); };
  }, [playing, last]);

  const pick = useCallback((n: number) => { setPlaying(false); setAt(Math.min(last, Math.max(0, n))); }, [last]);
  const press = () => {
    if (swiped.current) { swiped.current = false; return; }
    if (at < 0) pick(0);
    else { setPlaying(false); onRead?.(); }
  };

  /** Turned leaves lie on the left in the order they were turned; the others wait on the right. */
  const leaf = (place: number, turned: boolean): CSSProperties => ({ zIndex: turned ? place + 1 : samples.length * 2 - place });
  const words = (s?: Sample) => s && <span className="bk-peek-words"><b>{s.title}</b>{s.note && <small>{s.note}</small>}</span>;
  const page = (s: Sample) => (
    // eslint-disable-next-line @next/next/no-img-element -- small files, drawn at their own size
    <img src={assetUrl(s.file)} alt={`${title}: ${s.title}`} loading="lazy" decoding="async" draggable={false} onError={() => onMissing?.(s.file)} />
  );
  const facing = (s?: Sample) => (s?.left
    // eslint-disable-next-line @next/next/no-img-element -- as above
    ? <img src={assetUrl(s.left)} alt="" loading="lazy" decoding="async" draggable={false} />
    : words(s));

  return (
    <div className="bk-peek" ref={box} style={tone ? ({ '--tone': tone } as CSSProperties) : undefined}>
      <div
        className={`bk-peek-stage${at >= 0 ? ' is-open' : ''}`}
        onTouchStart={(e) => { touch.current = e.touches[0].clientX; swiped.current = false; }}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - (touch.current ?? e.changedTouches[0].clientX);
          touch.current = null;
          if (Math.abs(dx) > 36) { swiped.current = true; pick(at + (dx < 0 ? 1 : -1)); }
        }}
      >
        <div className="bk-peek-book">
          <span className="bk-peek-board" aria-hidden="true" />
          <span className="bk-peek-stack" aria-hidden="true" />
          {/* The last page never turns, so it is part of the book. */}
          <span className="bk-peek-page">{page(samples[last])}</span>
          {samples.slice(0, last).map((s, i) => (
            <span key={s.file} className={`bk-peek-leaf${at > i ? ' is-turned' : ''}`} style={leaf(i + 1, at > i)} aria-hidden={at !== i || undefined}>
              <span className="bk-peek-face">{page(s)}</span>
              <span className={`bk-peek-face is-back${samples[i + 1].left ? ' is-printed' : ''}`} aria-hidden="true">{facing(samples[i + 1])}</span>
            </span>
          ))}
          <span className={`bk-peek-leaf is-cover${at >= 0 ? ' is-turned' : ''}`} style={leaf(0, at >= 0)} aria-hidden="true">
            <span className="bk-peek-face"><BookCover src={cover} title={title} sizes="(max-width: 767px) 70vw, 380px" decorative /></span>
            <span className={`bk-peek-face is-back${samples[0].left ? ' is-printed' : ''}`}>{facing(samples[0])}</span>
          </span>
          <button type="button" className="bk-peek-press" onClick={press} aria-label={at < 0 ? `${title}: বইটি খুলুন` : `${title}: পুরো নমুনা পড়ুন`} />
        </div>
      </div>
      <div className="bk-peek-side">
        {side ?? <ol>
          {samples.map((s, i) => (
            <li key={s.file}>
              <button type="button" aria-pressed={at === i} onClick={() => pick(i)}>
                <i>{bnNum(i + 1)}</i><span><b>{s.title}</b>{s.note && <small>{s.note}</small>}</span>
              </button>
            </li>
          ))}
        </ol>}
        {onRead && <button type="button" className="bk-btn bk-btn--line" onClick={() => { setPlaying(false); onRead(); }}><IcBook size={19} />পুরো নমুনা পড়ুন</button>}
      </div>
    </div>
  );
}
