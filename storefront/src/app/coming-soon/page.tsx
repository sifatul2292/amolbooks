import Link from '@/components/common/Link';
import PageShell from '@/components/shop/PageShell';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta({ title: 'শিগগিরই আসছে', path: '/coming-soon', description: 'আমল বুকস থেকে শিগগিরই যেসব ইসলামিক বই আসছে।' });

export default function ComingSoonPage() {
  return <PageShell title="শিগগিরই আসছে" note="নতুন বই এলে বইয়ের তালিকায় সবার আগে পাবেন।"><Link href="/product-list?sort=newest" className="bk-btn bk-btn--go">নতুন বই দেখুন</Link></PageShell>;
}
