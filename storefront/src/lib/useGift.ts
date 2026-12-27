'use client';

import { useEffect, useState } from 'react';
import { giftState } from '@/lib/gift';
import { getGiftOffer } from '@/lib/shopData';
import type { CartLine } from '@/store/useCartStore';
import type { GiftOffer } from '@/types';

export type Gift = { product: NonNullable<GiftOffer['giftProduct']>; earned: boolean; left: number; percent: number };

/** The free notebook and how close this cart is to it, or null when the offer is off. */
export function useGift(items: CartLine[]): Gift | null {
  const [offer, setOffer] = useState<GiftOffer | null>(null);
  useEffect(() => { getGiftOffer().then(setOffer).catch(() => {}); }, []);
  const state = giftState(offer, items);
  if (!state || !offer?.giftProduct) return null;
  const min = offer.giftMinAmount || 0;
  return { ...state, product: offer.giftProduct, percent: state.earned ? 100 : Math.max(4, Math.min(100, Math.round(((min - state.left) / min) * 100))) };
}
