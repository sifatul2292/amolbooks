'use client';

import Link from '@/components/common/Link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import OrderBill, { type FullOrder } from '@/components/account/OrderBill';
import OrderSteps from '@/components/account/OrderSteps';
import PageShell from '@/components/shop/PageShell';
import api from '@/lib/api';
import { isOrderId } from '@/lib/onlinePayment';
import { dayOf, statusOf } from '@/lib/orderStatus';

export default function OrderDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<FullOrder | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    document.title = 'অর্ডারের বিস্তারিত | Amolbooks';
    if (!isOrderId(id)) { setFailed(true); return; }
    api.get(`/order/${id}`).then((res) => { if (res.data?.data) setOrder(res.data.data); else setFailed(true); }).catch(() => setFailed(true));
  }, [id]);

  if (failed) return <PageShell title="অর্ডারটি পাওয়া যায়নি"><div className="bk-empty"><p className="bk-muted">লিংকটি ঠিক আছে কি না দেখুন।</p><Link href="/order-track" className="bk-btn bk-btn--go">মোবাইল নম্বর দিয়ে খুঁজুন</Link></div></PageShell>;
  if (!order) return <PageShell title="অর্ডারের বিস্তারিত"><span className="bk-ghost bk-ghost--row" /></PageShell>;
  return (
    <PageShell title={`অর্ডার ${order.orderId}`} note={`${dayOf(order.createdAt)}, ${statusOf(order.orderStatus).label}`}>
      <OrderSteps status={order.orderStatus} />
      <div className="bk-co-grid bk-co-grid--done">
        <section className="bk-next">
          <h2>যেখানে যাবে</h2>
          <dl className="bk-to">
            <div><dt>নাম</dt><dd>{order.name}</dd></div>
            <div><dt>মোবাইল</dt><dd>{order.phoneNo}</dd></div>
            <div><dt>ঠিকানা</dt><dd>{order.shippingAddress}</dd></div>
          </dl>
          {order.courierLink?.startsWith('http') && <a href={order.courierLink} target="_blank" rel="noopener noreferrer" className="bk-btn bk-btn--line">পার্সেল কোথায় দেখুন</a>}
          <Link href="/contact-us" className="bk-btn bk-btn--quiet">সাহায্য দরকার?</Link>
        </section>
        <OrderBill order={order} />
      </div>
    </PageShell>
  );
}
