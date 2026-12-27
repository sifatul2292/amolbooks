import { searchShop } from '@/lib/searchIndex';

/** What the search box shows: /find?q=… (popular books without words). */
export async function GET(request: Request) {
  const query = (new URL(request.url).searchParams.get('q') || '').trim().slice(0, 100);
  try {
    const { names, ...found } = await searchShop(query, 8);
    return Response.json({ ...found, names: names.map(({ kind, slug, name, image, count }) => ({ kind, slug, name, image, count })) }, { headers: { 'Cache-Control': 'public, max-age=60', 'X-Robots-Tag': 'noindex' } });
  } catch {
    return Response.json({ error: true }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
