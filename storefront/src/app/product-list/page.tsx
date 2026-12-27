import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import ProductsClient from './ProductsClient';
import JsonLd from '@/components/common/JsonLd';
import { entryForSlug, facetsFor, getBestsellers, getBookIndex, getBooksBySlugs, getListPage, getRecords, nameForSlug } from '@/lib/bookIndex';
import { catalogueJsonLd, catalogueMeta, type Kind, type Subject } from '@/lib/catalogueSeo';
import LandingPage from '@/components/landing/LandingPage';
import { findLanding, landingMetadata } from '@/lib/landings';
import { readListQuery, type ListQuery } from '@/lib/listing';
import { returnedPayment } from '@/lib/payReturn';
import { bnNum } from '@/lib/product';
import { API_BASE, SITE_URL, bookList, crumbs, graph, pageMeta, summary } from '@/lib/seo';
import type { Product } from '@/types';

async function getProductsSeo() {
  try {
    const res = await fetch(`${API_BASE}/api/seoPage/get-by/product-list`, {
      next: { revalidate: 3600 },
    });
    const data = await res.json();
    return data?.success ? data.data : null;
  } catch {
    return null;
  }
}

type Search = Record<string, string | string[] | undefined>;

/** The category, author, publisher or tag that a filtered address is about. */
const dimOf = (query: ListQuery): Kind | null => (query.tags ? null : query.category ? 'category' : query.author ? 'author' : query.publisher ? 'publisher' : null);
const tagName = (query: ListQuery) => query.tags.replace(/-/g, ' ');

/** The same for search engines. Sorting, prices and a second filter are only views of it, so they are left out. */
async function subjectOf(query: ListQuery): Promise<Subject | null> {
  const kind = dimOf(query);
  if (!kind) return null;
  const index = await getBookIndex();
  const found = entryForSlug(index, kind, query[kind]);
  const slug = found?.slug || query[kind];
  // Authors have a page of their own, without page numbers.
  const page = kind === 'author' ? 1 : query.page;
  const [records, books] = await Promise.all([getRecords(kind), getListPage(index, { ...readListQuery({}), [kind]: slug, page })]);
  const record = records.find((r) => r.slug === slug);
  return {
    kind, slug, page, name: found?.name || record?.name || slug.replace(/-/g, ' '), nameEn: record?.nameEn, image: record?.image, description: record?.description,
    // Without an answer from the shop we cannot say there are none.
    total: books ? books.total : 1, books: books?.books || [],
  };
}

export async function generateMetadata(
  { searchParams }: { searchParams: Promise<Search> }
): Promise<Metadata> {
  const sp = await searchParams;
  const landing = findLanding(sp.collection);
  if (landing) return landingMetadata(landing, (await getBooksBySlugs([landing.books[0].slug]))[0]?.images?.[0]);
  const query = readListQuery(sp);
  if (query.q) return pageMeta({ title: `“${query.q}” খোঁজার ফল`, path: '/product-list', description: `আমল বুকসে “${query.q}” খুঁজে পাওয়া বই।`, index: false });
  const subject = await subjectOf(query);
  if (subject) return catalogueMeta(subject);
  if (query.tags) {
    const page = await getListPage(await getBookIndex(), { ...readListQuery({}), tags: query.tags });
    return pageMeta({ title: `${tagName(query)}: ইসলামিক বই`, path: `/product-list?tags=${encodeURIComponent(query.tags)}`, description: `${tagName(query)} নিয়ে বাছাই করা ইসলামিক বই। আমল বুকস থেকে অনলাইনে অর্ডার করুন।`, index: page?.total !== 0 });
  }
  const seo = await getProductsSeo();
  const more = query.page > 1;
  return pageMeta({
    title: `ইসলামিক বইয়ের সংগ্রহ${more ? ` — পৃষ্ঠা ${bnNum(query.page)}` : ''}`, path: `/product-list${more ? `?page=${query.page}` : ''}`,
    description: summary(seo?.seoDescription) || 'কুরআন, হাদিস, সীরাত, দোয়া ও আত্মশুদ্ধির ইসলামিক বই এক জায়গায়। বিষয়, লেখক ও প্রকাশনী ধরে খুঁজুন, সারাদেশে ক্যাশ অন ডেলিভারিতে অর্ডার করুন।',
    keywords: seo?.keyWord, image: seo?.image,
  });
}

/** Structured data: only for the plain list and for a category or publisher. */
async function listData(query: ListQuery, books: Product[], total: number) {
  if (query.q || query.tags) return null;
  const subject = await subjectOf(query);
  if (subject) return subject.total ? catalogueJsonLd(subject) : null;
  const url = `${SITE_URL}/product-list`;
  return graph({ '@type': 'CollectionPage', '@id': `${url}#page`, url, name: 'ইসলামিক বইয়ের সংগ্রহ', inLanguage: 'bn', isPartOf: { '@id': `${SITE_URL}/#website` }, mainEntity: bookList(books, total) }, crumbs(['বই', '/product-list']));
}

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const landing = findLanding(sp.collection);
  if (landing) {
    const back = returnedPayment(sp);
    if (back) redirect(back);
    return <LandingPage landing={landing} />;
  }
  const query = readListQuery(sp);
  const index = await getBookIndex(query.q);
  const kind = dimOf(query);
  const [page, all] = await Promise.all([getListPage(index, query), getBookIndex()]);
  const name = query.tags ? tagName(query) : kind ? nameForSlug(all, kind, query[kind]) || query[kind].replace(/-/g, ' ') : '';
  const data = page && await listData(query, page.books, page.total);
  const suggestions = page && page.total === 0 ? await getBestsellers() : [];
  return (
    <>
      {data && <JsonLd data={data} />}
      <ProductsClient query={query} page={page} facets={facetsFor(index, query)} collectionName={name} suggestions={suggestions} />
    </>
  );
}
