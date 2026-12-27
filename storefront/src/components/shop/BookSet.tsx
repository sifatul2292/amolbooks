import type { CSSProperties } from 'react';
import Book3D from './Book3D';
import { coverImage } from '@/lib/product';
import type { Product } from '@/types';

/**
 * Books sold together, standing together: the middle one in front, the others turned a little to
 * each side. Its height is --bh. With onPick each book can be pressed.
 */
export default function BookSet({ books, sizes, eager = true, onPick }: { books: Product[]; sizes: string; eager?: boolean; onPick?: (book: Product) => void }) {
  const middle = (books.length - 1) / 2;
  return (
    <span className={`bk-set${books.length > 3 ? ' is-many' : ''}`} style={{ '--n': books.length } as CSSProperties}>
      {books.map((p, i) => (
        <span key={p._id} className="bk-set-book" style={{ '--p': i - middle, '--a': Math.abs(i - middle) } as CSSProperties}>
          <Book3D src={coverImage(p)} title={p.name} pages={p.totalPages} binding={p.currentVersion} sizes={sizes} eager={eager} decorative />
          {onPick && p.pdfFile && <button type="button" onClick={() => onPick(p)} aria-haspopup="dialog" aria-label={`${p.name}: একটু পড়ে দেখুন`} />}
        </span>
      ))}
    </span>
  );
}
