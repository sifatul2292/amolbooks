'use client';

import Link from '@/components/common/Link';
import { useEffect, useState, type ReactNode } from 'react';
import BookCover from '@/components/shop/BookCover';
import { IcStar } from '@/components/shop/icons';
import OrderSteps from '@/components/account/OrderSteps';
import { followAuthor, followedAuthors, getNextBooks, getNotices, getOrders, getOwnReviews, type OwnReview, type UserProfile } from '@/lib/account';
import { dayOf, statusOf } from '@/lib/orderStatus';
import { bnNum, coverImage, productHref, sellingPrice, taka } from '@/lib/product';
import { stripHtml } from '@/lib/text';

/** Loads once; `failed` lets a page say so and offer another try. */
function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const run = () => { setFailed(false); load().then(setData).catch(() => setFailed(true)); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(run, []);
  return { data, setData, failed, run };
}

function Wait({ failed, run }: { failed: boolean; run: () => void }) {
  return failed
    ? <div className="bk-empty"><h2>আনা গেল না</h2><button type="button" className="bk-btn bk-btn--go" onClick={run}>আবার চেষ্টা করুন</button></div>
    : <div className="bk-orders" aria-busy="true"><span className="bk-ghost bk-ghost--row" /><span className="bk-ghost bk-ghost--row" /></div>;
}

const Nothing = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="bk-empty"><h2>{title}</h2>{children}<Link href="/product-list" className="bk-btn bk-btn--go">বই দেখুন</Link></div>
);

export function Overview({ profile }: { profile: UserProfile | null }) {
  const orders = useLoad(() => getOrders(0));
  const books = useLoad(getNextBooks);
  const latest = orders.data?.orders[0];
  return (
    <>
      {profile && <p className="bk-muted">{[profile.phoneNo, profile.email].filter(Boolean).join(', ') || profile.username}</p>}
      {!orders.data ? <Wait {...orders} /> : latest ? (
        <article className="bk-panel">
          <h2>সর্বশেষ অর্ডার</h2>
          <p><b>{latest.orderedItems?.[0]?.name}</b>{(latest.orderedItems?.length || 0) > 1 && ` ও আরও ${bnNum(latest.orderedItems!.length - 1)}টি`}</p>
          <p className="bk-muted">{dayOf(latest.createdAt)}, {taka(latest.grandTotal || 0)}, {statusOf(latest.orderStatus).label}</p>
          <OrderSteps status={latest.orderStatus} />
          <div className="bk-orders-go">
            <Link href={`/order-details/${latest._id}`} className="bk-btn bk-btn--go">অর্ডারটি দেখুন</Link>
            <Link href="/account/orders" className="bk-btn bk-btn--line">সব অর্ডার ({bnNum(orders.data.total)})</Link>
          </div>
        </article>
      ) : <Nothing title="এখনো কোনো অর্ডার নেই"><p className="bk-muted">লগইন ছাড়া অর্ডার করে থাকলে <Link href="/order-track" className="bk-link">মোবাইল নম্বর দিয়ে দেখুন</Link>।</p></Nothing>}
      {books.data && books.data.length > 0 && (
        <section>
          <h2>আপনার জন্য আরও বই</h2>
          <div className="bk-mini">
            {books.data.slice(0, 8).map((p) => (
              <Link key={p._id || p.slug} href={productHref(p)}><BookCover src={coverImage(p)} title={p.name} sizes="110px" decorative /><b>{p.name}</b><span>{taka(sellingPrice(p))}</span></Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export function Reviews() {
  const { data, failed, run } = useLoad<OwnReview[]>(getOwnReviews);
  if (!data) return <Wait failed={failed} run={run} />;
  if (data.length === 0) return <Nothing title="এখনো কোনো রিভিউ লেখেননি"><p className="bk-muted">বই হাতে পাওয়ার পর বইয়ের পাতা থেকে রিভিউ লিখতে পারবেন।</p></Nothing>;
  return (
    <ul className="bk-own-reviews">
      {data.map((r) => (
        <li key={r._id}>
          <BookCover src={r.product?.images?.[0]} title={r.product?.name || 'বই'} sizes="56px" decorative />
          <div>
            {r.product?.slug ? <Link href={`/product-details/${encodeURIComponent(r.product.slug)}`}>{r.product.name}</Link> : <b>{r.product?.name || 'বই'}</b>}
            <p className="bk-stars" aria-label={`${bnNum(r.rating || 0)} তারা`}>{[1, 2, 3, 4, 5].map((n) => <span key={n} className={n <= (r.rating || 0) ? 'is-on' : undefined}><IcStar size={16} /></span>)}</p>
            <p>{r.review}</p>
            {r.reply && <p className="bk-muted">আমাদের উত্তর: {r.reply}</p>}
            <small>{dayOf(r.createdAt)}, {r.status ? 'প্রকাশিত' : 'অনুমোদনের অপেক্ষায়'}</small>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Following() {
  const { data, setData, failed, run } = useLoad(followedAuthors);
  if (!data) return <Wait failed={failed} run={run} />;
  if (data.length === 0) return <div className="bk-empty"><h2>কাউকে অনুসরণ করছেন না</h2><p className="bk-muted">লেখকের পাতায় গিয়ে “অনুসরণ করুন” চাপুন।</p><Link href="/author-list" className="bk-btn bk-btn--go">লেখকদের দেখুন</Link></div>;
  const drop = (id: string) => followAuthor(id, false).then(() => setData(data.filter((a) => a._id !== id))).catch(() => {});
  return (
    <ul className="bk-addresses">
      {data.map((a) => (
        <li key={a._id}>
          <Link href={`/author-list/author-details/${encodeURIComponent(a.slug || '')}`}><b>{a.name}</b></Link>
          <button type="button" className="bk-text-btn" onClick={() => drop(a._id)}>আর অনুসরণ নয়</button>
        </li>
      ))}
    </ul>
  );
}

export function Notices() {
  const { data, failed, run } = useLoad(getNotices);
  if (!data) return <Wait failed={failed} run={run} />;
  if (data.length === 0) return <Nothing title="কোনো নোটিফিকেশন নেই" />;
  return <ul className="bk-addresses">{data.map((n) => <li key={n._id}><b>{n.name}</b><p>{stripHtml(n.description || '', 400)}</p><small className="bk-muted">{dayOf(n.createdAt)}</small></li>)}</ul>;
}
