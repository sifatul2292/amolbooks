'use client';

import { useEffect } from 'react';
import { packageAsProduct } from '@/lib/product';
import { booksByIds, findPackage } from '@/lib/shopData';
import { useCartStore } from '@/store/useCartStore';
import type { Product } from '@/types';

/** Today's prices and stock for everything in the cart; things no longer sold are dropped. */
export async function refreshCart(): Promise<void> {
  const { items, refreshProducts } = useCartStore.getState();
  if (items.length === 0) return;
  const books = items.filter((l) => !l.product.isPackage).map((l) => l._id);
  const packages = items.filter((l) => l.product.isPackage).map((l) => l._id);
  // A package that cannot be read stays as it is, and does not stop the books from being refreshed.
  const unread = new Set<string>();
  const [found, packs] = await Promise.all([
    booksByIds(books),
    Promise.all(packages.map((id) => findPackage(id).catch(() => { unread.add(id); return null; }))),
  ]);
  const fresh: Product[] = [...found, ...packs.flatMap((p) => (p && p.status !== 'draft' ? [packageAsProduct(p)] : []))];
  const ids = new Set(fresh.map((p) => p._id));
  refreshProducts(fresh, items.filter((l) => !ids.has(l._id) && !unread.has(l._id)).map((l) => l._id));
}

/** Once, when a cart or checkout page opens. */
export function useFreshCart(ready: boolean): void {
  // When the shop cannot be reached the cart stays as it was; the server prices the order anyway.
  useEffect(() => { if (ready) refreshCart().catch(() => {}); }, [ready]);
}
