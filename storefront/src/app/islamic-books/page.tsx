import GuidePage from '@/components/shop/GuidePage';
import { GUIDES } from '@/lib/guides';
import { pageMeta } from '@/lib/seo';

const guide = GUIDES.find((g) => g.path === '/islamic-books')!;
export const revalidate = 600;
export const metadata = pageMeta({ ...guide, type: 'article' });

export default function Page() {
  return <GuidePage guide={guide} />;
}
