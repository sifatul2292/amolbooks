import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import LandingPage from '@/components/landing/LandingPage';
import { findLanding, landingMetadata } from '@/lib/landings';
import { returnedPayment } from '@/lib/payReturn';

const landing = findLanding('sahabi-series')!;
export const metadata: Metadata = landingMetadata(landing);

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const back = returnedPayment(await searchParams);
  if (back) redirect(back);
  return <LandingPage landing={landing} />;
}
