// The homepage's shelves: which books each one holds and in what order. The owner picks
// these by hand; Amol Books' own titles always come first.
import { OWN_PUBLISHER } from '@/lib/subjects';
import { allOf, isInStock } from '@/lib/product';
import type { Product } from '@/types';

interface Pin { slug: string; after: string }
export interface ShelfPlan {
  id: string;
  title: string;
  /** Category names whose books may join the shelf. */
  categories?: string[];
  /** Words in the name that make a book a set. */
  words?: string[];
  picks?: string[];
  /** Books kept two places after another one. */
  pins?: Pin[];
  /** Special packages shown first. */
  packages?: string[];
  size?: number;
}

export const SHELVES: ShelfPlan[] = [
  {
    id: 'popular',
    title: 'জনপ্রিয়তার শীর্ষে',
    pins: [
      { slug: 'secrets-of-wealth-and-provision', after: 'the-barakah-effect' },
      { slug: 'the-power-of-dua', after: 'secrets-of-wealth-and-provision' }
    ]
  },
  {
    id: 'combo',
    packages: ['6abe2123b1f44997b7ca5950'],
    title: 'বেস্টসেলার বুক কম্বো',
    words: ['কম্বো', ' সেট', 'প্যাকেজ', 'খণ্ড সেট', 'দুই খণ্ড', 'তিন খণ্ড', 'একত্রে'],
    picks: ['productive-barakah', 'Jibonpaltano4books', 'Poro Collection', 'Mizanur Rahman Ajharir 3 ti boi akotre', 'Tinie-Amar-Rob', 'Jibon', 'Roufur Rohim Seerat', 'mohimannitoquran6set', 'Kitabulfitan', 'nobijir-hadiser-dorse', 'Islam-a-complete-course-for-beginners', 'riyadus-salihin', 'umar-ibn-al-khattab-two-part-31', 'shamayele-tirmiji', 'al-adabul-mufrad']
  },
  {
    id: 'personal-growth',
    title: 'ব্যক্তিত্ব ও আত্মোন্নয়ন',
    categories: ['প্রোডাক্টিভিটি'],
    picks: ['productive muslim', 'the-barakah-effect', 'olosotajibonershotru', 'Time Management', 'productive-lessons', 'muslim-mindset', 'baksher-baire', 'Emotional Intelligence', 'Ebar Bhinno kichu hok', 'tumio-hobe-prithibir-sofol-purush-61', 'Uddesshohin ar kotodin', 'enjoy-your-life', 'Bela Furabar Age']
  },
  {
    id: 'business',
    title: 'অর্থ, ব্যবসা ও সম্পদ গঠন',
    categories: ['বিনিয়োগ ও অর্থনীতি'],
    picks: ['islami-orthonity-o-uddokta-47', 'secrets-of-wealth-and-provision', 'sompodgorarkoushol', 'yourmustdobusiness', 'billiondollarmuslim', 'human-resource-management', 'leadership', 'Islami Ortho Bebosthar Itihash', 'islame-uttoradhikar-ain-o-somajer-osongoti', 'Time Management', 'bangla-bharat-pak-lutpat-er-itihash', 'africa-lutpat-er-itihash']
  },
  {
    id: 'quran',
    title: 'কুরআন ও তাফসির',
    categories: ['কুরআন শেখা', 'কুরআন বিষয়ক আলোচনা'],
    picks: ['500 shobder kuraner 75%', 'quran-bojhar-moja', 'Quran Bojhar Mulniti', 'kuranul-karim-30th-para', 'mohimannito-quran-1-khondo', 'quraner-shounorjo/', 'poro', 'sura-kahofer-aloke-muktir-moshal', 'reflection-from-sura-yusuf-28', 'tadabburer-shorobore', 'qurani-shobder-tafsir', 'quran-jiboner-guideline', 'jevabe-pelam-quran-er-dekha', 'hifz-korte-hole', 'Quran Sonkoloner Itihash']
  },
  {
    id: 'hadith-seerah',
    title: 'হাদিস ও সীরাত',
    categories: ['আল হাদিস', 'সীরাতে রাসূল (সা.)'],
    picks: ['the-story-of-muhammad', 'amar-nobi-muhammad-sa', 'riyadus-salihin', 'are-rahikul-makhtum', 'shamayele-tirmiji', 'nobiji-sallallahu-alaihi-wa-sallam-jemon-chilen-tini', 'al-adabul-mufrad', 'sirate-ibne-hisham', 'Nobi Jiboner Golpo', 'tadabbur-fil-hadis', 'rasuler-proti-valobasha-1', 'hariye-jaoa-mukto', 'sirajam-munira', 'nobijir-hadiser-dorse']
  },
  {
    id: 'prayer',
    title: 'নামাজ, দুআ ও যিকির',
    categories: ['দোয়া, দরূদ ও যিকর', 'ইসলামি আমল ও আমলের সহায়িকা'],
    picks: ['the-power-of-dua', 'amolbissokosh', 'moner moto salat', 'khushu-khuju-96', 'haia-alas-salah', 'Islame Namajer Gurutto', 'salat-o-sokal-sondhar-dua', 'duwa bishhokosh', 'hisnulmuslim', 'muslimer-surokkha-hard-cover', 'istighfar', 'dorud-o-salam', 'mohimannito-jumua', 'jharfuker-dua']
  },
  {
    id: 'character',
    title: 'আত্মশুদ্ধি, আদব ও আখলাক',
    categories: ['আদব, আখলাক'],
    picks: ['Attar Osudh', 'kolbun-salim-nilmol-ontor-nirmol-jibon', 'choritro-shongsodhon-96', 'Nobobi Akhlak Nobobi', 'Ma, Ma, Ma abong Baba', 'sobor', 'bipod jokhon niyamot', 'takwa-muminer-sombol', 'al-fawaid-mukhtasar', 'reclaimyourheart', 'Tinii Amar Rob', 'shoytaner-fad', 'Adorsho Muslim', 'naseehah']
  },
  {
    id: 'family',
    title: 'ইসলামি জীবন ও পরিবার',
    categories: ['ইসলামে নারী', 'বিয়ে ও সংসার'],
    picks: ['sukhi-poribar-nirmaner-ruprekha', 'shongshar-vabona', 'Biyer Epith Opith', 'paribarik-somporker-bunon', 'sontan-gorar-karzokori-koushol', 'shishur-monone-iman', 'shishuder-somossa-amader-koroniyo', 'sontaner-boyosondikaler-monostotto', 'sontanke-boimukhi-korar-koushol', 'Jibon Jodi hoto nari sahabir moto', 'Narir Islami Jibon', 'adorsho-muslimah-21', 'sonali-juger-mayera-17', 'Kajer Majhe Rober Khoje']
  },
  {
    id: 'history',
    title: 'ইতিহাস, জীবনী ও মনীষী',
    categories: ['ইসলামি ইতিহাস ও ঐতিহ্য'],
    size: 24,
    picks: ['the-story-of-muhammad', 'Shikorer Shondhane', 'muslimjatirItihash', 'saladin-ayyubi-ra', 'ummahor-kingbodontira', 'umar-ibn-al-khattab-two-part-31', 'Islami Shikkha Bebosthar Itihash', 'islami-bichar-babosthar-itihash-61', 'forayzi-adolon-akti-adorsik-lorai', 'sufi-mujahider-itihash', 'bangla-bharat-pak-lutpat-er-itihash', 'africa-lutpat-er-itihash', 'pracchobader-itikotha', 'nari-sahabider-jibonkotha', 'isa-ibnu-maryam', 'musa-alaihis-salamer-gotonabhul-jibon-and-amader-jonno-rekhe-jaoya-shikkha', 'karbalar-prokrito-itihas', 'Islami Ortho Bebosthar Itihash', 'salafder-jibon-kotha', 'sufiyan-as-sawri-rahimahullar-jibon-o-kormo', 'islami-siasat-1', 'islami-siyasat-2', 'jannater-susongbad-prapto-sahabider-jibon-kotha', 'chorchapod-na-bola-kichu-kotha']
  }
  ];

const SIZE = 12;
const COMBO = SHELVES.find((s) => s.id === 'combo')!;

const isOwn = (p: Product) => allOf(p.publisher).some((v) => v.slug === OWN_PUBLISHER || v.name === 'আমল বুকস');
const namesASet = (p: Product) => COMBO.words!.some((w) => p.name.includes(w));
const isSet = (p: Product) => namesASet(p) || COMBO.picks!.includes(p.slug);
const inTopic = (p: Product, shelf: ShelfPlan) => (shelf.words
  ? namesASet(p)
  : allOf(p.category).some((c) => shelf.categories?.some((name) => name.normalize('NFC') === (c.name || '').normalize('NFC'))));
const bySales = (a: Product, b: Product) => (b.totalSold || 0) - (a.totalSold || 0);
const byDate = (a: Product, b: Product) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0);

function popular(books: Product[], shelf: ShelfPlan): Product[] {
  const pinned = (shelf.pins || []).flatMap((pin) => {
    const book = books.find((p) => p.slug === pin.slug);
    return book ? [{ pin, book }] : [];
  });
  const rest = books.filter((p) => !pinned.some((e) => e.book === p));
  const own = rest.filter(isOwn).sort(bySales);
  // More own titles than places: the shelf grows by whole rows.
  const size = Math.max(SIZE, Math.ceil((own.length + pinned.length) / SIZE) * SIZE);
  const top = [...own, ...rest.filter((p) => !isOwn(p)).sort(bySales).slice(0, Math.max(0, size - own.length - pinned.length))];
  for (const { pin, book } of pinned) {
    const anchor = top.findIndex((p) => p.slug === pin.after);
    top.splice(Math.min(anchor === -1 ? 5 : anchor + 2, top.length), 0, book);
  }
  return top;
}

export function booksFor(all: Product[], shelf: ShelfPlan): Product[] {
  const books = all.filter(isInStock);
  if (shelf.id === 'popular') return popular(books, shelf);
  const topic = books.filter((p) => inTopic(p, shelf) && (shelf.id === 'combo' || !isSet(p)));
  const picks = (shelf.picks || []).flatMap((slug) => books.find((p) => p.slug === slug) ?? []);
  const chosen = [...new Set([...picks, ...topic.filter(isOwn), ...topic])];
  return [...chosen.filter(isOwn).sort(byDate), ...chosen.filter((p) => !isOwn(p))].slice(0, shelf.size || SIZE);
}

/** "What do you want to do?": twelve ways in, each to one category. */
export const GOALS: { label: string; category: string }[] = [
  { label: 'কুরআন বুঝতে', category: 'কুরআন বিষয়ক আলোচনা' },
  { label: 'নামাজ সুন্দর করতে', category: 'দোয়া, দরূদ ও যিকর' },
  { label: 'নিজেকে বদলাতে', category: 'আত্মশুদ্ধি ও অনুপ্রেরণা' },
  { label: 'ব্যবসা শিখতে', category: 'প্রোডাক্টিভিটি' },
  { label: 'ইতিহাস জানতে', category: 'ইসলামি ইতিহাস ও ঐতিহ্য' },
  { label: 'নবিজি ﷺ-কে জানতে', category: 'সীরাতে রাসূল (সা.)' },
  { label: 'হাদিস জানতে', category: 'আল হাদিস' },
  { label: 'পরিবার সুন্দর করতে', category: 'বিয়ে ও সংসার' },
  { label: 'নারীদের জন্য', category: 'ইসলামে নারী' },
  { label: 'আদব ও চরিত্র গড়তে', category: 'আদব, আখলাক' },
  { label: 'ইসলামি সাহিত্য পড়তে', category: 'ইসলামী সাহিত্য' },
  { label: 'ফিতনা থেকে বাঁচতে', category: 'আধুনিক ফিতনা' },
];

/** The book finder's topics (category names). */
export const FINDER_TOPICS: { value: string; label: string }[] = [
  { value: '', label: 'যেকোনো বিষয়' },
  { value: 'কুরআন শেখা', label: 'কুরআন' },
  { value: 'আত্মশুদ্ধি ও অনুপ্রেরণা', label: 'আত্মউন্নয়ন' },
  { value: 'সীরাতে রাসূল (সা.)', label: 'সীরাত' },
  { value: 'বিনিয়োগ ও অর্থনীতি', label: 'অর্থ ও ব্যবসা' },
  { value: 'ইসলামে নারী', label: 'নারী ও পরিবার' },
  { value: 'আল হাদিস', label: 'হাদিস' },
  { value: 'দোয়া, দরূদ ও যিকর', label: 'নামাজ ও দুআ' },
  { value: 'ইসলামি ইতিহাস ও ঐতিহ্য', label: 'ইতিহাস' },
  { value: 'আদব, আখলাক', label: 'আদব ও চরিত্র' },
  { value: 'ইসলামী সাহিত্য', label: 'ইসলামি সাহিত্য' },
  { value: 'বিয়ে ও সংসার', label: 'বিয়ে ও সংসার' },
];
export { namesASet };
