'use client';
import { useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { trackPage } from '@/lib/gtm';
import { captureVisit, visitorId } from '@/lib/visitor';

/** One page_view per address, after the page has set its title. */
export default function GTMRouteTracker() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const started = useRef(false);

  useEffect(() => {
    if (!started.current) {
      started.current = true;
      captureVisit();
      (window.dataLayer ||= []).push({ user_data: { customer_id: visitorId() } });
    }
    const wait = window.setTimeout(trackPage, 600);
    return () => window.clearTimeout(wait);
  }, [pathname, search]);

  return null;
}
