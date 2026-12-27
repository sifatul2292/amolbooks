'use client';

import { useEffect, useState } from 'react';
import BookCover from '@/components/shop/BookCover';
import api from '@/lib/api';
import { publisherImage } from '@/lib/subjects';
import { stripHtml } from '@/lib/text';

interface Publisher { name: string; nameEn?: string; slug: string; image?: string; description?: string }
const LONG = 260;

/** A publisher's logo and introduction over its books. Nothing until there is something to show. */
export default function PublisherHead({ slug }: { slug: string }) {
  const [publisher, setPublisher] = useState<Publisher | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let current = true;
    setPublisher(null);
    setOpen(false);
    api.post('/publisher/get-all', { filter: { slug }, pagination: { pageSize: 1, currentPage: 0 }, select: { name: 1, nameEn: 1, slug: 1, image: 1, description: 1 } })
      .then((res) => { if (current) setPublisher((res.data?.data || []).find((p: Publisher) => p.slug === slug) ?? null); })
      .catch(() => {});
    return () => { current = false; };
  }, [slug]);

  const text = stripHtml(publisher?.description || '', 5000);
  if (!publisher || (!publisher.image && !text)) return null;
  return (
    <section className="bk-pub" aria-label="প্রকাশনী পরিচিতি">
      {publisher.image && <span><BookCover src={publisherImage(publisher.image)} title={publisher.name} sizes="104px" decorative /></span>}
      <div>
        <b>{publisher.name}</b>
        {publisher.nameEn && publisher.nameEn !== publisher.name && <p className="bk-muted">{publisher.nameEn}</p>}
        {text && <p>{open || text.length <= LONG ? text : `${text.slice(0, LONG).replace(/\s+\S*$/, '')}…`}</p>}
        {text.length > LONG && <button type="button" className="bk-text-btn" onClick={() => setOpen((v) => !v)}>{open ? 'কম দেখুন' : 'আরও পড়ুন'}</button>}
      </div>
    </section>
  );
}
