// The shop's main categories, with short labels for the menu. `slug` is the category's own slug.
export interface Subject { slug: string; label: string; /** One line on what these books are about. */ note: string }

export const SUBJECTS: Subject[] = [
  { slug: 'কুরআন-বিষয়ক-আলোচনা', label: 'কুরআন ও তাফসির', note: 'কুরআনের অর্থ, ভাষা ও ব্যাখ্যা বোঝার বই' },
  { slug: 'আল-হাদিস', label: 'হাদিস', note: 'নবীজি ﷺ-এর কথা ও কাজের সংকলন' },
  { slug: 'সীরাতে-রাসূল-(সা.)', label: 'সীরাত', note: 'নবীজি ﷺ-এর জীবনী' },
  { slug: 'দোয়া,-দরূদ-ও-যিকর', label: 'দোয়া ও যিকর', note: 'প্রতিদিনের দোয়া, দরূদ ও যিকর' },
  { slug: 'আত্মশুদ্ধি-ও-অনুপ্রেরণা', label: 'আত্মশুদ্ধি', note: 'মন ও চরিত্র সুন্দর করার বই' },
  { slug: 'ইসলামি-আমল-ও-আমলের-সহায়িকা', label: 'আমল', note: 'নামাজসহ প্রতিদিনের আমলের সহায়িকা' },
  { slug: 'প্রোডাক্টিভিটি', label: 'প্রোডাক্টিভিটি', note: 'সময়, অভ্যাস ও কাজ গুছিয়ে নেওয়ার বই' },
  { slug: 'বিনিয়োগ-ও-অর্থনীতি', label: 'ব্যবসা ও অর্থনীতি', note: 'হালাল আয়, ব্যবসা ও অর্থ ব্যবস্থাপনা' },
  { slug: 'ইসলামি-ইতিহাস-ও-ঐতিহ্য', label: 'ইতিহাস', note: 'মুসলিমদের ইতিহাস ও ঐতিহ্য' },
  { slug: 'বিয়ে-ও-সংসার', label: 'বিয়ে ও সংসার', note: 'দাম্পত্য ও পরিবার নিয়ে বই' },
  { slug: 'ইসলামে-নারী', label: 'নারী', note: 'মুসলিম নারীর জীবন ও আদর্শ' },
  { slug: 'শিশু-কিশোর', label: 'শিশু-কিশোর', note: 'ছোটদের জন্য গল্প ও শেখার বই' },
  { slug: 'ইসলামী-সাহিত্য', label: 'সাহিত্য', note: 'ইসলামি ভাবধারার গল্প ও লেখা' },
  { slug: 'adhunik-fitna', label: 'আধুনিক ফিতনা', note: 'এ সময়ের সংশয় ও ফিতনা নিয়ে আলোচনা' },
];

export const subjectHref = (slug: string): string => `/product-list?categories=${encodeURIComponent(slug)}`;

export const OWN_PUBLISHER = 'আমল-বুকস';

/** In the shop's records our own publisher has the cover of the ৫০০ শব্দে book as its picture. Our logo stands in until another picture is uploaded there. */
export const publisherImage = <T extends string | null | undefined>(image: T): T | string =>
  (image?.endsWith('/amolbooks-8f4c.webp') ? image.replace('amolbooks-8f4c.webp', 'amolbooks-author-logo-b610c.webp') : image);

/** The landing pages the shop runs ads to, at the addresses those ads use. */
export const COLLECTIONS = [
  { key: 'abdullah-jahangir', label: 'ড. আব্দুল্লাহ জাহাঙ্গীর (রহ.)' },
  { key: 'seerat-sunnah', label: 'সীরাত ও সুন্নাহ সংগ্রহ' },
  { key: 'sahabi-series', label: 'সাহাবি সিরিজ' },
  { key: 'poro-series', label: 'পড়ো সিরিজ' },
  { key: 'dua-bishwokosh', label: 'দুআ বিশ্বকোষ' },
  { key: 'amol-bissokosh', label: 'আমল বিশ্বকোষ' },
];
export const collectionHref = (key: string): string => `/product-list?collection=${key}`;
