// What a package page says about the package and its books, taken from the shop's own descriptions.
import { stripHtml } from './text';

const BREAKS = /<\/(?:p|div|li|h[1-6])>|<br\s*\/?>|\n+/i;
const LIST_LINE = /^(?:[0-9০-৯]+[.)।]|[-•*])\s*/;
/** Facts the page already shows on their own: "লেখক: …", "বাঁধাই: …". */
const LABEL = /^(?:লেখক|মূল লেখক|অনুবাদ|অনুবাদক|সম্পাদক|সম্পাদনা|প্রকাশনী|প্রকাশক|বাঁধাই|পৃষ্ঠা|পৃষ্ঠাসংখ্যা|মূল্য|ভাষা|সংস্করণ)\s*[:ঃ]/;
/** Lines about ordering on some other page. */
const ORDERING = /অর্ডার করার জন্য|বই হাতে পাওয়ার আগে|একদম ফ্রি/;

const plain = (html?: string | null) => (html || '').split(BREAKS).map((t) => stripHtml(t, 5000)).filter(Boolean);

/** The first sentences, at most `max` letters or so. */
function opening(text: string, max: number): string {
  if (text.length <= max) return text;
  const ends = [...text.matchAll(/[।?!](?=\s|$)/g)].map((m) => m.index + 1);
  const end = ends.filter((n) => n <= max).pop();
  return end && end > max * 0.35 ? text.slice(0, end) : `${text.slice(0, text.lastIndexOf(' ', max))}…`;
}

export interface Words { lead: string; more: string[] }

/** A book in a few sentences, and the rest of its description for whoever wants more. */
export function bookWords(name: string, html?: string | null): Words {
  const lines = plain(html).filter((t) => t.length > 40 && !LABEL.test(t) && !ORDERING.test(t) && t !== name);
  if (lines.length === 0) return { lead: '', more: [] };
  const lead = opening(lines[0], 210);
  const cut = lead.endsWith('…') ? '' : lines[0].slice(lead.length).trim();
  return { lead, more: lead.endsWith('…') ? lines : [cut, ...lines.slice(1)].filter(Boolean) };
}

/** The package's own text: its first paragraph, the others, and what its list says about each book. */
export function packWords(name: string, html?: string | null): Words & { of: (book: string) => string } {
  const lines = plain(html).filter((t) => t !== name);
  const listed = lines.filter((t) => LIST_LINE.test(t)).map((t) => t.replace(LIST_LINE, '').split(/\s+[—–-]\s+/));
  const [lead = '', ...more] = lines.filter((t) => !LIST_LINE.test(t) && !/[:ঃ]$/.test(t) && !ORDERING.test(t) && !/সম্পূর্ণ ফ্রি/.test(t));
  return { lead, more, of: (book) => listed.find(([title, say]) => say && (book.startsWith(title) || title.startsWith(book)))?.[1] || '' };
}
