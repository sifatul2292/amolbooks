'use client';
import { useCallback, useEffect, useRef } from 'react';
import api from '@/lib/api';
import { isMobile } from '@/lib/delivery';
import { listPrice, sellingPrice } from '@/lib/product';
import { attribution } from '@/lib/visitor';
import type { Product } from '@/types';

export interface Unfinished {
  name: string; phoneNo: string; shippingAddress: string; email?: string; note?: string; user?: string;
  paymentType: string; deliveryCharge?: number; subTotal?: number; grandTotal?: number;
  lines: { product: Product; quantity: number }[];
}

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());

/**
 * Someone who starts the order form and goes: the shop can call and help. Kept as soon as there is a
 * phone number or an address, again shortly after every change, and once more when the page is left.
 * One visit keeps one entry. Pass null while an order is being sent.
 */
export function useUnfinishedOrder(entry: Unfinished | null, signedIn = false) {
  const useful = entry && entry.lines.length > 0 && (isMobile(entry.phoneNo) || entry.shippingAddress.trim());
  let body = '';
  if (useful) {
    const { lines, ...rest } = entry;
    body = JSON.stringify({
      ...rest, paymentStatus: 'unpaid', orderStatus: 1, checkoutDate: today(),
      orderedItems: lines.map(({ product: p, quantity }) => ({
        _id: p._id, name: p.name, nameEn: p.nameEn, slug: p.slug, image: p.images?.[0] || null, category: p.category, author: p.author,
        regularPrice: listPrice(p), unitPrice: sellingPrice(p), salePrice: sellingPrice(p), quantity, orderType: 'regular',
      })),
    });
  }
  const latest = useRef('');
  const saved = useRef('');
  const id = useRef('');
  const flight = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => { latest.current = body; });

  const send = useCallback(async (now = latest.current) => {
    if (!now || now === saved.current) return;
    saved.current = now;
    try {
      const res = await fetch(`${api.defaults.baseURL}/order/${id.current ? `update-incomplete-order-by-id/${id.current}` : `add-incomplete-order-by-${signedIn ? 'user' : 'anonymous'}`}`, {
        method: id.current ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
        body: JSON.stringify({ ...JSON.parse(now), attribution: attribution() }),
      });
      if (!res.ok) throw new Error(String(res.status));
      id.current ||= (await res.json())?.data?._id || '';
    } catch { saved.current = ''; id.current = ''; } // the next change tries again with a new entry
  }, [signedIn]);

  useEffect(() => {
    if (!body) return;
    const timer = setTimeout(() => { flight.current = flight.current.then(() => send()); }, 500);
    return () => clearTimeout(timer);
  }, [body, send]);

  useEffect(() => {
    const hidden = () => { if (document.visibilityState === 'hidden') send(); };
    document.addEventListener('visibilitychange', hidden);
    const gone = () => { send(); };
    window.addEventListener('pagehide', gone);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', gone);
      send(); // left for another page of the shop
    };
  }, [send]);

  /** Before the order goes out: an entry must carry its number, or the order cannot clear it, and must not arrive later. */
  return useCallback(async () => {
    const now = latest.current; // read now: the next render empties it
    if (saved.current) flight.current = flight.current.then(() => send(now));
    await flight.current;
    latest.current = '';
  }, [send]);
}
