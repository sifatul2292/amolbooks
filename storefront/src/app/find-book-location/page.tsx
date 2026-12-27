import Link from '@/components/common/Link';
import PageShell from '@/components/shop/PageShell';
import { pageMeta } from '@/lib/seo';
import { getShopList } from '@/lib/shopList';
import PlaceList, { type SalesPoint } from './PlaceList';

export const metadata = pageMeta({ title: 'আমাদের বই কোথায় পাবেন', path: '/find-book-location', description: 'কোন জেলায় কোন দোকানে আমল বুকসের বই পাওয়া যায় দেখুন, অথবা ঘরে বসে অনলাইনে অর্ডার করুন।' });

export default async function PlacesPage() {
  const places = await getShopList<SalesPoint>('praptisthana');
  return (
    <PageShell title="বই পাওয়ার ঠিকানা">
      {places.length ? <PlaceList places={places} />
        : <div className="bk-empty"><h2>ঘরে বসেই বই নিন</h2><p className="bk-muted">সারাদেশে হোম ডেলিভারি আছে। বই হাতে পেয়ে টাকা দেবেন।</p><Link href="/product-list" className="bk-btn bk-btn--go">বই দেখুন</Link></div>}
    </PageShell>
  );
}
