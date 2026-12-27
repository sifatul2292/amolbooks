'use client';

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import Book3D from './Book3D';
import BookCover from './BookCover';
import { isSeveral } from '@/lib/product';

/** The two sides the book turns between, in degrees: its pages on the right, its spine on the left. */
const PAGES = -36;
const SPINE = 24;
/** How long it stays on one side, turning included. */
const STAY = 5200;
/** From pressing the book to the reader: the cover opens (560 ms), and the first page stays in view for a moment. */
const OPENING = 860;
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/**
 * The book on its stand, turning by itself to show its pages and then its spine.
 * Drag or point at it to turn it; when there is a preview,
 * pressing it opens the cover and then the reader. Photos that are not a flat
 * front cover are shown as they are.
 */
export default function BookStage({ cover, src, title, pages, binding, inside, badge, reading, onOpening, onRead }: {
  /** The clean front cover, for the soft colour behind the book. */
  cover?: string;
  src?: string;
  title: string;
  pages?: number;
  binding?: unknown;
  /** Picture of the sample's first page. */
  inside?: string;
  badge?: string;
  reading: boolean;
  /** The cover starts to open; onRead follows when it is open. */
  onOpening?: () => void;
  onRead?: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; ry: number; moved: boolean } | null>(null);
  const wasDragged = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [opening, setOpening] = useState(false);
  const [flatCover, setFlatCover] = useState(true);
  const [photo, setPhoto] = useState(false);
  const [spineSide, setSpineSide] = useState(false);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const solid = src === cover && flatCover && !photo && !isSeveral(title);

  useEffect(() => {
    if (!solid || still()) return;
    const t = setInterval(() => { if (!document.hidden) setSpineSide((s) => !s); }, STAY);
    return () => clearInterval(t);
  }, [solid]);

  /** Where the book is turned to right now, also halfway through a turn. */
  const angle = () => {
    const el = stage.current?.querySelector('.bk-b3-turn');
    if (!el) return PAGES;
    const m = new DOMMatrix(getComputedStyle(el).transform);
    return Math.atan2(-m.m13, m.m11) * (180 / Math.PI);
  };
  const turn = (ry: number, rx: number) => {
    stage.current?.style.setProperty('--ry', `${ry}deg`);
    stage.current?.style.setProperty('--rx', `${rx}deg`);
  };
  const rest = () => {
    drag.current = null;
    stage.current?.classList.remove('is-held');
    stage.current?.style.removeProperty('--ry');
    stage.current?.style.removeProperty('--rx');
  };
  const down = (e: PointerEvent) => {
    wasDragged.current = false;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, ry: 0, moved: false };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (opening) return;
    const from = drag.current;
    if (from) {
      const dx = e.clientX - from.x;
      if (!from.moved && Math.abs(dx) < 7) return;
      if (!from.moved) {
        from.moved = true;
        from.ry = angle() - dx * 0.45;
        wasDragged.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.classList.add('is-held');
      }
      turn(clamp(from.ry + dx * 0.45, -62, 62), clamp((from.y - e.clientY) * 0.12, -10, 14));
    } else if (e.pointerType === 'mouse') {
      const box = e.currentTarget.getBoundingClientRect();
      turn(-6 - ((e.clientX - box.left) / box.width - 0.5) * 76, (0.5 - (e.clientY - box.top) / box.height) * 10);
    }
  };

  const read = () => {
    if (wasDragged.current || opening || !onRead) return;
    if (!solid || still()) { onRead(); return; }
    rest(); // the cover opens with the spine side turned to the reader
    setOpening(true);
    onOpening?.();
    timer.current = setTimeout(() => { setOpening(false); onRead(); }, OPENING);
  };

  const book = solid
    ? <Book3D src={src} title={title} pages={pages} binding={binding} inside={inside} sizes="(max-width: 767px) 60vw, 340px" eager onRatio={(r) => setFlatCover(r > 0.55 && r < 0.85)} onPhoto={() => setPhoto(true)} />
    : <BookCover key={src} src={src} title={title} sizes="(max-width: 767px) 70vw, 380px" eager />;

  return (
    <div
      ref={stage}
      className={`bk-stage${solid ? ' is-solid' : ''}${opening || (reading && solid) ? ' is-open' : ''}${onRead ? ' has-read' : ''}`}
      data-side={spineSide ? 'spine' : 'pages'}
      style={{ '--pages': `${PAGES}deg`, '--spine': `${SPINE}deg` } as CSSProperties}
      onPointerDown={solid ? down : undefined}
      onPointerMove={solid ? move : undefined}
      onPointerUp={rest}
      onPointerCancel={rest}
      onPointerLeave={rest}
    >
      {cover && <span className="bk-stage-glow" aria-hidden="true"><BookCover src={cover} title="" sizes="64px" decorative /></span>}
      {badge && <p className="bk-stage-badge">{badge}</p>}
      <span className="bk-stand" aria-hidden="true" />
      {onRead ? (
        <button type="button" className="bk-stage-book" onClick={read} aria-haspopup="dialog" aria-label={`${title}: একটু পড়ে দেখুন`}>
          {book}
        </button>
      ) : <div className="bk-stage-book">{book}</div>}
      {onRead && (
        <button type="button" className="bk-read" onClick={read} aria-haspopup="dialog">
          <svg viewBox="0 0 34 30" width="34" height="30" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 27C4 15 11 9.5 30 9.5M22 2.5l8 7-8 7" /></svg>
          <span>একটু পড়ে দেখুন</span>
        </button>
      )}
    </div>
  );
}
