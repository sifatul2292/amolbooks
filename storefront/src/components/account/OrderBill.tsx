import Link from '@/components/common/Link';
import BookCover from '@/components/shop/BookCover';
import { bnNum, taka } from '@/lib/product';
import type { ShopperOrder } from '@/lib/account';

export interface FullOrder extends ShopperOrder {
  name?: string;
  phoneNo?: string;
  email?: string;
  giftWrapCharge?: number;
  paidAmount?: number;
  customerConfirmation?: { status?: string; via?: string };
  paymentFinancialEntity?: string;
  deliveryLocation?: { zone?: string; clientCharge?: number; areaName?: string; districtName?: string };
}

export const isPaid = (o: FullOrder) => o.paymentStatus === 'paid';
export const paysCash = (o: FullOrder) => !isPaid(o) && !/online|eps|bkash|nagad|card/i.test(o.paymentType || '');

/** The books, charges and total of one order, from what the order itself stores. */
export default function OrderBill({ order }: { order: FullOrder }) {
  const lines = (order.orderedItems || []).map((l) => {
    const unit = Number(l.unitPrice ?? l.salePrice) || 0;
    return { ...l, count: l.quantity || 1, unit };
  });
  const books = lines.reduce((sum, l) => sum + l.unit * l.count, 0);
  const delivery = order.deliveryCharge || 0;
  const wrapping = order.giftWrapCharge || 0;
  const total = order.grandTotal ?? books + delivery + wrapping;
  // Coupon and order discounts: whatever the stored total leaves out.
  const discount = Math.max(0, Math.round(books + delivery + wrapping - total));
  const place = order.deliveryLocation;
  const zone = place?.zone === 'inside' ? 'ঢাকা সিটির ভেতর' : place?.zone === 'outside' ? 'ঢাকা সিটির বাইরে' : '';
  const corrected = zone && delivery > 0 && (place?.clientCharge || 0) > 0 && place!.clientCharge !== delivery;
  return (
    <section className="bk-co-items bk-co-total">
      <h2>আপনার বই</h2>
      <ul>
        {lines.map((l, i) => (
          <li key={l._id || i}>
            <BookCover src={l.image || l.images?.[0]} title={l.name || 'বই'} sizes="56px" decorative />
            <div>
              {l.slug && l.unit > 0 ? <Link href={`/product-details/${encodeURIComponent(l.slug)}`}><b>{l.name}</b></Link> : <b>{l.name}</b>}
              <small>{l.unit > 0 ? `${bnNum(l.count)}টি × ${taka(l.unit)}` : `${bnNum(l.count)}টি`}</small>
            </div>
            <em>{l.unit > 0 ? taka(l.unit * l.count) : 'ফ্রি উপহার'}</em>
          </li>
        ))}
      </ul>
      <dl>
        <div><dt>বইয়ের দাম</dt><dd>{taka(books)}</dd></div>
        <div><dt>ডেলিভারি{zone && `, ${zone}`}</dt><dd>{delivery > 0 ? taka(delivery) : 'ফ্রি'}</dd></div>
        {wrapping > 0 && <div><dt>গিফট কভার</dt><dd>{taka(wrapping)}</dd></div>}
        {discount > 0 && <div><dt>ছাড়</dt><dd>-{taka(discount)}</dd></div>}
        <div><dt>মোট</dt><dd>{taka(total)}</dd></div>
      </dl>
      {corrected && <p className="bk-note">আপনার ঠিকানা ({place!.areaName || place!.districtName || zone}) অনুযায়ী ডেলিভারি চার্জ {taka(delivery)} ধরা হয়েছে।</p>}
      <p className="bk-muted">{isPaid(order) ? `অনলাইনে ${taka(order.paidAmount || total)} পরিশোধিত${order.paymentFinancialEntity ? ` (${order.paymentFinancialEntity})` : ''}` : paysCash(order) ? `বই হাতে পেয়ে ${taka(total)} পরিশোধ করবেন।` : 'টাকা এখনো পরিশোধ হয়নি।'}</p>
    </section>
  );
}
