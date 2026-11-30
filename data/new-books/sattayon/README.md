# Sattayon catalogue import

Prepared 30 November 2026 from the owner's shared publisher assets and the complete 70-entry Rokomari publisher listing, both Wafilife publisher pages and the official publisher catalogue. **87 listings are included; এক নজরে কুরআন (Rokomari 449989) is excluded.** The thirteen Sattayon collections contain only the named component books; none includes the excluded book. Multi-copy offers are separate listings, with their copy counts in the title.

Open `REVIEW.html` for covers, descriptions, authors, categories, all prices and clickable sample PDFs. `catalog.csv` provides the same catalogue as a spreadsheet. `manifest.json` records sources, checksums, PDF page counts and compression sizes. These review files include internal costs and are not storefront pages.

## Prices and inventory

- Retail/MRP: the exact source list price, checked against publisher details where supplied.
- Customer price: the verified Rokomari/Wafilife sale price or the publisher’s regular customer price where no retailer listing was available. Other shops' temporary discounts and gifts are not imported.
- Cost: **MRP × 0.57**, rounded to two decimal places, giving the owner's specified **43% wholesale discount**. For example, MRP ৳330 → cost ৳188.10. This does not set the customer discount to 43% or change the publisher's global wholesale setting.
- Stock: **20 per listing**, including 20 complete packs for a multi-copy offer. Page counts describe each book; combined collections add the component page counts. Publisher-supplied page counts take precedence where retailer counts differ.

## Assets and profiles

All 87 listings have compressed WebP covers and sample PDFs. The planner preview is made from the publisher-provided sample images; other previews use the supplied short PDFs or Wafilife’s displayed sample pages. Publisher Drive and official publisher artwork are used where available; বিশ্বাসের স্বাধীনতা uses Wafilife's cover. Combined cover images show the actual component books. Wraparound artwork is cropped to its front panel. Watermarks/credits on sourced previews are retained.

Standalone sample assets total 53.9 MB, versus 112.3 MB for their original PDF/image sources: **52.0% smaller**. Repeated samples share a filename; the thirteen collections combine their components. PDF page counts are preserved. Large illustrated pages were resized and recompressed; representative text, Arabic and illustrations were rendered and visually checked. Already small PDFs were retained when further compression increased their size.

20 new author profiles are prepared with factual biographies or clearly identified publication-based introductions. Existing profiles remain untouched. Verified portraits are supplied for আব্দুল হাই মুহাম্মদ সাইফুল্লাহ، আলী আবদুল্লাহ، হাফিজ আল মুনাদী، স্টুয়ার্ট রিচি، আর্নেস্ট জুঞ্জার، অস্টিন ক্লেওন. The Hujur Hoye team uses its verified publisher-supplied team logo. A book photograph used for Adil Morshed on the publisher site was not treated as a portrait. Per the owner’s instruction, photos remain blank for:

- আবিদ ইকবাল
- হোসাইন-এ-তানভীর
- জামিলা হো
- মুহাম্মাদ জাভেদ কায়সার রাহিমাহুল্লাহ
- শাইখ ওয়াজদি গুনাইম
- মাওলানা সালেহ আজাদী
- ফারায উদ্দীন ফারহান
- আদিল মোর্শেদ
- শাইখ ড. মুহাম্মাদ ইবনু ইবরাহীম নাঈম (রহিমাহুল্লাহ)
- মাওলানা আফজাল ইসমাঈল
- মুফতি মুজাহিদুল ইসলাম
- হামিদ সিরাজী
- আশরাফুল আলম সাকিফ

Eight categories are created only if missing: গল্প ও উপন্যাস, প্যারেন্টিং, ইসলামি গবেষণা ও প্রবন্ধ, স্বাস্থ্য ও জীবনযাপন, ইসলামি বিধি-বিধান, বিজ্ঞান ও প্রযুক্তি, রম্যরচনা, ইতিহাস ও যুদ্ধ. Existing suitable categories and canonical author names are reused, including known spelling variants. Translators are recorded in the product translator field.

## VPS import

This package has **not** written to the production database. Use the existing VPS workflow from `/home/amolbooks`:

```bash
cd /home/amolbooks
AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh
node scripts/import-books.cjs sattayon --publish
node scripts/import-books.cjs sattayon --publish --apply
```

The first importer command is a dry run. The second adds missing books as published products using the VPS's `api/.env` and compiled API schemas. Existing products matching normalized title, English title, slug or SKU are skipped without updates. Existing authors/publisher/categories are linked without edits. Uploaded files are never deleted or overwritten; a filename with different bytes stops the import. Rerunning resumes by skipping entries already present. Do not run concurrent imports. The default for other import sets remains draft unless `--publish` is explicitly supplied.

No npm install, API source change or service restart is required for this catalogue import. If an earlier code release is still pending, deploy/build that release separately using its instructions. Never use `git clean`, `git reset --hard` or `git stash -u` on the VPS.

## Checks

```bash
node scripts/check-sattayon-import.cjs
```

Uses a disposable, uniquely named local Mongo database and temporary upload directories. Checks all 87 listings, the excluded book, exact money values, quantity, references, preserved existing entities/uploads, dry-run behavior, collision rejection, duplicate-safe reruns and the default draft behavior. It makes no production requests or writes. API build passes; repository lint is blocked before linting by its existing all-files-ignored ESLint configuration.

## Coverage notes

The official publisher catalogue was checked in full (67 entries, including the excluded Quran book). Additional older titles and the planner were verified against the shared publisher files. ডাবল স্ট্যান্ডার্ড ২.০ is already available on Amolbooks (product 6a1efbaff058f72902499113), so it is skipped, including its publisher spelling variant ডাবল স্ট্যাণ্ডার্ড-২.০. Retailer collections mixing books from other publishers are outside this publisher import. অ্যান্টিডোট is a separate older title and is included with its own verified cover, author and sample; it is not merged with রবের আশ্রয়ে. An unrelated/misfiled আল-হুরূফুল মুকাত্তাআত PDF inside a থামুন folder was not attached to that product.

Publisher printed/official credits corrected retailer errors for নবিজির পরশে (ইমাম ইবনু রজব হাম্বলি) and পরিমিত খাবার গ্রহণ (শাইখ আব্দুল মালিক আল কাসিম). Existing profiles remain unchanged. Remaining unavailable biographical details are not invented.
