import Link from '@/components/common/Link';
import PageShell from '@/components/shop/PageShell';
import { pageMeta } from '@/lib/seo';
import { GUIDES } from '@/lib/guides';
import { COLLECTIONS, SUBJECTS, collectionHref, subjectHref } from '@/lib/subjects';

export const metadata = pageMeta({ title: 'সাইটের সব পাতা', path: '/sitemap', description: 'আমল বুকস ওয়েবসাইটের সব পাতা এক জায়গায়: বইয়ের বিষয়, বিশেষ সংগ্রহ, সহায়িকা ও গ্রাহক সেবা।' });

const GROUPS: { title: string; links: [string, string][] }[] = [
  { title: 'বই', links: [['/product-list', 'সব বই'], ['/offers', 'অফার'], ['/special-package', 'প্যাকেজ'], ['/category-list', 'সব বিষয়'], ['/author-list', 'লেখক'], ['/publisher-list', 'প্রকাশনী']] },
  { title: 'বিষয়', links: SUBJECTS.map((s) => [subjectHref(s.slug), s.label]) },
  { title: 'বিশেষ সংগ্রহ', links: COLLECTIONS.map((c) => [collectionHref(c.key), c.label]) },
  { title: 'বই বাছাইয়ের সহায়িকা', links: GUIDES.map((g) => [g.path, g.title]) },
  { title: 'সাহায্য', links: [['/order-track', 'অর্ডারের খোঁজ'], ['/contact-us', 'যোগাযোগ'], ['/pages/about-us', 'আমাদের সম্পর্কে'], ['/pages/how-to-order-website', 'কীভাবে অর্ডার করবেন'], ['/pages/delivery-policy', 'ডেলিভারি'], ['/pages/refund-policy', 'টাকা ফেরত'], ['/pages/privacy-policy', 'গোপনীয়তা'], ['/blogs', 'ব্লগ'], ['/manuscript-submission', 'পাণ্ডুলিপি জমা']] },
];

export default function SitePages() {
  return (
    <PageShell title="সাইটের সব পাতা">
      <div className="bk-map">{GROUPS.map((g) => <section key={g.title}><h2>{g.title}</h2><ul>{g.links.map(([href, label]) => <li key={href}><Link href={href} className="bk-link">{label}</Link></li>)}</ul></section>)}</div>
    </PageShell>
  );
}
