'use client';

import { useEffect } from 'react';
import api from '@/lib/api';

/** Counts one reading of the post per visit. */
export default function CountView({ id }: { id: string }) {
  useEffect(() => {
    const key = `ab_read_${id}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { return; }
    api.post('/blog/blog-view-count', { id }).catch(() => {});
  }, [id]);
  return null;
}
