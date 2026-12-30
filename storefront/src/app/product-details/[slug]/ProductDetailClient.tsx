'use client';

import { useState, useEffect, useRef, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import Link from '@/components/common/Link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import BookCard from '@/components/shop/BookCard';
import BookCover from '@/components/shop/BookCover';
import RecentBooks from '@/components/shop/RecentBooks';
import SubjectShelves from '@/components/shop/SubjectShelves';
import WishButton from '@/components/shop/WishButton';
import BookSpecs from '@/components/shop/BookSpecs';
import BookStage from '@/components/shop/BookStage';
import Clips from '@/components/shop/Clips';
import Shelf, { ShelfHead } from '@/components/shop/Shelf';
import { IcBag, IcBook, IcCash, IcChevron, IcClose, IcMinus, IcPlus, IcReturn, IcShare, IcTruck, IcWhatsApp } from '@/components/shop/icons';
import { firstPageUrl } from '@/lib/catalog';
import api, { imgUrl } from '@/lib/api';
import { clipsFor } from '@/lib/bookVideos';
import { addAllToCart, addForCheckout, addToCart } from '@/lib/cart';
import { DELIVERY_DAYS, deliverBy, deliveryFee } from '@/lib/delivery';
import { hasFreeDelivery } from '@/lib/freeDelivery';
import { giftCopies } from '@/lib/gift';
import { trackRemove, trackView } from '@/lib/gtm';
import { allOf, bnNum, copiesLeft, coverImage, discountPercent, firstOf, isInStock, listPrice, productHref, ratingOf, sellingPrice, taka } from '@/lib/product';
import { rememberViewed } from '@/lib/recent';
import { booksByIds, findBooks, getGiftOffer, getShipping } from '@/lib/shopData';
import { subjectHref } from '@/lib/subjects';
import { Product, ShippingCharge, Review, Author, GiftOffer } from '@/types';
import { useAuthStore } from '@/store/useAuthStore';
import { useCartStore } from '@/store/useCartStore';

const PdfViewer = dynamic(() => import('@/components/common/PdfViewer'), { ssr: false });

interface Props {
  params: Promise<{ slug: string }>;
  /** Product fetched on the server — renders the page immediately (SEO + no spinner). */
  initialProduct?: Product;
  /** Full author record(s) (photo + bio) fetched on the server. */
  initialAuthors?: Author[];
  /** Books customers most often take with this one, most customers first. */
  boughtWith?: Product[];
  /** The first books of the author and subject shelves, already in the page's HTML. */
  shelves?: { byAuthor: Product[]; bySubject: Product[] };
  /** The author's main address, when the author is saved under more than one. */
  authorPage?: string;
}

type Named = { _id?: string; name?: string; slug?: string };

const API_IMAGE_BASE = process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4010';
const LOW_STOCK = 5;
/** Books listed next to this one on wide screens. */
/** Books added at a time under the reviews: whole rows of five and of two. */
const MORE_STEP = 10;
/** Descriptions can hold pictures that are gone from the server: leave them out instead of showing a broken one. */
const dropMissing = (box: HTMLElement | null) => {
  box?.querySelectorAll('img').forEach((img) => { if (img.complete && !img.naturalWidth) img.hidden = true; });
};
/** Photos a reader may add to a review. */
const MAX_PHOTOS = 5;

const LANGS: Record<string, string> = {
  bangla: 'বাংলা', bengali: 'বাংলা', english: 'ইংরেজি', arabic: 'আরবি', urdu: 'উর্দু', hindi: 'হিন্দি',
};
const inBangla = (names: Record<string, string>, value: unknown) => names[String(value).trim().toLowerCase()] || String(value).trim();

function decodeHTML(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}
const plainText = (html: string) => decodeHTML(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
/** The first real paragraph about a book; short lines before it are titles, unless the sentence runs on. */
const aboutBook = (p: Product) => {
  const parts = decodeHTML(p.shortDescription || p.description || '').split(/<\/(?:p|h\d|div|li)>|<br\s*\/?>/i).map(plainText).filter(Boolean);
  const i = parts.findIndex((t) => t.length > 50);
  if (i < 0) return '';
  return i > 0 && /[—–,-]$/.test(parts[i - 1]) ? `${parts[i - 1]} ${parts[i]}` : parts[i];
};

// Showcase photos are stored as bare names in the images folder.
const showcaseUrl = (path: string) => (path.startsWith('http') ? path : `${API_IMAGE_BASE}/api/upload/images/${path}`);

function getYoutubeId(url?: string): string | null {
  if (!url) return null;
  return url.match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/)?.[1]
    ?? (/^[a-zA-Z0-9_-]{11}$/.test(url) ? url : null);
}

function Stars({ value }: { value: number }) {
  const n = Math.min(5, Math.max(0, Math.round(value)));
  return <span className="bk-stars" role="img" aria-label={`৫-এর মধ্যে ${bnNum(n)}`}>{'★'.repeat(n)}<i>{'★'.repeat(5 - n)}</i></span>;
}

/** Long text folds to a few lines; short text shows no button. */
function Folded({ long, children }: { long: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className={long && !open ? 'bk-fold' : undefined}>{children}</div>
      {long && <button type="button" className="bk-more" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? 'কম দেখুন' : 'পুরোটা পড়ুন'}</button>}
    </>
  );
}

/** Locks page scrolling and closes on Escape while something covers the page. */
function useOverlay(open: boolean, onClose: () => void, onArrow?: (dir: 1 | -1) => void) {
  const handlers = useRef({ onClose, onArrow });
  handlers.current = { onClose, onArrow };
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handlers.current.onClose();
      if (e.key === 'ArrowLeft') handlers.current.onArrow?.(-1);
      if (e.key === 'ArrowRight') handlers.current.onArrow?.(1);
    };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [open]);
}

/** Books shown beside this one under "আর কি কি বই নিতে পারি". */
const COMPANIONS = 2;

function BoughtTogether({ product, others }: { product: Product; others: Product[] }) {
  const [off, setOff] = useState<string[]>([]);
  // The saved list only holds names and prices; what each book is about comes with its full record.
  const [full, setFull] = useState<Product[]>([]);
  const ids = others.map((p) => p._id).join();
  useEffect(() => {
    let current = true;
    booksByIds(ids.split(',')).then((list) => { if (current) setFull(list); }).catch(() => {});
    return () => { current = false; };
  }, [ids]);
  const chosen = others.filter((p) => !off.includes(p._id));
  const total = sellingPrice(product) + chosen.reduce((sum, p) => sum + sellingPrice(p), 0);
  const saved = [product, ...chosen].reduce((sum, p) => sum + listPrice(p) - sellingPrice(p), 0);

  const addAll = () => {
    addAllToCart([product, ...chosen].map((p) => ({ product: p, quantity: 1 })));
  };

  return (
    <section className="bk-sec">
      <div className="bk-wrap">
        <ShelfHead title={product.boughtTogetherTitle || 'এই বইটির সাথে আরও কি কি বই নিতে পারি?'} />
        <div className="bk-pair">
          <ul>
            {[product, ...others].map((p, i) => {
              const on = i === 0 || !off.includes(p._id);
              const more = i === 0 ? product : full.find((b) => b._id === p._id);
              const about = more ? aboutBook(more) : '';
              const rating = more ? ratingOf(more) : 0;
              const pages = Number(more?.totalPages) || 0;
              return (
                <li key={p._id} className={on ? undefined : 'is-off'}>
                  <label>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={i === 0}
                      onChange={() => setOff((list) => (list.includes(p._id) ? list.filter((id) => id !== p._id) : [...list, p._id]))}
                    />
                    {/* Named, so search engines do not take another book's cover for this one's. */}
                    <BookCover src={coverImage(p)} title={p.name} sizes="110px" />
                    <span>
                      <b>{p.name}</b>
                      <small>{[i === 0 && 'এই বইটি', firstOf(more?.author ?? p.author)?.name].filter(Boolean).join(' · ')}</small>
                      {about && <span className="bk-pair-about">{about}</span>}
                      {(rating > 0 || pages > 0) && (
                        <small className="bk-pair-meta">
                          {rating > 0 && <span><i aria-hidden="true">★</i> {bnNum(rating)} ({bnNum(more!.ratingTotal || 0)})</span>}
                          {pages > 0 && <span>{bnNum(pages)} পৃষ্ঠা</span>}
                        </small>
                      )}
                    </span>
                    <em>{taka(sellingPrice(p))}{discountPercent(p) > 0 && <s>{taka(listPrice(p))}</s>}</em>
                  </label>
                  {i > 0 && <Link href={productHref(p)} aria-label={`${p.name} দেখুন`}><IcChevron size={18} /></Link>}
                </li>
              );
            })}
          </ul>
          <div className="bk-pair-total">
            <p>{bnNum(chosen.length + 1)}টি একসাথে<b>{taka(total)}</b>{saved > 0 && <em>{taka(saved)} সাশ্রয়</em>}</p>
            <button type="button" className="bk-btn bk-btn--go" onClick={addAll} disabled={chosen.length === 0}>সব কার্টে নিন</button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Reviews({ product }: { product: Product }) {
  const token = useAuthStore((s) => s.token);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [mounted, setMounted] = useState(false);
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState({ rating: 5, review: '' });
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(0);
  const [sending, setSending] = useState(false);
  const [all, setAll] = useState(false);

  useEffect(() => {
    setMounted(true);
    api.post('/review/get-all-review-by-query', {
      filter: { 'product._id': product._id, status: true },
      pagination: { currentPage: 0, pageSize: 20 },
      sort: { createdAt: -1 },
      select: { user: 1, rating: 1, review: 1, images: 1, reply: 1, status: 1, createdAt: 1 },
    })
      .then((res) => {
        const list: Review[] = Array.isArray(res.data?.data) ? res.data.data : [];
        setReviews(list.filter((r) => r.status === true));
      })
      .catch((err) => console.error('Failed to fetch reviews:', err));
  }, [product._id]);

  const submit = async () => {
    if (!draft.review.trim()) { toast.error('আগে রিভিউটা লিখুন'); return; }
    setSending(true);
    try {
      const res = await api.post('/review/add', { product: product._id, rating: draft.rating, review: draft.review, images: photos });
      if (res.data?.success) {
        toast.success('রিভিউ জমা হয়েছে। যাচাইয়ের পর এখানে দেখা যাবে।');
        setWriting(false);
        setDraft({ rating: 5, review: '' });
        setPhotos([]);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'রিভিউ জমা দেওয়া গেল না। আবার চেষ্টা করুন।');
    }
    setSending(false);
  };

  const addPhotos = async (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith('image/')).slice(0, MAX_PHOTOS - photos.length);
    if (images.some((f) => f.size > 10_000_000)) { toast.error('প্রতিটি ছবি ১০ MB-এর কম হতে হবে'); return; }
    setUploading(images.length);
    for (const image of images) {
      const form = new FormData();
      form.append('image', image);
      form.append('convert', 'yes');
      form.append('width', '1200');
      try {
        const { data } = await api.post('/v2/upload/single-image', form, { headers: { 'Content-Type': 'multipart/form-data' } });
        const url: string = data?.url || (data?.filename ? `/upload/images/${String(data.filename).replace(/\.[^.]+$/, '.webp')}` : '');
        if (!url) throw new Error('No address');
        setPhotos((list) => [...list, url.startsWith('http') ? url : `${API_IMAGE_BASE}/api${url.replace(/^\/api/, '')}`]);
      } catch { toast.error('ছবিটি যোগ করা গেল না। আবার চেষ্টা করুন।'); }
      setUploading((n) => n - 1);
    }
    setUploading(0);
  };

  // The product carries the sum of its stars and how many people gave them.
  const rating = ratingOf(product);
  const count = product.ratingTotal || 0;
  const loggedIn = mounted && Boolean(token);

  return (
    <section className="bk-sec" id="reviews">
      <div className="bk-wrap bk-reviews">
        <div className="bk-head">
          <h2>পাঠকের রিভিউ</h2>
          {loggedIn
            ? !writing && <button type="button" onClick={() => setWriting(true)}>রিভিউ লিখুন</button>
            : <Link href={`/login?next=${encodeURIComponent(productHref(product))}`}>লগইন করে রিভিউ লিখুন</Link>}
        </div>

        {rating > 0 && count > 0 && (
          <div className="bk-rating">
            <p><b>{bnNum(rating.toFixed(1))}</b><Stars value={rating} /><small>{bnNum(count)}টি রিভিউ</small></p>
            <ul>
              {[5, 4, 3, 2, 1].map((s) => {
                const details: any = product.ratingDetails;
                // API sends { oneStar, twoStar, … }; older data used [{ stars, count }].
                const n = (Array.isArray(details)
                  ? details.find((r: any) => r.stars === s)?.count
                  : details?.[`${['one', 'two', 'three', 'four', 'five'][s - 1]}Star`]) || 0;
                return <li key={s}><span>{bnNum(s)}★</span><i><i style={{ width: `${(n / count) * 100}%` }} /></i><span>{bnNum(n)}</span></li>;
              })}
            </ul>
          </div>
        )}

        {writing && (
          <div className="bk-write">
            <div role="radiogroup" aria-label="রেটিং">
              {[1, 2, 3, 4, 5].map((star) => (
                <button key={star} type="button" role="radio" aria-checked={draft.rating === star} aria-label={`${bnNum(star)} তারা`} className={star <= draft.rating ? 'is-on' : ''} onClick={() => setDraft({ ...draft, rating: star })}>★</button>
              ))}
            </div>
            <textarea rows={4} aria-label="আপনার রিভিউ" placeholder="বইটি কেমন লেগেছে?" value={draft.review} onChange={(e) => setDraft({ ...draft, review: e.target.value })} />
            <div className="bk-write-photos">
              {photos.map((url) => (
                <span key={url}><img src={url} alt="আপনার দেওয়া ছবি" width={72} height={72} /><button type="button" onClick={() => setPhotos((list) => list.filter((v) => v !== url))} aria-label="ছবিটি বাদ দিন"><IcClose size={14} /></button></span>
              ))}
              {photos.length < MAX_PHOTOS && (
                <label className="bk-btn bk-btn--quiet">
                  <input type="file" accept="image/*" multiple disabled={uploading > 0} onChange={(e) => { addPhotos([...(e.target.files || [])]); e.target.value = ''; }} />
                  {uploading > 0 ? 'ছবি যোগ হচ্ছে' : 'বইয়ের ছবি দিন'}
                </label>
              )}
            </div>
            <button type="button" className="bk-btn bk-btn--go" onClick={submit} disabled={sending || uploading > 0}>{sending ? 'জমা হচ্ছে' : 'রিভিউ জমা দিন'}</button>
            <button type="button" className="bk-btn bk-btn--quiet" onClick={() => { setWriting(false); setDraft({ rating: 5, review: '' }); }}>বাতিল</button>
          </div>
        )}

        {reviews.length === 0 && <p className="bk-muted">এই বইয়ের এখনো কোনো রিভিউ নেই।</p>}
        <div className="bk-review-list">{(all ? reviews : reviews.slice(0, 6)).map((review) => (
          <article key={review._id} className="bk-review">
            <p><b>{review.user?.name || 'পাঠক'}</b><Stars value={review.rating} /></p>
            <p>{review.review}</p>
            {(review.images?.length || 0) > 0 && (
              <div>
                {review.images!.map((image, n) => <a key={image} href={imgUrl(image)!} target="_blank" rel="noopener noreferrer"><img src={imgUrl(image)!} alt={`রিভিউয়ের ছবি ${bnNum(n + 1)}`} loading="lazy" width={96} height={96} /></a>)}
              </div>
            )}
            {review.reply && <blockquote><b>Amol Books-এর উত্তর</b>{review.reply}</blockquote>}
          </article>
        ))}</div>
        {!all && reviews.length > 6 && <button type="button" className="bk-btn bk-btn--quiet" onClick={() => setAll(true)}>আরও {bnNum(reviews.length - 6)}টি রিভিউ দেখুন</button>}
      </div>
    </section>
  );
}

/** The shop's best sellers that are not on this page yet. Loads when the reader gets near it. */
function MoreBooks({ shown }: { shown: Set<string> }) {
  const [books, setBooks] = useState<Product[]>([]);
  const [count, setCount] = useState(MORE_STEP);
  const spot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = spot.current;
    if (!el) return;
    let current = true;
    const near = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      near.disconnect();
      findBooks({}, { limit: 60, sort: { totalSold: -1 } })
        .then((list) => { if (current) setBooks(list.filter(isInStock)); })
        .catch(() => {});
    }, { rootMargin: '900px' });
    near.observe(el);
    return () => { current = false; near.disconnect(); };
  }, []);

  const fresh = books.filter((p) => !shown.has(p._id));
  return (
    <div ref={spot}>
      {fresh.length > 0 && (
        <section className="bk-sec">
          <div className="bk-wrap">
            <ShelfHead title="আরও বই দেখুন" href="/product-list" linkLabel="সব বই" />
            <div className="bk-grid">{fresh.slice(0, count).map((p) => <BookCard key={p._id} product={p} />)}</div>
            <p className="bk-more-books">
              {count < fresh.length
                ? <button type="button" className="bk-btn bk-btn--line" onClick={() => setCount((n) => n + MORE_STEP)}>আরও বই দেখান</button>
                : <Link href="/product-list" className="bk-btn bk-btn--line">সব বই দেখুন</Link>}
            </p>
          </div>
        </section>
      )}
    </div>
  );
}

export default function ProductDetailClient({ params, initialProduct, initialAuthors, boughtWith = [], shelves, authorPage }: Props) {
  const router = useRouter();
  const [product, setProduct] = useState<Product | null>(initialProduct ?? null);
  const [loading, setLoading] = useState(!initialProduct);
  const [slug, setSlug] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const [shipping, setShipping] = useState<ShippingCharge | null>(null);
  const [authorRecord, setAuthorRecord] = useState<Author | null>(initialAuthors?.[0] ?? null);
  const [authorBooks, setAuthorBooks] = useState<Product[]>(shelves?.byAuthor ?? []);
  const [similar, setSimilar] = useState<Product[]>(shelves?.bySubject ?? []);
  const [best, setBest] = useState<Product[]>([]);
  const [publisherBooks, setPublisherBooks] = useState<Product[]>([]);
  const cartLine = useCartStore((s) => s.items.find((l) => l._id === product?._id));
  const [offer, setOffer] = useState<GiftOffer | null>(null);
  const [buyers, setBuyers] = useState(0);
  const [pageUrl, setPageUrl] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  // The reader is already there, unseen and loading its PDF, while the book's cover opens.
  const [readerComing, setReaderComing] = useState(false);
  const [showVideo, setShowVideo] = useState(false);
  const [photo, setPhoto] = useState<number | null>(null);
  const touchX = useRef<number | null>(null);
  const gallery = useRef<HTMLDivElement>(null);

  // Read the URL after mount so server and client markup match (SSR hydration).
  useEffect(() => { setPageUrl(window.location.href); }, []);
  useEffect(() => { params.then((p) => setSlug(p.slug)); }, [params]);

  // Fresh price and stock on every visit; the view_item event uses that fresh record.
  useEffect(() => {
    if (!slug) return;
    let current = true;
    (async () => {
      try {
        const [res, ship] = await Promise.all([api.get(`/product/get-by-slug/${encodeURIComponent(slug)}`), getShipping()]);
        if (!current) return;
        if (ship) setShipping(ship);
        const data: Product | null = res.data?.data ?? null;
        if (data) {
          setProduct(data);
          trackView(data);
          rememberViewed(data._id);
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (current) setLoading(false);
      }
    })();
    return () => { current = false; };
  }, [slug]);

  const author = product ? firstOf(product.author) : null;
  const productId = product?._id;
  const authorSlug = author?.slug;
  const authorId = author?._id;
  const categorySlug = product ? firstOf(product.category)?.slug : undefined;
  const publisherSlug = product ? firstOf(product.publisher)?.slug : undefined;

  // More to read: same author, then the same subject. Picked by the database, a few at a time.
  useEffect(() => {
    if (!productId) return;
    let current = true;
    const others = (list: Product[]) => list.filter((p) => p._id !== productId);
    (async () => {
      const [byAuthor, bySubject] = await Promise.all([
        authorSlug ? findBooks({ 'author.slug': authorSlug }, { limit: 9 }).catch(() => []) : [],
        findBooks(categorySlug ? { 'category.slug': categorySlug } : {}, { limit: 13, sort: { totalSold: -1 } }).catch(() => []),
      ]);
      if (!current) return;
      setAuthorBooks(others(byAuthor));
      setSimilar(others(bySubject));
    })();
    return () => { current = false; };
  }, [productId, authorSlug, categorySlug]);

  useEffect(() => {
    if (!productId || !publisherSlug) return;
    let current = true;
    findBooks({ 'publisher.slug': publisherSlug }, { limit: 13, sort: { totalSold: -1 } })
      .then((list) => { if (current) setPublisherBooks(list.filter((p) => p._id !== productId && isInStock(p))); }).catch(() => {});
    return () => { current = false; };
  }, [productId, publisherSlug]);

  // Best sellers for a thin subject, the free gift, and orders for this book in the last three days.
  useEffect(() => {
    if (!productId) return;
    let current = true;
    findBooks({}, { limit: 8, sort: { totalSold: -1 } }).then((list) => { if (current) setBest(list.filter(isInStock)); }).catch(() => {});
    getGiftOffer().then((v) => { if (current) setOffer(v); }).catch(() => {});
    api.get(`/order/recent-buyers/${encodeURIComponent(product?.slug || '')}`).then((res) => {
      const since = Date.now() - 3 * 86400000;
      const recent = (Array.isArray(res.data?.data) ? res.data.data : []).filter((b: { purchasedAt?: string }) => Date.parse(b.purchasedAt || '') > since);
      if (current) setBuyers(recent.length);
    }).catch(() => {});
    return () => { current = false; };
  }, [productId, slug]);

  // Fallback: load the author record client-side if the server didn't send it.
  useEffect(() => {
    if (!authorId || authorRecord?._id === authorId) return;
    api.get(`/author/${authorId}`)
      .then((res) => { if (res.data?.data) setAuthorRecord(res.data.data); })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authorId]);

  // Phones carry a fixed buy bar here, so the cart bar steps aside (see shop.css).
  useEffect(() => {
    document.body.classList.add('has-buybar');
    return () => document.body.classList.remove('has-buybar');
  }, []);

  const showcase = (product?.showcaseImages || []).filter(Boolean);
  const movePhoto = (dir: 1 | -1) => setPhoto((n) => (n === null ? n : (n + dir + showcase.length) % showcase.length));
  useOverlay(showPreview, () => setShowPreview(false));
  useOverlay(showVideo, () => setShowVideo(false));
  useOverlay(photo !== null, () => setPhoto(null), movePhoto);

  if (!product) {
    return (
      <div className="bk">
        <Header />
        <main className="bk-wrap bk-empty" aria-busy={loading || undefined}>
          {loading ? <span className="bk-ghost bk-ghost--page" /> : (
            <>
              <IcBook size={40} />
              <h1>এই বইটি পাওয়া যায়নি</h1>
              <p>লিংকটি বদলে গেছে বা বইটি আর বিক্রি হচ্ছে না।</p>
              <Link href="/product-list" className="bk-btn bk-btn--go">সব বই দেখুন</Link>
            </>
          )}
        </main>
        <Footer />
      </div>
    );
  }

  const raw: any = product;
  // The clean front cover first, then the other photos.
  const cover = coverImage(product);
  const images = [...new Set([cover, ...(product.images || [])])].filter((img): img is string => Boolean(img));
  const price = sellingPrice(product);
  const list = listPrice(product);
  const off = discountPercent(product);
  const available = isInStock(product);
  const left = copiesLeft(product);
  const grams = (Number(product.weight) || 0) * (cartLine?.quantity ?? quantity);
  const publisher = firstOf(product.publisher);
  const category = firstOf(product.category);
  const rating = ratingOf(product);
  const hook = product.tagline;
  const giftFor = giftCopies(offer, product);
  const freeDelivery = hasFreeDelivery([{ product, quantity }]);
  const previewUrl = product.pdfFile || product.previewPdfUrl;
  const hasPreview = Boolean(previewUrl);
  const youtubeId = getYoutubeId(product.videoUrl);
  const authorHref = authorSlug ? `/author-list/author-details/${encodeURIComponent((product._id === initialProduct?._id && authorPage) || authorSlug)}` : `/product-list?searchQuery=${encodeURIComponent(author?.name || '')}`;
  // What customers take with this book comes first; the books picked in the admin fill the places left.
  // The admin's list can name the book itself.
  const together = [...(product._id === initialProduct?._id ? boughtWith : []), ...(product.boughtTogetherProducts || [])]
    .filter((p, i, list) => p._id !== product._id && isInStock(p) && list.findIndex((v) => v._id === p._id) === i)
    .slice(0, COMPANIONS);
  const descriptionHtml = product.description ? decodeHTML(product.description) : '';
  const bio = (authorRecord?.description || authorRecord?.descriptionEn || '').trim();

  // The stored cart is only known in the browser, after the page is up (pageUrl is set then).
  const inCart = pageUrl ? cartLine : undefined;
  const copies = inCart?.quantity ?? quantity;
  const setCopies = (n: number) => { if (!inCart) { setQuantity(n); return; } useCartStore.getState().updateQuantity(product._id, n); if (n < inCart.quantity) trackRemove(product, inCart.quantity - n); };
  const buyLines = (from?: Element | null) => addToCart(product, quantity, from);
  const handleBuyNow = () => { addForCheckout(product, copies); router.push('/checkout'); };
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: product.name, url: pageUrl });
      else { await navigator.clipboard.writeText(pageUrl); toast.success('বইয়ের লিংক কপি হয়েছে'); }
    } catch { /* closed without sharing */ }
  };

  const published = raw.publishedDate ? new Date(raw.publishedDate) : null;
  const translators = [raw.translatorName].flat().filter((t) => typeof t === 'string' && t.trim());
  const quick = [
    Number(product.totalPages) > 0 && `${bnNum(product.totalPages!)} পৃষ্ঠা`,
    [product.language].flat().filter(Boolean).map((l) => inBangla(LANGS, l)).join(', '),
    raw.currentVersion,
  ].filter((q): q is string => typeof q === 'string' && q.length > 0);

  const blurb = plainText(product.shortDescription || product.description || '');
  // As many as the panel has height for: a video or a gift makes it taller.
  const besideCount = youtubeId || giftFor > 0 ? 5 : 4;
  // A subject with few books is topped up with the shop's best sellers.
  const beside = [...similar, ...best.filter((p) => p._id !== product._id && !similar.some((s) => s._id === p._id))].slice(0, similar.length ? besideCount : 0);
  const moreHref = categorySlug ? subjectHref(categorySlug) : '/product-list?sort=popular';

  const promises = (
    <ul className="bk-promises bk-wide">
      <li><IcCash size={24} /><span><b>হাতে পেয়ে টাকা দিন</b>আগাম কোনো টাকা লাগে না</span></li>
      <li><IcReturn size={24} /><span><b>৭ দিনের মধ্যে পরিবর্তনের সুযোগ</b><Link href="/pages/refund-policy">ত্রুটি থাকা সাপেক্ষে</Link></span></li>
    </ul>
  );

  const whatsapp = (text: string) => `https://wa.me/8801893058682?text=${encodeURIComponent(`${text}: ${product.name}\nলিংক: ${pageUrl}`)}`;

  return (
    <div className="bk">
      <Header />

      <main className="bk-calm">
        <div className="bk-wrap">
          <nav className="bk-crumbs" aria-label="Breadcrumb">
            <Link href="/">হোম</Link>
            <IcChevron size={14} />
            {category?.slug
              ? <Link href={subjectHref(category.slug)}>{category.name}</Link>
              : <Link href="/product-list">সব বই</Link>}
          </nav>

          <article className="bk-pdp">
            {/* One panel on wide screens; on smaller ones its parts are laid out by .bk-pdp itself. */}
            <div className="bk-pdp-panel">
            <div className="bk-gallery" ref={gallery}>
              <BookStage
                key={product._id}
                cover={cover}
                src={images[activeImage]}
                title={product.name}
                pages={product.totalPages}
                binding={raw.currentVersion}
                inside={firstPageUrl(product.pdfFile)}
                reading={showPreview}
                onOpening={() => setReaderComing(true)}
                onRead={hasPreview ? () => { setShowPreview(true); setReaderComing(false); } : undefined}
              />
              <WishButton product={product} />
              {images.length > 1 && (
                <div className="bk-thumbs">
                  {images.slice(0, 6).map((img, i) => (
                    <button key={img} type="button" aria-label={`ছবি ${bnNum(i + 1)}`} aria-pressed={i === activeImage} onClick={() => setActiveImage(i)}>
                      <BookCover src={img} title={product.name} sizes="64px" decorative />
                    </button>
                  ))}
                </div>
              )}
              {youtubeId ? (
                <button type="button" className="bk-review-video bk-wide" onClick={() => setShowVideo(true)} aria-label={`${product.name} নিয়ে ভিডিও চালান`}>
                  <b>বুক রিভিউ</b>
                  <span className="bk-video">
                    <img src={`https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`} alt="" loading="lazy" />
                    <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
                  </span>
                </button>
              ) : promises}
            </div>

            <header className="bk-pdp-head">
              <h1>{product.name}{typeof raw.currentVersion === 'string' && raw.currentVersion && <small> ({raw.currentVersion})</small>}</h1>
              <div className="bk-by-row">
                {author?.name && <p className="bk-by">লেখক <Link href={authorHref}>{author.name}</Link></p>}
                {translators.length > 0 && <p className="bk-by">অনুবাদক <b>{translators.join(', ')}</b></p>}
                {publisher?.name && <p className="bk-by bk-wide">প্রকাশনী <Link href={`/product-list?publisher=${encodeURIComponent(publisher.slug || '')}`}>{publisher.name}</Link></p>}
                {category?.slug && <p className="bk-by bk-wide">বিষয় <Link href={subjectHref(category.slug)}>{category.name}</Link></p>}
                {rating > 0 && <a href="#reviews" className="bk-by"><Stars value={rating} /> {bnNum(rating)} ({bnNum(product.ratingTotal || 0)}টি রেটিং)</a>}
              </div>
              {hook && <p className="bk-hook">{hook}</p>}
              {quick.length > 0 && <ul className="bk-quick">{quick.map((q) => <li key={q}>{q}</li>)}</ul>}
            </header>

            <aside className="bk-buy" aria-label="দাম ও অর্ডার">
              <p className="bk-price bk-price--big">
                <b>{taka(price)}</b>
                {off > 0 && <s>{taka(list)}</s>}
                {off > 0 && <span>{taka(list - price)} সাশ্রয় ({bnNum(off)}%)</span>}
              </p>
              <p className={`bk-stock${available ? '' : ' is-out'}`}>
                {available ? (left !== null && left <= LOW_STOCK ? `স্টকে আছে, আর ${bnNum(left)}টি` : 'স্টকে আছে') : 'স্টক শেষ'}
              </p>

              {available && buyers > 1 && <p className="bk-buyers">গত ৩ দিনে {bnNum(buyers)}{buyers >= 12 && '+'} জন বইটি অর্ডার করেছেন</p>}

              {available && giftFor > 0 && offer?.giftProduct && (
                <div className="bk-gift-card">
                  <BookCover src={offer.giftProduct.image} title={offer.giftProduct.name} sizes="64px" />
                  <p><b>ফ্রি উপহার</b>{giftFor === 1 ? 'এই বইটি অর্ডার করলে' : `এই বইয়ের ${bnNum(giftFor)} কপি নিলে`} সাথে পাবেন ৭২ পৃষ্ঠার এই নোটবুকটি।</p>
                </div>
              )}

              <div className="bk-order">
              {available && (
                <div className="bk-qty-row">
                  <span>কয়টি নেবেন?</span>
                  <div className="bk-qty">
                    <button type="button" onClick={() => setCopies(Math.max(1, copies - 1))} disabled={copies <= 1} aria-label="একটি কমান"><IcMinus size={18} /></button>
                    <output aria-live="polite">{bnNum(copies)}</output>
                    <button type="button" onClick={() => setCopies(copies + 1)} aria-label="একটি বাড়ান"><IcPlus size={18} /></button>
                  </div>
                </div>
              )}

              {/* Fixed to the bottom edge on phones, inside this box on larger screens. */}
              <div className="bk-buybar">
                {available ? (
                  <>
                    {inCart
                      ? <Link href="/cart" className="bk-btn bk-btn--line"><IcBag size={20} />কার্টে যান <IcChevron size={16} /></Link>
                      : <button type="button" className="bk-btn bk-btn--line" onClick={() => buyLines(gallery.current)}><IcBag size={20} />কার্টে নিন</button>}
                    <button type="button" className="bk-btn bk-btn--go" onClick={handleBuyNow}>অর্ডার করুন<span>{taka(price * copies)}</span></button>
                  </>
                ) : (
                  <a className="bk-btn bk-btn--dark" href={whatsapp('এই বইটি কবে আসবে জানতে চাই')} target="_blank" rel="noopener noreferrer"><IcWhatsApp />কবে আসবে জেনে নিন</a>
                )}
              </div>
              </div>
              <div className="bk-buy-links">
                {available && <a className="bk-wa" href={whatsapp('আমি এই বইটি অর্ডার করতে চাই')} target="_blank" rel="noopener noreferrer"><IcWhatsApp />WhatsApp-এ অর্ডার করুন</a>}
                <WishButton product={product} label="উইশলিস্টে রাখুন" />
                <button type="button" onClick={share}><IcShare size={18} />শেয়ার করুন</button>
                <Link href="/pages/how-to-order-website">কীভাবে অর্ডার করবেন?</Link>
              </div>

              <div className="bk-when">
                <p className="bk-wide"><IcTruck size={20} />সম্ভাব্য ডেলিভারি</p>
                <dl className="bk-deliver">
                  <div><dt><IcTruck size={20} />ঢাকার ভেতরে<small>{pageUrl ? deliverBy('inside') : DELIVERY_DAYS.inside}</small></dt><dd>{freeDelivery ? 'ফ্রি' : taka(deliveryFee(shipping, 'inside', grams))}</dd></div>
                  <div><dt><IcTruck size={20} />ঢাকার বাইরে<small>{pageUrl ? deliverBy('outside') : DELIVERY_DAYS.outside}</small></dt><dd>{freeDelivery ? 'ফ্রি' : taka(deliveryFee(shipping, 'outside', grams))}</dd></div>
                  <div><dt><IcCash size={20} />হাতে পেয়ে টাকা দিন</dt></div>
                  <div><dt><IcReturn size={20} /><Link href="/pages/refund-policy">ফেরত ও পরিবর্তনের নিয়ম</Link></dt></div>
                </dl>
              </div>

              {blurb && <div className="bk-blurb bk-wide"><p>{blurb}</p><a href="#about">আরও দেখুন</a></div>}

              {youtubeId && promises}
            </aside>

            {/* Wide screens only: more books beside this one. */}
            <aside className="bk-side" aria-label="আরও বই">
              {beside.length > 0 && (
                <>
                  <h2>{similar.length < besideCount ? 'আরও দেখুন' : category ? 'একই বিষয়ে আরও বই' : 'বেস্টসেলার বই'}</h2>
                  <ul>
                    {beside.map((b) => (
                      <li key={b._id}>
                        <Link href={productHref(b)}>
                          <BookCover src={coverImage(b)} title={b.name} sizes="64px" />
                          <span>
                            <b>{b.name}</b>
                            {firstOf(b.author)?.name && <small>{firstOf(b.author)!.name}</small>}
                            {ratingOf(b) > 0 && <Stars value={ratingOf(b)} />}
                            <em>{taka(sellingPrice(b))}{discountPercent(b) > 0 && <s>{taka(listPrice(b))}</s>}</em>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <Link className="bk-side-more" href={moreHref}>সব দেখুন <IcChevron size={16} /></Link>
                </>
              )}
            </aside>
            </div>

            <div className="bk-about" id="about">
              <section>
                <h2>বই সম্পর্কে</h2>
                {descriptionHtml ? (
                  <Folded long={plainText(product.description!).length > 420}><div ref={dropMissing} onErrorCapture={(e) => dropMissing(e.currentTarget)} className="bk-prose" dangerouslySetInnerHTML={{ __html: descriptionHtml }} /></Folded>
                ) : (
                  <p className="bk-prose">{product.shortDescription ? plainText(product.shortDescription) : 'এই বইয়ের বিবরণ এখনো যোগ করা হয়নি।'}</p>
                )}
              </section>
            </div>

            {/* Under the panel on wide screens, after the description on phones. */}
            <BookSpecs
              genre={{ name: category?.name, href: category?.slug && subjectHref(category.slug) }}
              publisher={{ name: publisher?.name, href: publisher?.slug && `/product-list?publisher=${encodeURIComponent(publisher.slug)}` }}
              author={{ name: author?.name, href: authorHref }}
              pages={Number(product.totalPages) || undefined}
              languages={[product.language].flat().filter((l): l is string => typeof l === 'string' && l.trim() !== '')}
              isbn={typeof raw.isbn === 'string' ? raw.isbn : undefined}
              edition={typeof product.edition === 'string' ? product.edition : undefined}
              publishedYear={published && !Number.isNaN(published.getTime()) ? published.getFullYear() : undefined}
              country={product.country}
            />

            {author?.name && bio && (
              <section className="bk-author">
                <h2>লেখক</h2>
                {authorRecord?.image && <img src={imgUrl(authorRecord.image)!} alt={author.name} width="72" height="72" loading="lazy" />}
                <div>
                  <b>{author.name}</b>
                  <Folded long={plainText(bio).length > 320}><div className="bk-prose" dangerouslySetInnerHTML={{ __html: decodeHTML(bio) }} /></Folded>
                </div>
              </section>
            )}
          </article>
        </div>

        {together.length > 0 && available && <BoughtTogether key={product._id} product={product} others={together} />}

        {showcase.length > 0 && (
          <section className="bk-sec">
            <div className="bk-wrap">
              <ShelfHead title="ভেতরের ছবি" />
              <Shelf label="পণ্যের ছবি" kind="subjects">
                {showcase.map((image, i) => (
                  <button key={image} type="button" className="bk-photo" onClick={() => setPhoto(i)} aria-label={`ছবি ${bnNum(i + 1)} বড় করে দেখুন`}><img src={showcaseUrl(image)} alt="" loading="lazy" /></button>
                ))}
              </Shelf>
            </div>
          </section>
        )}

        <Clips title="বইটি দেখুন ভিডিওতে" clips={clipsFor(product.slug)} />

        {youtubeId && (
          <section className="bk-sec bk-narrow">
            <div className="bk-wrap">
              <ShelfHead title="ভিডিওতে বইটি" />
              <button type="button" className="bk-video" onClick={() => setShowVideo(true)} aria-label={`${product.name} নিয়ে ভিডিও চালান`}>
                <img src={`https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`} alt="" loading="lazy" />
                <svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
              </button>
            </div>
          </section>
        )}

        {authorBooks.length > 0 && author?.name && (
          <section className="bk-sec">
            <div className="bk-wrap">
              <ShelfHead title={`${author.name}-এর আরও বই`} href={authorHref} />
              <Shelf label={`${author.name}-এর আরও বই`}>{authorBooks.map((b) => <BookCard key={b._id} product={b} />)}</Shelf>
            </div>
          </section>
        )}

        {similar.length > 0 && (
          <section className={`bk-sec bk-similar${similar.length > besideCount ? '' : ' is-beside'}${besideCount > 4 ? ' is-five' : ''}`}>
            <div className="bk-wrap">
              <ShelfHead title={category ? 'একই বিষয়ের বই' : 'বেস্টসেলার'} href={moreHref} />
              <Shelf label="একই বিষয়ের বই">{similar.map((b) => <BookCard key={b._id} product={b} />)}</Shelf>
            </div>
          </section>
        )}

        <Reviews product={product} />

        {publisherBooks.length > 0 && publisher?.name && (
          <section className="bk-sec">
            <div className="bk-wrap">
              <ShelfHead title="এই প্রকাশনীর অন্যান্য বই" note={publisher.name} href={`/product-list?publisher=${encodeURIComponent(publisher.slug || '')}`} />
              <Shelf label="এই প্রকাশনীর অন্যান্য বই">{publisherBooks.map((b) => <BookCard key={b._id} product={b} />)}</Shelf>
            </div>
          </section>
        )}

        <SubjectShelves key={`subjects-${product._id}`} first={allOf(product.category).flatMap((c) => c.slug ?? [])} skip={product._id} />
        <div className="bk-wrap"><RecentBooks key={`recent-${product._id}`} skip={[product._id]} title="সর্বশেষ দেখা বই" /></div>

        <MoreBooks key={`more-${product._id}`} shown={new Set([product, ...together, ...beside, ...authorBooks, ...similar, ...publisherBooks].map((p) => p._id))} />
      </main>

      {(showPreview || readerComing) && hasPreview && (
        <div className={`pdp-reader${showPreview ? '' : ' is-coming'}`} inert={!showPreview} role="dialog" aria-modal="true" aria-label={`${product.name}: একটু পড়ে দেখুন`} onClick={() => setShowPreview(false)}>
          <div className="pdp-reader-panel" onClick={(e) => e.stopPropagation()}>
            <div className="pdp-reader-bar">
              <div className="pdp-reader-title"><span>একটু পড়ে দেখুন</span><b>{product.name}</b></div>
              {available && <button type="button" className="bk-btn bk-btn--go" onClick={() => { setShowPreview(false); buyLines(); }}>কার্টে নিন</button>}
              <button type="button" className="pdp-reader-close" onClick={() => setShowPreview(false)} aria-label="বন্ধ করুন"><IcClose /></button>
            </div>
            <div className="pdp-reader-body">
              {previewUrl && <PdfViewer file={previewUrl} />}
            </div>
          </div>
        </div>
      )}

      {showVideo && youtubeId && (
        <div className="bk-lightbox" role="dialog" aria-modal="true" aria-label={`${product.name} নিয়ে ভিডিও`} onClick={() => setShowVideo(false)}>
          <button type="button" className="bk-icon" onClick={() => setShowVideo(false)} aria-label="বন্ধ করুন"><IcClose size={26} /></button>
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0&modestbranding=1`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            title={`${product.name} নিয়ে ভিডিও`}
          />
        </div>
      )}

      {photo !== null && showcase[photo] && (
        <div
          className="bk-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="পণ্যের ছবি"
          onClick={() => setPhoto(null)}
          onTouchStart={(e) => { touchX.current = e.touches[0]?.clientX ?? null; }}
          onTouchEnd={(e) => {
            const delta = (e.changedTouches[0]?.clientX ?? 0) - (touchX.current ?? 0);
            if (touchX.current !== null && Math.abs(delta) > 40) movePhoto(delta > 0 ? -1 : 1);
            touchX.current = null;
          }}
        >
          <button type="button" className="bk-icon" onClick={() => setPhoto(null)} aria-label="বন্ধ করুন"><IcClose size={26} /></button>
          <img src={showcaseUrl(showcase[photo])} alt={`${product.name}, ছবি ${bnNum(photo + 1)}`} onClick={(e) => { e.stopPropagation(); movePhoto(1); }} />
          <p>{bnNum(photo + 1)} / {bnNum(showcase.length)}</p>
        </div>
      )}

      <Footer />
    </div>
  );
}
