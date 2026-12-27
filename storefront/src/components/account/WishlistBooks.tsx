'use client';

import Link from '@/components/common/Link';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import BookCard from '@/components/shop/BookCard';
import { IcHeart } from '@/components/shop/icons';
import api from '@/lib/api';
import type { Product } from '@/types';

interface Wish { _id: string; product: Product }

export default function WishlistBooks() {
  const [wishes, setWishes] = useState<Wish[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = () => {
    setFailed(false);
    api.get('/wishList/get-wish-lists-by-user')
      // A book deleted from the shop leaves an entry without a product.
      .then((res) => setWishes((res.data?.data || []).filter((w: Wish) => w.product?._id)))
      .catch(() => setFailed(true));
  };
  useEffect(load, []);

  const remove = async (wish: Wish) => {
    try {
      await api.delete(`/wishList/delete/${wish._id}`);
      setWishes((list) => (list || []).filter((w) => w._id !== wish._id));
    } catch {
      toast.error('সরানো গেল না। আবার চেষ্টা করুন।');
    }
  };

  if (failed) return <div className="bk-empty"><h2>তালিকাটি আনা গেল না</h2><button type="button" className="bk-btn bk-btn--go" onClick={load}>আবার চেষ্টা করুন</button></div>;
  if (!wishes) return <div className="bk-grid bk-grid--side" aria-busy="true">{[0, 1, 2, 3].map((i) => <span key={i} className="bk-ghost" />)}</div>;
  if (wishes.length === 0) {
    return (
      <div className="bk-empty">
        <IcHeart size={34} />
        <h2>পছন্দের তালিকা খালি</h2>
        <p className="bk-muted">বইয়ের পাশের হার্ট চিহ্নে চাপ দিলে বইটি এখানে থাকবে।</p>
        <Link href="/product-list" className="bk-btn bk-btn--go">বই দেখুন</Link>
      </div>
    );
  }
  return <div className="bk-grid bk-grid--side bk-calm">{wishes.map((w) => <BookCard key={w._id} product={w.product} onUnwish={() => remove(w)} />)}</div>;
}
