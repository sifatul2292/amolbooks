# রবের সাথে আলাপন — যে সালাতে হৃদয় জাগে

Owner-requested Amol Books listing, prepared 1 December 2026.

| Field | Value |
| --- | --- |
| Product URL after import | https://www.amolbooks.com/product-details/raber-sathe-alapon |
| Printed/list price | ৳800 |
| Customer price | ৳430 |
| Fixed discount | ৳370 (46.25%) |
| Production cost | ৳120 |
| Stock | 20, following the owner's earlier import instruction |
| Author | ড. বাসসাম সাঈহ / Dr. Bassam Saeh |
| Translator | এ. এম. মাহির ফয়সাল |
| Publisher / language | আমল বুকস / বাংলা |
| Manuscript PDF length | 295 pages |
| Categories | ইসলামি আমল ও আমলের সহায়িকা; আত্মশুদ্ধি ও অনুপ্রেরণা |

## Assets and content

- Cover: owner-supplied 938 × 1500 screenshot converted to WebP, 29,206 bytes (about 91% smaller). Complete cover retained.
- Sample: exactly source PDF pages 14–30 inclusive, 17 pages, 363,075 bytes (about 355 KiB). Lossless resource/stream optimization and linearization support progressive PDF loading. All 17 pages retain the original text and page dimensions. No rasterization or font replacement.
- Author portrait: 188 × 161 image from his named Alsamaa publisher profile, compressed to 4,836-byte WebP without enlarging it. Biography verified against his own website. Source URLs and asset checksums are in `manifest.json`.
- Original Bengali description, search title/description/keywords and English discovery title are in `books.json`. The existing storefront SEO renderer supplies canonical URL, Open Graph/social image and Product/Book structured data with the ৳430 BDT offer. No ratings or ISBN are invented.
- Owner's new cover supplies the public title. The manuscript has older internal working titles and an older ৳650 copyright-page price. The listing follows the owner's explicit new title/৳800 instruction; source sample pages are preserved as supplied.
- No binding, final printed page count or Bengali-edition ISBN was inferred from another edition. The catalogue page count uses the supplied 295-page manuscript.
- The full source manuscript is not part of this package and is not uploaded to the public sample URL.

## Import on VPS

Use the authoritative Sunday branch. From `/home/amolbooks`:

```bash
cd /home/amolbooks
AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh
node scripts/import-books.cjs raber-sathe-alapon --publish
node scripts/import-books.cjs raber-sathe-alapon --publish --apply
```

The first import command is a dry run; the second writes one published product, its missing author/profile assets and links existing publisher/categories. It skips existing products by normalized title, English name, slug or SKU and preserves existing records/uploads. The last command can be rerun safely. A conflicting asset filename stops before writes.

This data-only import does not require an API restart. Any other pending source deployment on the same branch retains its own build/restart requirements. Never reset/clean the VPS checkout.

## Verification

- All 17 sample pages rendered and inspected; source/sample extracted text and page dimensions match for every page.
- Real importer and compiled schemas exercised in a disposable loopback MongoDB database: draft/published dry runs, exact price/cost/stock, author/image/PDF linkage, published apply, duplicate-safe rerun and preservation of existing products/publisher.
- Actual storefront SEO renderer checked for the custom title, canonical, search description, social cover, Book/Product data and ৳430 in-stock BDT offer; no unverified ISBN/rating emitted.
- API build and product SEO regression checks passed. Repository lint remains blocked before linting by its existing all-files-ignored configuration.
- Live publication subsequently verified read-only on 1 December 2026: the expected slug is published with quantity 20, the Amol Books publisher and both categories. The duplicate-safe import commands remain above for reference; local checks did not create the live product.
