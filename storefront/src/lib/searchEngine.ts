// The shop's search: which books, authors, publishers and subjects a few typed words mean.
// Pure functions, no network (lib/searchIndex.ts feeds it).
//
// Every typed word is compared with every word of a book's title, English title, author,
// publisher, translator and subject. What counts, best first:
//   the same word · the start of a word (still typing) · the same sound ("mindmap" = মাইন্ডম্যাপ)
//   · a small spelling mistake · a word on the same topic ("namaz" = সালাত).
// Bengali, English and Banglish meet because every Bengali word is also kept in Latin letters
// (lib/nameMatch.js). Endings are taken off, so দোয়ার finds দুআ. Rare words weigh more than
// common ones, then best sellers and books in stock move up.
import { searchKey, searchRoman, searchTypos } from './nameMatch';

type Field = 'name' | 'nameEn' | 'author' | 'publisher' | 'translator' | 'category' | 'keywords';
export type NameKind = 'author' | 'publisher' | 'category';

export interface SearchDoc {
  id: string;
  fields: Partial<Record<Field, string[]>>;
  sold: number;
  /** The owner's own order in the admin. */
  priority: number;
  inStock: boolean;
  /** A set of several books. */
  several: boolean;
  /** Slugs of the names it belongs to, written `kind:slug`. */
  names: string[];
}
export interface SearchName { kind: NameKind; slug: string; name: string; other: string[]; image?: string; count: number }
export interface SearchResult {
  ids: string[];
  names: SearchName[];
  /** The words typed are somebody's or something's name, so that comes before the books. */
  namesFirst: boolean;
  /** 'similar' or 'popular' when nothing matched the search itself. */
  related: '' | 'similar' | 'popular';
}

const WEIGHT: Record<Field, number> = { name: 1, nameEn: 0.95, author: 0.7, category: 0.5, publisher: 0.5, keywords: 0.5, translator: 0.45 };

/** Words that say little about which book is meant. They help when they match and are never required. */
const FILLER = `বই বইটি বইয়ের বইগুলো এর ও এবং কি কী হবে আছে নিয়ে জন্য একটি হযরত সাঃ সা রাঃ রহঃ সাথে কথা হে সব আর আমরা আপনি না সেরা ভালো চাই কিনতে দাম
  সাল্লাল্লাহু আলাইহি ওয়াসাল্লাম পাবলিকেশন পাবলিকেশন্স প্রকাশনী প্রকাশন দি দ্য দ্যা অব ড ডা শাইখ ইমাম মুফতি মাওলানা আল্লামা উস্তায উস্তাদ রহ সিরিজ
  the of and for book books boi boiyer er in to a an o on about best price buy publication publications publisher prokashon prokashoni dr sheikh shaykh imam mufti series`;

/** Typed words, then the words our books use for the same thing. */
const TOPICS: [string, string][] = [
  ['parenting parent kids kid child children baby প্যারেন্টিং প্যারেনটিং বাচ্চা বাচ্চাদের শিশু সন্তান কিশোর ছোটদের chotoder shishu sontan', 'সন্তান শিশু ছোটদের প্যারেন্টিং কিশোর'],
  ['জীবনী jiboni biography sirat seerah seerat সিরাত সীরাত prophet rasul nobi নবী নবীজি নবিজি রাসূল', 'সীরাত নবিজি নবীজি রাসূল মুহাম্মাদ'],
  ['bibaho biye biya marriage wedding husband wife বিয়ে বিবাহ দাম্পত্য সংসার স্বামী স্ত্রী', 'বিয়ে বিবাহ দাম্পত্য সংসার'],
  ['arabic arbi আরবি learn shikkha shikha shekha শিখি শিখব শিখুন শেখা শিক্ষা', 'শিক্ষা শেখা'],
  ['arabic arbi আরবি', 'আরবি শব্দে'],
  ['business ব্যবসা বিজনেস উদ্যোক্তা entrepreneur startup', 'ব্যবসা বিজনেস উদ্যোক্তা অর্থনীতি'],
  ['rich money millionaire wealth finance economy টাকা ধনী সম্পদ রিচ রিজিক রিযিক rizq rizik rijik income', 'সম্পদ রিজিক বিজনেস বিলিয়ন অর্থনীতি'],
  ['namaz namaj salat salah prayer pray নামাজ নামায সালাত', 'সালাত নামাজ খুশু'],
  ['dua doa supplication দোয়া দুআ zikr jikir dhikr যিকির যিকর', 'দুআ যিকর'],
  ['habit productivity productive প্রোডাক্টিভ dopamine ডোপামিন time সময় somoy অলসতা lazy motivation অভ্যাস', 'প্রোডাক্টিভ টাইম সময়ের অলসতা প্রোডাক্টিভিটি'],
  ['women woman nari নারী মহিলা মেয়েদের girl hijab porda হিজাব পর্দা', 'নারী হিজাব মুসলিমাহ পর্দা'],
  ['history itihas ইতিহাস', 'ইতিহাস'],
  ['tafsir tafseer তাফসির তাফসীর fatiha ফাতিহা surah sura সূরা', 'তাফসীর সূরা কুরআন'],
  ['quran koran কুরআন কোরআন', 'কুরআন'],
  ['hadis hadith হাদিস হাদীস bukhari বুখারী', 'হাদিস রিয়াদুস'],
  ['ramadan ramjan ramzan roja fasting রমজান রমাদান রোজা সিয়াম', 'রমাদান রামাদান রমজান'],
  ['aqida akida iman faith ঈমান আকিদা আকীদা', 'ঈমান আকিদা'],
  ['nafs নফস soul heart আত্মা অন্তর হৃদয় কলব tazkiyah আত্মশুদ্ধি sin পাপ গুনাহ তাওবা', 'আত্মশুদ্ধি আত্মার হৃদয় গুনাহ তাওবা'],
  ['sad depression anxiety হতাশা দুশ্চিন্তা কষ্ট বিপদ মন', 'হতাশ বিপদ দুশ্চিন্তা সবর'],
  ['death মৃত্যু কবর jannah jannat paradise জান্নাত আখিরাত', 'মৃত্যু জান্নাত আখিরাত কবর'],
  ['story stories golpo গল্প novel উপন্যাস', 'গল্প স্টোরি উপন্যাস'],
  ['sahabi sahaba companion সাহাবি সাহাবী', 'সাহাবি সাহাবী'],
  ['package combo bundle offer অফার প্যাকেজ কম্বো বান্ডেল', 'প্যাকেজ কালেকশন একত্রে'],
  ['notebook khata খাতা নোটবুক planner প্ল্যানার', 'নোটবুক প্ল্যানার notebook'],
];

const size = (word: string) => Array.from(word).length;
const isLatin = (word: string) => /^[a-z]+$/.test(word);
const split = (text: string) => text.split(' ').filter(Boolean);

/** A Bengali word without its ending (কুরআনের, শিশুদের, দোয়াগুলো, ইসলামিক). Folded text only. */
function stem(word: string): string {
  if (isLatin(word)) return word === 'islomic' ? 'islomi' : word;
  for (const end of ['গুলোর', 'গুলো', 'গুলি', 'দেরকে', 'দের', 'ের', 'টি', 'টা', 'কে', 'তে', 'র', 'ে']) {
    if (word.endsWith(end) && size(word) - size(end) >= 3) return word.slice(0, -end.length);
  }
  return word === 'ইসলামিক' ? 'ইসলামি' : word;
}

/** A Latin word by its sound: no vowels after the first letter, c = k. */
const sound = (word: string) => (isLatin(word) ? word[0].replace('c', 'k') + word.slice(1).replace(/[aeiou]/g, '').replace(/c/g, 'k').replace(/(.)\1+/g, '$1') : '');

/** The folded word with joined letters still joined, so পড়ো is not taken for the start of প্রোডাক্টিভ. */
const joined = (text: string) => split(searchKey(text.normalize('NFC').replace(/ক্ষ/g, 'খ').replace(/জ্ঞ/g, 'গ').replace(/্/g, 'ৰ')));

interface Token { text: string; sound: string; length: number; joined: string }
interface Spelling { text: string; sound: string; length: number; joined: string; worth: number }

/** Every way a text can be found: folded words, those without endings, and in Latin letters. */
function wordsOf(text: string): Token[] {
  const out = new Map<string, Token>();
  const put = (word: string, whole = '') => { if (word && !out.has(word)) out.set(word, { text: word, sound: sound(word), length: size(word), joined: whole || word }); };
  const plain = split(searchKey(text));
  const whole = joined(text);
  const aligned = whole.length === plain.length;
  plain.forEach((word, i) => { put(word, aligned ? whole[i] : ''); put(stem(word), aligned ? whole[i] : ''); });
  split(searchKey(searchRoman(text))).forEach((word) => put(word));
  split(searchKey(searchRoman(plain.map(stem).join(' ')))).forEach((word) => put(word));
  // "books" is written বুকস, "deen" is written দ্বীন.
  if (/[a-z]*oo/i.test(text)) split(searchKey(text.replace(/oo/gi, 'u'))).forEach((word) => put(word));
  return [...out.values()];
}

/** The same for one typed word, with what each spelling is worth. */
function spellingsOf(typed: string): Spelling[] {
  const out = new Map<string, Spelling>();
  const bengali = !isLatin(searchKey(typed));
  for (const [i, t] of wordsOf(typed).entries()) out.set(t.text, { ...t, worth: i === 0 ? 1 : bengali && isLatin(t.text) ? 0.85 : 0.95 });
  return [...out.values()];
}

type Match = { score: number; literal: boolean } | null;
function compare(word: Spelling, token: Token, loose: boolean): Match {
  const { text, length } = word;
  if (text === token.text) return { score: 1, literal: true };
  if (/\d/.test(text) || /\d/.test(token.text)) return length >= 2 && token.text.startsWith(text) ? { score: 0.7, literal: true } : null;
  if (isLatin(text) !== isLatin(token.text)) return null;
  if (length >= 2 && token.text.startsWith(text)) {
    const score = 0.66 + 0.28 * (length / token.length);
    const torn = length <= 4 && !isLatin(text) && !token.joined.startsWith(word.joined);
    // Three Latin letters start very many words.
    if (torn) return { score: 0.2, literal: false };
    const vague = isLatin(text) && token.length - length > 2 ? (length <= 2 ? 0.4 : length === 3 ? 0.7 : 1) : 1;
    return { score: score * vague, literal: true };
  }
  if (length < 4 || token.length < 3) return null;
  if (word.sound && word.sound === token.sound && (word.sound.length >= 4 || (word.sound.length === 3 && Math.abs(length - token.length) <= 1))) return { score: 0.68, literal: false };
  const max = length <= 7 ? 1 : 2;
  const allowed = loose ? Math.min(max + 1, Math.floor(length / 2.6)) : max;
  let wrong = searchTypos(text, token.text, allowed);
  let cut = 0;
  if (wrong > allowed && token.length > length && length >= 5) {
    wrong = searchTypos(text, Array.from(token.text).slice(0, length).join(''), allowed);
    cut = 0.08;
  }
  if (wrong <= allowed) return { score: 0.72 - 0.12 * wrong - cut - (text[0] === token.text[0] ? 0 : 0.14), literal: false };
  if (length >= 5 && token.text.includes(text)) return { score: 0.45, literal: true };
  return null;
}

interface Entry { token: Token; /** Book number → the weight of its best field with this word. */ books: Map<number, number>; /** Only the books whose title or subject has it. */ about: Map<number, number> }
export interface SearchIndex {
  docs: SearchDoc[];
  names: SearchName[];
  entries: Entry[];
  titles: { full: string[]; compact: string }[];
  /** Per name: each spelling of it as its own list of words, fillers left out. */
  spelled: Token[][][];
  popular: string[];
}

const fillers = new Set(split(FILLER.replace(/\s+/g, ' ')).flatMap((w) => split(searchKey(w))));
const topics = TOPICS.map(([typed, ours]) => ({
  typed: new Set(split(typed).flatMap((w) => split(searchKey(w)))),
  ours: split(ours).flatMap(spellingsOf),
}));

export function buildSearch(docs: SearchDoc[], names: SearchName[]): SearchIndex {
  const entries = new Map<string, Entry>();
  const entryOf = (token: Token) => {
    let entry = entries.get(token.text);
    if (!entry) entries.set(token.text, (entry = { token, books: new Map(), about: new Map() }));
    return entry;
  };
  docs.forEach((doc, i) => {
    for (const [field, texts] of Object.entries(doc.fields) as [Field, string[]][]) {
      for (const text of texts) for (const token of wordsOf(text)) {
        const { books, about } = entryOf(token);
        books.set(i, Math.max(books.get(i) || 0, WEIGHT[field]));
        if (field === 'name' || field === 'nameEn' || field === 'category') about.set(i, Math.max(about.get(i) || 0, WEIGHT[field]));
      }
    }
  });
  const latinOrBengali = (text: string) => [searchKey(text), searchKey(searchRoman(text))].filter(Boolean);
  return {
    docs, names,
    entries: [...entries.values()],
    titles: docs.map((d) => {
      const full = [...(d.fields.name || []), ...(d.fields.nameEn || [])].flatMap(latinOrBengali);
      return { full, compact: full.map((t) => t.replace(/ /g, '')).join('|') };
    }),
    spelled: names.map((n) => [n.name, ...n.other].flatMap((text) => {
      const own = split(searchKey(text));
      const kept = own.filter((w) => !fillers.has(w));
      const latin = split(searchKey(searchRoman(text)));
      const asTokens = (list: string[]) => list.map((w) => ({ text: w, sound: sound(w), length: size(w), joined: w }));
      return [asTokens(kept.length ? kept : own), ...(latin.length ? [asTokens(latin.filter((w) => !fillers.has(w)))] : []), ...(/oo/i.test(text) ? [asTokens(split(searchKey(text.replace(/oo/gi, 'u'))))] : [])].filter((l) => l.length);
    })),
    popular: docs.map((d, i) => ({ d, i })).sort((a, b) => b.d.priority - a.d.priority || b.d.sold - a.d.sold || a.i - b.i).map(({ d }) => d.id),
  };
}

/** How well the typed words name an author, publisher or subject: 0 = not at all, 1 = its whole name. */
function nameScore(words: { all: Spelling[]; filler: boolean }[], spelled: Token[][]): { score: number; literal: boolean } {
  const needed = words.some((w) => !w.filler) ? words.filter((w) => !w.filler) : words;
  let best = { score: 0, literal: false };
  for (const tokens of spelled) {
    const used = new Set<number>();
    let sum = 0;
    let literal = true;
    const every = needed.every((word) => {
      let top = 0;
      let at = -1;
      let sure = false;
      tokens.forEach((token, i) => {
        for (const s of word.all) {
          const m = compare(s, token, false);
          if (m && m.score * s.worth > top) { top = m.score * s.worth; at = i; sure = m.literal; }
        }
      });
      used.add(at);
      sum += top;
      literal &&= sure;
      return top >= 0.55;
    });
    const score = every ? (sum / needed.length) * (0.4 + 0.6 * Math.min(1, used.size / tokens.length)) : 0;
    if (score > best.score) best = { score, literal };
  }
  return best;
}

export function runSearch(index: SearchIndex, query: string, limit = 150, whole = true): SearchResult {
  const phrase = searchKey(query);
  const typed = split(query.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}‌‍]+/gu, ' ')).filter((w) => searchKey(w)).slice(0, 10);
  if (!typed.length) return { ids: index.popular.slice(0, limit), names: [], namesFirst: false, related: '' };

  const words = typed.map((w) => ({ key: searchKey(w), all: spellingsOf(w), filler: fillers.has(searchKey(w)) }));
  const real = words.some((w) => !w.filler) ? words.filter((w) => !w.filler && (size(w.key) > 1 || words.length === 1)) : words;
  const required = real.length ? real : words;

  // Names first: a search that is exactly an author's name wants that author's books.
  const possible = index.names.map((n, i) => {
    const { score, literal } = nameScore(words, index.spelled[i]);
    // "amol books" is the publisher rather than the subject আমল, though "books" alone says little.
    const extra = score && words.some((w) => w.filler) && [n.name, ...n.other].some((t) => [t, t.replace(/oo/gi, 'u'), searchRoman(t)].some((v) => searchKey(v) === phrase || searchKey(v) === searchKey(query.replace(/oo/gi, 'u')))) ? 0.2 : 0;
    return { n, score: score + extra, literal };
  }).filter((v) => v.score > 0);
  const scoredNames = possible.filter((v) => v.literal || !possible.some((o) => o.literal))
    .sort((a, b) => b.score - a.score || Number(Boolean(b.n.image)) - Number(Boolean(a.n.image)) || b.n.count - a.n.count);
  const isWhole = (score: number) => score >= 0.86;
  const lift = new Map(scoredNames.filter((v) => isWhole(v.score) && v.score >= scoredNames[0].score - 0.1).map((v) => [`${v.n.kind}:${v.n.slug}`, v.n.kind === 'category' ? 0.25 : 0.6]));

  // 0: words as typed. 1: also likely misspellings of words that exist. 2: wilder guesses.
  const pass = (level: 0 | 1 | 2) => {
    const loose = level === 2;
    const total = index.docs.length;
    const columns = words.map((word) => {
      const direct = new Map<number, number>();
      const near = new Map<number, number>();
      const put = (map: Map<number, number>, on: Map<number, number>, score: number) => on.forEach((weight, book) => { const v = score * weight; if (v > (map.get(book) || 0)) map.set(book, v); });
      for (const entry of index.entries) {
        let best: Match = null;
        for (const s of word.all) {
          const m = compare(s, entry.token, loose);
          if (m && (!best || m.score * s.worth > best.score)) best = { score: m.score * s.worth, literal: m.literal };
        }
        if (best) put(best.literal ? direct : near, entry.books, best.score);
      }
      // Guesses at the spelling count only when nobody spells it the way it was typed.
      const about = topics.filter((t) => t.typed.has(word.key) || t.typed.has(stem(word.key)));
      const found = level === 0 && (direct.size || about.length) ? direct : new Map([...near, ...direct]);
      // A word no book has cannot outweigh the ones that were found.
      const rarity = found.size || about.length ? Math.log(1 + total / (1 + found.size)) : 2.5;
      for (const topic of about) {
        for (const entry of index.entries) {
          const score = Math.max(0, ...topic.ours.map((s) => (s.text === entry.token.text ? 1 : s.length >= 3 && entry.token.text.startsWith(s.text) ? 0.9 : 0)));
          if (score) put(found, entry.about, score * 0.55);
        }
      }
      return { found, rarity: Math.max(0.4, rarity) * (word.filler ? 0.15 : 1), needed: required.includes(word) };
    });
    const weight = columns.reduce((sum, c) => sum + c.rarity, 0);
    const need = columns.filter((c) => c.needed);
    const needWeight = need.reduce((sum, c) => sum + c.rarity, 0);
    const compact = phrase.replace(/ /g, '');
    const out: { id: string; score: number; full: boolean; order: number }[] = [];
    index.docs.forEach((doc, i) => {
      const matched = need.filter((c) => c.found.has(i));
      const together = compact.length >= 5 && index.titles[i].compact.includes(compact);
      if (!matched.length && !together) return;
      const covered = matched.reduce((sum, c) => sum + c.rarity, 0) / needWeight;
      const full = together || matched.length === need.length || (need.length >= 3 && matched.length >= need.length - 1 && covered >= 0.6);
      if (!full && covered < 0.34) return;
      let score = columns.reduce((sum, c) => sum + c.rarity * (c.found.get(i) || 0), 0) / weight;
      if (together) score = Math.max(score, 0.9);
      if (index.titles[i].full.some((t) => t === phrase)) score += 0.3;
      else if (index.titles[i].full.some((t) => t.startsWith(phrase))) score += 0.12;
      else if (index.titles[i].full.some((t) => ` ${t}`.includes(` ${phrase}`))) score += 0.06;
      score += Math.max(0, ...doc.names.map((n) => lift.get(n) || 0));
      score += 0.07 * Math.log10(1 + doc.sold) + (doc.priority >= 999 ? 0.05 : 0) - (doc.inStock ? 0 : 0.15) - (doc.several ? 0.12 : 0);
      out.push({ id: doc.id, score, full, order: i });
    });
    return out.sort((a, b) => b.score - a.score || a.order - b.order);
  };

  let hits = pass(0).filter((h) => h.full);
  if (!hits.length) hits = pass(1).filter((h) => h.full);
  // "mind map" typed as two words.
  if (!hits.length && whole && typed.length > 1 && typed.length < 4 && size(phrase) >= 8) {
    const one = runSearch(index, typed.join(''), limit, false);
    if (!one.related) return one;
  }
  let related: SearchResult['related'] = '';
  if (!hits.length) {
    hits = pass(2).filter((h) => h.full || h.score >= 0.2);
    related = 'similar';
  }
  // Far weaker than the best answer = a chance likeness.
  const floor = (hits[0]?.score || 0) * (related ? 0.5 : 0.42);
  hits = hits.filter((h) => h.score >= floor).slice(0, related ? 12 : limit);
  let ids = hits.map((h) => h.id);
  if (!ids.length) related = 'popular';
  if (related && ids.length < 8) ids = [...ids, ...index.popular.filter((id) => !ids.includes(id)).slice(0, (ids.length ? 8 : 12) - ids.length)];

  const strongest = scoredNames[0]?.score || 0;
  const names: SearchName[] = [];
  // Half a name that many share ("muhammad") points to nobody.
  const shown = scoredNames.filter((v) => v.score >= Math.max(0.5, strongest * 0.8));
  const vague = !isWhole(strongest) && (shown.length > 3 || words.every((w) => w.filler));
  for (const { n } of vague ? [] : shown) {
    if (names.length >= 3) break;
    // The same author is sometimes saved twice.
    if (!names.some((v) => v.kind === n.kind && searchKey(v.name) === searchKey(n.name))) names.push(n);
  }
  return { ids, names, namesFirst: isWhole(strongest), related: names.length && isWhole(strongest) ? '' : related };
}
