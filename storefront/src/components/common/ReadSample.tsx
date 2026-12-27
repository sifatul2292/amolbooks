'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { IcBook } from '@/components/shop/icons';
import type { Product } from '@/types';

const BookReader = dynamic(() => import('./BookReader'), { ssr: false });

/** "Look inside" on a card; only for books that have sample pages. */
export default function ReadSample({ product }: { product: Product }) {
  const [reading, setReading] = useState(false);
  if (!product.pdfFile) return null;
  return (
    <>
      <button type="button" className="bk-sample" onClick={() => setReading(true)} aria-label={`${product.name}: একটু পড়ে দেখুন`}><IcBook size={15} />একটু পড়ে দেখুন</button>
      {/* On the page itself: a card lifted by the mouse would hold the reader inside it. */}
      {reading && createPortal(<BookReader title={product.name} file={product.pdfFile} onClose={() => setReading(false)} />, document.body)}
    </>
  );
}
