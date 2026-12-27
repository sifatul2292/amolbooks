import Link from '@/components/common/Link';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import JsonLd from '@/components/common/JsonLd';
import BookCover from '@/components/shop/BookCover';
import { IcChevron } from '@/components/shop/icons';
import { getBooksBySlugs } from '@/lib/bookIndex';
import { GUIDES, GUIDES_EDITOR, GUIDES_UPDATED, type Guide } from '@/lib/guides';
import { coverImage, firstOf, productHref, sellingPrice, taka } from '@/lib/product';
import { isOutOfStock } from '@/lib/seo';
import { SITE_URL, bookList, crumbs, faqPage, graph } from '@/lib/seo';

const HUB = '/islamic-books';
const updated = new Intl.DateTimeFormat('bn-BD', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(GUIDES_UPDATED));

/** A reading guide: advice first, then the books it speaks about with today's price. */
export default async function GuidePage({ guide }: { guide: Guide }) {
  const books = new Map((await getBooksBySlugs([...new Set(guide.sections.flatMap((s) => s.books.map((b) => b.slug)))])).map((b) => [b.slug!, b]));
  const url = SITE_URL + guide.path;
  const shop = { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: 'Amolbooks', url: `${SITE_URL}/` };
  return (
    <div className="bk">
      <JsonLd data={graph(
        {
          '@type': guide.path === HUB ? 'CollectionPage' : 'Article', '@id': `${url}#page`, url, name: guide.title, headline: guide.title, description: guide.description,
          inLanguage: 'bn', dateModified: GUIDES_UPDATED, author: shop, publisher: shop, mainEntityOfPage: url,
        },
        bookList([...books.values()]),
        crumbs(...(guide.path === HUB ? [] : [['ইসলামিক বই', HUB] as [string, string]]), [guide.title, guide.path]),
        faqPage(guide.faqs.map((f) => [f.question, f.answer])),
      )} />
      <Header />
      <main className="bk-wrap bk-page bk-calm bk-guide">
        <nav className="bk-crumbs" aria-label="Breadcrumb"><Link href="/">হোম</Link><IcChevron size={14} /><Link href={HUB}>ইসলামিক বই</Link></nav>
        <h1>{guide.title}</h1>
        <p className="bk-muted">{GUIDES_EDITOR}, হালনাগাদ {updated}</p>
        {guide.intro.map((p) => <p key={p}>{p}</p>)}
        {guide.sections.map((s) => (
          <section key={s.heading}>
            <h2>{s.heading}</h2>
            {s.paragraphs.map((p) => <p key={p}>{p}</p>)}
            {s.books.some((b) => books.has(b.slug)) && (
              <ul className="bk-guide-books">
                {s.books.map(({ slug, reason }) => {
                  const book = books.get(slug);
                  return book && (
                    <li key={slug}>
                      <Link href={productHref(book)}>
                        <BookCover src={coverImage(book)} title={book.name} sizes="96px" decorative />
                        <span>
                          <b>{book.name}</b>
                          <small>{[firstOf(book.author)?.name, firstOf(book.publisher)?.name].filter(Boolean).join(', ')}</small>
                          <span>{reason}</span>
                          <em>{taka(sellingPrice(book))}{isOutOfStock(book) && ', এখন স্টকে নেই'}</em>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
        <section>
          <h2>বই কেনার আগে কিছু প্রশ্ন</h2>
          {guide.faqs.map((f) => <details key={f.question} className="bk-guide-faq"><summary>{f.question}<IcChevron size={18} /></summary><p>{f.answer}</p></details>)}
        </section>
        {guide.englishSummary && <p lang="en" className="bk-muted">{guide.englishSummary}</p>}
        <section>
          <h2>আরও সহায়িকা</h2>
          <ul className="bk-guide-more">{GUIDES.filter((g) => g !== guide).map((g) => <li key={g.path}><Link href={g.path} className="bk-link">{g.title}</Link></li>)}</ul>
        </section>
      </main>
      <Footer />
    </div>
  );
}
