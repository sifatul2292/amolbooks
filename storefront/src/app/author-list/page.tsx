import PageShell from '@/components/shop/PageShell';
import ShelfmarkList from '@/components/shop/ShelfmarkList';
import JsonLd from '@/components/common/JsonLd';
import { getShelfmarks } from '@/lib/bookIndex';
import { listJsonLd } from '@/lib/catalogueSeo';
import { pageMeta } from '@/lib/seo';

const META = { title: 'বইয়ের লেখকসমূহ', path: '/author-list', description: 'আমল বুকসে যাঁদের ইসলামিক বই পাওয়া যায়, তাঁদের তালিকা। প্রিয় লেখকের সব বই এক পাতায় দেখুন ও অনলাইনে অর্ডার করুন।' };
export const metadata = pageMeta(META);
export const revalidate = 600;

export default async function Page() {
  const items = await getShelfmarks('author').catch(() => []);
  return (
    <PageShell title="সকল লেখক">
      <JsonLd data={listJsonLd('author', META, items)} />
      <ShelfmarkList kind="author" items={items} />
    </PageShell>
  );
}
