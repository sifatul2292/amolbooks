// Small lists kept in the dashboard (activities, videos, sales points). Server only.
import { serverFetch } from '@/lib/serverApi';

export async function getShopList<T>(name: string): Promise<T[]> {
  try {
    const res = await serverFetch(`/api/${name}/get-all-basic`, { next: { revalidate: 600 } });
    const data = res.ok ? (await res.json())?.data : [];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}
