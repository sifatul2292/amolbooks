'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import BookCover from './BookCover';

/** Used when the shop has no page count for a book. */
const USUAL_PAGES = 200;
/**
 * Thickness as a part of the book's height. Every page count gives its own thickness: a 100-page
 * book is about 5%, 200 pages 8%, 300 pages 12%, 1000 pages 26%. Drawn a little thicker than
 * in the hand, because the book is mostly seen from the front.
 */
const thicknessOf = (pages?: number | null) => Math.max(0.02, 0.36 * (1 - Math.exp(-(Number(pages) || USUAL_PAGES) / 750)));

export const isHardcover = (binding?: unknown) => /হার্ড|বোর্ড|hard|board/i.test(String(binding ?? ''));

/** The rounded spine of a hardcover: strips along an arc, each turned (degrees) and shaded a little differently. */
const ARC = [[-32, .5, .36], [-16, .36, .2], [0, .2, .08], [16, .08, .02], [32, .02, .12]];

/**
 * Reads the picture: the colour along its spine side, whether white or dark letters read on that, and
 * whether it is a cover at all. A box or a set photographed on white is empty all around its edge.
 * 'empty' when nothing was drawn: iPhones call a picture loaded a moment before it can be read.
 */
function readCover(img: HTMLImageElement): { skin: string; ink: string; photo: boolean } | 'empty' | null {
  try {
    const N = 16;
    const canvas = document.createElement('canvas');
    canvas.width = N;
    canvas.height = N;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, N, N);
    const { data } = ctx.getImageData(0, 0, N, N);
    if (data.every((v, k) => k % 4 !== 3 || v === 0)) return 'empty';
    const side = [0, 0, 0];
    let clear = 0;
    let white = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (x > 0 && y > 0 && x < N - 1 && y < N - 1) continue;
        const [r, g, b, a] = data.subarray((y * N + x) * 4);
        if (a < 40) clear++;
        else if (Math.min(r, g, b) >= 245) white++;
        if (x === 0) [r, g, b].forEach((v, k) => { side[k] += v / N; });
      }
    }
    const around = 4 * N - 4;
    // A white cover has the narrow shape of a book; the photos are wider.
    const wide = img.naturalWidth / img.naturalHeight > .66;
    const photo = clear > around * .5 || (wide && clear + white > around * .9);
    const [r, g, b] = side.map(Math.round);
    return { skin: `rgb(${r} ${g} ${b})`, ink: r * .3 + g * .59 + b * .11 > 150 ? '#1d2b23' : '#fff', photo };
  } catch {
    return null; // a picture from another address cannot be read
  }
}

/** A hardcover's board has a thickness of its own: its three open sides, and the inside. */
const Board = () => <><i className="bk-b3-rim" /><i className="bk-b3-rim is-top" /><i className="bk-b3-rim is-bottom" /><i className="bk-b3-lining" /></>;

/**
 * A closed book drawn from its flat cover, as thick as its page count makes it. A paperback has a
 * flat spine and a thin cover level with its pages; a hardcover has stiff boards that stand out
 * past the pages, a rounded spine and a groove beside it.
 * Its size comes from the cover, so the parent sets the image size, and --bh to the book's height.
 * --ry and --rx turn it, --open swings the front cover.
 */
export default function Book3D({ src, title, sizes, eager, pages, binding, inside, decorative, onRatio, onPhoto }: {
  src?: string | null;
  title: string;
  sizes: string;
  eager?: boolean;
  pages?: number;
  /** The shop's own words, e.g. "হার্ডকভার". Anything else is drawn as a paperback. */
  binding?: unknown;
  /** Picture of the first page, seen when the cover opens. Without it the page has plain lines. */
  inside?: string;
  decorative?: boolean;
  onRatio?: (ratio: number) => void;
  /** Called when the picture is a photo of the product rather than its flat cover. */
  onPhoto?: () => void;
}) {
  const book = useRef<HTMLSpanElement>(null);
  const tellPhoto = useRef(onPhoto);
  useEffect(() => { tellPhoto.current = onPhoto; });
  const hard = isHardcover(binding);
  const thickness = thicknessOf(pages);

  // The spine and the board edges take the colour of the cover.
  useEffect(() => {
    const img = book.current?.querySelector<HTMLImageElement>('.bk-b3-front img');
    if (!img) return;
    let turn = 0;
    const paint = async () => {
      const mine = ++turn;
      for (const wait of [0, 60, 250, 900]) {
        if (wait) await new Promise((done) => { setTimeout(done, wait); });
        await img.decode().catch(() => {}); // refuses when the picture is swapped meanwhile; its own load follows
        if (mine !== turn) return;
        const read = img.naturalWidth ? readCover(img) : null;
        if (read === 'empty') continue;
        if (!read) return;
        book.current?.style.setProperty('--skin', read.skin);
        book.current?.style.setProperty('--ink', read.ink);
        if (read.photo) tellPhoto.current?.();
        return;
      }
    };
    if (img.complete) paint();
    img.addEventListener('load', paint);
    return () => { turn = -1; img.removeEventListener('load', paint); };
  }, [src]);

  // Too thin a spine has no room for letters, as in print. "(হার্ডকভার)" and lines after "~" stay off it.
  const spineTitle = thickness > .06 && <b aria-hidden="true">{title.replace(/\s*[([].*?[)\]]/g, '').split(/\s*[~|]/)[0].trim()}</b>;

  return (
    <span ref={book} className={`bk-b3 ${hard ? 'is-hard' : 'is-paper'}`} style={{ '--t': thickness.toFixed(4) } as CSSProperties}>
      <span className="bk-b3-turn">
        <span className="bk-b3-back">{hard && <Board />}</span>
        <span className="bk-b3-edge" />
        <span className="bk-b3-top" />
        <span className="bk-b3-top is-bottom" />
        <span className="bk-b3-page">
          {/* eslint-disable-next-line @next/next/no-img-element -- already small, and drawn once by our own server */}
          {inside && <img src={inside} alt="" loading="lazy" decoding="async" fetchPriority="low" draggable={false} onError={(e) => { e.currentTarget.hidden = true; }} />}
        </span>
        <span className="bk-b3-spine">
          {hard && ARC.map(([turn, from, to]) => <i key={turn} style={{ '--turn': `${turn}deg`, '--from': from, '--to': to } as CSSProperties} />)}
          {spineTitle}
        </span>
        <span className="bk-b3-front">
          {hard && <Board />}
          <BookCover src={src} title={title} sizes={sizes} eager={eager} decorative={decorative} onRatio={onRatio} />
        </span>
      </span>
    </span>
  );
}
