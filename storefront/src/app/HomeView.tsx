import { SLOGAN } from '@/lib/seo';
import Link from '@/components/common/Link';
import { Fragment, type CSSProperties } from 'react';
import Header from '@/components/layout/Header';
import { GoalEvents, ListEvents } from '@/components/common/ListEvents';
import Footer from '@/components/layout/Footer';
import BestDeck from '@/components/shop/BestDeck';
import BookCard from '@/components/shop/BookCard';
import BookCover from '@/components/shop/BookCover';
import BookFinder from '@/components/shop/BookFinder';
import Face from '@/components/shop/Face';
import Newsletter from '@/components/shop/Newsletter';
import PackageBanners from '@/components/shop/PackageBanners';
import PackageCard from '@/components/shop/PackageCard';
import Shelf, { ShelfHead } from '@/components/shop/Shelf';
import { IcCash, IcChevron, IcReturn, IcTruck } from '@/components/shop/icons';
import { imgUrl } from '@/lib/api';
import type { NameRecord } from '@/lib/bookIndex';
import { DELIVERY_DAYS } from '@/lib/delivery';
import { AMOL_SLUG, DUA_SLUGS, JAHANGIR_SLUGS, SEERAT_SLUGS } from '@/lib/freeDelivery';
import { allOf, coverImage, isInStock, taka, isSeveral } from '@/lib/product';
import { GOALS, SHELVES, booksFor, type ShelfPlan } from '@/lib/shelves';
import { SUBJECTS, collectionHref, subjectHref } from '@/lib/subjects';
import type { Blog, Product, ShippingCharge, SpecialPackage } from '@/types';

/** Our own publications on the "মেগা অফারের বই" tile; the middle one stands in front. */
const OFFER_TILE = ['the-story-of-muhammad', 'the-barakah-effect', 'raber-sathe-alapon'];

/** Always has a place in the row at the top, after the best sellers. */
const TOP_EXTRA = 'raber-sathe-alapon';

/** Authors or publishers in the order their books come up. */
function namesOn(books: Product[], field: 'author' | 'publisher') {
  const seen = new Map<string, { slug: string; name: string }>();
  for (const book of books) {
    for (const v of allOf(book[field])) {
      if (v.slug && v.name && !seen.has(v.name)) seen.set(v.name, { slug: v.slug, name: v.name });
    }
  }
  return [...seen.values()];
}

const shelfHref = (shelf: ShelfPlan): string => {
  if (shelf.id === 'popular') return '/product-list?sort=popular';
  if (shelf.id === 'combo') return '/special-package';
  return `/product-list?categories=${encodeURIComponent(shelf.categories![0])}`;
};

export default function HomeView({ books, packages, authors, publishers, blogs, shipping }: {
  books: Product[];
  packages: SpecialPackage[];
  authors: NameRecord[];
  publishers: NameRecord[];
  blogs: Blog[];
  shipping: ShippingCharge | null;
}) {
  const shelves = SHELVES.map((plan) => ({
    plan,
    books: booksFor(books, plan),
    packages: (plan.packages || []).flatMap((id) => packages.find((p) => p._id === id) ?? []),
  })).filter((s) => s.books.length > 0);
  const best = shelves.find((s) => s.plan.id === 'popular')?.books ?? [];
  /** The row at the top turns one book at a time, so sets of books stay out of it. */
  const singles = best.filter((p) => !isSeveral(p.name));
  const bySales = [...books].sort((a, b) => (b.totalSold || 0) - (a.totalSold || 0));
  const bySlug = new Map(books.map((p) => [p.slug, p] as const));
  const extra = bySlug.get(TOP_EXTRA);
  const leaders = singles.filter((p) => p.slug !== TOP_EXTRA).slice(0, 5);
  const top = extra && isInStock(extra) ? [...leaders, extra] : leaders;
  const photo = (list: { slug?: string; image?: string | null }[], slug: string) => list.find((v) => v.slug === slug)?.image || undefined;
  const covers = (slugs: string[]) => slugs.flatMap((slug) => bySlug.get(slug) ?? []);

  const strip = (title: string, field: 'author' | 'publisher') => {
    const list = field === 'author' ? authors : publishers;
    // Those with a portrait or logo first, each group in the order their books sell.
    const all = namesOn(bySales, field).map((n) => ({ ...n, face: photo(list, n.slug) }));
    const names = [...all.filter((n) => n.face), ...all.filter((n) => !n.face)].slice(0, 18);
    return names.length > 0 && (
      <section className="bk-sec">
        <div className="bk-wrap">
          <ShelfHead title={title} href={field === 'author' ? '/author-list' : '/publisher-list'} />
          <Shelf label={title} kind="subjects">
            {names.map((n) => (
              <Link key={n.slug} href={field === 'author' ? `/author-list/author-details/${encodeURIComponent(n.slug)}` : `/product-list?publisher=${encodeURIComponent(n.slug)}`} className="bk-person">
                <Face kind={field} name={n.name} image={n.face} sizes="116px" />{n.name}
              </Link>
            ))}
          </Shelf>
        </div>
      </section>
    );
  };

  const goals = (
    <section className="bk-sec">
      <div className="bk-wrap">
        <ShelfHead title="আপনি কী চান?" />
        <div className="bk-goals">
          <GoalEvents />
          {GOALS.map((g) => <Link key={g.label} href={`/product-list?categories=${encodeURIComponent(g.category)}`}>{g.label}<IcChevron size={18} /></Link>)}
        </div>
      </div>
    </section>
  );

  const collections = (
    <section className="bk-sec">
      <div className="bk-wrap">
        <ShelfHead title="বিশেষ সংগ্রহ" />
        <div className="bk-bundles">
          {[
            { key: 'abdullah-jahangir', title: 'ড. আব্দুল্লাহ জাহাঙ্গীর (রহ.)-এর বই', text: 'নির্বাচিত ৬টি বই, পুরো সেটে ডেলিভারি ফ্রি', slugs: JAHANGIR_SLUGS },
            { key: 'seerat-sunnah', title: 'সীরাত ও সুন্নাহ সংগ্রহ', text: 'সীরাত ও হাদিসের ৪টি বই, পুরো সেটে ডেলিভারি ফ্রি', slugs: SEERAT_SLUGS },
            { key: 'dua-bishwokosh', title: 'দুআ বিশ্বকোষ', text: 'আরবি, উচ্চারণ ও অর্থসহ প্রায় ১২০০ দুআ, একের অধিক কপিতে ডেলিভারি ফ্রি', slugs: ['moner moto salat', 'the-power-of-dua', DUA_SLUGS[0]], go: 'বইটি দেখুন' },
            { key: 'amol-bissokosh', title: 'আমল বিশ্বকোষ', text: '৩৬৫ দিনের আমল, ৫২ সপ্তাহের সিলেবাসে, একের অধিক কপিতে ডেলিভারি ফ্রি', slugs: [DUA_SLUGS[0], 'productive muslim', AMOL_SLUG], go: 'বইটি দেখুন' },
          ].map((c) => (
            <Link key={c.key} href={collectionHref(c.key)} className="bk-bundle">
              <span className="bk-bundle-text"><b>{c.title}</b><span>{c.text}</span><em>{c.go || 'সংগ্রহ দেখুন'} <IcChevron size={16} /></em></span>
              <span className="bk-bundle-books">{covers(c.slugs).slice(0, 3).map((p) => <BookCover key={p._id} src={coverImage(p)} title={p.name} sizes="96px" decorative />)}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );

  const comboCovers = shelves.find((s) => s.plan.id === 'combo')?.books ?? [];
  const subjectCover = new Map(SUBJECTS.map((s) => [s.slug, bySales.find((p) => allOf(p.category).some((c) => c.slug === s.slug) && !top.includes(p))]));

  return (
    <div className="bk">
      <Header />
      <main className="bk-calm bk-home">
        <h1 className="sr-only">আমল বুকস — {SLOGAN}</h1>

        <div className="bk-wrap">
          <div className="bk-bento">
            <section className="bk-lead">
              <div className="bk-lead-text">
                <p className="bk-lead-title">পরের বইটা বেছে নিন</p>
                <p>পছন্দের ইসলামিক বই অর্ডার করুন, হাতে পেয়ে টাকা দিন।</p>
                <div>
                  <Link href="/product-list?sort=popular" className="bk-btn bk-btn--white">বেস্টসেলার</Link>
                  <Link href="/product-list" className="bk-btn is-ghost">সব বই</Link>
                </div>
              </div>
              <BestDeck books={top} />
            </section>
            <Link href="/special-package" className="bk-tile">
              <span><b>বইয়ের প্যাকেজ</b><em>দেখুন <IcChevron size={15} /></em></span>
              <span className="bk-tile-books">{comboCovers.slice(0, 3).map((p) => <BookCover key={p._id} src={coverImage(p)} title={p.name} sizes="110px" decorative />)}</span>
            </Link>
            <Link href="/offers" className="bk-tile" style={{ '--bk-tone': 'var(--bk-mint)' } as CSSProperties}>
              <span><b>মেগা অফারের বই</b><em>দেখুন <IcChevron size={15} /></em></span>
              <span className="bk-tile-books">{covers(OFFER_TILE).map((p) => <BookCover key={p._id} src={coverImage(p)} title={p.name} sizes="110px" decorative />)}</span>
            </Link>
          </div>

          <ul className="bk-facts" aria-label="কেনাকাটার সুবিধা">
            <li><IcCash size={22} /><span>হাতে পেয়ে টাকা দিন<small>আগাম কোনো টাকা লাগে না</small></span></li>
            <li><IcTruck size={22} /><span>সারাদেশে ডেলিভারি<small>ঢাকায় {DELIVERY_DAYS.inside}{shipping && `, ${taka(shipping.deliveryInDhaka)} থেকে`}</small></span></li>
            <li><IcReturn size={22} /><Link href="/pages/refund-policy">ফেরতের নিয়ম<small>সমস্যা হলে জানান</small></Link></li>
          </ul>
        </div>

        {shelves.length === 0 && (
          <div className="bk-wrap bk-empty"><h2>বইয়ের তালিকা আনা গেল না</h2><p className="bk-muted">একটু পরে পাতাটি আবার খুলুন।</p></div>
        )}

        {shelves.map(({ plan, books: list, packages: packs }, i) => (
          <Fragment key={plan.id}>
            <section className="bk-sec">
              <div className="bk-wrap">
                <ListEvents id={plan.id} books={list} />
                <ShelfHead title={plan.title} href={shelfHref(plan)} />
                {plan.id === 'popular'
                  ? <div className="bk-grid bk-grid--best">{list.map((p) => <BookCard key={p._id} product={p} />)}</div>
                  : (
                    <Shelf label={plan.title}>
                      {[...packs.map((p) => <PackageCard key={p._id} pack={p} />), ...list.map((p) => <BookCard key={p._id} product={p} />)]}
                    </Shelf>
                  )}
              </div>
            </section>
            {i === 0 && <PackageBanners packages={packages} />}
            {i === 0 && (
              <section className="bk-sec">
                <div className="bk-wrap">
                  <ShelfHead title="বিষয় ধরে খুঁজুন" href="/category-list" />
                  <div className="bk-subjects">
                    {SUBJECTS.slice(0, 12).map((s) => (
                      <Link key={s.slug} href={subjectHref(s.slug)} className="bk-subject">
                        <b>{s.label}</b>
                        {subjectCover.get(s.slug) && <BookCover src={coverImage(subjectCover.get(s.slug)!)} title="" sizes="90px" decorative />}
                      </Link>
                    ))}
                  </div>
                </div>
              </section>
            )}
            {i === 1 && <>{collections}<BookFinder /></>}
            {i === 4 && goals}
            {i === 6 && strip('লেখক', 'author')}
            {i === 8 && strip('প্রকাশনী', 'publisher')}
          </Fragment>
        ))}

        {blogs.length > 0 && (
          <section className="bk-sec">
            <div className="bk-wrap">
              <ShelfHead title="ব্লগ" href="/blogs" />
              <div className="bk-posts">
                {blogs.map((blog) => (
                  <Link key={blog._id} href={`/blogs/blog-details/${blog._id}`}>
                    {blog.image && <img src={imgUrl(blog.image)!} alt="" loading="lazy" />}
                    <b>{blog.name}</b>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        <Newsletter />
      </main>
      <Footer />
    </div>
  );
}
