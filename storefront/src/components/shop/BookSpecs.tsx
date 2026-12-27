import Link from '@/components/common/Link';
import type { ReactNode } from 'react';
import { IcBarcode, IcBook, IcNote, IcPen, IcTag } from './icons';

interface Named { name?: string; href?: string }
interface Props {
  genre?: Named;
  publisher?: Named;
  author?: Named;
  pages?: number;
  languages: string[];
  isbn?: string;
  edition?: string;
  publishedYear?: number;
  country?: string;
}
interface Cell { label: string; icon?: ReactNode; big?: string; text?: string; href?: string }

// The shop's records hold these names in English or Bengali.
const LANGUAGES: Record<string, [string, string]> = {
  bangla: ['BN', 'Bangla'], bengali: ['BN', 'Bangla'], 'বাংলা': ['BN', 'Bangla'],
  english: ['EN', 'English'], 'ইংরেজি': ['EN', 'English'], arabic: ['AR', 'Arabic'], 'আরবি': ['AR', 'Arabic'], urdu: ['UR', 'Urdu'],
};
const COUNTRIES: Record<string, [string, string]> = {
  bangladesh: ['BD', 'Bangladesh'], 'বাংলাদেশ': ['BD', 'Bangladesh'], india: ['IN', 'India'], pakistan: ['PK', 'Pakistan'],
  'united states': ['US', 'United States'], usa: ['US', 'United States'], 'united kingdom': ['UK', 'United Kingdom'], uk: ['UK', 'United Kingdom'],
};
const known = (names: Record<string, [string, string]>, value: string) => names[value.trim().toLowerCase()];
const latinDigits = (text: string) => text.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));

/** The strip of facts under the book. A cell without a value is left out. */
export default function BookSpecs({ genre, publisher, author, pages, languages, isbn, edition, publishedYear, country }: Props) {
  const spoken = languages.map((l) => known(LANGUAGES, l) || ['', l.trim()]);
  const place = country?.trim() ? known(COUNTRIES, country) || ['', country.trim()] : undefined;
  const year = latinDigits(edition || '').match(/(?:19|20)\d\d/)?.[0] || (publishedYear ? String(publishedYear) : '');
  const cells: Cell[] = [
    { label: 'Genre', icon: <IcTag size={24} />, text: genre?.name, href: genre?.href },
    { label: 'Number of pages', big: pages ? String(pages) : '', text: pages ? 'Pages' : '' },
    { label: 'Language', big: spoken.map(([code]) => code).filter(Boolean).join(', '), text: spoken.map(([, name]) => name).join(', ') },
    { label: 'Publication', icon: <IcBook size={24} />, text: publisher?.name, href: publisher?.href },
    { label: 'Author', icon: <IcPen size={24} />, text: author?.name, href: author?.href },
    { label: 'ISBN', icon: <IcBarcode size={24} />, text: isbn?.trim() },
    { label: 'Edition', big: year, icon: year ? undefined : <IcNote size={24} />, text: edition?.trim() || (year ? 'Published' : '') },
    { label: 'Country', big: place?.[0], text: place?.[1] },
  ].filter((c) => c.text);
  if (cells.length === 0) return null;
  return (
    <section className="bk-info" aria-label="বইয়ের তথ্য">
      <dl className="bk-specs">
        {cells.map((c) => (
          <div key={c.label}>
            <dt>{c.label}</dt>
            <dd className={c.big ? 'has-big' : undefined}>
              {c.big ? <b>{c.big}</b> : c.icon}
              {c.href ? <Link href={c.href}>{c.text}</Link> : <span>{c.text}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
