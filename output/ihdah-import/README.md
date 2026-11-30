# Ihdah Publication import

The self-contained `import-ihdah-books.cjs` includes nine covers and eight compressed sample PDFs. It uses the existing `api/node_modules`, `api/dist` schemas and production settings from `api/.env`. No install or API build is needed.

Pull the package from its dedicated branch on the VPS. The current checkout includes earlier application releases, so this command selects only the Ihdah artifacts; it preserves the VPS's application code and full-release marker. The safe-pull helper still snapshots uploads first. Loading the helper from Git avoids replacing the VPS's own script.

```sh
set -euo pipefail
cd /home/amolbooks
git fetch origin codex/ihdah-book-import
git show FETCH_HEAD:scripts/vps-safe-pull.sh | AMOL_REPO_ROOT="$PWD" AMOL_DEPLOY_BRANCH=codex/ihdah-book-import AMOL_DEPLOY_SCOPE=ihdah-import bash
node output/ihdah-import/import-ihdah-books.cjs
```

From the VPS project root, preview first:

```sh
cd /home/amolbooks
node output/ihdah-import/import-ihdah-books.cjs
```

Add missing listings, published with quantity 20:

```sh
node output/ihdah-import/import-ihdah-books.cjs --apply --quantity 20
pm2 restart amolbooks-api
```

The owner requested quantity 20 for all nine new books, including পুরুষের ফরজ ইলম. Retailer availability is retained as source information and does not override Amolbooks stock. `--quantity` can explicitly select a different quantity, including zero. Use `--apply --draft` to create unpublished drafts instead. The normal import skips existing products without changing their prices, descriptions, stock or PDF links. Repeating the normal import does not change stock on books imported previously.

To attach the two newly supplied samples to the already imported নামাজ হৃদয়ের প্রশান্তি and পথচলার পাথেয়, use this PDF-only mode after pulling the updated package:

```sh
node output/ihdah-import/import-ihdah-books.cjs --attach-samples
node output/ihdah-import/import-ihdah-books.cjs --attach-samples --apply
pm2 restart amolbooks-api
```

The first command previews; the second updates only `pdfFile` on the two verified live product IDs. It checks publication/title matches, stops before writes if either product has a different PDF, uses an atomic empty-field guard, and skips an already attached matching file. No products or authors are created in this mode. Stock remains 20, and other fields stay intact. A receipt with previous PDF values and new paths is saved in `api/backup/ihdah-import/`.

The package-only pull leaves the current code revision, Sunday rollback branch and full-release marker unchanged. Importing writes new catalogue records and asset files to the shared production database/storage. A later code rollback does not undo those records: the imported books remain. The optional PDF-only mode changes just the two requested PDF fields. Orders, users and settings are not rewritten. Restarting the API only refreshes catalogue caches; it briefly restarts that process.

Alternatively, upload only the standalone file to the project root and run `node import-ihdah-books.cjs` there.

The script uses the existing publisher and category records, reuses author spelling variants, creates only missing authors, and applies the saved publisher wholesale discount when present. Without that rule it leaves cost price unset. The receipt with inserted IDs and asset paths is saved under `api/backup/ihdah-import/`. Files use content hashes and are never overwritten. Run from the production root, not `api/`.

| Missing listing | Printed price | Selling price | Printed pages | Sample PDF pages |
|---|---:|---:|---:|---:|
| মজলুম সাহাবি | 240 | 180 | 136 | 19 |
| সাহাবিদের ইসলাম গ্রহণ | 560 | 420 | 320 | 29 |
| ঝরে যাওয়ার আগে | 350 | 263 | 184 | 13 |
| মুমিনের উত্তম চরিত্র | 240 | 180 | 124 | 14 |
| সাহাবিদের শাহাদাত বরণ | 440 | 330 | 238 | 17 |
| নবিজির সীরাহ ১-২ খণ্ড | 980 | 735 | 562 | 46 |
| নামাজ হৃদয়ের প্রশান্তি | 120 | 90 | 53 | 13 |
| পথচলার পাথেয় | 180 | 135 | 96 | 13 |
| পুরুষের ফরজ ইলম | 690 | 518 | 400 | Unavailable |

Prices are BDT. The first eight printed prices and page counts follow the supplied publisher sheet; the two Seerah volumes are sold together, matching Rokomari and Wafilife (490 + 490 BDT, 284 + 278 pages). The publisher sample PDF contains excerpts from both volumes. পুরুষের ফরজ ইলম is an additional Rokomari listing outside the publisher sheet and was marked unavailable when checked.

Six PDFs and five cover originals came from the publisher's Drive links. The owner supplied the two additional PDFs for নামাজ হৃদয়ের প্রশান্তি and পথচলার পাথেয়. The other four covers use Rokomari's supplied images with their existing markings preserved. Cover files were encoded as WebP for serving. No PDF pages or watermarks were removed. Only পুরুষের ফরজ ইলম still has no sample. Short Bengali descriptions were written from verified summaries and metadata; the two titles without a source summary have factual metadata-only descriptions.

All six PDFs were compressed on 2026-11-30. Their total size decreased from 13,452,783 to 5,811,806 bytes (56.8%). The Seerah sample decreased from 7.73 MB to 2.47 MB; মুমিনের উত্তম চরিত্র decreased from 2.83 MB to 0.55 MB. The other four retain their searchable text and vector content through lossless optimization. The two originally outlined, non-searchable PDFs use 300 DPI page images; any color pages are retained. All PDFs are linearized for progressive web loading when the server/viewer supports it. Original files remain in `tmp/ihdah-import/publisher-assets/`; optimized copies are in `output/pdf/ihdah-samples/`, with sizes, hashes, methods and verification in `compression-report.json`.

The two owner-supplied, outlined PDFs were also compressed at 300 DPI and linearized. নামাজ হৃদয়ের প্রশান্তি decreased from 3,096,775 to 614,636 bytes; পথচলার পাথেয় from 3,051,828 to 635,132 bytes. Both retain 13 pages. Their combined reduction is 79.7%. All 26 new source/output pages were rendered, compared and visually reviewed, including dense Bengali/Arabic and footnotes. The original Downloads files are unchanged. The package and ZIP now contain all eight samples; their combined size is 7,061,574 bytes, versus 19,601,386 original bytes.

The original 138 sample pages were rendered and checked for page count and dimensions. The four lossless files render pixel-for-pixel identically to their originals. The two image-based files were visually inspected, and source/compressed ink matches within two screen pixels at 96 DPI on every page. Original searchable text is unchanged in all four searchable source documents. The updated importer embeds the verified optimized bytes and new content hashes. Use `--attach-samples --apply` to add the two supplied samples to existing products; a normal import still skips existing records.

Retailer promotional bundles are omitted: the import covers the individual books and the two-volume Seerah set. It does not create repeated bundles of the same books. Existing Amolbooks Ihdah listings were preserved, including the existing জীবন ও চরিত্র গঠন বান্ডেল.

Checked 2026-11-30 against the live Amolbooks catalogue (470 products, 14 Ihdah listings), [Rokomari](https://www.rokomari.com/book/publisher/17978/ihdah-publication), [Wafilife](https://www.wafilife.com/cat/books/publisher/ihda-publication), and the [publisher sheet](https://docs.google.com/spreadsheets/d/1HmTBwX9enZcoZLU7gkKmFun91seN5hmeycCfDFfNFro/edit). Per-book and asset sources are in `catalog-review.json`.

Validation: disposable MongoDB checks cover all nine products/eight samples against current and Sunday rollback schemas, duplicate names/ISBN/Seerah variants, preserved existing rows and uploads, author reuse, checksums, wholesale costs, stock/draft modes, PDF-only attachments, conflicting existing samples and reruns. API build passed. Lint is blocked by the repository's existing configuration that ignores all configured input files. A fresh public catalogue check found 479 products, including the nine imports; the two targets have quantity 20 and no PDF. Live attachment has not been run from this workspace because VPS SSH rejects its available credentials.
