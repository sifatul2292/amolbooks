'use client';
import { useEffect, useRef } from 'react';
import { bringOldCart } from '@/lib/oldCart';
import { pullCart, pushCart, mergeCarts } from '@/lib/serverCart';
import { useAuthStore } from '@/store/useAuthStore';
import { useCartStore } from '@/store/useCartStore';

/** Keeps a signed-in customer's cart the same on every device. Shows nothing. */
export default function CartSync() {
  const token = useAuthStore((s) => s.token);
  const items = useCartStore((s) => s.items);
  const ready = useRef('');

  useEffect(() => { bringOldCart().catch(() => {}); }, []);

  useEffect(() => {
    ready.current = '';
    if (!token) return;
    let live = true;
    pullCart().then((there) => {
      if (!live) return;
      ready.current = token;
      const store = useCartStore.getState();
      store.setItems(mergeCarts(store.items, there));
    }).catch(() => { /* the cart on this device still works */ });
    return () => { live = false; };
  }, [token]);

  useEffect(() => {
    if (!token || ready.current !== token) return;
    const wait = window.setTimeout(() => { pushCart(items).catch(() => {}); }, 700);
    return () => window.clearTimeout(wait);
  }, [items, token]);

  return null;
}
