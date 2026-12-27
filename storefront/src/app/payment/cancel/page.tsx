import { redirect } from 'next/navigation';

/** Old payment addresses: the order itself knows how the payment ended. */
export default async function Page({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { order } = await searchParams;
  redirect(`/payment/fail?${new URLSearchParams({ ...(order ? { order } : {}), state: 'cancelled' })}`);
}
