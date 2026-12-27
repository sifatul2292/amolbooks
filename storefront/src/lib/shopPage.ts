// Pages the owner writes in the dashboard (delivery policy, returns, ...). Server only.
import { serverFetch } from '@/lib/serverApi';

export interface ShopPageText { name: string; description: string; isHtml?: boolean }

/** The page, null when there is none, undefined when the shop's API cannot be reached. */
export async function getShopPage(slug: string): Promise<ShopPageText | null | undefined> {
  try {
    const res = await serverFetch(`/api/additional-page/${encodeURIComponent(slug)}`, { next: { revalidate: 300 } });
    if (res.status === 404) return null;
    if (!res.ok) return undefined;
    return (await res.json())?.data ?? null;
  } catch {
    return undefined;
  }
}
