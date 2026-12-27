'use client';
import { useEffect, useRef } from 'react';
import { trackChoice, trackCollection, trackSelect } from '@/lib/gtm';
import { productHref } from '@/lib/product';
import type { Product } from '@/types';

/** Put inside a shelf's section: reports the shelf once it is seen, and the book opened from it. */
export function ListEvents({ id, books }: { id: string; books: Product[] }) {
  const spot = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const box = spot.current?.parentElement;
    if (!box) return;
    const list = `ab-home-${id}`;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      trackCollection(list, list, books);
    }, { rootMargin: '0px 0px -20% 0px' });
    seen.observe(box);
    const open = (e: MouseEvent) => {
      const href = (e.target as Element).closest('.bk-card a')?.getAttribute('href');
      const book = href && books.find((b) => productHref(b) === href);
      if (book) trackSelect(list, book);
    };
    box.addEventListener('click', open);
    return () => { seen.disconnect(); box.removeEventListener('click', open); };
  }, [id, books]);
  return <span ref={spot} hidden />;
}

/** Put inside the "what do you want" box: reports the answer chosen. */
export function GoalEvents() {
  const spot = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const box = spot.current?.parentElement;
    const open = (e: MouseEvent) => {
      const goal = (e.target as Element).closest('a')?.textContent;
      if (goal) trackChoice('ab_home_goal_click', { content_name: goal });
    };
    box?.addEventListener('click', open);
    return () => box?.removeEventListener('click', open);
  }, []);
  return <span ref={spot} hidden />;
}
