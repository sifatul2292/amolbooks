import type { Metadata } from 'next';
import PageShell from '@/components/shop/PageShell';
import OrderReview from './OrderReview';

// The address holds a customer's private link.
export const metadata: Metadata = { title: 'বইয়ের রিভিউ | Amolbooks', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function OrderReviewPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  return <PageShell title="বইগুলো কেমন লাগলো?" note="আপনার সৎ মতামত অন্য পাঠকদের বই বাছতে সাহায্য করে।"><OrderReview token={typeof t === 'string' ? t : ''} /></PageShell>;
}
