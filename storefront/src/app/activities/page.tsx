import Link from '@/components/common/Link';
import PageShell from '@/components/shop/PageShell';
import { absoluteImage, stripHtml, pageMeta } from '@/lib/seo';
import { getShopList } from '@/lib/shopList';

export const metadata = pageMeta({ title: 'আমাদের কার্যক্রম', path: '/activities', description: 'আমল বুকসের সাম্প্রতিক কার্যক্রম, বইমেলা ও আয়োজনের খবর।' });
interface Activity { _id: string; name: string; image?: string; description?: string; shortDesc?: string }

export default async function ActivitiesPage() {
  const list = await getShopList<Activity>('activities');
  return (
    <PageShell title="আমাদের কার্যক্রম">
      {list.length ? <div className="bk-posts">{list.map((a) => <article key={a._id}>{a.image && <img src={absoluteImage(a.image)} alt="" loading="lazy" />}<b>{a.name}</b><small>{stripHtml(a.shortDesc || a.description || '', 220)}</small></article>)}</div>
        : <div className="bk-empty"><h2>এখনো কিছু প্রকাশ করা হয়নি</h2><Link href="/" className="bk-btn bk-btn--go">প্রথম পাতায় যান</Link></div>}
    </PageShell>
  );
}
