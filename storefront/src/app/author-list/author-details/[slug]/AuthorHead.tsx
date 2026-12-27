'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import BookCover from '@/components/shop/BookCover';
import { IcCheck, IcPlus } from '@/components/shop/icons';
import { followAuthor, followedAuthors } from '@/lib/account';
import { bnNum } from '@/lib/product';
import { stripHtml } from '@/lib/text';
import { useAuthStore } from '@/store/useAuthStore';

const LONG = 260;

export default function AuthorHead({ id, name, image, bio, count }: { id?: string; name: string; image?: string | null; bio: string; count: number }) {
  const router = useRouter();
  const token = useAuthStore((s) => s.token);
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const text = stripHtml(bio, 5000);

  useEffect(() => {
    if (!token || !id) return;
    followedAuthors().then((list) => setFollowing(list.some((a) => a._id === id))).catch(() => {});
  }, [token, id]);

  const toggle = async () => {
    if (!token) { router.push(`/login?next=${encodeURIComponent(location.pathname)}`); return; }
    setBusy(true);
    try {
      await followAuthor(id!, !following);
      setFollowing(!following);
      toast.success(following ? 'আর অনুসরণ করছেন না' : 'লেখককে অনুসরণ করছেন');
    } catch {
      toast.error('হলো না। আবার চেষ্টা করুন।');
    } finally { setBusy(false); }
  };

  return (
    <section className="bk-writer">
      <span className="bk-writer-face">{image ? <BookCover src={image} title={name} sizes="140px" eager decorative /> : <b aria-hidden="true">{[...name.replace(/^(ড\.|ডা\.|শাইখ|মুফতি|মাওলানা|ইমাম)\s*/, '')][0]}</b>}</span>
      <div>
        <h1>{name}</h1>
        <p className="bk-muted">{bnNum(count)}টি বই</p>
        {id && (
          <button type="button" className={`bk-btn ${following ? 'bk-btn--quiet' : 'bk-btn--line'}`} onClick={toggle} disabled={busy} aria-pressed={following}>
            {following ? <IcCheck size={18} /> : <IcPlus size={18} />}{following ? 'অনুসরণ করছেন' : 'অনুসরণ করুন'}
          </button>
        )}
      </div>
      {text && (
        <div className="bk-writer-bio">
          <p>{open || text.length <= LONG ? text : `${text.slice(0, LONG).replace(/\s+\S*$/, '')}…`}</p>
          {text.length > LONG && <button type="button" className="bk-text-btn" onClick={() => setOpen((v) => !v)}>{open ? 'কম দেখুন' : 'আরও পড়ুন'}</button>}
        </div>
      )}
    </section>
  );
}
