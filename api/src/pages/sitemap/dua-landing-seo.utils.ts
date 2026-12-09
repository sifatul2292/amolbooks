import { escape, routePart } from '../product/product-seo.utils';
import { DUA_COLLECTION_SLUGS } from '../../shared/utils/dua-collection.util';

export const DUA_LANDING_PATH = '/product-list?collection=dua-bishwokosh';
export const DUA_LANDING_TITLE = 'দুআ বিশ্বকোষ (আরবি উচ্চারণসহ) — দাম ও নমুনা | Amolbooks';
export const DUA_LANDING_DESCRIPTION = 'আরবি দুআ, বাংলা উচ্চারণ ও অর্থসহ দুআ বিশ্বকোষ। বইয়ের PDF নমুনা, ভেতরের পাতার ভিডিও ও বর্তমান মূল্য দেখুন। ক্যাশ অন ডেলিভারি বা অনলাইনে অর্ডার করুন।';
const ORIGIN = 'https://www.amolbooks.com';

// Keep the catalogue's live price, stock, ISBN and verified review markup; give this landing its own URL.
export function renderDuaLandingSeo(productHtml: string): string {
  const productUrl = `${ORIGIN}/product-details/${routePart(DUA_COLLECTION_SLUGS[0])}`;
  const url = ORIGIN + DUA_LANDING_PATH;
  const links = [['রুকইয়াহ', DUA_COLLECTION_SLUGS[1]], ['হিসনুল মুসলিম', DUA_COLLECTION_SLUGS[2]]]
    .map(([name, slug]) => `<li><a href="${ORIGIN}/product-details/${routePart(slug)}">${escape(name)}</a></li>`).join('');
  return productHtml.split(productUrl).join(url)
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escape(DUA_LANDING_TITLE)}</title>`)
    .replace(/(<meta (?:name="description"|property="og:description"|name="twitter:description") content=")[^"]*"/g,
      (_, prefix) => `${prefix}${escape(DUA_LANDING_DESCRIPTION)}"`)
    .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*"/g,
      (_, prefix) => `${prefix}${escape(DUA_LANDING_TITLE)}"`)
    .replace('</article>', () => `<section><h2>নমুনা পড়ে, ভেতরের পাতা দেখে অর্ডার করুন</h2><p>${escape(DUA_LANDING_DESCRIPTION)}</p><h2>ফ্রি ডেলিভারি পেতে এই দুটি বই যোগ করুন</h2><p>দুআ বিশ্বকোষের সঙ্গে রুকইয়াহ ও হিসনুল মুসলিম—তিনটি বই একসঙ্গে নিলে ডেলিভারি ফ্রি। বই দুটি নেওয়া সম্পূর্ণ ঐচ্ছিক।</p><ul>${links}</ul><a href="${productUrl}">সাধারণ প্রোডাক্ট পেজ দেখুন</a></section></article>`);
}
