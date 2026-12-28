'use client';
import { useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

const LOCAL_API = /^https?:\/\/(localhost|127\.0\.0\.1)\b/.test(process.env.NEXT_PUBLIC_API_BASE_URL || '');

/** Live Visitors in the admin panel. Loaded only after the page has settled; see lib/live.ts. */
export default function LiveVisit() {
  const pathname = usePathname();
  const collection = useSearchParams().get('collection');
  const first = useRef(true);

  useEffect(() => {
    // The live shop, or a test shop with a test API. Never a test shop that reads the live API.
    if (!/(^|\.)amolbooks\.com$/.test(location.hostname) && !LOCAL_API) return;
    const wait = window.setTimeout(() => {
      first.current = false;
      import('@/lib/live').then(({ here }) => here()).catch(() => {});
    }, first.current ? 3000 : 800);
    return () => window.clearTimeout(wait);
  }, [pathname, collection]);

  return null;
}
