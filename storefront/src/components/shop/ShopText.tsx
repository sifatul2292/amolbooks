import type { ShopPageText } from '@/lib/shopPage';

/** Text written in the dashboard: rich text, or plain text with its line breaks. */
export default function ShopText({ page }: { page: ShopPageText }) {
  return page.isHtml === false
    ? <p className="bk-prose bk-prose--plain">{page.description}</p>
    : <div className="bk-prose" dangerouslySetInnerHTML={{ __html: page.description || '' }} />;
}
