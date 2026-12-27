'use client';

import Link from '@/components/common/Link';
import { useEffect, useState } from 'react';
import BookCover from '@/components/shop/BookCover';
import { IcBag, IcDown } from '@/components/shop/icons';
import OrderSteps from '@/components/account/OrderSteps';
import { getOrders, getReviewLinks, ORDERS_PAGE, type ShopperOrder } from '@/lib/account';
import { dayOf, statusOf } from '@/lib/orderStatus';
import { bnNum, taka } from '@/lib/product';

export default function OrderList() {
  const [orders, setOrders] = useState<ShopperOrder[] | null>(null);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [links, setLinks] = useState<Map<string, string>>(new Map());

  const load = async (page: number) => {
    setBusy(true);
    setFailed(false);
    try {
      const next = await getOrders(page);
      setOrders((before) => (page === 0 ? next.orders : [...(before || []), ...next.orders]));
      setTotal(next.total);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };
  useEffect(() => {
    load(0);
    getReviewLinks().then(setLinks).catch(() => {});
  }, []);

  if (failed && !orders) return <div className="bk-empty"><h2>অর্ডারগুলো আনা গেল না</h2><button type="button" className="bk-btn bk-btn--go" onClick={() => load(0)}>আবার চেষ্টা করুন</button></div>;
  if (!orders) return <div className="bk-orders" aria-busy="true"><span className="bk-ghost bk-ghost--row" /><span className="bk-ghost bk-ghost--row" /></div>;
  if (orders.length === 0) {
    return (
      <div className="bk-empty">
        <IcBag size={34} />
        <h2>এখানে কোনো অর্ডার দেখা যাচ্ছে না</h2>
        <p className="bk-muted">লগইন ছাড়া অর্ডার করে থাকলে <Link href="/order-track" className="bk-link">মোবাইল নম্বর দিয়ে দেখুন</Link>।</p>
        <Link href="/product-list" className="bk-btn bk-btn--go">বই দেখুন</Link>
      </div>
    );
  }

  return (
    <div className="bk-orders">
      {orders.map((o) => {
        const status = statusOf(o.orderStatus);
        const review = links.get(o._id);
        const lines = o.orderedItems || [];
        return (
          <details key={o._id}>
            <summary>
              <span className="bk-orders-books">{lines.slice(0, 3).map((l, i) => <BookCover key={l._id || i} src={l.image || l.images?.[0]} title={l.name || 'বই'} sizes="48px" decorative />)}</span>
              <span>
                <b>{lines[0]?.name || `অর্ডার ${o.orderId || ''}`}{lines.length > 1 && <small> ও আরও {bnNum(lines.length - 1)}টি</small>}</b>
                <small>{dayOf(o.createdAt)}, {taka(o.grandTotal || 0)}</small>
                <em className={`is-${status.tone}`}>{status.label}</em>
              </span>
              <IcDown size={20} />
            </summary>
            <div>
              <OrderSteps status={o.orderStatus} />
              <ul>{lines.map((l, i) => <li key={l._id || i}><span>{l.name} <small>× {bnNum(l.quantity || 1)}</small></span><b>{l.isGift ? 'উপহার' : taka((l.unitPrice || l.salePrice || 0) * (l.quantity || 1))}</b></li>)}
                <li><span>ডেলিভারি</span><b>{taka(o.deliveryCharge || 0)}</b></li>
                {(o.discount || 0) + (o.productDiscount || 0) > 0 && <li><span>ছাড়</span><b>-{taka((o.discount || 0) + (o.productDiscount || 0))}</b></li>}
                <li className="is-sum"><span>মোট</span><b>{taka(o.grandTotal || 0)}</b></li>
              </ul>
              <p><small>অর্ডার নম্বর</small> {o.orderId}</p>
              {o.shippingAddress && <p><small>ঠিকানা</small> {o.shippingAddress}</p>}
              <div className="bk-orders-go">
                <Link href={`/order-details/${o._id}`} className="bk-btn bk-btn--line">বিস্তারিত</Link>
                {o.courierLink?.startsWith('http') && <a href={o.courierLink} target="_blank" rel="noopener noreferrer" className="bk-btn bk-btn--line">পার্সেল কোথায় দেখুন</a>}
                {review && <Link href={`/pages/order-review?t=${review}`} className="bk-btn bk-btn--line">রিভিউ দিন</Link>}
              </div>
            </div>
          </details>
        );
      })}
      {orders.length < total && <button type="button" className="bk-btn bk-btn--line" disabled={busy} onClick={() => load(Math.ceil(orders.length / ORDERS_PAGE))}>{busy ? 'আনা হচ্ছে' : 'আরও অর্ডার দেখুন'}</button>}
    </div>
  );
}
