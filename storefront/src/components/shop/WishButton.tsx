'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { IcHeart } from './icons';
import api from '@/lib/api';
import type { Product } from '@/types';

/** Puts a book on the shopper's wishlist, or with `onUnwish` takes it off. */
export default function WishButton({ product, onUnwish, label }: { product: Product; onUnwish?: () => void; /** Shown beside the heart, as a text link. */ label?: string }) {
  const [wished, setWished] = useState(false);
  const wish = async () => {
    try {
      const res = await api.post('/wishList/add-to-wish-list', { product: product._id, selectedQty: 1 });
      if (!res.data?.success) throw new Error();
      setWished(true);
      toast.success('পছন্দের তালিকায় রাখা হয়েছে');
    } catch {
      toast.error('পছন্দের তালিকায় রাখতে আগে লগইন করুন');
    }
  };
  return (
    <button type="button" className={`${label ? 'bk-wish-link' : 'bk-wish'}${wished || onUnwish ? ' is-on' : ''}`} onClick={onUnwish ?? wish} aria-pressed={onUnwish ? undefined : wished} aria-label={onUnwish ? `${product.name} তালিকা থেকে সরান` : `${product.name} পছন্দের তালিকায় রাখুন`}>
      <IcHeart size={18} />{label}
    </button>
  );
}
