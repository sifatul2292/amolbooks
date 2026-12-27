import { Metadata } from 'next';
import HomeView from './HomeView';
import { getAllBooks, getRecords } from '@/lib/bookIndex';
import { getPackages } from '@/lib/packages';
import { API_BASE, SITE_URL, absoluteImage, jsonLdString, pageMeta, summary, SHOP, SLOGAN } from '@/lib/seo';

// Re-render the homepage at most every few minutes; sections change rarely.
const HOME_REVALIDATE = 300;

async function getHomeSeo() {
  try {
    const res = await fetch(`${API_BASE}/api/seoPage/get-by/home_page`, {
      next: { revalidate: 3600 },
    });
    const data = await res.json();
    return data?.success ? data.data : null;
  } catch {
    return null;
  }
}

async function getShopInfo() {
  try {
    const res = await fetch(`${API_BASE}/api/shop-information/get`, {
      next: { revalidate: 3600 },
    });
    const data = await res.json();
    return data?.data ?? data ?? null;
  } catch {
    return null;
  }
}

async function getList(endpoint: string): Promise<any[]> {
  try {
    const res = await fetch(`${API_BASE}/api/${endpoint}`, { next: { revalidate: HOME_REVALIDATE } });
    const raw = (await res.json())?.data;
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

async function getShipping() {
  try {
    const res = await fetch(`${API_BASE}/api/shipping-charge/get`, { next: { revalidate: HOME_REVALIDATE } });
    return (await res.json())?.data ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getHomeSeo();
  const own = summary(seo?.seoDescription);
  return pageMeta({
    title: `আমল বুকস — ${SLOGAN}`, path: '/',
    // The dashboard's own text wins once it is long enough to say something in search results.
    description: own.length >= 70 ? own : `${SLOGAN}। কুরআন, হাদিস, সীরাত, দোয়া ও আত্মশুদ্ধির বই পড়ে দেখে কিনুন, সারাদেশে ক্যাশ অন ডেলিভারি।`,
    keywords: seo?.keyWord, image: seo?.image, imageAlt: 'আমল বুকস',
  });
}

export default async function HomePage() {
  const [books, packages, authors, publishers, blogs, shipping, shop] = await Promise.all([
    getAllBooks(), getPackages(), getRecords('author'), getRecords('publisher'),
    getList('blog/get-all-basic'), getShipping(), getShopInfo(),
  ]);
  const logo = absoluteImage(shop?.siteLogo || shop?.navLogo);
  const firstValue = (list: any) => (Array.isArray(list) ? list.find((x) => x?.value)?.value : undefined);
  const phone = firstValue(shop?.phones);
  const email = firstValue(shop?.emails);
  const address = firstValue(shop?.addresses);
  const sameAs = Array.isArray(shop?.socialLinks)
    ? shop.socialLinks.map((s: any) => s?.value).filter((v: unknown) => typeof v === 'string' && v.startsWith('http'))
    : [];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'OnlineStore',
        '@id': `${SITE_URL}/#organization`,
        name: SHOP,
        alternateName: ['আমল বুকস', 'Amol Books'],
        description: SLOGAN,
        url: `${SITE_URL}/`,
        ...(logo ? { logo } : {}),
        ...(phone ? { telephone: phone } : {}),
        ...(email ? { email } : {}),
        ...(address ? { address: { '@type': 'PostalAddress', streetAddress: address, addressCountry: 'BD' } } : {}),
        ...(sameAs.length ? { sameAs } : {}),
        slogan: SLOGAN,
        areaServed: 'BD',
        currenciesAccepted: 'BDT',
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        name: SHOP,
        alternateName: ['আমল বুকস', 'Amol Books'],
        description: SLOGAN,
        url: `${SITE_URL}/`,
        inLanguage: 'bn',
        publisher: { '@id': `${SITE_URL}/#organization` },
        potentialAction: {
          '@type': 'SearchAction',
          target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/product-list?searchQuery={search_term_string}` },
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <HomeView books={books} packages={packages} authors={authors} publishers={publishers} blogs={blogs.slice(0, 3)} shipping={shipping} />
    </>
  );
}
