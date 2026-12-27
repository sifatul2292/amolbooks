import PageShell from '@/components/shop/PageShell';
import ShelfmarkList from '@/components/shop/ShelfmarkList';
import JsonLd from '@/components/common/JsonLd';
import { getShelfmarks } from '@/lib/bookIndex';
import { listJsonLd } from '@/lib/catalogueSeo';
import { pageMeta } from '@/lib/seo';

const META = { title: 'বইয়ের প্রকাশনীসমূহ', path: '/publisher-list', description: 'আমল বুকস, সমকালীন, সন্দীপনসহ যেসব প্রকাশনীর ইসলামিক বই আমাদের কাছে পাওয়া যায়। প্রকাশনী ধরে বই দেখুন ও অর্ডার করুন।' };
export const metadata = pageMeta(META);
export const revalidate = 600;

export default async function Page() {
  const items = await getShelfmarks('publisher').catch(() => []);
  return (
    <PageShell title="সকল প্রকাশনী">
      <JsonLd data={listJsonLd('publisher', META, items)} />
      <ShelfmarkList kind="publisher" items={items} />
    </PageShell>
  );
}
