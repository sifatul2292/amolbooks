import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Response } from 'express';
import { readFileSync } from 'fs';
import { join } from 'path';
import { calculateEffectiveProductPrice } from '../../shared/utils/special-package-price.util';

const ORIGIN = 'https://www.amolbooks.com';
const escape = (value: any): string => String(value || '').replace(/&/g, '&amp;')
  .replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const routePart = (value: string) => encodeURIComponent(value).replace(/\(/g, '%28').replace(/\)/g, '%29');
const safeJson = (value: any) => JSON.stringify(value).replace(/</g, '\\u003c');

export function publicOrganization(business: any) {
  return {
    '@context': 'https://schema.org', '@type': 'Organization', '@id': `${ORIGIN}/#organization`,
    name: business.name, alternateName: business.alternateName, url: ORIGIN,
    logo: business.logo, description: business.description, telephone: business.telephone,
    email: business.email, sameAs: business.sameAs, areaServed: { '@type': 'Country', name: 'Bangladesh' },
    address: { '@type': 'PostalAddress', streetAddress: business.address, addressCountry: 'BD' },
  };
}

export function renderGuide(data: any, guide: any, books: any[], template: string): string {
  const business = data.business, url = ORIGIN + guide.path;
  const bySlug = new Map(books.map(book => [book.slug, book]));
  const related = data.guides.filter(item => item.path !== guide.path);
  const links = related.map(item => `<a href="${escape(item.path)}">${escape(item.title)} <span aria-hidden="true">→</span></a>`).join('');
  const selected: any[] = [];
  const sections = guide.sections.map(section => {
    const cards = (section.books || []).map(selection => {
      const book: any = bySlug.get(selection.slug);
      if (!book) return '';
      selected.push(book);
      const bookUrl = `/product-details/${routePart(book.slug)}`;
      const authors = (book.author || []).map(author => author.name).filter(Boolean).join(', ');
      let image = '';
      try {
        const candidate = new URL(book.images?.[0]);
        if (candidate.protocol === 'https:' && candidate.hostname === 'apisub.amolbooks.com' && /^\/(api\/)?upload\/images\//.test(candidate.pathname)) image = candidate.href;
      } catch (_) { /* Missing artwork must not hide the book's text/link. */ }
      const price = calculateEffectiveProductPrice(book);
      return `<li class="guide-book">${image ? `<a class="guide-cover" href="${bookUrl}" tabindex="-1" aria-hidden="true"><img src="${escape(image)}" alt="" width="110" height="155" loading="lazy" decoding="async"></a>` : ''}<div><h3><a href="${bookUrl}">${escape(book.name)}</a></h3>${authors ? `<p class="guide-book-meta">লেখক: ${escape(authors)}</p>` : ''}${book.publisher?.name ? `<p class="guide-book-meta">প্রকাশনী: ${escape(book.publisher.name)}</p>` : ''}<p>${escape(selection.reason)}</p><p class="guide-book-price">${price > 0 ? `৳${escape(price)}` : 'বর্তমান মূল্য দেখুন'}${Number(book.quantity) <= 0 ? ' · বর্তমানে স্টক নেই' : ''}</p><a class="guide-book-link" href="${bookUrl}">বইয়ের বিস্তারিত ও বর্তমান তথ্য দেখুন →</a></div></li>`;
    }).join('');
    return `<section><h2>${escape(section.heading)}</h2>${section.paragraphs.map(paragraph => `<p>${escape(paragraph)}</p>`).join('')}${cards ? `<ul class="guide-books">${cards}</ul>` : ''}</section>`;
  }).join('');
  const policyLinks = '<a href="/pages/how-to-order-website">কীভাবে অর্ডার করবেন</a><a href="/pages/delivery-policy">ডেলিভারি নীতি</a><a href="/pages/return-&amp;-refund-policy">ফেরত ও পরিবর্তন নীতি</a>';
  const organization = publicOrganization(business);
  const page = {
    '@context': 'https://schema.org', '@type': guide.path === '/islamic-books' ? 'CollectionPage' : 'Article',
    '@id': url + '#page', url, name: guide.title, headline: guide.title, description: guide.description,
    inLanguage: 'bn-BD', dateModified: data.updatedAt, publisher: { '@id': `${ORIGIN}/#organization` },
    author: { '@id': `${ORIGIN}/#organization` }, mainEntityOfPage: url,
  };
  const itemList = { '@context': 'https://schema.org', '@type': 'ItemList', name: guide.title,
    itemListElement: [...new Map(selected.map(book => [book.slug, book])).values()].map((book: any, index) => ({ '@type': 'ListItem', position: index + 1, name: book.name, url: `${ORIGIN}/product-details/${routePart(book.slug)}` })) };
  const breadcrumb = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'হোম', item: ORIGIN + '/' },
    ...(guide.path === '/islamic-books' ? [] : [{ '@type': 'ListItem', position: 2, name: 'ইসলামিক বই', item: ORIGIN + '/islamic-books' }]),
    { '@type': 'ListItem', position: guide.path === '/islamic-books' ? 2 : 3, name: guide.title, item: url },
  ] };
  const head = `<title>${escape(guide.title)} | Amolbooks</title><meta name="description" content="${escape(guide.description)}"><link rel="canonical" href="${url}"><meta name="robots" content="index, follow, max-image-preview:large"><meta property="og:type" content="article"><meta property="og:locale" content="bn_BD"><meta property="og:title" content="${escape(guide.title)}"><meta property="og:description" content="${escape(guide.description)}"><meta property="og:url" content="${url}"><meta property="og:site_name" content="Amolbooks"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="${escape(guide.title)}"><meta name="twitter:description" content="${escape(guide.description)}">${[organization, page, itemList, breadcrumb].map(schema => `<script type="application/ld+json">${safeJson(schema)}</script>`).join('')}`;
  const body = `<nav class="guide-breadcrumb" aria-label="পাতার পথ"><a href="/">হোম</a> / <a href="/islamic-books">ইসলামিক বই</a></nav><header class="guide-intro"><p class="guide-eyebrow">${escape(data.editor)} · হালনাগাদ ${escape(data.updatedAt)}</p><h1>${escape(guide.title)}</h1>${guide.intro.map(paragraph => `<p>${escape(paragraph)}</p>`).join('')}${guide.englishSummary ? `<p lang="en">${escape(guide.englishSummary)}</p>` : ''}</header><nav class="guide-related" aria-label="আরও পাঠ-সহায়িকা">${links}</nav><article>${sections}</article><section class="guide-faq"><h2>বই কেনার আগে কিছু প্রশ্ন</h2>${guide.faqs.map(faq => `<details><summary>${escape(faq.question)}</summary><p>${escape(faq.answer)}</p></details>`).join('')}</section><section class="guide-about" id="about-amolbooks"><h2>আমল বুকস সম্পর্কে</h2><p>${escape(business.description)}</p><p>এই পাঠ-সহায়িকায় আমাদের নিজস্ব ক্যাটালগের বই ব্যবহার করা হয়েছে। বইয়ের মূল্য ও স্টকের তথ্য পরিবর্তিত হতে পারে; অর্ডারের আগে সংশ্লিষ্ট পণ্যের তথ্য দেখুন।</p><p>${escape(business.delivery)}</p><p>হেড অফিস: ${escape(business.address)}</p><p><a href="tel:${escape(business.telephone)}">${escape(business.telephone)}</a> · <a href="mailto:${escape(business.email)}">${escape(business.email)}</a></p><nav aria-label="অর্ডার ও নীতি">${policyLinks}<a href="/pages/about-us">প্রতিষ্ঠান সম্পর্কে বিস্তারিত</a></nav></section>`;
  const values = { HEAD: head, CONTENT: body, LOGO: escape(business.logo), NAME: escape(business.name), PHONE: escape(business.telephone), EMAIL: escape(business.email), SOCIAL: business.sameAs.map((link: string) => `<a href="${escape(link)}" rel="noopener noreferrer">${link.includes('facebook.com') ? 'Facebook' : 'YouTube'}</a>`).join('') };
  return template.replace(/\{\{(HEAD|CONTENT|LOGO|NAME|PHONE|EMAIL|SOCIAL)\}\}/g, (_, key) => values[key]);
}

@Injectable()
export class BookGuidesService {
  private readonly cache = new Map<string, { expires: number; html: string }>();
  constructor(@InjectModel('Product') private readonly products: Model<any>) {}

  async send(path: string, res: Response): Promise<void> {
    const key = process.env.AMOL_INDEXNOW_KEY;
    if (/^[a-f0-9]{32}$/.test(key || '') && path === `/${key}.txt`) {
      res.setHeader('X-Robots-Tag', 'noindex');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.status(200).type('text/plain').send(key);
      return;
    }
    const root = join(__dirname, '../../../..');
    try {
      const data = JSON.parse(readFileSync(join(root, 'gtm-snippets/assets/book-discovery.v1.json'), 'utf8'));
      const guide = data.guides.find(item => item.path === path);
      if (!guide) {
        res.setHeader('X-Robots-Tag', 'noindex');
        res.setHeader('Cache-Control', 'no-store');
        res.status(404).type('html').send('<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>সহায়িকা পাওয়া যায়নি | Amolbooks</title></head><body><h1>সহায়িকা পাওয়া যায়নি</h1><a href="/islamic-books">ইসলামিক বইয়ের সহায়িকা</a></body></html>');
        return;
      }
      let cached = this.cache.get(path);
      if (!cached || cached.expires <= Date.now()) {
        const slugs = [...new Set(guide.sections.flatMap(section => (section.books || []).map(book => book.slug)))];
        const books = await this.products.find({ status: 'publish', slug: { $in: slugs } })
          .select('name slug images author publisher quantity salePrice discountType discountAmount')
          .maxTimeMS(5000).lean();
        const template = readFileSync(join(root, 'gtm-snippets/book-guide-page.html'), 'utf8');
        cached = { expires: Date.now() + 300000, html: renderGuide(data, guide, books, template) };
        this.cache.set(path, cached);
      }
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.setHeader('Content-Language', 'bn-BD');
      res.status(200).type('html').send(cached.html);
    } catch (_) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(503).type('html').send('<!doctype html><html lang="bn"><head><meta charset="utf-8"><title>পাঠ-সহায়িকা | Amolbooks</title></head><body><h1>সহায়িকাটি এখন লোড করা যাচ্ছে না</h1><p>কিছুক্ষণ পর আবার দেখুন।</p><a href="/product-list">বইয়ের ক্যাটালগ দেখুন</a></body></html>');
    }
  }
}
