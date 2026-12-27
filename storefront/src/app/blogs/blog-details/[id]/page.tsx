import { Metadata } from 'next';
import Link from '@/components/common/Link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { API_BASE, SHOP, SITE_URL, absoluteImage, crumbs, graph, jsonLdString, pageMeta, safeDecode, stripHtml, summary } from '@/lib/seo';
import type { Blog } from '@/types';
import CountView from './CountView';

const getBlog = cache(async (raw: string): Promise<Blog | null> => {
  const id = safeDecode(raw);
  const path = /^[a-f0-9]{24}$/i.test(id) ? id : `get-by-slug/${encodeURIComponent(id)}`;
  try {
    const res = await fetch(`${API_BASE}/api/blog/${path}`, { next: { revalidate: 300 } });
    return res.ok ? (await res.json())?.data ?? null : null;
  } catch {
    return null;
  }
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const blog = await getBlog(id);

  if (!blog) return {};
  return pageMeta({
    title: blog.seoTitle || blog.name, path: `/blogs/blog-details/${blog._id}`, type: 'article',
    description: summary(blog.seoDescription || blog.shortDesc || blog.description) || blog.name,
    keywords: blog.seoKeywords, image: blog.image, imageAlt: blog.name,
  });
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const blog = await getBlog(id);

  if (!blog) notFound();

  const imageUrl = absoluteImage(blog.image) || '';

  const jsonLd = graph({
    '@type': 'BlogPosting',
    headline: blog.name,
    url: `${SITE_URL}/blogs/blog-details/${blog._id}`,
    description: stripHtml(blog.shortDesc || blog.description || '', 300),
    ...(imageUrl ? { image: imageUrl } : {}),
    ...(blog.authorName ? { author: { '@type': 'Person', name: blog.authorName } } : {}),
    publisher: { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: SHOP, url: `${SITE_URL}/` },
    inLanguage: 'bn',
    ...(blog.createdAt ? { datePublished: blog.createdAt } : {}),
    ...(blog.updatedAt ? { dateModified: blog.updatedAt } : {}),
  }, crumbs(['ব্লগ', '/blogs'], [blog.name, `/blogs/blog-details/${blog._id}`]));

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }}
      />
      <div className="bk">
        <Header />
        <main className="bk-wrap bk-page bk-post">
          <h1>{blog.name}</h1>
          {blog.authorName && <p className="bk-muted bk-page-note">লেখক: {blog.authorName}</p>}
          {imageUrl && <img src={imageUrl} alt={blog.name} />}
          {blog.description && <div className="bk-prose" dangerouslySetInnerHTML={{ __html: blog.description }} />}
          <CountView id={blog._id} />
          <Link href="/blogs" className="bk-btn bk-btn--line">সব লেখা</Link>
        </main>
        <Footer />
      </div>
    </>
  );
}
