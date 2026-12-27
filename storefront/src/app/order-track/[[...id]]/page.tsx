import { pageMeta } from '@/lib/seo';
import { redirect } from 'next/navigation';
import TrackOrders from './TrackOrders';
import PageShell from '@/components/shop/PageShell';

export const metadata = pageMeta({ title: 'অর্ডারের খোঁজ', path: '/order-track', description: 'মোবাইল নম্বর দিয়ে আপনার অর্ডার এখন কোথায় আছে দেখুন।', index: false });

export default async function Page({ params }: { params: Promise<{ id?: string[] }> }) {
  const { id } = await params;
  if (id?.[0]) redirect(`/order-details/${encodeURIComponent(id[0])}`);
  return (
    <PageShell title="অর্ডারের খোঁজ নিন" note="অর্ডার দেওয়ার সময় যে মোবাইল নম্বর দিয়েছিলেন, সেটি দিন। অ্যাকাউন্ট লাগবে না।">
      <TrackOrders />
    </PageShell>
  );
}
