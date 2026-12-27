'use client';

import { useEffect, useRef, useState } from 'react';
import { assetUrl } from '@/lib/landings';

interface Clip { src: string; poster: string; title: string }

/** A silent few seconds of the book. Plays while it is on screen unless the reader paused it. */
function ReelClip({ clip }: { clip: Clip }) {
  const video = useRef<HTMLVideoElement>(null);
  const paused = useRef(false);
  const [state, setState] = useState<'idle' | 'playing' | 'failed'>('idle');

  useEffect(() => {
    const el = video.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saving) return;
    const seen = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { if (!paused.current) el.play().catch(() => {}); } else el.pause();
    }, { threshold: 0.4 });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  const toggle = () => {
    const el = video.current;
    if (!el) return;
    paused.current = !el.paused;
    if (el.paused) { if (el.error) el.load(); el.play().catch(() => setState('failed')); } else el.pause();
  };

  return (
    <figure className="bk-lp-clip">
      <button type="button" onClick={toggle} aria-label={`${clip.title}: ${state === 'playing' ? 'ভিডিও থামান' : 'ভিডিও চালান'}`}>
        <video ref={video} src={assetUrl(clip.src)} poster={assetUrl(clip.poster)} width={360} height={640} muted loop playsInline preload="none"
          onPlaying={() => setState('playing')} onPause={() => setState('idle')} onError={() => setState('failed')} />
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">{state === 'playing' ? <path d="M6 4h4v16H6zM14 4h4v16h-4z" /> : <path d="M7 4v16l13-8z" />}</svg>
      </button>
      <figcaption>{state === 'failed' ? 'ভিডিওটি চলেনি। আবার চাপুন।' : clip.title}</figcaption>
    </figure>
  );
}

export default function Reel({ clips, note }: { clips: Clip[]; note?: string }) {
  return (
    <section className="bk-sec">
      <div className="bk-wrap bk-lp-reel">
        <div className="bk-lp-say"><h2>বইয়ের ভেতরে এক ঝলক</h2><p>{note || 'প্রচ্ছদ আর ভেতরের পাতা, কয়েক সেকেন্ডের শব্দহীন ভিডিওতে।'}</p></div>
        <div className="bk-lp-clips">{clips.map((c) => <ReelClip key={c.src} clip={c} />)}</div>
      </div>
    </section>
  );
}
