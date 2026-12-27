'use client';

import Image from 'next/image';
import { useState } from 'react';
import { imgUrl } from '@/lib/api';

/** The shop's logo at the size it is shown: 5 KB on a phone, where the uploaded file is 73. */
export default function Logo({ src, name, lazy = false }: { src?: string | null; name: string; lazy?: boolean }) {
  const [plain, setPlain] = useState(false);
  const url = imgUrl(src);
  if (!url) return <span>{name}</span>;
  return <Image src={url} alt={name} width={64} height={82} quality={88} unoptimized={plain} loading={lazy ? 'lazy' : 'eager'} onError={() => setPlain(true)} />;
}
