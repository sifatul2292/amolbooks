import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import GuidePage from '@/components/shop/GuidePage';
import { GUIDES } from '@/lib/guides';
import { pageMeta } from '@/lib/seo';

type Props = { params: Promise<{ slug: string }> };
const find = async (params: Props['params']) => { const { slug } = await params; return GUIDES.find((g) => g.path === `/guides/${slug}`); };

export const revalidate = 600;
export const generateStaticParams = () => GUIDES.filter((g) => g.path.startsWith('/guides/')).map((g) => ({ slug: g.path.slice(8) }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const guide = await find(params);
  return guide ? pageMeta({ ...guide, type: 'article' }) : {};
}

export default async function Page({ params }: Props) {
  const guide = await find(params);
  if (!guide) notFound();
  return <GuidePage guide={guide} />;
}
