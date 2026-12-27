import PageShell from '@/components/shop/PageShell';
import ShelfmarkList from '@/components/shop/ShelfmarkList';
import JsonLd from '@/components/common/JsonLd';
import { getShelfmarks } from '@/lib/bookIndex';
import { listJsonLd } from '@/lib/catalogueSeo';
import { pageMeta } from '@/lib/seo';

const META = { title: 'বইয়ের বিষয়সমূহ', path: '/category-list', description: 'বিষয় ধরে ইসলামিক বই খুঁজুন: কুরআন, হাদিস, সীরাত, দোয়া ও যিকর, আত্মশুদ্ধি, ইতিহাস, পরিবার ও শিশুদের বই।' };
export const metadata = pageMeta(META);
export const revalidate = 600;

export default async function Page() {
  const items = await getShelfmarks('category').catch(() => []);
  return (
    <PageShell title="সকল বিষয়">
      <JsonLd data={listJsonLd('category', META, items)} />
      <ShelfmarkList kind="category" items={items} />
    </PageShell>
  );
}
