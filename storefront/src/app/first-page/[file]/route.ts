import { LAST_PAGE, samplePage } from '@/lib/firstPage';

/** One page of a book's sample PDF as a small picture, for the drawn books that open. The first one unless ?page= says. */
export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const page = Number(new URL(request.url).searchParams.get('page') || 1);
  const known = /^[\w-][\w.-]{0,180}\.pdf$/i.test(file) && Number.isInteger(page) && page >= 1 && page <= LAST_PAGE;
  const picture = known ? await samplePage(file, page) : null;
  if (!picture) return new Response(null, { status: 404, headers: { 'Cache-Control': 'public, max-age=3600' } });
  return new Response(new Uint8Array(picture), {
    headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
}
