'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { imgUrl } from '@/lib/api';

/**
 * A cover at its own proportions, resized and compressed by Next (about 15 KB on
 * a phone instead of 75–300 KB). If the resizer fails, the original file is used;
 * with no image, a plain printed cover carries the title.
 */
export default function BookCover({ src, title, sizes, eager = false, className = '', decorative = false, onRatio }: {
  src?: string | null;
  title: string;
  /** Rendered width, e.g. "(max-width: 640px) 40vw, 200px". */
  sizes: string;
  eager?: boolean;
  className?: string;
  decorative?: boolean;
  /** Told the picture's width divided by its height once it is known. */
  onRatio?: (ratio: number) => void;
}) {
  const url = imgUrl(src);
  const [plain, setPlain] = useState(false);
  const [gone, setGone] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  const tell = () => { const el = ref.current; if (el?.naturalWidth) onRatio?.(el.naturalWidth / el.naturalHeight); };

  // An image can fail before React attaches onError to server-rendered markup.
  useEffect(() => {
    const el = ref.current;
    if (el && el.complete && el.naturalWidth === 0 && el.currentSrc) setPlain(true);
    tell();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!url || gone) return <span className={`bk-cover bk-cover--blank ${className}`}>{title}</span>;
  return (
    <Image
      ref={ref}
      className={`bk-cover ${className}`}
      src={url}
      alt={decorative ? '' : `${title} বইয়ের প্রচ্ছদ`}
      width={320}
      height={480}
      sizes={sizes}
      unoptimized={plain}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : 'auto'}
      onLoad={onRatio ? tell : undefined}
      onError={() => (plain ? setGone(true) : setPlain(true))}
    />
  );
}
