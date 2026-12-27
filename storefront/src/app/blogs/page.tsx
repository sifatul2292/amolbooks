import Link from '@/components/common/Link';
import PageShell from '@/components/shop/PageShell';
import { IcBook } from '@/components/shop/icons';
import { API_BASE, absoluteImage, stripHtml, pageMeta } from '@/lib/seo';
import type { Blog } from '@/types';

export const metadata = pageMeta({ title: 'আমল বুকস ব্লগ', path: '/blogs', description: 'ইসলামিক বইয়ের রিভিউ, লেখক পরিচিতি ও পড়ার পরামর্শ পড়ুন আমল বুকসের ব্লগে।' });

export const revalidate = 300;

async function getPosts(): Promise<Blog[]> {
  try {
    const res = await fetch(`${API_BASE}/api/blog/get-all-basic`, { next: { revalidate: 300 } });
    const data = (await res.json())?.data;
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export default async function BlogPage() {
  const posts = await getPosts();
  return (
    <PageShell title="ব্লগ">
      {posts.length === 0 ? (
        <div className="bk-empty">
          <IcBook size={34} />
          <h2>এখনো কোনো লেখা নেই</h2>
          <p className="bk-muted">নতুন লেখা এলে এখানে পাবেন।</p>
          <Link href="/product-list" className="bk-btn bk-btn--go">বই দেখুন</Link>
        </div>
      ) : (
        <div className="bk-posts">
          {posts.map((post) => (
            <Link key={post._id} href={`/blogs/blog-details/${post._id}`}>
              {post.image && <img src={absoluteImage(post.image)} alt="" loading="lazy" />}
              <b>{post.name}</b>
              {post.shortDesc && <small>{stripHtml(post.shortDesc, 120)}</small>}
            </Link>
          ))}
        </div>
      )}
    </PageShell>
  );
}
