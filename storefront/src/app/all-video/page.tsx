import PageShell from '@/components/shop/PageShell';
import { pageMeta } from '@/lib/seo';
import { getShopList } from '@/lib/shopList';

export const metadata = pageMeta({ title: 'বইয়ের ভিডিও', path: '/all-video', description: 'আমল বুকসের বই নিয়ে ভিডিও দেখুন: বইয়ের ভেতরের পাতা, পরিচিতি ও পাঠকের কথা।' });
interface ShopVideo { _id: string; name?: string; title?: string; url?: string }
const idOf = (url = '') => url.match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/)([\w-]{11})/)?.[1];

export default async function VideosPage() {
  const list = (await getShopList<ShopVideo>('youtubeVideo')).filter((v) => idOf(v.url));
  return (
    <PageShell title="ভিডিও">
      {list.length ? <div className="bk-posts bk-videos">{list.map((v) => <article key={v._id}><iframe src={`https://www.youtube-nocookie.com/embed/${idOf(v.url)}`} title={v.title || v.name || 'ভিডিও'} loading="lazy" allowFullScreen /><b>{v.title || v.name}</b></article>)}</div>
        : <div className="bk-empty"><h2>ভিডিওগুলো আমাদের ইউটিউব চ্যানেলে আছে</h2><a href="https://www.youtube.com/@amolbooks" target="_blank" rel="noopener noreferrer" className="bk-btn bk-btn--go">চ্যানেলটি দেখুন</a></div>}
    </PageShell>
  );
}
