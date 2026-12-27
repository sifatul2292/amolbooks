import type { Metadata } from 'next';
import { pageMeta, safeDecode, summary } from '@/lib/seo';
import { getShopPage } from '@/lib/shopPage';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const slug = safeDecode((await params).slug);
  const page = await getShopPage(slug);
  if (!page) return {};
  return pageMeta({ title: page.name || slug, path: `/pages/${encodeURIComponent(slug)}`, description: summary(page.description) || `${page.name}: আমল বুকস।`, type: 'article' });
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
