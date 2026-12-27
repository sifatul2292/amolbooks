// The shop's API as this server reaches it. On the live server that is the API next door
// (API_INTERNAL_URL=http://127.0.0.1:3000), not the public address: from there every shopper's
// page would count as one visitor and run into the API's limit per visitor. The header tells the API
// who is asking (isStorefrontServer in api/src/guards/client-ip-throttler.guard.ts).
import { API_BASE } from '@/lib/seo';

/** Reads for pages made on the server. Anything a shopper does goes through `api.ts` in their browser. */
export const serverFetch = (path: string, init: RequestInit = {}) =>
  fetch(`${process.env.API_INTERNAL_URL || API_BASE}${path}`, { ...init, headers: { ...init.headers, 'x-amol-storefront': '1' } });
