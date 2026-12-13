import { escape, routePart } from '../product/product-seo.utils';
import { AMOL_COLLECTION_SLUGS } from '../../shared/utils/amol-collection.util';

export const AMOL_LANDING_TITLE = 'আমল বিশ্বকোষ। ৩৬৫ দিনের আমল একসাথে';
export const AMOL_LANDING_PATH = '/product-list?collection=amol-bissokosh';
const ORIGIN = 'https://www.amolbooks.com';

// Preserve the live product facts while giving the landing its own headline and URL.
export function renderAmolLandingSeo(productHtml: string): string {
  const productUrl = `${ORIGIN}/product-details/${routePart(AMOL_COLLECTION_SLUGS[0])}`;
  return productHtml.split(productUrl).join(ORIGIN + AMOL_LANDING_PATH)
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escape(AMOL_LANDING_TITLE)}</title>`)
    .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*"/g,
      (_, prefix) => `${prefix}${escape(AMOL_LANDING_TITLE)}"`)
    .replace(/<h1>[\s\S]*?<\/h1>/, () => `<h1>${escape(AMOL_LANDING_TITLE)}</h1>`);
}
