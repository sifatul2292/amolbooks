'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef } from 'react';
import { IcClose } from '@/components/shop/icons';
import { note } from '@/lib/visitor';

const PdfViewer = dynamic(() => import('./PdfViewer'), { ssr: false });

/** "Look inside" over the page. */
export default function BookReader({ title, file, coming = false, onClose }: { title: string; file: string; /** Loads out of sight while the book's cover opens. */ coming?: boolean; onClose: () => void }) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    if (coming) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    window.addEventListener('keydown', key);
    return () => { document.body.style.overflow = before; window.removeEventListener('keydown', key); };
  }, [coming]);
  useEffect(() => { if (!coming) note('l', title); }, [coming, title]);
  return (
    <div className={`pdp-reader${coming ? ' is-coming' : ''}`} inert={coming} role="dialog" aria-modal="true" aria-label={`${title}: একটু পড়ে দেখুন`} onClick={onClose}>
      <div className="pdp-reader-panel" onClick={(e) => e.stopPropagation()}>
        <div className="pdp-reader-bar">
          <div className="pdp-reader-title"><span>একটু পড়ে দেখুন</span><b>{title}</b></div>
          <button type="button" className="pdp-reader-close" onClick={onClose} aria-label="বন্ধ করুন"><IcClose /></button>
        </div>
        <div className="pdp-reader-body"><PdfViewer file={file} /></div>
      </div>
    </div>
  );
}
