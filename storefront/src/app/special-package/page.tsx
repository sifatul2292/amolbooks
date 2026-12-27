import Link from '@/components/common/Link';
import PackageCard from '@/components/shop/PackageCard';
import PageShell from '@/components/shop/PageShell';
import { getPackages } from '@/lib/packages';
import { pageMeta } from '@/lib/seo';

export const revalidate = 300;
export const metadata = pageMeta({ title: 'ইসলামিক বইয়ের প্যাকেজ', path: '/special-package', description: 'বিষয় ধরে সাজানো ইসলামিক বইয়ের প্যাকেজ। একসাথে নিন, নমুনা পড়ে দেখুন, সারাদেশে ক্যাশ অন ডেলিভারি।' });

export default async function PackagesPage() {
  const packs = await getPackages();
  return (
    <PageShell calm title="বইয়ের প্যাকেজ" note="বিষয় ধরে সাজানো বই, এক অর্ডারেই পুরো সেট।">
      {packs.length ? <div className="bk-grid">{packs.map((p) => <PackageCard key={p._id} pack={p} />)}</div>
        : <div className="bk-empty"><h2>এখন কোনো প্যাকেজ নেই</h2><Link href="/product-list" className="bk-btn bk-btn--go">বই দেখুন</Link></div>}
    </PageShell>
  );
}
