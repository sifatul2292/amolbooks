// Special packages, for server pages.
import { cache } from 'react';
import { FREE_DELIVERY_PACKAGE_ID } from '@/lib/freeDelivery';
import { serverFetch } from '@/lib/serverApi';
import type { GiftOffer, SpecialPackage } from '@/types';

/** The deep colour behind the top of a package's page, taken from its covers. Others get the shop's green. */
export const PACKAGE_TONES: Record<string, string> = {
  '6abe2123b1f44997b7ca5950': '#4d1016', // সফল উদ্যোক্তা বান্ডেল
  '6ac0b290b1f44997b7cd9a4a': '#4c1d3a', // Nari Sahabi
  '6ac0b248b1f44997b7cd9a0b': '#3f2a5c', // নারীর ইসলামি জীবন
  '6a0d86a34bce4a2c973790bd': '#0f3a56', // ইসলামী জীবনের প্রয়োজনীয় ৩টি বই
};

/** The free notebook's rules, for server pages. */
export const getGiftOfferNow = cache(async (): Promise<GiftOffer | null> => {
  try {
    const res = await serverFetch(`/api/order-offer/get`, { next: { revalidate: 120 } });
    return res.ok ? (await res.json())?.data ?? null : null;
  } catch {
    return null;
  }
});

export const getPackages = cache(async (): Promise<SpecialPackage[]> => {
  try {
    const res = await serverFetch(`/api/special-package/get-all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // No status filter: a package without one is on sale too.
      body: JSON.stringify({ pagination: { pageSize: 50, currentPage: 0 }, sort: { createdAt: -1 }, select: { name: 1, status: 1 } }),
      next: { revalidate: 300 },
    });
    const list: SpecialPackage[] = (await res.json())?.data || [];
    // The list carries bare ids; each package's own record has its books and their prices.
    const full = await Promise.all(list.map((p) => getPackage(p._id)));
    // The bundle with free delivery leads; the rest stay newest first.
    return full.filter((p): p is SpecialPackage => Boolean(p) && p!.status !== 'draft')
      .sort((a, b) => Number(b._id === FREE_DELIVERY_PACKAGE_ID) - Number(a._id === FREE_DELIVERY_PACKAGE_ID));
  } catch {
    return [];
  }
});

/** By id, or by slug for old links. */
export const getPackage = cache(async (key: string): Promise<SpecialPackage | null> => {
  const path = /^[a-f0-9]{24}$/i.test(key) ? key : `slug/${encodeURIComponent(key)}`;
  try {
    const res = await serverFetch(`/api/special-package/${path}`, { next: { revalidate: 120 } });
    const pack = res.ok ? (await res.json())?.data ?? null : null;
    if (!pack) return null;
    // The server spreads each book over its line, so the line itself is the book; `quantity` is how many go in the set.
    const products = (pack.products || []).map((line: any) => (line.product ? line : { product: line, quantity: line.quantity ?? 1 }))
      .filter((line: any) => line.product?.name);
    return { ...pack, products };
  } catch {
    return null;
  }
});
