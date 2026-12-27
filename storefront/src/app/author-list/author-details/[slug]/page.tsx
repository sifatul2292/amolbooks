import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import AuthorHead from './AuthorHead';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import JsonLd from '@/components/common/JsonLd';
import BookCard from '@/components/shop/BookCard';
import { entryForSlug, getAllBooks, getBookIndex, nameForSlug } from '@/lib/bookIndex';
import { catalogueJsonLd, catalogueMeta, type Subject } from '@/lib/catalogueSeo';
import { allOf } from '@/lib/product';
import { API_BASE, safeDecode } from '@/lib/seo';
import type { Author } from '@/types';

type Props = { params: Promise<{ slug: string }> };

const getAuthor = cache(async (slug: string): Promise<Author | null> => {
  try {
    const res = await fetch(`${API_BASE}/api/author/slug/${encodeURIComponent(slug)}`, { next: { revalidate: 600 } });
    return res.ok ? (await res.json())?.data ?? null : null;
  } catch {
    return null;
  }
});

/** The author's record, or at least the name on the books when there is no record. */
const load = cache(async (raw: string) => {
  const slug = safeDecode(raw);
  const [author, books, index] = await Promise.all([getAuthor(slug), getAllBooks(), getBookIndex()]);
  const name = author?.name || nameForSlug(index, 'author', slug);
  return { slug, author, name, books: books.filter((p) => allOf(p.author).some((a) => a.slug === slug || (name && a.name === name))) };
});

/** What search engines are told. A name saved twice has one address: the one with most books. */
async function subjectOf(raw: string): Promise<Subject | null> {
  const [{ slug, author, name, books }, index] = await Promise.all([load(raw), getBookIndex()]);
  if (!name) return null;
  return { kind: 'author', name, nameEn: author?.nameEn, slug: entryForSlug(index, 'author', slug)?.slug || slug, image: author?.image || undefined, description: author?.description || undefined, total: books.length, books };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const subject = await subjectOf((await params).slug);
  return subject ? catalogueMeta(subject) : {};
}

export default async function AuthorPage({ params }: Props) {
  const { slug: raw } = await params;
  const { author, name, books } = await load(raw);
  const subject = await subjectOf(raw);
  if (!name || !subject) notFound();
  return (
    <div className="bk">
      <JsonLd data={catalogueJsonLd(subject)} />
      <Header />
      <main className="bk-wrap bk-page bk-calm">
        <AuthorHead id={author?._id} name={name} image={author?.image} bio={author?.description || ''} count={books.length} />
        {books.length > 0
          ? <div className="bk-grid">{books.map((p, i) => <BookCard key={p._id} product={p} eager={i < 4} />)}</div>
          : <p className="bk-muted">এই লেখকের কোনো বই এখন বিক্রিতে নেই।</p>}
      </main>
      <Footer />
    </div>
  );
}
