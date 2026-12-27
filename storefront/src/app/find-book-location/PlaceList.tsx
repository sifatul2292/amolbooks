'use client';

import { useState } from 'react';
import { IcPin, IcSearch } from '@/components/shop/icons';

type Place = { name?: string } | null;
export interface SalesPoint { _id: string; name?: string; title?: string; address?: string; phone?: string; division?: Place; area?: Place; zone?: Place }

export default function PlaceList({ places }: { places: SalesPoint[] }) {
  const [text, setText] = useState('');
  const where = (p: SalesPoint) => [p.address, p.zone?.name, p.area?.name, p.division?.name].filter(Boolean).join(', ');
  const wanted = text.trim().toLowerCase();
  const shown = places.filter((p) => `${p.name} ${where(p)}`.toLowerCase().includes(wanted));
  return (
    <>
      <label className="bk-find"><IcSearch size={20} /><input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="জেলা বা এলাকার নাম লিখুন" aria-label="জেলা বা এলাকার নাম লিখুন" /></label>
      <ul className="bk-addresses">{shown.map((p) => <li key={p._id}><IcPin size={20} /><div><b>{p.name || p.title}</b><p>{where(p)}</p>{p.phone && <a href={`tel:${p.phone}`} className="bk-link">{p.phone}</a>}</div></li>)}</ul>
      {shown.length === 0 && <p className="bk-muted">এই নামে কোনো ঠিকানা নেই।</p>}
    </>
  );
}
