import { NextRequest, NextResponse } from 'next/server';

import { SITE_URL } from '@/lib/seo';
import { serverFetch } from '@/lib/serverApi';

interface Rule { from: string; to: string; wildcard: boolean }

const SHOP_HOST = /^(www\.)?amolbooks\.com$/;
const readable = (path: string) => {
  let text = path;
  try { text = decodeURIComponent(path); } catch { /* malformed address */ }
  return text === '/' ? text : text.replace(/\/+$/, '');
};

/**
 * The dashboard saves whole addresses, sometimes with a * at the end: "https://amolbooks.com/product/x*".
 * Rules for another host (the uisub test shop) are left out: one of them would catch a real book's page.
 */
function ruleOf(fromUrl: string, toUrl: string): Rule | null {
  const from = fromUrl.trim().replace(/\*$/, '');
  let path = from.startsWith('/') ? from : `/${from}`;
  if (/^https?:\/\//i.test(from)) {
    try {
      const url = new URL(from);
      if (!SHOP_HOST.test(url.hostname)) return null;
      path = url.pathname;
    } catch { return null; }
  }
  path = readable(path);
  return path === '/' ? null : { from: path, to: toUrl.trim(), wildcard: fromUrl.trim().endsWith('*') };
}

// In-process cache so we don't hit the API on every single request
let cache: Rule[] = [];
let lastFetched = 0;
const TTL = 60_000; // refresh every 60 seconds

async function getRedirects(): Promise<Rule[]> {
  if (Date.now() - lastFetched < TTL) return cache;
  lastFetched = Date.now();
  try {
    const res = await serverFetch('/api/redirect-url/get-all-basic', { cache: 'no-store', signal: AbortSignal.timeout(4000) });
    const json = res.ok ? await res.json() : null;
    if (json?.success && Array.isArray(json.data)) {
      cache = (json.data as { fromUrl?: string; toUrl?: string }[])
        .flatMap((r) => (r.fromUrl && r.toUrl ? ruleOf(r.fromUrl, r.toUrl) ?? [] : []));
    }
  } catch {
    // API unreachable — keep using the last cached list (or empty)
  }
  return cache;
}

export async function middleware(req: NextRequest) {
  const path = readable(req.nextUrl.pathname);
  const match = (await getRedirects()).find((r) => (r.wildcard ? path.startsWith(r.from) : path === r.from));
  if (match) {
    // The shop's own address, straight to www: one hop instead of two.
    const to = match.to.replace(/^https?:\/\/(www\.)?amolbooks\.com(?=\/|$)/i, SITE_URL);
    return NextResponse.redirect(to.startsWith('/') ? SITE_URL + to : to, { status: 301 });
  }
  return NextResponse.next();
}

// Run only on page navigations — skip _next internals, api routes, and static files
export const config = {
  matcher: ['/((?!_next|api|favicon\\.ico|.*\\..*).*)',],
};
