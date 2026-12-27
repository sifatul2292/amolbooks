import Link from '@/components/common/Link';
import { notFound } from 'next/navigation';
import PageShell from '@/components/shop/PageShell';
import ShopText from '@/components/shop/ShopText';
import { getShopPage } from '@/lib/shopPage';

export default async function AdditionalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await getShopPage(decodeURIComponent(slug));
  if (page === null) notFound();
  if (!page) return <PageShell title="পাতাটি আনা গেল না" note="একটু পরে আবার খুলুন।"><Link href="/" className="bk-btn bk-btn--go">প্রথম পাতায় যান</Link></PageShell>;
  return <PageShell title={page.name}><ShopText page={page} /></PageShell>;
}
