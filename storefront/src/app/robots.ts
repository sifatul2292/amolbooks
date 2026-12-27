import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

// Cart, account and other private pages are not blocked here: they carry "noindex",
// and a search engine has to be allowed to open a page to see that.
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', allow: '/', disallow: ['/api/'] }], sitemap: `${SITE_URL}/sitemap.xml` };
}
