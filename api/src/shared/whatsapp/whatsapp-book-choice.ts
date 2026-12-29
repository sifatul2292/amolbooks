import { CatalogueEntry, foldedWords, quantityOf, tokenMatch } from '../../pages/sales/order-assist/order-message-parser';

/**
 * Reads the customer's answer to the "more books" list on WhatsApp (owner, 2026-12-29): "4", "৪",
 * "2 and 4", "৪ নম্বর বইটা দিন", a book's name, or a copied line of the list. It must never add a
 * book nobody asked for, so a message counts only when every word in it is understood:
 *   books  the books are clear
 *   ask    they mean a book, but not which one: ask back, with up to three options when known
 *   none   anything else (a question, "না", an address, a name we do not sell): staff answer it
 */
export interface OfferedBook {
  _id: string;
  name: string;
}
export type BookChoice =
  | { kind: 'books'; books: (OfferedBook & { quantity: number })[] }
  | { kind: 'ask'; options: OfferedBook[] }
  | { kind: 'none' };

const NONE: BookChoice = { kind: 'none' };
const MAX_COPIES = 5;
const MAX_BOOKS = 6;
const DIGITS = '০১২৩৪৫৬৭৮৯';
const set = (words: string) => new Set(words.normalize('NFC').split(/\s+/).filter(Boolean));

/** Polite words around a choice: they change nothing. */
const FILLER = set(`
  বই বইটা বইটি বইটাও বইগুলো বইগুলা বইও boi boita boiti boigulo book books bookta
  চাই চাচ্ছি chai chacchi নিব নিবো নেব নেবো নিতে nibo nebo nite দিন দেন দিবেন দেবেন দিয়েন দিয়েন din den diben deben dien
  লাগবে lagbe যোগ jog add করুন করেন করবেন করে করো korun koren korben kore koro koiren কইরেন want need take give me send i
  please plz pls প্লিজ kindly একটু ektu ভাই ভাইয়া ভাইয়া আপু আপা স্যার sir vai bhai vaia bhaiya apu brother
  এই এটা এটি ei eta eti the অর্ডারে অর্ডার অর্ডারের order সাথে সঙ্গে sathe songe with আমার আমি আমাকে amar ami amake my
  জি জ্বি জী হ্যাঁ হ্যা হা ji jee yes ok okay ওকে আচ্ছা accha ঠিক thik আছে
  আসসালামু আলাইকুম সালাম ওয়ালাইকুম assalamu alaikum assalamualaikum salam
  ধন্যবাদ thanks thank you ইনশাআল্লাহ inshaallah
`);
/** Between two choices. */
const JOINER = set('এবং ও আর and ar o ebong then plus');
/** "৪ নম্বর", "4 no", "নং ৪". */
const NUMBER_WORD = set('নম্বর নাম্বার নম্বরের নাম্বারের নম্বরটা নাম্বারটা নম্বরটি নাম্বারটি নং নংটা number numbar nambar nombor numberta no nos num nmbr serial সিরিয়াল');
const COPY_WORD = set('কপি copy copies পিস pcs pc piece pieces');
/** "৪ টা" can mean "number 4" or "four copies": ask. */
const COUNT_WORD = set('টা টি টার ta ti টাই tai');
const SPOKEN = new Map(
  Object.entries({
    এক: 1, দুই: 2, তিন: 3, চার: 4, পাঁচ: 5, পাচ: 5, ছয়: 6, ek: 1, dui: 2, tin: 3, char: 4, pach: 5, panch: 5,
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  }).map(([word, value]): [string, number] => [word.normalize('NFC'), value]),
);
/** A question or a refusal is never a choice, whatever else the message says. */
const STAFF_WORDS = set(`
  কত কতো koto kto কবে kobe কি কী ki kii কেন keno কিভাবে কীভাবে kivabe kibhabe কেমন kemon কোথায় কোথায় kothay কোন কোনটা kon konta
  দাম দামে dam price মূল্য পাব পাবো pabo how when what why which where who ache ase
  না নাহ na nah nai নাই নেই নয় নয় not dont don't never বাদ bad বাতিল cancel cancle remove delete থাক thak পরে pore later
  ভুল vul bhul wrong change চেঞ্জ বদল বদলে instead পরিবর্তে
`);
/** "লাগবেনা", "nibona": the refusal is part of the word. */
const REFUSAL = /^(?:নি|নে|লাগ|চাই|দি|দর|ni|ne|lag|chai|di|dor|hobe).*(?:না|na)$/;

function plain(text: string): string {
  return String(text || '')
    .normalize('NFC')
    .replace(/[\u200b-\u200f\u2060\ufe0f\ufeff]/g, '')
    .replace(/[০-৯]/g, (digit) => String(DIGITS.indexOf(digit)))
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    .toLowerCase();
}

function tokens(text: string): string[] {
  return text.split(/[\s,;:।.!…()[\]{}#*"“”'‘’`+&/|_=~—–-]+/).filter(Boolean);
}

/** The whole line is list numbers (with polite words): the numbers and copies, 'unsure', or null when it is something else. */
function readNumbers(line: string): { number: number; quantity: number }[] | 'unsure' | null {
  const list = tokens(
    line
      // "4x2" / "4 x 2": two copies of number 4.
      .replace(/(\d)\s*[x×]\s*(\d{1,2})(?!\d)/g, '$1 $2 copy ')
      // "৪নং", "4ta": the word stands on its own.
      .replace(/(\d)(?=\p{L})/gu, '$1 '),
  );
  const found: { number: number; quantity: number; counted: boolean }[] = [];
  let unsure = false;
  let named = false;
  for (let i = 0; i < list.length; i++) {
    const token = list[i];
    const next = list[i + 1] || '';
    const spoken = SPOKEN.get(token);
    const value = /^\d{1,2}$/.test(token) ? Number(token) : spoken && (NUMBER_WORD.has(next) || COPY_WORD.has(next)) ? spoken : 0;
    if (value) {
      if (COPY_WORD.has(next)) {
        const last = found[found.length - 1];
        if (last && !last.counted) Object.assign(last, { quantity: value, counted: true });
        else unsure = true;
        i += 1;
        continue;
      }
      if (COUNT_WORD.has(next)) {
        unsure = true;
        i += 1;
      }
      found.push({ number: value, quantity: 1, counted: false });
    } else if (NUMBER_WORD.has(token)) {
      named = true;
    } else if (/^0+$/.test(token)) {
      unsure = true;
    } else if (!(FILLER.has(token) || JOINER.has(token) || (named && COUNT_WORD.has(token)))) {
      return null;
    }
  }
  if (!found.length && !unsure) return null;
  // "৫ দিন লাগবে" is five days, not book 5.
  if (list.includes('দিন') && list.includes('লাগবে')) return null;
  return unsure ? 'unsure' : found.map(({ number, quantity }) => ({ number, quantity }));
}

/** Books whose title has every one of these words, best first. */
function findBooks(words: string[], catalogue: CatalogueEntry[]) {
  const hits: { _id: string; name: string; cover: number; score: number; whole: boolean }[] = [];
  for (const entry of catalogue) {
    let best: { cover: number; score: number; whole: boolean } | null = null;
    for (const variant of entry.variants) {
      let typos = 0;
      const all = words.every((word) => {
        let least = -1;
        for (const token of variant.all) {
          const distance = tokenMatch(word, token);
          if (distance >= 0 && (least < 0 || distance < least)) least = distance;
          if (least === 0) break;
        }
        typos += Math.max(0, least);
        return least >= 0;
      });
      if (!all) continue;
      const cover = variant.main.filter((token) => words.some((word) => tokenMatch(word, token) >= 0)).length / variant.main.length;
      const score = cover - typos * 0.05;
      if (!best || score > best.score) best = { cover, score, whole: words.join(' ') === variant.main.join(' ') };
    }
    if (best) hits.push({ _id: String(entry.product._id), name: entry.product.name, ...best });
  }
  return hits.sort((a, b) => b.score - a.score);
}

type NameResult = { book: OfferedBook } | { options: OfferedBook[] } | null;

function readName(text: string, offered: OfferedBook[], catalogue: CatalogueEntry[]): NameResult {
  const words = foldedWords(tokens(text).filter((token) => !FILLER.has(token) && !NUMBER_WORD.has(token)).join(' '));
  if (!words.length || !words.some((word) => /\D/.test(word))) return null;
  const hits = findBooks(words, catalogue);
  const top = hits[0];
  if (!top) return null;
  const listed = (id: string) => offered.some((book) => book._id === id);
  const close = hits.filter((hit) => hit.score > top.score - 0.15);
  const pick = ({ _id, name }: OfferedBook) => ({ _id, name });
  if (close.length === 1) {
    // One word of a title is enough only for a book on the list they are answering.
    if (words.length >= 2 ? top.cover >= 0.75 || listed(top._id) : listed(top._id) && (top.cover >= 0.3 || words[0].length >= 6)) return { book: pick(top) };
    if (words.length >= 2 ? top.cover >= 0.4 : top.whole) return { options: [pick(top)] };
    return null;
  }
  // Several titles fit equally well: the listed ones first, three at most.
  if (words.length < 2 && !close.some((hit) => listed(hit._id))) return null;
  return { options: close.sort((a, b) => Number(listed(b._id)) - Number(listed(a._id))).slice(0, 3).map(pick) };
}

export function readBookChoice(text: string, offered: OfferedBook[], catalogue: CatalogueEntry[]): BookChoice {
  const message = plain(text);
  if (!message.trim() || message.length > 400 || /[?？]/.test(message) || !offered.length) return NONE;
  // "no 4" / "4 no" is a number; any other "no" is a refusal.
  const words = tokens(message.replace(/\bno\.?\s*(?=\d)/g, ' ').replace(/(\d)\s*no\b/g, '$1 '));
  if (words.some((word) => STAFF_WORDS.has(word) || word === 'no' || REFUSAL.test(word))) return NONE;

  const chosen = new Map<string, OfferedBook & { quantity: number }>();
  const asks: OfferedBook[][] = [];
  const choose = (book: OfferedBook, quantity: number) => {
    const before = chosen.get(book._id);
    chosen.set(book._id, { _id: book._id, name: book.name, quantity: Math.max(quantity, before?.quantity || 0) });
  };
  const readPart = (part: string): boolean => {
    const { qty, text: title } = quantityOf(part);
    const found = readName(title, offered, catalogue);
    if (!found) return false;
    if ('book' in found) choose(found.book, qty);
    else asks.push(found.options);
    return true;
  };

  for (const raw of message.split('\n')) {
    // A line copied from the list: "4. title — 320 টাকা".
    const line = raw.replace(/[—–-]\s*[\d,]+\s*(?:টাকা|tk|taka|৳)\.?\s*$/, '').trim();
    if (tokens(line).every((token) => FILLER.has(token) || JOINER.has(token))) continue;
    const numbers = readNumbers(line);
    if (numbers === 'unsure') {
      asks.push([]);
      continue;
    }
    if (numbers) {
      if (numbers.some(({ number }) => number > offered.length)) asks.push([]);
      else numbers.forEach(({ number, quantity }) => choose(offered[number - 1], quantity));
      continue;
    }
    const copied = line.match(/^\(?(\d{1,2})\s*[.)।:-]\s*(\p{L}.*)$/u);
    if (copied) {
      const found = readName(copied[2], offered, catalogue);
      const listed = offered[Number(copied[1]) - 1];
      if (!found) return NONE;
      if ('book' in found && listed && found.book._id !== listed._id) asks.push([listed, found.book]);
      else if ('book' in found) choose(found.book, 1);
      else asks.push(found.options);
      continue;
    }
    // Titles can hold "ও" and commas, so the whole line is tried first, then its parts.
    if (readPart(line)) continue;
    const parts = line.split(/[,+&]|\s(?:এবং|ও|আর|and|ar|ebong)\s/).map((part) => part.trim()).filter(Boolean);
    if (parts.length < 2 || !parts.every(readPart)) return NONE;
  }

  if (asks.length) return asks.length === 1 && !chosen.size ? { kind: 'ask', options: asks[0] } : NONE;
  const books = [...chosen.values()];
  if (!books.length || books.length > MAX_BOOKS || books.some((book) => book.quantity > MAX_COPIES)) return NONE;
  return { kind: 'books', books };
}
