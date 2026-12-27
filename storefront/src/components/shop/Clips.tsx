'use client';

import { useEffect, useRef } from 'react';
import Shelf, { ShelfHead } from './Shelf';

export interface Clip { src: string; poster?: string; title: string }

/** Silent clips that play while they are on screen; the reader can turn sound on. */
function ClipPlayer({ clip }: { clip: Clip }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = video.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const seen = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) el.play().catch(() => {});
      else el.pause();
    }, { threshold: 0.6 });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return (
    <figure className="bk-clip">
      <video ref={video} src={clip.src} poster={clip.poster} muted loop playsInline controls preload="none" width={360} height={640} aria-label={clip.title} />
      <figcaption>{clip.title}</figcaption>
    </figure>
  );
}

export default function Clips({ title, clips }: { title: string; clips: Clip[] }) {
  if (clips.length === 0) return null;
  return (
    <section className="bk-sec">
      <div className="bk-wrap">
        <ShelfHead title={title} />
        <Shelf label={title} kind="subjects">{clips.map((c) => <ClipPlayer key={c.src} clip={c} />)}</Shelf>
      </div>
    </section>
  );
}
