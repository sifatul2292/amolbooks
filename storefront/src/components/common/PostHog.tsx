'use client';
import { useEffect } from 'react';

/** Amol Books' own PostHog project, only on the live shop, and only once the page has settled. */
export default function PostHog() {
  useEffect(() => {
    if (!/(^|\.)amolbooks\.com$/.test(location.hostname)) return;
    const wait = window.setTimeout(async () => {
      const { default: posthog } = await import('posthog-js');
      posthog.init('phc_uFkwvXMn6vXGnziPjehWUH4PuEAQzmf4LAQ2rkbgZKVg', {
        api_host: 'https://us.i.posthog.com', person_profiles: 'identified_only', capture_pageview: true, capture_pageleave: true,
      });
    }, 12000);
    return () => window.clearTimeout(wait);
  }, []);
  return null;
}
