# CURRENT_WORK

## Abdullah Jahangir collection digits and motion preview (2026-12-13)

- Release prepared on `codex/jahangir-landing-videos` in an isolated worktree. Only this collection’s snippet/media, the two focused main-source additions, deployment helper/installer/check and task documentation are included. The new `jahangir-landing` safe-pull scope integrates into the current VPS main source with a backup instead of replacing it, and preserves uploads, database backups, compiled storefront, unrelated local source and the full-release marker. Deployment instructions are in `gtm-snippets/JAHANGIR_LANDING.md`. API build, snippet syntax, helper shell syntax, isolated scoped-pull tests and existing Ihdah scope checks passed; lint retains the existing ignored-source failure. The original dirty checkout and its unrelated work remain intact.

- Copy follow-up: changed hero and mobile delivery banners to “আজকে অর্ডার করলেই 155 টাকা ডেলিভারি চার্জ সম্পূর্ণ ফ্রি”, using English digits as previously requested. The six-book condition and conditional mobile visibility remain intact; this copy edit does not alter delivery pricing or configure an offer expiry.
- Follow-up: moved motion out of the hero into a three-card row directly after it and before the existing discussion section, at the user’s annotated position. Original six-cover hero grid is restored. New shots from the same source are 9–13s (full stack), 30–34s (cover reveal) and 70–74s (page turning). Each is exactly 4s, silent H.264 Main 288×512, 16 fps, two-pass 110 kbps / 150 kbps peak and faststart: 54,080 / 55,891 / 58,072 bytes, 168,043 bytes combined. Three JPEG posters add 37,244 bytes; entire gallery payload is 205,287 bytes. Removed only the superseded generated v1 clip/poster; original footage remains intact.
- Added the requested “155 টাকা ডেলিভারি ফি ফ্রি তে দিচ্ছি” copy, keeping English numerals and stating the six-book condition. Hero copy and the existing full-set-only mobile banner do not change actual delivery/order logic. The existing ৳3,020/৳1,999/৳1,021 comparison now has a larger current price and a dynamically derived “প্রায় 34% ছাড়” label. Shipping saving is separate from the book discount; no invented deadline or discount calculation is submitted to the backend.
- Gallery videos AND posters now wait until visible; videos pause offscreen/background, reduced-motion users see posters, and dynamic route cleanup removes all media sources. Follow-up API build, lint attempt (same pre-existing ignored-source failure), syntax, diff whitespace, all media decodes/metadata/faststart, and Chrome checks at 320/390/768/1440px passed. Selection totals, conditional delivery banner, discussion preservation, looping and SPA cleanup/remount passed. At simulated 400 kbps / 400 ms latency, no gallery media was requested before scrolling and all three clips started 3.5s after reaching the row. Evidence: `tmp/jahangir-landing/verification-v2.txt`, `three-videos-mobile.png`, `three-videos-desktop.png`, `offer-mobile-v2.png`.
- Full cold-load measurement on that same slow connection remains 25.8s to the offer price, with tracking blocked; this is not a production PageSpeed score or a claim that the whole landing page is fast. The native main bundle alone transfers ~384 KB compressed (~1.65 MB decoded), followed by native route/catalogue work. New gallery media contributes zero bytes before scrolling. The user was told this limitation. Further large improvements require changing the collection’s native startup path or delivering it independently of Angular; compiled bundles were not patched. Cold-load evidence: `tmp/jahangir-landing/cold-slow.json`.
- Read-only preview helper now compresses its generated HTML and correctly forwards `/storefront-catalog/` to the actual local API instead of accidentally returning the preview HTML; these `/tmp` helper fixes are not application source changes. Preview remains on localhost:3005; deployment is still pending working VPS access.

- Added `gtm-snippets/collection-jahangir-polish.html`, scoped to `/product-list?collection=abdullah-jahangir` and the existing `#ab-jahangir-books` widget. Converts displayed Bengali numerals to English in prices, savings, summaries, delivery copy, counts, page numbers, phone text and accessible labels, including later selection/checkout updates. Leaves form values, links and order calculations owned by the existing widget. Uses a scoped, batched observer that disconnects during its own updates.
- Added a portrait silent looping preview beside the existing six hero covers. Selected source `20261125_174857.mp4` at 9–13s after inspecting the footage. Original Downloads video is untouched. `storefront-assets/abdullah-jahangir/collection-preview.v1.mp4` is exactly 4s, 360×640, 18 fps, silent H.264 Main, two-pass 160 kbps, yuv420p and faststart: 78,105 bytes. JPEG poster is 25,259 bytes (103,364 bytes combined). The existing 46-second discussion video remains intact. Playback starts only when visible; pauses offscreen/background and on SPA exit; reduced-motion users retain the poster.
- Added only this snippet's loader entry and its collection-scoped static media route to `api/src/main.ts`, preserving existing unrelated changes. API_BASE is the local/private/tunnel origin plus `/api`, otherwise `https://apisub.amolbooks.com/api`. Media supports byte ranges and immutable one-year caching. No compiled UI/admin files, runtime uploads, production records or GTM settings were edited.
- Verification: API build, snippet syntax, diff whitespace, full video decode, stream/duration metadata, faststart placement, actual API HTTP 200/206 and media/cache headers passed. Chrome checks passed at 320/390/768/1440px: English digits after selection changes, correct restored ৳1,999 total, six covers and discussion video preserved, silent autoplay/looping, no horizontal overflow, offscreen pause/resume, dynamic text normalization, SPA cleanup/remount and reduced-motion poster. Screenshots and verification log: `tmp/jahangir-landing/`. `npm run lint` remains blocked before linting because all files in the configured source glob are ignored.
- Read-only review preview: `http://localhost:3005/product-list?collection=abdullah-jahangir`. Because this checkout lacks the newer production collection widget, `/tmp/amolbooks-jahangir-preview.cjs` serves a freshly fetched production document with only the new snippet inserted, proxies public GET/HEAD reads, serves the new local media, and rejects writes. Browser verification also blocked tracking and non-GET/HEAD requests. API on localhost:3004 uses the pre-existing process-only video-preview database preload and tracking kill switch to verify actual source integration.
- Not published, committed or pushed. Read-only SSH connection to the documented VPS again rejected the available key; working deployment access was requested. Integrate just the new snippet, collection media and two focused `main.ts` additions into current production source, then use `scripts/vps-safe-pull.sh` and build/restart the API. Do not deploy the unrelated dirty checkout.



## Campaign-to-product pairing and product ROAS (2026-12-08)

- Preview follow-up: dev server started on `http://localhost:3000` in watch mode with `AMOL_DISABLE_TRACKING=1` and a process-only `/tmp/amolbooks-local-dev-db.cjs` preload targeting the existing local `amolbooks` MongoDB. The Profit & Growth page returns HTTP 200 with the campaign snippet/range hook injected, and the browser's existing admin session successfully displays the new section. Local database has 34 products, no orders and no Meta spend, so the preview correctly shows an empty campaign report. Opened the real dashboard in the in-app browser; the raw snippet file is not a standalone preview. Log: `/tmp/amolbooks-dev-server.log`. No production data or credentials were changed.
- Added “Campaigns & product ROAS” above Product performance in Profit & Growth. Existing daily Meta sync already stores campaign/ad-level spend; the panel now lets an admin pair each synced campaign with one product or special package, save or clear that pairing, and reuse it across date ranges and browsers. Pairings apply to historical dates too. Multiple campaigns paired with the same product have their spend combined into one product result, avoiding repeated credit for the same product's sales.
- Results show combined campaign spend, distinct valid orders containing the selected product, units, merchandise revenue, ROAS, cost per order, delivered orders and delivered ROAS. They use orders created in the selected Dhaka dates, across all order sources; cancelled/returned/refunded orders and marked gift lines are excluded. Repeated lines/quantities count as one order per product. Mixed baskets contribute only the selected product's proportional share of the final order merchandise total, after shipping and partial refunds; order discounts are reflected. Packages are matched as order lines, without expanding component books. Missing prices/totals/quantities remain unavailable. These are explicitly product-based estimates, not click attribution or profit.
- GET/POST `/api/meta-ads/campaign-products` are restricted to admin/super-admin. Inputs validate real dates, known synced campaign IDs and existing product/package IDs. Saved names preserve historical results for removed products. Missing campaign-spend days, manual unallocated daily spend, currency mismatch or unreconciled breakdowns disable ROAS/cost ratios until the selected range is synced. Confirmed API zero-spend days count as covered.
- UI source is `gtm-snippets/campaign-products.html`, injected at request time by the existing custom-page middleware. It follows panel date changes and Meta refreshes, rejects stale responses, escapes names and surfaces load/save failures. API_BASE uses the current localhost origin, otherwise `https://apisub.amolbooks.com/api`. No runtime upload HTML or compiled UI/admin was edited for this change; pre-existing user changes remain intact.
- Verification: API build passed. Disposable MongoDB, actual MetaAdsModule/guarded HTTP and Chrome checks in `scripts/check-campaign-products.cjs` passed for aggregation, saved/reassigned/cleared pairings, reload persistence, date boundaries, mixed baskets/refunds, quantities, losses/gifts, packages, missing/zero data, permission denial, failed saves, escaping and 320/390/768/1440px layout. Existing package and publication product-dashboard checks and `git diff --check` passed. Lint still stops before checking files because the existing ESLint configuration ignores the full source glob. Browser screenshots: `tmp/campaign-products/desktop.png` and `mobile.png` (fixture data). Browser check used Playwright installed only under `/tmp/amolbooks-campaign-check`; rerun with `NODE_PATH=/tmp/amolbooks-campaign-check/node_modules node scripts/check-campaign-products.cjs` after building.
- Release prepared on `codex/campaign-product-roas`; production deployment is pending. No live Meta request or production mapping/order write was made. Deploy via `AMOL_DEPLOY_BRANCH=codex/campaign-product-roas bash scripts/vps-safe-pull.sh`, rebuild the API and restart `amolbooks-api`. Then select a period, Sync Meta, choose products in the new section and Save.

## Owner-supplied Ihdah PDFs and existing-product attachment (2026-11-30)

- Compressed the supplied 13-page samples without changing the original Downloads files: নামাজ হৃদয়ের প্রশান্তি 3,096,775 → 614,636 bytes (80.2% smaller), পথচলার পাথেয় 3,051,828 → 635,132 bytes (79.2% smaller), 79.7% combined. Both use 300 DPI page images for already outlined/non-searchable content, preserve any color content, and are linearized. Rendered all 26 source/output pages, checked page counts/dimensions/ink overlap, and visually inspected contact sheets and dense Bengali/Arabic footnotes. Two isolated antialiasing pixels on one page fall outside the two-pixel overlap tolerance; the relevant source/output detail was inspected and remains readable.
- A fresh public catalogue read found 479 products and confirmed that both target books are already live at quantity 20 without PDFs. Pinned the new samples to নামাজ হৃদয়ের প্রশান্তি `6b0d2e2170784f8d468d632d` and পথচলার পাথেয় `6b0d2e2170784f8d468d6334`, with publication and title checks. Source IDs remain 571479 and 573419. The package now includes eight PDFs/164 sample pages; only পুরুষের ফরজ ইলম lacks a sample. Updated the standalone payload, checksums, provenance, compression reports and ZIP. The original six compressed PDF bytes are unchanged.
- Added `--attach-samples` to the existing importer: without `--apply` it previews; with `--apply` it attaches only the two supplied PDFs to the verified existing product IDs. It preflights both targets, rejects an existing different PDF before writes, uses an atomic empty-PDF filter, skips identical attachments on reruns, and writes receipts under `api/backup/ihdah-import/`. Only `pdfFile` is changed; price, quantity, stock, descriptions, timestamps and unrelated records remain intact. This mode does not create products or authors. Normal imports continue to skip existing books and use quantity 20 for new titles.
- Current-schema and Sunday-rollback-schema disposable MongoDB checks pass for all nine normal imports/eight PDFs plus the two PDF-only attachments, complete other-field preservation, different-publication decoy, conflicting existing PDFs, dry run, checksums and idempotent reruns. API build, package-only pull and syntax/diff checks pass. API lint remains blocked by the existing all-files-ignored configuration.
- Direct VPS access still rejects available SSH credentials for root and amolbooks, and Terminal computer control is unavailable. No production PDF links were changed from this workspace. Push the prepared update on `codex/ihdah-book-import`, pull it with the existing scoped helper, then run `node output/ihdah-import/import-ihdah-books.cjs --attach-samples --apply` and refresh the API cache. The Sunday rollback branch is not modified.

## Ihdah quantity 20 and Sunday rollback compatibility (2026-11-30)

- Owner requested quantity 20 instead of zero. Both the CLI default and importer default now insert all nine missing titles with quantity 20, including পুরুষের ফরজ ইলম; retailer availability remains provenance rather than an Amolbooks inventory restriction. Explicit `--quantity` values, including zero, remain supported. Existing products are still skipped without stock changes, so this does not update a book already imported with the old script. Repacked the standalone file and checksums; cover/PDF bytes are unchanged.
- Validated the complete isolated MongoDB import twice: with the current compiled schemas and with the Sunday rollback branch's compiled schemas extracted from `cf9da30ecdd839c4debd2250647b37fad4794e7f`. Both runs pass new-book quantity 20, existing product/upload preservation, prices, author aliases, wholesale costs, draft mode and idempotent reruns. The schema fixture uses only files under `tmp/ihdah-import/sunday-compatibility/`; the rollback worktree and branch are untouched.
- Strengthened the package-only pull test to assert unchanged HEAD and rollback-branch refs as well as its existing release-marker/application/upload/backup protections. The safe-pull test, syntax/diff checks and API build pass. API lint remains blocked by the existing all-files-ignored configuration. Only the Ihdah branch is being updated; no production writes were performed.
- Explained that Git branches and the shared MongoDB are independent: importing adds catalogue records/assets; subsequently deploying Sunday code does not undo those additions. API restart for cache refresh briefly restarts the process. The command remains a scoped package pull followed by `node output/ihdah-import/import-ihdah-books.cjs --apply --quantity 20`.

## Ihdah package Git release (2026-11-30)

- Prepared the focused `codex/ihdah-book-import` branch containing the standalone importer, all six optimized PDFs and ZIP, provenance/checksums, validation scripts and only the Ihdah work-log entries. Other uncommitted work remains excluded. The branch retains the checkout's prior release history; it is not a full application deployment.
- Added the explicit `AMOL_DEPLOY_SCOPE=ihdah-import` mode to `scripts/vps-safe-pull.sh`, plus `AMOL_REPO_ROOT` for running the fetched helper through stdin. This mode copies only the Ihdah artifact directories and importer/check script, retains the normal upload snapshot, skips other additions/updates/deletions, and exits before application-build restoration or advancing the full release marker. Unknown scopes are rejected. The default full deployment behavior is unchanged.
- `node scripts/check-ihdah-safe-pull.cjs` passed in disposable local Git fixtures: dry-run write prevention, package-only copying, preserved VPS-local application edits, uploads, database backups, unrelated deleted files, full release marker, upload snapshot, rerun and invalid arguments/scopes. Shell syntax and focused diff checks pass. The importer and PDF checks from the preceding entries remain applicable. No live import has been executed; new book quantities default to zero.

## Ihdah sample PDF compression (2026-11-30)

- Compressed all six prepared publisher sample PDFs and rebuilt `output/ihdah-import/import-ihdah-books.cjs` to embed the optimized versions. Total PDF bytes decreased from 13,452,783 to 5,811,806 (56.8%); Seerah 7,726,252 → 2,470,184 bytes and মুমিনের উত্তম চরিত্র 2,829,187 → 554,726 bytes. The standalone importer decreased from 19,530,062 to 8,724,266 bytes. Updated per-asset checksums/provenance and the import README; book data, pricing and stock behavior are unchanged.
- Preserved publisher originals under `tmp/ihdah-import/publisher-assets/`. Final compressed PDFs and the compression report are under `output/pdf/ihdah-samples/`; ZIP delivery contains all six with readable names. Four searchable PDFs use lossless stream/object compression with their text and vector content retained. Two already outlined/non-searchable PDFs use 300 DPI page images, preserving color pages if present. All six are linearized for progressive loading where supported. No pages or markings were removed.
- Rendered all 138 source/output pages, checked page counts and original mixed Seerah page sizes, and compared original/output content. The four lossless PDFs have identical extracted text and pixel-identical 96-DPI renders. The two image PDFs were visually inspected (all-page contact sheets and full-size dense Bengali/Arabic pages); every page's source/output ink overlaps within two screen pixels at 96 DPI. Final PDF bytes are verified against what the updated importer embeds.
- Production remains unchanged. If the user has already run the previous importer, its existing-book skip behavior will not replace PDF links; updating those live links needs a separate narrowly scoped step. The current artifact is ready for a new import. No runtime uploads, API source or compiled frontend/admin files were manually edited.
- Verification after repackaging: the disposable MongoDB importer checks pass with all six compressed PDFs, the nine books' non-PDF metadata matches the previous package, the six embedded PDFs match the verified output bytes, API build passes, and targeted diff/syntax checks pass. API lint is still blocked by the existing all-files-ignored configuration. Temporary PDF tools were installed only under the task's `tmp/ihdah-import/pdf-tools/`, not the API or bundled runtime dependencies.

## Missing Ihdah Publication books (2026-11-30)

- Compared the live 470-product Amolbooks catalogue (14 Ihdah listings: 13 books and one bundle) with the Rokomari and Wafilife publisher catalogues. Prepared nine missing listings: মজলুম সাহাবি, সাহাবিদের ইসলাম গ্রহণ, ঝরে যাওয়ার আগে, মুমিনের উত্তম চরিত্র, সাহাবিদের শাহাদাত বরণ, নবিজির সীরাহ ১-২ খণ্ড, নামাজ হৃদয়ের প্রশান্তি, পথচলার পাথেয়, and পুরুষের ফরজ ইলম. Retailer bundles are excluded to avoid repeated combinations of the same books. Existing records, including metadata errors observed during research, were not edited.
- User supplied the Ihdah publisher spreadsheet `1HmTBwX9enZcoZLU7gkKmFun91seN5hmeycCfDFfNFro`, including publisher Drive links. Used publisher printed prices, ISBNs and page counts where available, correcting retailer page counts for four listings. Seerah is a combined two-volume listing (490 + 490 BDT; 284 + 278 pages). পুরুষের ফরজ ইলম is only listed on Rokomari, unavailable there, and outside the supplied publisher sheet.
- `scripts/import-ihdah-books.cjs` is the source template. The standalone `output/ihdah-import/import-ihdah-books.cjs` embeds all metadata, nine WebP covers and six unchanged original publisher sample PDFs, requiring no download/install on the VPS. Five cover originals come from the publisher Drive; four use Rokomari images with markings preserved. No watermark removal. No samples found for নামাজ হৃদয়ের প্রশান্তি, পথচলার পাথেয় or পুরুষের ফরজ ইলম. Source/asset checksums, per-book provenance and limitations are in `output/ihdah-import/catalog-review.json` and its README. Research/download intermediates remain under `tmp/ihdah-import/`; do not track runtime uploads.
- User requested a JS file they can run on the VPS instead of admin login. Run from `/home/amolbooks`: `node import-ihdah-books.cjs` previews without writes; `--apply` inserts only missing titles with published status and quantity 0. `--quantity 30` is an explicit stock option for source-available titles; the unavailable পুরুষের ফরজ ইলম always stays at zero. `--draft` creates drafts instead. No actual inventory quantities are inferred from retailer stock. Existing products are never updated or deleted. Normalized Bengali/English titles, aliases, ISBNs and separate Seerah volumes guard against duplicates; the existing unique slug index is required for writes. Reuses publisher/category/author records, applies the saved wholesale discount when set, otherwise leaves cost unset. Content-addressed uploads use exclusive create and checksum checks. Inserted IDs and file paths are journaled under `api/backup/ihdah-import/`; restart the API after applying to refresh caches.
- `node scripts/check-ihdah-import.cjs` passed in disposable MongoDB: dry-run write prevention, all nine products against actual schemas, existing product/upload preservation, duplicate/ISBN/Seerah handling, author aliases, embedded checksums and written assets, wholesale/manual costs, quantity/draft modes and idempotent reruns. All six publisher PDFs were rendered and visually inspected, including both Seerah volumes in its 46-page sample. All nine final covers were visually reviewed. API build and targeted syntax/diff checks passed. API lint remains blocked by the pre-existing all-files-ignored ESLint configuration.
- No production database or uploads were changed, and nothing was committed/pushed/deployed. The 19 MB standalone file must be uploaded to the VPS and run by the user. Existing unrelated work was preserved. No frontend/admin source or GTM changes were needed.

## Profit dashboard special-package contribution (2026-11-19)

- Reproduced the reported unavailable contribution with a mixed ordinary-book + “সফল উদ্যোক্তা বান্ডেল” order lacking historical cost snapshots. Decision analytics looked up all order-line IDs only in Product; special-package IDs never resolved, so their missing COGS disabled contribution for the entire period.
- Registered SpecialPackage in DashboardModule. Decision analytics now resolves unmatched IDs against special packages, populates component product costs, and totals cost × component quantity for one package. The existing calculation then multiplies by ordered package quantity and consistently uses this estimated cost in summary, profit bridge, trend, comparison, source and product contribution. Saved `costPriceAtOrder` still wins. Empty packages, deleted components and missing/invalid component costs remain unavailable; explicit zero cost is valid. No order data is rewritten.
- Added `scripts/check-profit-dashboard-packages.cjs`: reproduced the pre-fix failure (`null` contribution instead of ৳475.50), then passed mixed-order arithmetic, package/component quantities, profit bridge, comparison-only package lookup, snapshot priority, ordinary-book behavior, missing costs, deleted packages and zero-cost cases. Existing publication/filter check and API build pass. `npm run lint` still fails before linting because the existing configuration ignores the entire source glob.
- Prepared the focused dashboard fix for `codex/prod-release-20260926`; not deployed or verified against production orders. On the VPS use `AMOL_DEPLOY_BRANCH=codex/prod-release-20260926 bash scripts/vps-safe-pull.sh`, rebuild the API and restart `amolbooks-api`. Existing unrelated working-tree changes, including the publication/filter work, are excluded from this release commit and preserved locally.

## Security and startup fixes release (2026-10-17)

- Prepared the admin signup, password reset and product startup flash fixes for `codex/prod-release-20260926`. Unrelated working changes and generated API output are excluded; VPS deployment must rebuild the API from source. Use `AMOL_DEPLOY_BRANCH=codex/prod-release-20260926 bash scripts/vps-safe-pull.sh`, then build in `api/` and restart `amolbooks-api`.

## Product startup SEO-content flash (2026-10-17)

- Confirmed a normal desktop request to the production Quran product page returns the plain SEO `<main><article>` inside `<app-root>`, including the large cover and order link seen in the screenshot. It paints before Angular replaces the root contents; the observed transition does not itself imply a second navigation. The production response does not include the local password-reset bridge, so that bridge cannot cause the production flash.
- Added `gtm-snippets/product-startup-fallback.html` to the existing before-Angular snippet injection. A JavaScript-added document class hides only the direct fallback article while `app-root` lacks Angular's `ng-version`; normal Angular content and no-JavaScript fallback content stay visible. No API_BASE is used (presentation only); compiled storefront/admin files are untouched.
- Validation: `scripts/check-product-startup-fallback.cjs` reproduces the unpatched article visibility and verifies suppression during startup at 375/1440px in Chrome, normal visibility after Angular bootstrap, and readable fallback with JavaScript disabled. API build and `git diff --check` pass; lint remains blocked by the existing all-files-ignored configuration.
- Not deployed. Deploy the snippet and API injection change together using `scripts/vps-safe-pull.sh`, rebuild and restart the API. Production HTML was inspected read-only; the stopped localhost:3117 preview could not be inspected directly.


## Password reset verification (2026-10-17)

- `PUT /api/user/reset-user-password` now requires a username and a backend-issued reset token. Successful phone/email OTP verification returns a cryptographically random, account-bound token with a five-minute expiry. Only its SHA-256 hash is stored; an atomic MongoDB update consumes it before the password is changed, preventing replay and concurrent reuse. Invalid password/username input is rejected before token consumption.
- OTP verification consumes each valid code once and permits at most five guesses per issued code. Codes use cryptographic randomness and are no longer printed to logs. Resending an OTP resets attempts and invalidates earlier reset tokens. Added endpoint throttles for generation, verification and password reset. Existing OTP records work without a data migration.
- Added `gtm-snippets/password-reset-security.html`, injected before Angular by the existing storefront mechanism. Carries the verification response token into the compiled form's reset request, scoped to API origin and username and held only in memory. Production API base is `https://apisub.amolbooks.com/api`; localhost uses its origin, with compatibility for the compiled bundle's production API calls. No compiled storefront/admin files were hand-edited.
- Validation: API build, `node scripts/check-password-reset-security.cjs`, `node scripts/check-admin-signup-security.cjs` and `git diff --check` pass. Password-reset checks launch their own disposable MongoDB and isolated HTTP app; cover missing/invalid/expired/replayed tokens, wrong-account tokens, concurrent reset/OTP verification, OTP expiry/attempt limits/resends, phone/email recovery, legacy records, validation, bcrypt hashing and the storefront bridge. A separate headless Chrome check confirms the real XHR event handoff for phone and email with mock responses. No real SMS/email or production database writes. Lint remains blocked by the existing all-files-ignored ESLint configuration.
- Not deployed. Deploy backend and snippet together through `scripts/vps-safe-pull.sh`, rebuild API and restart. Already-open recovery pages must reload to receive the bridge. If password persistence fails after token consumption, the customer must request a fresh OTP. Other audit findings remain outside this fix.


## Admin signup security (2026-10-17)

- Protected `POST /api/admin/signup` with admin JWT authentication followed by the existing Super Admin role guard. Anonymous callers and every other staff role are denied before the signup service runs.
- Added route-local DTO whitelisting and an explicit persistence allowlist. Server-owned IDs, read-only flags and timestamps cannot be supplied through signup; passwords remain bcrypt-hashed. Preserved the compiled admin form's email, phone and boolean access toggle with validation; access defaults to enabled when omitted by an authorized Super Admin.
- Verification: `node scripts/check-admin-signup-security.cjs` passes using an isolated HTTP app, real JWT/role guards and fake persistence (no database writes). Covers missing/invalid/expired tokens, all denied staff roles, permitted Super Admin creation, invalid role/access/email, field injection and password hashing. API build and `git diff --check` pass. `npm run lint` remains blocked by the existing all-files-ignored ESLint configuration.
- Not deployed. Deploy via `scripts/vps-safe-pull.sh`, rebuild the API and restart its process. Existing accounts are unchanged; review administrator accounts separately for unexpected registrations. Other security findings from the audit remain outside this fix.



## Review pagination (2026-10-08)

- Confirmed Productive Muslim has 18 approved reviews in the production API; the storefront only requests its initial page.
- Updated `gtm-snippets/review-reliability.html` to load the full approved product review list and paginate the native cards in groups of five with accessible numbered controls. Hides reviewer profile photos while preserving review attachment photos and replies. Other review queries remain unchanged.
- Uses the native review API URL (production `https://apisub.amolbooks.com/api`); existing preview upload routing remains intact. No compiled storefront files edited.
- Verification: review reliability and 18-review pagination checks pass; API build passes. Lint is blocked by the existing all-files-ignored configuration. Full browser visual QA was not run.
- Deployment pending: publish the updated GTM snippet or deploy through `scripts/vps-safe-pull.sh` and restart the API to serve the updated injected snippet.


## Customer Manager (2026-10-06)

- Added the purple Customer Manager design as a tracked custom page at `gtm-snippets/customer-manager.html`, served at `/upload/static/customer-manager.html`; the existing order sidebar receives its link at response time. Runtime uploads and compiled admin/storefront files are not edited.
- Added a focused NestJS module with protected, paginated customer summaries, delivered order history and persistent contact logs. Super Admin, Admin and Sales Man can read and save; unauthenticated users and unrelated roles are denied. Staff identity comes from the verified JWT.
- Groups Bangladesh phone variants (including Bengali digits and international prefixes) into one customer; excludes invalid phones, pending/cancelled/refunded/returned/partial deliveries. Filters include books/packages, category snapshots with current-catalog fallback, total spending, individual order value, purchase age, frequency and contact status.
- Provides Call/WhatsApp actions, editable Bengali templates, outcome/channel/notes and optional follow-up dates in Asia/Dhaka. Opening WhatsApp does not send or log automatically. Don't-contact customers are excluded from outreach lists and their contact actions are disabled.
- Page uses existing `co_admin_token` login and production API base `https://apisub.amolbooks.com`; localhost uses its own origin. No external messages were sent.
- Validation: API build and isolated MongoDB/HTTP checks pass for grouping, delivered-only totals, filters, pagination, contact persistence, input validation, opt-out, authenticated staff attribution and allowed/denied roles. Browser checks cover Sales Man visibility, safe text rendering, contact save/history, filter/reset interactions, and 320/390/768/1024/1440px layouts without document overflow. Lint remains blocked by the existing all-files-ignored ESLint configuration.
- Deployment pending: use `scripts/vps-safe-pull.sh`, rebuild the API and restart its process. The page source stays outside `api/upload`, so the safe pull includes it. No new dependency or data migration is required.

## Native-parity production product fallback (2026-09-30)

- Confirmed the requested first screenshot is the successful native Angular product card; reverting the recent fallback would only restore the incomplete two-green-button production state.
- The production fallback now mirrors the native card with linked inline metadata, score and stars, separated price colors, green stock status, bordered summary with “আরও দেখুন”, and stacked blue/green/WhatsApp actions on mobile and tablet.
- Kept the cart-shell and dynamic shipping repairs intact. Added focused coverage for the missing Angular shells, partial native recovery, mobile action layout, and functional product-aware WhatsApp link.

## Production product UI and empty-cart shell repair (2026-09-30)

- Reproduced the live split state: the persisted item appeared in the cart badge and checkout, while `/cart` stayed on Angular's `Your Cart is Empty` shell because its failed resolver never created `.cart-area-main`.
- The shared cart renderer now removes that stale empty state and recreates the missing item list above the existing checkout footer whenever persisted items exist.
- Product fallback actions now match the native storefront's compact blue `Buy Now` and green cart controls instead of stretching two identical green buttons across the panel; empty native metadata labels remain hidden.
- Verification: focused cart-state regression (including the missing production shell), API build, generated storefront asset, and `git diff --check` pass. `npm run lint` remains blocked because the existing ESLint configuration ignores its configured glob.

## Product-detail stock fallback repair (2026-09-29)

- Confirmed the live “প্রোডাক্টিভ মুসলিম” record is in stock (`quantity: 9985`, `stock: 485`) while Angular rendered its failed-resolver `.stock-out` placeholder.
- The existing product hydration fallback now repairs either native stock container, hides empty native metadata labels, and gives fallback purchase controls a complete mobile layout.
- Added focused regression coverage using the exact stock-out and empty-author markup from production.

## Production product-detail hydration repair (2026-09-29)

- Reproduced the deployed blank product card: production catalogue reads were sent to `/storefront-catalog`, but Nginx returned the Angular HTML fallback instead of JSON, leaving the native panel at its `Tk 0` / `Out of Stock` defaults.
- Production catalogue reads now use the published API directly; its CORS policy explicitly allows both `amolbooks.com` storefront origins. Local/private previews keep the same-origin proxy they require.
- Added focused routing coverage for both production storefront hosts. Product-detail, cart-state, catalogue-routing, API build, generated-asset hash, and browser hydration checks pass. `npm run lint` remains blocked because the existing ESLint configuration ignores its configured glob.

## Checkout weight-band delivery charges (2026-09-29)

- Connected checkout delivery pricing to the saved `insideDhakaRules` and `outsideDhakaRules` instead of the flat ৳60/৳75 fallback or the legacy hardcoded per-kilogram formula.
- Product and special-package hydration now includes weight, and website order creation recalculates delivery from current database products and shipping rules instead of trusting the browser-submitted charge.
- Verification: focused shipping/cart checks, server-side normal/package rule checks, API build, `git diff --check`, and live checkout toggling pass. The current 2.01–3kg cart shows ৳100 inside Dhaka and ৳115 outside Dhaka. `npm run lint` remains blocked because the existing ESLint configuration ignores its configured glob.

## Mobile cart sticky checkout restoration (2026-09-29)

- Corrected the reversed route guard that removed the existing sticky “অর্ডার করতে এগিয়ে যান” action whenever the cart was open.
- The sticky action is now mounted only on the cart route and continues to use the existing checkout navigation handler and live total label.
- Verification: the focused cart-state check, API build, `git diff --check`, and live mobile cart rendering pass; the sticky action displays the current ৳294 cart total.

## Checkout delivery-option total repair (2026-09-29)

- Traced the stale total to a checkout-wide checked-radio selector: the always-selected parcel-location radio appeared before the delivery group, so both delivery choices resolved to the inside-Dhaka rate.
- Scoped delivery selection and change handling to the actual delivery radio box on both mobile and desktop. The summary now switches between the configured ৳60 and ৳75 rates with the selected option.
- Added a focused regression that rejects checkout-wide delivery selection.
- Verification: focused cart-state checks, API build, `git diff --check`, and a live browser 60→75→60 toggle pass. `npm run lint` remains blocked because the existing ESLint configuration ignores its configured glob.

## Production cart and checkout follow-through (2026-09-29)

- Confirmed the repeated live failures were deployment/version drift plus three cart bridge races: production was still serving an older storefront bundle and missing the same-origin shipping proxy; the bridge could create a fallback footer before Angular rendered its native footer; and a retained login token sent a guest-owned final row through a server-only mutation path.
- Cart controls now claim the stationary pointer release before the compiled storefront can suppress its follow-up click. Mutations remove both the account record (when present) and its persisted guest mirror, including the stale-token/final-item case. An explicitly empty local snapshot is authoritative instead of being mistaken for a missing key, so Angular's stale native storage cannot resurrect the final book on a later SPA navigation; final empty carts reload once into Angular's empty-cart state.
- The temporary cart footer now yields to Angular's nested native footer, and the separate sticky checkout CTA is disabled on the cart route, leaving one continue/checkout action pair.
- Active native product and package rows receive the same compact mobile layout hook, keeping the cover, details, horizontal quantity controls, and line total together; ordinary-row enhancement no longer removes the package hook.
- Failed account mutations no longer discard the guest mirror and pretend the removal succeeded. Checkout repairs delivery option labels on desktop as well as mobile, and the server's zero-charge safeguard restores both configured base shipping and any applicable outside-Dhaka weight surcharge.
- Added focused regression checks for guest-owned deletion with a retained token, failed account mutations, nested-footer reconciliation, single checkout CTA ownership, desktop delivery labels, and native/package row layout hooks.
- Production still requires deployment of the rebuilt frontend bundle and API proxy/controller before the live site can be considered fixed.

## Local final-cart-item removal repair (2026-09-29)

- Traced the non-responsive final-item trash action to a state-ownership mismatch: localhost cart rows are rendered from the persisted local guest snapshot, but the shared click dispatcher still chose the authenticated server mutation whenever a retained or stale login token existed. The local row therefore waited on unrelated account-cart state and could be repainted instead of being removed.
- Local preview cart controls now mutate their persisted local snapshot immediately, while production keeps the authenticated server mutation path. Local mutations also clear any in-flight authenticated cart override before rendering so it cannot restore the deleted row. Cart operations now use the browser's authoritative click event and claim injected controls at the window capture boundary, before the compiled cart's document handlers can suppress them.
- Added focused regression coverage for the dispatcher decision as well as the existing empty-snapshot and reload protection.
- Verification: the focused cart-state, catalogue-routing, and shipping-persistence checks, API build, and `git diff --check` pass. The rebuilt cart-control bundle is being served by the restarted local API on port 3000.

## Checkout delivery-charge compatibility repair (2026-09-29)

- Traced the remaining zero delivery charge to the compiled checkout's legacy `setting/get-delivery-charges` request. That route no longer exists (404), while the current `shipping-charge/get` endpoint returns the configured ৳60/৳75 values.
- Mapped only that legacy public read to the existing same-origin shipping proxy, preserving all unrelated storefront and write requests. Added a server-side compatibility endpoint backed by the current shipping-charge service as well, so an already-open storefront document no longer depends on receiving the early browser rewrite before Angular starts.
- Reproduced the intermittent failure again with the exact eight-item mixed product/package cart: the fallback cart rendered subtotal ৳2,461 while Angular's delivery configuration stayed at zero. Checkout now independently loads the current shipping configuration and repairs both option labels and summary totals whenever the native request loses the initialization race.
- Hardened website order creation so a selected inside/outside delivery option cannot be persisted as a zero-charge order; when the browser submits zero, the API restores the configured base charge before calculating the grand total.
- Added focused routing coverage for local, production-storefront, and unrelated hosts.
- Verification: the focused routing, cart-state, and shipping-persistence checks, API build, and `git diff --check` pass. The compatibility route returns 200 after restarting the local API. Three consecutive reloads of the exact reported eight-item checkout showed ৳60 inside Dhaka and ৳75 outside Dhaka; a final post-fix stability check retained the ৳2,461 order value and ৳2,521 total. `npm run lint` remains blocked because the existing ESLint configuration ignores its configured glob.

## Product-detail no-reload recovery (2026-09-29)

- Reproduced the intermittent blank product panel: the compiled Angular resolver could time out and leave the title, cover, price, stock, and purchase controls at empty defaults even though the independent same-origin product request succeeded; a full reload merely retried the resolver and hid the race.
- The injected product-detail bridge now applies its already-hydrated product record to the native panel immediately when those defaults are detected, including the real cover, metadata, discounted price, stock state, summary, and Buy/Add actions. Native Angular content remains authoritative whenever it arrives normally.
- Reset the bridge's in-flight guard after an unexpected request rejection so a transient failure can retry without reloading.
- Verification: the focused product-detail fallback regression, catalogue routing check, product cart-state check, API build, and `git diff --check` pass. Real-browser hard reload and product-to-product navigation both render the full native product panel. `npm run lint` remains blocked because the existing ESLint configuration ignores its configured glob.

## Production checkout zero-state hardening (2026-09-29)

- Reproduced the live cart-badge/zero-checkout mismatch and captured browser CORS failures for both product hydration and `shipping-charge/get`. The API was installing Nest's default CORS middleware and then a second allowlisted policy, producing an invalid wildcard-origin plus credentials response on production reads.
- Removed the duplicate default CORS layer so the explicit storefront/admin allowlist is the single response policy. A production-origin probe now returns `Access-Control-Allow-Origin: https://www.amolbooks.com` with credentials instead of `*`.
- Routed the allowlisted public catalogue and shipping reads through the storefront's same-origin proxy on `amolbooks.com`/`www.amolbooks.com`, not only local preview. Checkout product totals, weights, and delivery rules therefore no longer depend on cross-origin browser acceptance.
- Made checkout product hydration preserve a successful proxy response when the alternate source fails, rather than collapsing the whole fallback to an empty order.
- Traced the remaining subtotal-present/shipping-zero state to Angular's combined product + special-package hydration: it requests the package endpoint even for an empty package-ID list, and one failed half discards the whole native cart result. Added the package batch read to the same-origin proxy and made the injected package reader use that proxy too.
- A checkout restored from browser history now reloads once on the browser's persisted `pageshow`, ensuring Angular recalculates cart weight and shipping instead of reviving an obsolete in-memory checkout.
- Verification: focused catalogue/cart regressions and `git diff --check` pass. Four consecutive 390×844 production-host simulations each retained the 2-item cart, rendered subtotal ৳412, inside-Dhaka delivery ৳60, and total ৳472 with no failed product, package, or shipping hydration request. The development server is running on port 3000.

## Local product-detail hydration repair (2026-09-29)

- Reproduced the blank native product header: the resolver's published `product/get-by-slug` XHR was blocked by CORS on localhost, leaving the title, cover, price, and stock at their empty defaults while later injected sections loaded independently.
- Added that public single-product GET to the existing localhost same-origin catalogue bridge. Production requests and write endpoints remain untouched.
- Verification: the reported product now hydrates through a successful same-origin 200 response and renders its title, ৳310 price, in-stock state, description, and purchase actions; the focused routing check, API build, and `git diff --check` pass.

## Local checkout delivery-charge hydration repair (2026-09-29)

- Reproduced the cart-to-checkout failure: the compiled storefront requested `https://apisub.amolbooks.com/api/shipping-charge/get` from `http://localhost:3000`, the browser rejected the response for missing CORS headers, and checkout remained at its initial ৳0 values until a successful reload.
- Routed that public GET through the existing allowlisted same-origin local storefront proxy. Production requests and all cart/order writes remain unchanged.
- Added focused routing coverage for local/private preview hosts and the production-host bypass.
- Verification: the exact two-book cart-to-checkout flow now requests `http://localhost:3000/storefront-catalog/shipping-charge/get` successfully and shows ৳60/৳75 immediately, with no reload; the routing check, shipping persistence check, API build, and `git diff --check` pass.

## Cart-to-checkout and free-notebook eligibility repair (2026-09-29)

- Reproduced the reported production mobile flow with the exact “৫০০ শব্দে কুরআনের ৭৫%” book: the cart retained its ৳310 line in storage, checkout rendered zero items, and the cart falsely claimed the ৳799 notebook was earned.
- Fixed the gift-progress parser that concatenated the ৳310 subtotal with the Bengali-digit product title (`৫০০`) and interpreted it as 310500. Gift eligibility now trusts hydrated cart prices first and only parses isolated total controls as a fallback.
- Enabled the existing checkout cart mirror on the live storefront instead of localhost only, so persisted guest cart lines and their subtotal survive the cart-to-checkout transition while Angular finishes hydration.
- Added focused regression proof for the ৳310 + `৫০০` adjacency and the live-host checkout guard.
- Verification: `node scripts/check-product-cart-state.cjs`, `git diff --check`, and `cd api && npm run build` pass. A routed live-host mobile browser replay keeps the ৳310 book visible at checkout with a ৳310 subtotal, shows “আর মাত্র ৳489”, and renders no notebook; a qualifying ৳930 cart renders the free notebook. `npm run lint` remains blocked because the existing ESLint configuration ignores its configured glob.

## Special-package PDF close repair (2026-09-28)

- Stopped the global header-navigation interceptor from claiming controls inside the PDF dialog; the modal close button now reaches its own click handler on touch and pointer devices.
- Added focused source regressions and verified the real mobile browser flow opens the sample reader and closes it with one click.

## Special-package cart flow repair (2026-09-28)

- Routed the compiled storefront's exact special-package batch lookup to the published catalogue during local preview, so a saved package no longer produces an empty cart page with a non-zero cart badge.
- Gave ordinary native cart rows stable product IDs and one-click remove/quantity operations even when a special-package row is present, preventing the package bridge from leaving mixed-cart controls in competing native/injected states.
- Added focused source checks plus a real-browser package-only and mixed-cart regression covering one-click removal for both package and ordinary rows.
- Verification: the special-package endpoint returns the published package locally; `node scripts/check-product-cart-state.cjs`, `node scripts/check-special-package-redesign.cjs`, `git diff --check`, and `cd api && npm run build` pass. The isolated mobile browser regression adds/removes the package alone, then adds a package plus an ordinary homepage book and removes each with one click while asserting storage after every operation. `npm run lint` remains blocked because the existing ESLint configuration ignores its configured glob.
- Final-item deletion now mutates the persisted localhost cart snapshot rather than a transient authenticated override. With a retained or stale login token, the bridge removes the server entry when present and then clears the local mirror, preventing the last row from being immediately restored.
- Added a 480×1034 touch-browser regression with a stale authentication token; the final ordinary item disappears on one tap and remains absent after the reload window.

## Local development cache reset (2026-09-28)

- Stopped the existing Nest watch process, removed `api/dist` and `api/node_modules/.cache`, cleared the npm cache, rebuilt the API successfully, and restarted `npm run start:dev` on port 3000.
- The clean watch compilation completed with zero TypeScript errors and the restarted API passed a local HTTP smoke check.

## Special-package reading-room redesign (2026-09-28)

- Reworked the offer detail page into a mobile-first editorial reading flow while preserving the compiled storefront, native package cart button, order button, header, and footer.
- Hydrates each package book from its full product record so every entry shows its author, page count, regular-weight CMS description, current/original price, savings, product-detail link, and an accessible “আরও দেখুন / কম দেখুন” disclosure.
- Added an in-page PDF reader for each available “একটু পড়ে দেখুন” sample, with a labelled modal, close control, backdrop/Escape behavior, and event guards so the surrounding compiled product card cannot hijack the interaction.
- Replaced the blocked cross-origin PDF iframe (`X-Frame-Options: SAMEORIGIN`) with the storefront’s already-bundled product-page PDF.js engine. A real-browser regression check opens the offer reader, renders all 18 placeholders and six visible canvases without navigation or console errors.
- Removed the long repeated package description from the hero; the hero now shows the correct three-book combined list price (৳1,645), final package offer price (৳1,208), and a dedicated free-notebook callout using the real package artwork.
- Replaced the failed banner crop in the notebook callout with the published “Amol Notebook” catalogue cover; real-browser verification confirms the image loads at its natural dimensions.
- Fixed the inflated package total by preserving each package-line quantity when full product details are merged; warehouse stock quantities no longer enter price calculations.
- `node scripts/check-special-package-redesign.cjs`, `node scripts/check-product-cart-state.cjs`, `git diff --check`, and `cd api && npm run build` pass. Browser checks confirm the new hero data, three collapsed descriptions, regular `400` description weight, and zero horizontal overflow. `npm run lint` remains blocked by the existing ESLint configuration ignoring its entire configured glob.

## Homepage sales-and-stock ranking (2026-09-28)

- Reordered every generated homepage book shelf into three inventory-aware tiers: products with recorded sales first (highest `totalSold` first), then products whose tracked stock is above their configured low-stock threshold (highest stock first), then the remaining catalogue. Manually curated bestseller-combo positions remain unchanged.
- Added `stock`, `lowStockThreshold`, and `priority` to the homepage catalogue projection and its localhost catalogue proxy. Bumped the session catalogue cache to `v4` so returning visitors do not keep the old stock-free response.
- Live-data verification moves “শিকড়ের সন্ধানে” (10 tracked units) from outside the 10-card history cutoff to the first card, followed by the 8- and 7-unit titles; a recorded seller would still rank ahead of all three.
- `node scripts/check-homepage-redesign.cjs`, `git diff --check`, and `cd api && npm run build` pass. `npm run lint` remains blocked by the existing ESLint configuration ignoring its entire configured glob.

## Product-search SEO repair (2026-09-27)

- Audited live Amolbooks product discovery against Rokomari and Wafilife. The public Amolbooks sitemap was a static 2024 file pointing at `apisub.amolbooks.com`, while the dynamic sitemap used the placeholder `your-domain.com`; Googlebot also received the generic homepage metadata on every product URL. Rokomari and Wafilife both expose current product sitemaps and crawlable, product-specific HTML.
- Rebuilt the dynamic sitemap around the canonical `https://www.amolbooks.com` host, limited it to published products, added real product modification dates and cover images, removed private/checkout URLs, and corrected blog detail links to the ID-based route used by the storefront.
- Expanded the crawler product response with a unique Bengali-aware title and description, author, publisher, cover, final price, stock state, ISBN/page details when available, canonical/Open Graph/Twitter metadata, and Product + Book + Breadcrumb JSON-LD. Missing or unpublished products now return a real 404 with `noindex`.
- Added a generated `robots.txt` endpoint that allows the storefront, blocks transactional/account paths, and advertises the canonical public sitemap.
- Updated the nginx SEO example to proxy public `robots.txt` and `sitemap.xml` to their live API endpoints and to send Google, Bing, DuckDuckGo, Apple, social, and inspection crawlers to the product-specific HTML endpoint.
- Verification: `npm run build` passes. Local endpoint checks confirm canonical `www` product URLs, no placeholder/API product hosts, parsed JSON-LD with BDT offers and availability, published-only sitemap entries, and the expected robots directives. Production still requires deploying the API build and applying the documented nginx locations before crawlers can see the changes.

## Production release reconciliation (2026-09-26)

- Preserved the complete pre-release working tree on `codex/prod-release-snapshot-20260926`, then replayed it onto the current `origin/main` on `codex/prod-release-20260926` so upstream fixes remain intact.
- Resolved the storefront/API conflicts in favor of database-driven offer configuration, current upstream route removals, and the intended GTM/generated storefront enhancements. The free-notebook threshold remains ৳799 in the seed/configuration path rather than a second hardcoded order fallback.
- Restored the generated product-section and special-package assets, fixed dynamic brand replacement under continuous DOM updates, and removed the deleted recommendations endpoint dependency.
- Restricted preview catalogue proxies to non-production localhost/private-network/tunnel hosts, added exact method/path allowlists, and added category reads to the same-origin proxy so local catalogue navigation does not depend on remote CORS behavior. `PRODUCTION_BUILD=true` rejects the proxy even when a request forges `Host: localhost`.
- Fixed local cart hydration for multiple products by routing the existing `get-products-by-ids` catalogue request through the exact same-origin preview allowlist and allowing valid package-type cart entries to hydrate like other products. Cart rows and the total item count now agree; the browser regression check adds four homepage products, marks one as package-type, and verifies four rendered cart rows.
- Restored product-page Add to Cart measurement for the injected cart path, which bypasses Angular's original XHR tracker. Successful product-page adds now push one standard `add_to_cart` event and its deduplicated `add_to_cart_stape` mirror with the product ID, discounted price, quantity, value, and BDT currency; homepage tracking remains on its existing path without double-counting.
- Restored cart-page measurement for direct loads and hard redirects. Once the saved cart is hydrated, the page now pushes one standard `view_cart` event and its deduplicated `view_cart_stape` mirror with the current BDT total, product IDs, names, prices, and quantities.
- Kept the checkout Discount row hidden on mobile by preventing the compact summary's later `display: flex` rule from overriding the existing hidden-row state; totals and coupon calculations are unchanged.
- Reused the incomplete-order editor for actual orders in the custom order page. Each actual-order row now has a responsive Edit action for customer details, products, quantities, prices, delivery charge, payment type, and notes; saving uses an admin-authenticated endpoint, preserves payment status and cost snapshots, and reconciles tracked stock for active stock-accounted orders.
- Added WhatsApp actions to incomplete and actual order rows. Each action normalizes the customer phone number and opens WhatsApp with distinct Bengali copy for recovering an abandoned checkout or confirming a received order, including the order number and ordered book names (plus multi-copy quantities) when available.
- Fixed desktop header search suggestions by giving the injected results their own desktop layout rules; book covers remain compact instead of inheriting the storefront's global full-width image style.
- Moved the mobile delivery-charge selector before Checkout Summary while preserving the original Angular radio controls, shipping calculation, and desktop payment-card layout.
- Hardened `scripts/vps-safe-pull.sh` around an explicit deployed Git ref, exact added/modified/deleted path snapshots, runtime-data exclusions, dry-run inspection, recovery of every missing tracked API/storefront build file, and a tested rollback path. `scripts/backup-now.sh` now requires credentials through environment variables and transfers the database password in a temporary mode-600 `mongodump --config` file instead of command arguments or remote shell source.
- Verification: API build passes; all focused storefront checks pass using the Codex bundled Node/Playwright runtime (`NODE_PATH=/Users/sifatulalamshohan/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules /Users/sifatulalamshohan/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node scripts/check-<name>.cjs`); the VPS deploy/rollback simulation passes, restores an unchanged compiled API file, and preserves uploaded files. The existing lint command remains blocked because the repository ESLint configuration ignores every file matched by its configured glob.

## Post-revert GTM loader repair (2026-08-31)

- Restored the storefront GTM loader after the broad August 31 revert exposed
  the old dead Stape host (`load.server.amolbooks.com`). The static storefront
  shell now loads `GTM-NNZV54QJ` from the working Tagioo endpoint
  (`server.amolbooks.com/tagioo-loader`) without the old 10-second delay.

## Email and Google account access (2026-09-11)

- Restored the missing Google Identity Services library required by the compiled login and registration components, so their Gmail action can initialize instead of remaining an inert link.
- Clarified that the standard username field accepts either a mobile number or an email address, and added keyboard/button semantics to the Gmail action.
- Set Google-compatible referrer and popup isolation headers while preserving the remaining Helmet protections.

## Authenticated checkout recovery (2026-09-10)

- Suppressed the legacy add-to-cart toast while a guest cart is being attached to a newly logged-in account, so login no longer looks like a fresh add-to-cart action.
- Made checkout explicitly load saved addresses for authenticated users, select the default address, populate every checkout field, and select the matching Dhaka/outside-Dhaka delivery option.
- Kept authenticated saved-address delivery at the configured base rates (currently ৳60/৳75), matching guest checkout instead of applying an incorrect ৳100 weight tier.
- Replaced the checkout patch's dependency on Angular's development-only `__ngContext__` with an early authorization bridge and authenticated address request, so production builds populate the saved street address as well as name and phone.
- Made the local login cart reconcile the authenticated API cart to the guest cart once, removing stale account lines and correcting quantities before checkout. This keeps the account badge, checkout products, and weight-based delivery calculation on the same cart and prevents the temporary multi-product/৳100 state.
- Prevented the legacy review-photo matcher from treating a saved-address customer name as a review card, and remove any already-injected review image from checkout without affecting product-page reviews.

## Customer account mobile navigation (2026-09-10)

- Replaced the oversized mobile account drawer with a compact account identity bar, four high-frequency quick actions, and an accessible bottom-sheet menu covering profile, orders, address, notifications, wishlist, reviews, transactions, and logout.
- Preserved Angular's existing routes, address dialog, logout flow, profile data, and desktop sidebar; the enhancement is mobile-only and injected through `gtm-snippets/customer-account-mobile.html`.
- Added 44px touch targets, visible keyboard focus, Escape/backdrop dismissal, current-section labels, responsive checks at 320/375/414/768px, and reduced-motion handling.
- Fixed Address and Logout as real buttons instead of `href="#"` links, preventing the storefront tap handler from sending Address to the homepage. Strengthened native-sidebar hiding and avatar sizing so account imagery cannot stretch or misalign the compact header.
- Repaired new-address persistence by pushing only the created address ID into the user's address list and validating the storefront's actual address fields.
- Added a checkout saved-address selector that prefers the default address and fills the complete checkout form (name, phone, division, area, zone, street address, and address type); customers can switch addresses with one tap.
- Centered the mobile account menu in the viewport and constrained its height with an independently scrolling action grid, keeping every native account action reachable on short screens.

## Sales-focused homepage preview (2026-09-08)

- Added a homepage-only curated catalogue preview through `gtm-snippets/homepage-redesign.html`; the compiled Angular storefront remains untouched.
- Revised the preview to preserve the storefront's original header, white canvas, Hind Siliguri typography, red shelf accents, green prices, card proportions, and compact horizontal mobile shelves. Removed the custom hero and duplicate search.
- Starts with “জনপ্রিয়তার শীর্ষে”, followed by bestseller combos and eight requested topic shelves. “আপনার প্রয়োজন অনুযায়ী” now appears after the first five shelves.
- Added the diagonal “একটু পড়ে দেখুন” badge to product-link covers site-wide. Product cards also show orange stars and rating totals when stored ratings exist.
- Excluded the product page's “পাঠকেরা একসাথে কিনে থাকেন” bundle from that cover badge so its compact multi-book layout stays readable.
- Excluded only the cart's free-notebook progress card from that cover badge while preserving it on normal product cards.
- Corrected the cart's “জনপ্রিয় কিছু বই দেখুন” cards to load each product's current catalogue pricing and show the discounted price, struck original price, and discount percentage.
- Changed mobile homepage shelves from one horizontal row to two, showing twice as many books before readers scroll sideways. The tablet grid remains unchanged.
- Expanded “আপনার প্রয়োজন অনুযায়ী” from 6 to 12 choices with Hadith, family, women, character, Islamic literature, and modern-fitna discovery links.
- Added a compact “আপনার জন্য কোন বই (বিশেষ ছাড়)?” mini quiz after the first two shelves. Three accessible multiple-choice questions recommend either three catalogue books or one book immediately, using the already-loaded catalogue with no extra request. Expanded the topic choices to 12.
- Reduced mobile product-card width to show more books per screen and tightened only the homepage desktop header's logo and action spacing.
- Reused the existing injected `.ab-add-cart-button` cart bridge, added GA4-style list/select/successful-add measurement plus category events, and kept `?home=legacy` as a safe visual fallback. Removed the custom loading message: the existing homepage stays visible during the first catalogue request, while a small session cache makes repeat loads immediate. SPA request guards prevent a slow response from mounting on another route. Capture-phase, per-product intent queues cover keyboard activation and overlapping cart adds without counting failed writes.
- Added portable Hallmark tokens and `scripts/check-homepage-redesign.cjs`; the rebuilt local API passes the focused check and renders without horizontal overflow at 320, 375, 414, 768, and 1440px.
- Added horizontally scrollable popular-author and popular-publisher name strips between the requested homepage shelves. Each name opens its filtered catalogue; existing author and publisher list pages remain the “সব দেখুন” destinations.
- Replaced the homepage’s legacy add-to-cart toast with the same product-aware confirmation modal used on product pages.
- Added live suggestions beneath the native header search: focus shows popular books, Bangla and English queries update after a short debounce, and each result includes cover, author, and price. Enter, Escape, and Arrow Down remain keyboard-accessible.
- Pinned “জীবন পাল্টে দেওয়ার মত ৪ টি বই”, “জীবন ও চরিত্র গঠন বান্ডেল”, and “পড়ো কালেকশন (১–৫)” to the front of the bestseller-combo shelf; automatic combo discovery fills the remaining slots.
- Applied the compact desktop header layout across every storefront route and changed desktop homepage shelves from five to six columns so more, smaller book covers fit per row.
- Added a site-wide branded “বিশেষ অফার” header ticker for the ৳799 free-notebook offer and ৳60/৳75 Dhaka/outside-Dhaka delivery charges, with an extra-wide non-collapsing break before the delivery information, edge fades, hover pause, and reduced-motion fallback.
- Reduced the desktop header logo slightly and added balanced top/bottom spacing around it; removed category/publisher separator dots on product pages and restored the missing ৳75 outside-Dhaka delivery label.
- Added a development-preview tracking kill switch: localhost and temporary `trycloudflare.com` pages block browser GTM/Google Ads, Meta Pixel, PostHog, Tagioo, tracking beacons, and `/api/gtag` calls; running the API with `AMOL_DISABLE_TRACKING=1` also disables server-side Tagioo, Meta CAPI, and PostHog delivery.
- Hardened mobile ratings/reviews: preview photo uploads now use persistent published storage, Submit waits for uploads with a 90-second escape hatch, failed review submissions retain their image URLs and show a retry message, and missing review lists retry through the storefront's actual Bengali/English review control (maximum twice).
- Fixed the product-page “বিষয়ভিত্তিক জনপ্রিয় বই” shelf on Cloudflare mobile previews by routing its catalogue load through the existing same-origin proxy and preserving the in-flight shelf across repeated SPA mount checks.
- Corrected review-photo ownership by matching each image to the exact reviewer and full review text, auto-oriented new phone uploads before WebP conversion, tightened the review dialog for iPhone-sized screens, and added a Bengali approval confirmation after successful submission.
- Fixed the remaining sideways review-photo regression: the legacy uploader bypasses the XHR send hook, and the tunnel targets an older production converter. The preview bridge now applies EXIF rotation locally, strips the orientation metadata into WebP, then sends that normalized image to persistent published storage; production v2 uploads also accept conversion parameters in the request URL.
- Review photos now open in an accessible on-page lightbox instead of navigating Safari to the raw image URL in a separate tab; the overlay closes from its 44px button, backdrop, or Escape key.
- Customer reviews now accept at most five photos across repeated picker selections; the storefront displays a Bengali limit message and the validated review DTO enforces the same maximum server-side. Review photos continue to be auto-oriented, resized to 300px wide, and converted to quality-85 WebP before persistent storage.
- Replaced the product page's author-based related rail with “এই প্রকাশনীর অন্যান্য বই”, populated from the current product's publisher and excluding the current product by both ID and slug.

## Mobile checkout duplicate item list (2026-09-08)

- Remove the temporary local checkout fallback as soon as Angular renders its native product list, preventing two mobile “মোট আইটেম” sections after slower page loads.
- Explicitly hide the desktop checkout product list below the desktop breakpoint.

## Product detail rating and summary follow-up (2026-09-07)

- Restored the native review rating layout by removing the recent compact/flat GTM overrides.
- Long product summaries now start collapsed with accessible “আরও দেখুন” / “কম দেখুন” controls.

## Storefront follow-up browser fixes (2026-09-07)

- Unified product and sticky cart actions around actual persisted product IDs, including authenticated snapshots. Bought-together actions now use the selected products’ cart presence and navigate to the cart once ready, without adding quantities again. Failed adds and removed/zero-quantity lines do not claim success.
- Removed the page-count line beneath the title, suppressed empty top rating rows, and condensed review summaries while preserving reader reviews and the Write a Review action.
- Styled mobile cart summary actions as full-width outlined/green buttons and replaced the catalogue’s missing-font `menu` text with a hamburger icon.
- Fixed intermittent localhost/LAN homepage shelves by routing only public catalogue list reads through the existing same-origin proxy before Angular starts. Direct browser requests intermittently returned nginx HTML 404 responses without CORS; proxy reads succeeded. Four real reloads consistently showed Super Deal, 13 tag sections, 17 category cards and 52 category product links, with no catalogue failures. Production routing is unchanged and unverified.
- Focused checks: `node scripts/check-product-cart-state.cjs`, `node scripts/check-product-detail-polish.cjs`, and `node scripts/check-catalogue-requests.cjs` pass. Browser checks cover compact rated/unrated reviews, working review login action, cart button styling, hamburger menu, successful add and Go To Cart navigation. API build passes; lint remains blocked by the existing all-files-ignored configuration.


## Product detail browser feedback (2026-09-07)

- Added `gtm-snippets/product-detail-polish.html`, injected by the API on storefront responses: author/category/publisher now sit inline; the extra বিবরণ section is hidden; rating/review totals appear beside the stars; popup actions stack vertically.
- Fixed the existing injected popup to prefer the Bengali product name, use `আরও বই কিনুন` / `অর্ডার সম্পন্ন করতে কার্টে যান`, and bypass the global header-menu handler so its close button works.
- Catalogue requests use the same-origin `/storefront-catalog` proxy on localhost/LAN and `https://apisub.amolbooks.com/api` in production. Static production storefronts need the new All Pages GTM tag published alongside the updated generated storefront script.
- Verified the 465px browser layout, hidden description, 8 Ratings / 8 Reviews, Bengali popup title, vertical actions, and close-button dismissal. Added `node scripts/check-product-detail-polish.cjs` for popup event isolation, correct count fields, local API routing, and duplicate prevention.
- API build and focused checks pass. Lint remains blocked by the existing configuration that ignores all matching files. No compiled storefront files were manually edited; the running server generates its injected assets.


## Cart continue-shopping action (2026-09-07)

- Changed the first in-card cart action to `আরও কিনুন` and made it open the
  homepage, while keeping the second in-card and sticky actions on checkout.
- Narrowed checkout-label updates to the real order button so the two cart
  actions no longer receive the same text.

## Free notebook threshold (2026-09-07)

- Raised the free-notebook qualifying subtotal from ৳499 to ৳799 across
  backend order fulfillment, storefront fallbacks, GTM snippets, and setup docs.

## Brand-name cleanup (2026-09-03)

- Replaced legacy customer-facing branding with Amol Books/আমল বুকস across storefront rendering, emails, SMS, invoices, catalogue links, and backend URLs.
- Preserved legacy storage keys, payment/SMS account IDs, database name, and existing email address because changing those identifiers would break customer carts or external integrations.
- Added `scripts/check-branding.cjs` to verify runtime replacement while preserving functional legacy URL/email text.

## Storefront favicon refresh (2026-09-03)

- Replaced storefront favicon and Apple touch icon with the new Amol Books artwork.
- Added standard 16px, 32px, ICO, Android 192px/512px icons and a web app manifest.

## Homepage catalogue request protection (2026-09-03)

- Cached identical product catalogue queries for 30 seconds, reducing repeated MongoDB work during reloads and fast browsing.
- Raised only the public product-list endpoint limit from 120 to 300 requests per minute; write, authentication, and other API limits remain unchanged.

## Sticky catalogue navigation (2026-09-03)

- Reproduced the catalogue fast-tap loop: the injected handler clicks its own
  intercepted bottom-nav item, preventing Angular's category drawer from opening.
- Extended the GTM navigation snippet so bottom and sticky Catalogue controls
  open the existing `/category-list` page directly. Cart routing is unchanged;
  no compiled storefront files were manually edited.

## Cart drawer disabled (2026-09-03)

- Added `gtm-snippets/cart-page-navigation.html`: header cart links now open
  `/cart`, and the old drawer (including its overlay) stays hidden, even after
  automatic cart refreshes. Add to Cart and checkout behavior are unchanged.
- API-served pages inject the same snippet without manual compiled UI edits.
  Static/nginx production pages need the All Pages GTM tag published.
- Verified desktop click/Enter, mobile tap, drawer/backdrop suppression, and
  non-cart click isolation with `scripts/check-cart-navigation.cjs` (Playwright
  from the bundled runtime). Build passes; lint is still blocked by the existing
  all-files-ignored ESLint configuration.

## Checkout page visual repair (2026-09-02)

- Fixed the desktop cart page action area: the local cart mirror now recreates
  the missing bottom summary/actions block, makes the checkout CTA a prominent
  green primary button, and hides the competing popular-products shelf on
  desktop while leaving mobile breakpoints untouched.
- Redesigned the injected checkout layout as a compact workbench: desktop now
  uses a wide content column with a sticky right-side summary, while mobile
  stays single-column without horizontal overflow.
- Restyled checkout item cards so cart products render as thumbnail rows
  instead of full-width book-cover feed blocks.
- Tightened checkout summary, promo-code, payment, delivery, and confirm-order
  controls with the existing Amolbooks green token system.
- Added a desktop fallback so the mobile item list is hidden only when a real
  right-column item list exists; otherwise products remain visible in the main
  checkout column.
- Fixed mobile LAN testing at `192.168.*` addresses: the cart/checkout bridge
  now treats private Wi-Fi IPs like local preview hosts, so phone testing uses
  the same local cart storage, catalogue proxy, cart mirror, and checkout
  mirror as `localhost`.
- Smoothed the mobile cart controls: local preview cart remove/quantity updates
  now bypass stale authenticated API state, trash icons render as real 44px
  buttons, offer Add to Cart buttons have larger touch targets, and generated
  cart rows no longer receive duplicate native author/discount text.
- Moved mobile cart trash controls beneath the book details and ignored scroll
  gestures in their fast-tap handler to prevent accidental product removal.
- Matched cart item pricing to checkout: discounted books now show the current
  price, struck original price, and discount percentage in the same styling.
- Added the live discounted cart total to desktop and mobile checkout CTAs;
  quantity and removal updates refresh the button amount immediately.
- Added a cart-page fast-tap layer for mobile Safari/Chrome: `pointerup` and
  `touchend` now claim Add to Cart, remove, and quantity controls immediately,
  while suppressing the later duplicate synthetic click.
- Hid checkout-page cart row action controls only: quantity steppers and trash
  buttons no longer display in checkout, while cart-page controls remain
  unchanged.
- Added fast-tap handling for storefront menu/navigation controls and cart
  checkout CTAs so mobile taps route on `pointerup`/`touchend` with duplicate
  click suppression and a small swipe guard.
- Reduced cart and checkout row loading waits in local/mobile preview by
  caching lightweight product details for cart items, reusing those cached
  rows across pages, de-duping repeated cart product lookups, and skipping the
  authenticated merge wait before local checkout navigation.
- Fixed checkout polish regressions: the free notebook row now falls back to
  the real published notebook cover if the offer image is missing/broken, and
  the compiled checkout summary's Discount row is hidden.
- Rejected placeholder/avatar notebook images before rendering the cart or
  checkout gift row, forcing the real Amol Notebook cover instead of the stock
  profile image.
- Corrected the notebook fallback image URL to the live
  `amolbooks-notebook-8ddd.webp` asset, rebuilt the API, and restarted the
  local server from `dist` for mobile testing.
- Synced the generated storefront `storefront-product-sections.js` asset from
  the TypeScript injection source for local preview.
- Fixed the desktop checkout item-list regression where compiled `.cart-card`
  styles overrode the row grid, causing book covers and text to stack
  vertically in the wide layout; mobile remains on the existing breakpoint.

## Free notebook cart offer cleanup (2026-08-31)

- Changed the free-notebook threshold to ৳499 across the backend gift
  evaluator, public offer response, storefront cart/checkout widget, and GTM
  snippet fallbacks so the display and order creation agree.
- Updated notebook offer copy to 72 pages and made the cart offer suggestions
  re-filter against the live cart, excluding already-added products while
  choosing in-stock ৳100-৳200 products for the three recommendation slots.
- Fixed the offer-card Add to Cart path on local storefront previews so those
  dynamic recommendations can be added from the cart-page widget.
- Linked each offer-card product image and title to its product details page so
  shoppers can inspect a suggested book before adding it.
- Corrected those product links to use real product slugs from the suggestion
  API and force normal navigation from the cart widget, avoiding blank
  id-based product pages.
- Added a local product-detail proxy for published catalogue slugs and forced
  offer-card Add to Cart updates through the guest-cart renderer in local
  previews, so recommendation links and buttons respond on the first click.
- Fixed the added-to-cart modal summary so it includes the storefront guest cart
  even when a stale login token is present, preventing the popup from showing
  `0 Item(s)` after one product is added.
- Added a clicked-product fallback in the added-to-cart popup so a cart write
  race cannot show `0 Item(s)` or `৳0` immediately after Add to Cart.
- Forced the mobile bottom-nav cart item to navigate to `/cart` on one tap for
  both guest and logged-in customers.
- Synced the added-to-cart popup against stored guest cart lines even when an
  authenticated cart snapshot exists, and removed the popup recommendation
  shelf for now.
- Took over the product-detail Add to Cart click so one tap writes through the
  storefront cart bridge instead of relying on the compiled Angular handler.
- Forced local product-detail adds through the localStorage cart path so stale
  auth tokens cannot block localhost cart testing.
- Moved localhost cart storage to an injected-only key, keeping the cart alive
  across product-page navigation when the compiled app resets its own cart key.
- Mirrored localhost cart lines into `window.name` as a same-tab fallback when
  the compiled app clears localStorage during page loads.
- Mirrored the injected localhost cart back into the compiled checkout cart key
  before checkout navigation so cart and checkout show the same products.
- Added a one-time localhost checkout reload when the compiled checkout opens
  with a stale cart snapshot.
- Also posts localhost Add to Cart clicks into the authenticated cart when an
  auth token is present, and waits for guest-to-account merge before checkout
  navigation.
- Read the saved storefront token directly as a fallback so the checkout merge
  does not depend on catching an earlier Angular XHR header.
- Added a localhost checkout cart mirror so checkout item cards and totals are
  redrawn from the same cart source as the cart page.
- The checkout mirror now creates the missing mobile checkout item block when
  the compiled checkout renders only the summary.
- Rebuilt the localhost cart page rows from the same injected cart source so
  stale compiled cart rows cannot disagree with checkout.
- Added a localhost cart shell fallback for the empty-cart render state, so the
  mirrored cart rows and totals still appear when Angular initially thinks the
  cart is empty.
- Restyled the generated localhost cart rows to match the compiled cart card
  layout and stopped rewriting/animating them on every poll, removing the
  visible flicker.
- Restyled the generated localhost checkout product rows so mobile checkout
  cards use compact book thumbnails instead of full-width product images.
- Reduced the free-notebook offer suggestions from three products to two and
  verified offer-card Add to Cart updates the live cart and earned state.
- Stopped the localhost checkout mirror from rewriting product rows on every
  poll, removing the temporary checkout gift/summary flicker after load.
- Reworked Buy Now so product detail clicks add the current product first, keep
  existing cart items, suppress the add-to-cart popup, and then open checkout.
- Stabilized the checkout summary patch so the initial zero-value summary stays
  hidden until the real totals are ready, and the localhost checkout mirror no
  longer repeatedly refetches/repaints the same summary rows.
- Fixed cart-page empty-state reconciliation: removing the final item now clears
  stale generated product rows, resets cached cart products, and refreshes the
  recent-books/offer sections against an empty cart. The notebook-offer Add to
  Cart buttons now use the same cart add path as other injected product buttons,
  avoiding the previous local/auth split that made them intermittent.
- Fixed the remaining notebook-offer Add to Cart race after an empty cart:
  localhost cart-page reads now use the local cart snapshot even when a stale
  auth token is present, and guest adds clear any temporary authenticated cart
  override before refreshing the UI.
- Fixed notebook-offer dynamic add rendering by caching the gift-card product
  metadata before the buttons render and using that cache for the immediate cart
  repaint, so Add to Cart no longer waits on a second product lookup.
- Fixed native product-card overlay Add to Cart clicks by resolving the card
  slug and routing it through the shared injected cart writer, with guest-cart
  fallback when a stale auth token blocks the API write.
- Fixed product-page “পাঠকেরা একসাথে কিনে থাকেন” Add All to Cart by reading the
  checked section products, resolving their slugs through the catalogue proxy,
  and adding them through the shared cart bridge. The shared JSON helper now
  falls back to XMLHttpRequest when `fetch` is unavailable.
- Restyled desktop checkout cart rows to follow the same compact mobile
  item-card treatment, including the book thumbnail, Bengali title/price stack,
  and row dividers.
- Added desktop-only styling for the checkout cart row controls in the
  right-column `summery-pc` item list, keeping the fix scoped to CSS.
- Constrained the checkout right-column free-gift/offer block so product
  suggestion images render as compact thumbnails instead of large banner-style
  images inside the total cart section.

## Desktop sticky action cleanup (2026-08-31)

- Hid the injected mobile sticky product/cart action bars by default so their raw
  Buy Now, Add to Cart, and Go To Cart buttons cannot appear at the bottom of
  desktop pages. The existing mobile media query still turns them on for mobile.

## Technical SEO foundation (2026-08-30)

- Replaced the stale static-style sitemap response with backend-generated
  canonical `https://www.amolbooks.com` URLs for homepage, core pages, SEO
  landing pages, published products, product-list category filters, and blogs.
- Added a first-class `robots.txt` response that allows the storefront, blocks
  API/admin/private paths, and points Google at the canonical sitemap.
- Upgraded bot-facing product pages with product-specific title/description,
  canonical URL, Open Graph/Twitter tags, Product JSON-LD, Breadcrumb JSON-LD,
  price, stock availability, author/category text, and visible fallback content.
- Added server-rendered SEO landing pages for Islamic, Quran, Hadith, Dua,
  Bengali Islamic, and Bangladesh bestseller book searches, each with product
  grids and ItemList/Breadcrumb structured data.
- Updated the compiled storefront shell metadata to Bengali language, a stronger
  homepage title/description, canonical `www` URL, and removed the fake Google
  verification placeholder.

## Desktop product action buttons (2026-08-29)

- Fixed the desktop product-page purchase row so Buy Now, Add to Cart, and
  WhatsApp order sit in one aligned row with stable widths and no wrapped button
  labels. The hidden legacy advance-payment button row is now removed from the
  desktop grid so it does not reserve empty space.

## Cart layout stabilization (2026-08-29)

- Forced the cart route back into one centered desktop column, with the trust
  panel stacked under the cart contents instead of floating beside it.
- Hid the compiled related-products shelf on `/cart` so the footer follows the
  cart cleanly and the page no longer looks like a mixed product feed.

## Desktop cart refresh (2026-08-29)

- Refined the desktop cart route with a wider modern two-column layout, tighter
  cart rows, polished summary/actions, and a sticky right-side support panel
  while leaving mobile cart behavior unchanged.
- Removed stray pre-cart product feeds and the oversized native related-products
  section from the cart route so the cart itself is the first desktop content.
- Added a final desktop-only workbench override after the compiled tablet rules:
  it restores the wide cart ledger, keeps checkout/support panels sticky on the
  right, and aligns prices, quantities, totals, and checkout action as one
  deliberate desktop flow.

## Buy Now checkout flow (2026-08-29)

- Product-page Buy Now now suppresses the added-to-cart modal/toast and redirects
  straight to `/checkout`. Add to Cart still shows the added-to-cart popup.

## Checkout free-notebook visibility (2026-08-29)

- Made the earned free notebook visible inside the `/checkout` item list by
  reusing the live `OrderOffer` config, cart items, and product pricing helpers
  from the cart enhancement. The backend order creation path already appends the
  notebook as a zero-priced `orderType: gift` item, so saved orders and order
  lists receive the same gift line without adding it to the paid cart.
- Added a fallback checkout placement that anchors the notebook under the
  native “মোট আইটেম” list even when the compiled checkout uses different row
  classes than the cart. Local order creation also falls back to the published
  notebook offer when the local fixture DB has no `OrderOffer`, so dashboard
  verification shows the gift line after placing an order.
- Corrected checkout placement again after visual review: when compiled
  checkout rows do not expose cart classes, the gift now anchors after the last
  product image/price row instead of above the delivery form.
- Removed the broad checkout fallback that placed the notebook above the form;
  checkout now only renders the free notebook when it can anchor to the cart item
  list itself.

## Local development startup (2026-08-28)

- Made the mobile sticky storefront search dynamic. Typing at least two
  characters now debounces a published-catalogue product lookup and renders
  matching books directly below the search field with cover, author, and price;
  Enter/search still routes to the full product-list search page.
- Reworked the cart page's desktop treatment without touching Angular source:
  the native cart now gets a centered two-column layout, a clean bordered item
  list, right-side sticky trust/summary column, stronger quantity/price
  alignment, and desktop-specific spacing while preserving the mobile cart
  layout. Corrected the first pass after screenshot review: the free-notebook
  progress card now spans the top of the desktop grid instead of stretching into
  a giant left column and squeezing cart items into the right rail.
- Tightened the desktop cart layout again after review: the cart area now uses a
  predictable 12-column grid, an 8-column cart list, a 4-column sticky right
  panel, compact row covers, fixed price/quantity alignment, and constrained
  related-product imagery so the page no longer turns into a tall oversized
  product feed below the cart.
- Changed the desktop cart page to follow the mobile composition instead of a
  split desktop layout: offer card, cart items, totals/actions, trust panel,
  product shelves, and sticky checkout remain in one centered column.
- Centered the checkout progress stepper on desktop to match the mobile
  treatment: the three Bengali steps now sit inside a contained centered band
  with balanced spacing and no left-drift on wide screens.
- Fixed the cart-added popup's recommended-product Add to Cart controls so they
  render as proper full card buttons and continue updating the popup subtotal
  and sticky cart count after a click. Added a mobile cart-page sticky checkout
  bar that contains only “অর্ডার করতে এগিয়ে যান” and routes straight to
  checkout, leaving Gift Order out of the sticky bottom area. The sticky product
  header search now reads the real sticky input element value and also handles
  mobile search-key events before routing to the product-list search URL.
- Restored the product-page mobile sticky commerce header with catalogue,
  search, and cart controls while keeping a separate bottom product action bar.
  The sticky search now submits the actual typed value to the storefront product
  list route instead of forwarding an undefined Angular value. After a product
  is added to cart, the bottom Buy Now/Add to Cart pair collapses into one
  full-width sticky “Go To Cart” button. Product-page add-to-cart feedback now
  suppresses the old green toast and shows a Rokomari-style cart-added modal
  with cart count/subtotal, Buy More and Go To Cart actions, and two relevant
  product cards.
- Fixed Add to Cart in the cart page's “জনপ্রিয় কিছু বই দেখুন” carousel on
  localhost. Those native cards are backed by the published storefront
  catalogue, so their injected slug buttons now resolve products through the
  same catalogue proxy and, for local preview, write directly to the compiled
  storefront's guest-cart key instead of posting published product ids into the
  local fixture MongoDB cart API. The injected button also gets its own z-index
  and pointer hit area so carousel card links do not steal taps.
- Replaced the product-page mobile sticky catalogue/search/cart bar with a
  bottom Buy Now / Add to Cart bar. Both buttons proxy the compiled
  storefront's native product actions, so Buy Now keeps the existing checkout
  path and Add to Cart keeps the native cart state/label behavior. The old
  sticky search bridge now targets the real header search input/form more
  defensively for any cached older bar markup, instead of trying to own search
  behavior itself.

- Disabled storefront analytics only on `localhost`, `127.0.0.1`, and `::1`.
  The local HTML now prevents the GTM/Tagioo, Google Ads, and PostHog loaders
  from running and omits the GTM no-script iframe; deployed hosts retain the
  existing analytics behavior.

- Fixed guest-cart synchronization for the local compiled storefront. Its
  CartService reads `Amolbooks_USER_CART_1`, while the injected product/cart
  bridge had written `ALAMBOOKS_USER_CART_1`. The bridge now merges the stale
  uppercase entries into the native key, reloads cart/checkout once, and keeps
  all future item, quantity, and removal updates on the checkout-visible cart.
  The local server also content-versions the compiled `main.*.js` tag, so a
  previous same-filename browser cache cannot keep the old CartService alive.

- Moved the live item-count/subtotal calculation into the native cart card,
  immediately after the product rows and before promo/order actions, so the
  calculation reads as part of the cart contents rather than a detached block.
- Tightened the cart's “আপনার দেখা বই” shelf with a contained surface,
  consistent outer/inner spacing, smaller mobile covers, and more compact cards
  and actions. The global add-to-cart checkout toast is now hidden and cleared
  only on `/cart`; it remains available on product and catalogue pages.
- Connected the cart offer suggestions to the live cart page. An Add to Cart
  action now immediately reconciles the native cart-card list, item count,
  quantities, remove controls, and paid subtotal without a reload. The live
  `OrderOffer` threshold is recalculated from those paid items; when earned,
  suggestions disappear, the progress card switches to its congratulations
  state, and the configured notebook appears as a clearly labelled ৳0 gift row.
  The gift remains a derived cart view (not a second persisted paid product),
  leaving the server-side order offer engine as the source of truth at checkout.
  The bridge is pinned to the compiled storefront's real versioned cart key,
  preventing a pre-render badge race from writing offer products into a stale
  legacy cart. It also suppresses stale Angular rows when the compiled view has
  not yet reconciled that key, so item count, visible rows, and subtotal remain
  one consistent snapshot.
- Replaced the cart empty-state's hardcoded generic `dummy-image.jpg` avatar
  with an embedded, accessible empty-cart illustration. Because the repair uses
  a self-contained SVG data URL, it no longer depends on a missing or misleading
  image asset and remains intact across Angular cart redraws.
- Fixed the cart's “আপনার দেখা বই” shelf flicker at its ownership boundary.
  The injected section now lives between Angular's stable route container and
  footer instead of inside `app-cart`/`app-related-products`, whose redraws
  repeatedly removed and recreated it. Repeated mounts are idempotent, duplicate
  product requests are coalesced, stale responses are ignored, and the shelf is
  removed cleanly when leaving `/cart`. Cart product metadata is reused while
  the item signature is unchanged, and offer/row markup now mutates only when
  its rendered value changes, breaking the observer-driven refresh loop.
- Restored the full tracked Angular storefront `index.html` after a static patch
  pass reduced it to script tags only, which caused every localhost route to
  appear blank. The localhost root now serves the full application shell again
  and `/cart` renders normally.
- Kept `/cart` on the compiled storefront route (no injected second page), then
  repaired that native route in place: the two cart calls-to-action now read
  “আরও ক্রয় করুন” and “অর্ডার করতে এগিয়ে যান”; service rows use meaningful
  COD, return, quality, exchange, and value icons; cart rows gain backend
  author and calculated discount details; and the existing popular-products
  carousel receives real Add to Cart controls using the same cart bridge as
  product pages. A compact, backend-backed “আপনার দেখা বই” shelf now surfaces
  recently viewed books in the cart without duplicating items already there.
- Moved the free-notebook progress message out of checkout and into the cart.
  It reads the live `OrderOffer` threshold and real cart prices, so its progress
  and earned state match the server-side gift rule instead of promising a
  hard-coded offer. Checkout now has a concise `ক্রয় তালিকা → তথ্য ও পেমেন্ট →
  অর্ডার সম্পন্ন` flow marker with a link back to the cart, and its cash-on-
  delivery method uses the real COD artwork instead of a placeholder portrait.
- Anchored that notebook badge inside the native `app-cart-information` summary
  after live review (rather than outside the cart block), and added three real,
  in-stock Add to Cart suggestions immediately below it. The initial badge waits
  for the rendered subtotal, preventing a brief incorrect “remaining” amount
  while Angular is still drawing the cart.
- Corrected the cart badge against the published `OrderOffer`: a ৳190 cart now
  accurately says to add ৳560 more, never shows a premature congratulations
  state, and uses the live notebook product record for its current cover. The
  product record says 80 pages (not 72), so the customer-facing copy uses the
  accurate ৮০-পৃষ্ঠার notebook description.
- Refined the cart offer's earned state: only carts at or above the live ৳750
  threshold show “অভিনন্দন!” and the notebook gift, with no add-more-product
  recommendations. Below the threshold, the progress card still offers three
  relevant books. The recently viewed shelf now follows the final book section
  and uses deliberately compact cover dimensions so it reads as a secondary
  discovery module.
- Moved the recently viewed shelf out of Angular's frequently redrawn
  `app-cart-information` component and into the stable gap before related
  products. This prevents the remove/recreate cycle that made the shelf flicker
  while the native cart refreshed.
- Made the notebook cover an accessible link to its own product page and added
  a “সব বই দেখুন” route from the offer. Cart-line enrichment now has a published
  catalogue fallback when the compiled cart does not expose a product id, so it
  can match the visible book title and show the author, percentage discount,
  discounted price, and struck-through original price consistently.
- Replaced the first cart-overlay pass with a stable cart route that preserves
  the storefront header and mobile navigation. It now uses a clear cart-list /
  checkout-summary layout, real quantity and remove controls, an honest
  checkout-only delivery note, and no longer resets to a loading placeholder on
  the product-page watcher. Corrected cart-key selection so an empty legacy key
  cannot hide the active guest cart.
- Removed that injected cart layer after live review showed that the compiled
  storefront already provides the native `/cart` page underneath it. Sticky-cart
  navigation now routes directly to that native page, eliminating the duplicate
  page/overlay effect while retaining the storefront's header and navigation.
- Added the requested mobile sticky commerce bar to product pages: catalog control,
  search synchronized to the storefront search form, and a cart control with a
  count badge and a brief add-to-cart guidance animation. Its cart action opens a
  first-class local `/cart` view sharing the existing cart data, quantities,
  removal actions, and checkout path; returning to a product page now reliably
  removes the cart view.
- Expanded the subject-library source from the small bestseller sample to the
  available public/local product pool, prioritizing Hadith shelves and avoiding
  duplicate display titles. The Shamayele Tirmiji product page now renders
  “হাদিসের বই” alongside the other real backend-backed subjects.
- Made Summary, Author, and Customers Bought Together headings visibly stronger
  (800 weight and a larger responsive size) on desktop and mobile.
- Product purchase controls now keep WhatsApp ordering after Buy Now and Add to
  Cart, render Buy Now at an 800 weight, and route a second click on “Go to
  Cart” straight to `/cart`. The Bought Together component is no longer
  repeatedly reinserted on observer updates, and its Add All button has
  property-specific hover transitions to prevent the visible flicker.
- Pointed the injected category shelves and author lookups at the same
  published catalogue used by the compiled storefront; the local development
  database only includes fixture data, which had made shelves empty and author
  images fall back to the placeholder. Added a direct author-image hydration
  pass and forwarded sticky-search Enter events to the native Angular search
  input and form.
- Fixed local MongoDB URI construction when `DB_USERNAME`/`DB_PASSWORD` are blank,
  allowing the local unauthenticated MongoDB service to start the NestJS server.
- Updated injected product-section cart rows to use the storefront cart's native
  visual treatment even when a live row has to be created before Angular refreshes.
  Author images now accept the image field variants returned by the author API and
  fall back safely only if the image fails to load.
- Restored the local author image for "ড. খালিদ আবু শাদি" from its published
  author record and made localhost author lookups use the local API. Verified
  that the product page now renders the published author image.

## Author biography persistence (2026-08-27)

- Replaced the stale author add/update DTO fields, which were copied from an
  unrelated campaign-style model, with the actual author fields used by the
  compiled admin form and Mongo schema—including `description` and
  `descriptionEn`. This prevents validation/whitelisting from silently removing
  author biographies while returning a successful save response.
- Made single-author updates safe for partial payloads: an omitted/blank slug
  now preserves the existing slug, duplicate-slug checks exclude the author
  being edited, bulk-only `ids` are not written into the document, and Mongoose
  validators run on the update.
- Verified against localhost with a temporary author: create, Bengali and
  English rich-description update, fresh readback, and cleanup all succeeded;
  both saved HTML descriptions were returned unchanged.

## Standalone product information sections (2026-08-26)

- Replaced the storefront product page's Summary/Description/Author/Review tab
  presentation with separate vertical sections for summary, book details, author
  information, recommendations, and reviews.
- Author cards load the existing author API so names, photos, descriptions, and
  author links remain driven by backend data. Missing biographies are left
  blank rather than replaced with invented copy.
- The existing Angular review component is promoted into its own section instead
  of being reimplemented, preserving login, review submission, moderation,
  ratings, and review-image behavior.
- Added a product recommendation API backed by completed/non-returned order
  co-purchases. The storefront says “Customers Also Bought” only when real order
  evidence exists; sparse results are filled with popular related-category books
  under an honest related-books heading.
- The runtime layout was verified at 320, 375, 414, and 768 px: mobile uses two
  book columns, tablet uses four, the old tab row is hidden, and there is no
  horizontal page overflow.
- Corrected the first visual pass after local review: localhost now reads the
  same production product and author data as the compiled storefront, so real
  product slugs render the enhancement. The section treatment now follows the
  supplied Rokomari reference more closely—flat document sections, lighter
  headings, a borderless author row, a horizontally scrollable mobile book
  shelf, compact outline detail actions, and a flattened review summary.
- Local previews fall back to published books from the product's real category
  while the new co-purchase endpoint is not deployed. Production will use the
  order-backed “Customers Also Bought” heading when that endpoint returns real
  co-purchase evidence.
- Reduced the injected product-page typography weight so summary, author, and
  recommendation text sits closer to the storefront's normal font treatment.
  The recommendation shelf is now titled “Customers Bought Together” and each
  product card uses an Add to Cart button instead of a details link.
- Further normalized the injected product-page font rendering: the standalone
  sections now inherit the storefront's existing font family and keep body,
  author, recommendation-card, price, and Add to Cart text at normal 400 weight
  instead of the heavier Bengali font treatment seen in the mobile preview.
- Replaced the tabbed product-specification table with a Rokomari-style
  horizontal facts strip placed directly above “সারসংক্ষেপ”. It is backed by
  product API fields for category/genre, page count, language, publisher,
  author, ISBN/SKU, edition year, and country, with a horizontally scrollable
  mobile treatment.
- Polished that facts strip after mobile review: columns now use equal widths,
  consistent side padding, fixed label/icon/value rows, centered content, and no
  negative outer margin, so the rhythm is closer to Rokomari's specification
  rail.
- Removed the empty reserved icon slot from facts that do not have an icon
  (Length, Language, Edition, Country), eliminating the visible blank gap above
  their values while keeping icon-bearing facts aligned.
- Replaced the Publication fact's placeholder/clover glyph with a simple inline
  book SVG icon so the strip better matches the Rokomari product-spec reference.
- Restored bold weight only for the standalone section titles requested in the
  product page flow while keeping body/product-card text light. Review image
  placeholders are now suppressed when the saved uploaded image URL is missing
  or falls back to a dummy asset.
- Fixed an escaping bug in the injected review-image URL matcher that caused the
  product sections script to fail at runtime. The localhost product page now
  mounts the standalone sections again, hides the old tab row, and shows the
  requested headings at 700 weight.
- Switched only those standalone section titles to the storefront's stronger
  Bengali heading stack (`hind-siliguri` with Noto/system fallbacks) and bumped
  their requested weight to 800, because the inherited body font rendered 700 as
  visually too light.
- Fixed stale injected CSS during local iteration: the product sections runtime
  now updates the existing `ab-product-sections-style` tag instead of returning
  early when an older style block is already present in the page.
- Fixed the reason those recommendation changes appeared unchanged on
  localhost: the running API kept the injected product-page script frozen in
  memory. The script endpoint now reads the generated storefront asset from
  disk on every uncached request, with the bundled source as a fallback, so
  subsequent product-page styling edits become visible after a browser refresh
  without another API restart.
- Reworked the oversized desktop “Customers Bought Together” catalogue grid
  into a single compact recommendation rail. The rail is now the default layout
  rather than a desktop-only override, so the oversized four-column fallback
  cannot reappear. Tablet and mobile retain the keyboard-focusable horizontal
  shelf. Desktop now uses six fixed 9 rem tracks per row with much smaller
  6.25 × 8.5 rem covers, borderless cards, two-line titles, single-line authors,
  compact prices, and a 44 px Add to Cart action. The generated script's cache
  key was also refreshed so an already-running localhost page requests this new
  layout instead of reusing the previous four-column asset.
- Corrected the over-compressed desktop follow-up seen in the full-page review:
  the six cards now distribute evenly across the product content width, use a
  restrained bordered-card treatment with 6.75 × 9 rem covers, and hide cards
  after the sixth only on desktop. This removes the awkward two-card second row
  while tablet and mobile retain the full horizontally scrollable result set.
  Refreshed the generated script and cache key again for immediate local pickup.
- Unified the injected desktop product sections with the storefront's existing
  1300 px `.section-main` measure. Facts, summary, author, recommendations, and
  reviews now share that centered maximum width; the summary body can use the
  full measure instead of stopping at 72 characters. The specification rail
  renders only facts backed by product data and redistributes the available
  facts evenly, avoiding blank/placeholder columns. On wider layouts the author
  portrait now spans beside the author's name and full biography, while narrow
  layouts retain the safer stacked-description treatment. Refreshed the
  generated script and cache key for local pickup.
- Moved the storefront's existing interactive Bengali bought-together bundle
  directly below the injected “Customers Bought Together” recommendation shelf.
  The runtime relocates the live Angular section rather than copying it, so its
  selected books, calculated total/savings, and Add All to Cart action remain
  functional. A placeholder restores the section before rerenders and SPA route
  changes, preventing the native component from being discarded with the
  injected content. Corrected the relocation for the live product template,
  whose bought-together component has no `.section-main` ancestor, by falling
  back to moving the Angular component itself. Refreshed the generated script
  and cache key for local pickup.
- Repaired the product purchase-info icons by replacing the compiled template's
  dummy profile images with the storefront's existing COD and happy-return SVGs.
  Standalone Bengali section headings now use the bundled SolaimanLipi Bold face,
  including “Customers Bought Together”, producing real bold rendering instead
  of requesting unsupported Hind weight 800.
- Removed the redundant injected “11 হাজার পাঠক...” shelf from the product page.
  Replaced the native six-item category carousel with a two/four/six-column
  “আরও জনপ্রিয় বই” catalogue grid backed by published, in-stock products. It
  progressively loads twelve more real books near the scroll boundary, retains
  a keyboard-accessible manual load action, prevents stale SPA requests from
  crossing product routes, and restores the native component during cleanup.
- Added a compact Add to Cart action and calculated red percentage-off badge to
  every “আরও জনপ্রিয় বই” card. The desktop Description body now uses the full
  shared 1300 px content measure instead of the previous 72-character column.
  Author biographies remain fetched from the public author record, accept both
  Bengali and English description fields, bypass stale response caches, and
  show an honest empty state when the backend has no biography; the current
  মোহাম্মাদ ফারিস record returns no description yet.
- Standardized the product purchase controls without changing their Angular
  behavior: the primary order action now reads “Buy Now”, while the cart action
  reads “Add to Cart” before selection and “Go To Cart Page” once active. The
  existing Buy Now toast suppression and WhatsApp-button locator now recognize
  the English label as well.
- Extended the existing cart confirmation toast to the injected recommendation
  and catalogue card actions by emitting the same global cart-added event used
  by native/API cart additions. Native logged-in additions remain covered by
  the API event bridge, and guest additions remain covered by the cart-badge
  observer, so the same checkout prompt is available across product surfaces.
- Replaced the undifferentiated progressively expanding “আরও জনপ্রিয় বই” wall
  with seven capped, backend-driven subject shelves. The current product’s real
  category is prioritized, followed by available Quran, Hadith, Seerah,
  self-development, dua, productivity, women, finance, etiquette, or creed
  categories. Headings are derived from those actual categories, duplicate
  multi-category books are suppressed, and mobile shows at most four books per
  shelf while desktop shows up to six. Each shelf marks its highest-selling
  visible book as “বেস্টসেলার” only when the backend reports recorded sales.
- Made the injected recommendation and category-shelf Add to Cart actions update
  the guest cart immediately: the bottom-nav count, cart drawer rows, quantities,
  and total now synchronize from the stored cart without a page refresh. The
  primary product action starts as “Add to Cart” and changes to “Go to Cart”
  after it is clicked, and the product fact label “Length” now reads “Number of
  Pages”.
- Matched dynamically inserted cart lines to the native cart component by
  cloning its real scoped row template, so live-added books now share the same
  cover size, alignment, quantity controls, and price treatment. Added enough
  vertical room between the wrapping “Number of Pages” label and its value on
  mobile. Review-image uploads now preview the selected local file immediately,
  retain the environment-correct uploaded URL, and replace the preview with the
  saved image URL after upload instead of incorrectly pointing localhost files
  at production and falling back to the avatar placeholder. The live cart bridge
  now resolves the active versioned cart by matching Angular’s rendered cart
  count, with the fullest valid cart as fallback, preventing stale counts when
  several legacy storage keys coexist.
- `npm run build` passes. `npm run lint` remains blocked by the existing
  all-files-ignored ESLint configuration. Changes are local and not yet
  deployed.

## Profit dashboard actual-cost bridge (2026-08-26)

- Added a visible profit calculation for both valid placed orders and delivered
  orders: revenue minus product cost, courier, packaging, payment/refund/return
  costs, and Meta advertising spend.
- New orders continue to use the `costPriceAtOrder` historical snapshot. Older
  orders without that snapshot now fall back to the product edit page's current
  `costPrice` and are clearly marked estimated instead of making profit entirely
  unavailable.
- Expanded the campaign view with each Meta campaign's spend, Meta-attributed
  purchases and purchase value, captured store orders, delivered orders, cost
  per delivered order, and estimated store contribution after ad spend.
- Successful Meta syncs now save explicit zero-spend days, so a day Meta confirms
  as zero is no longer mistaken for a missing/un-synced day.
- Fixed the profit bridge being calculated internally but omitted from the final
  decision-analytics API response. The dashboard now also shows an explicit
  backend-version warning instead of empty values if that response field is ever
  absent again.
- Delivered outcomes now use the authoritative Steadfast `courierStatus.status`
  shown in Custom Orders as well as the legacy numeric order status. Courier cost
  likewise prefers Steadfast's reported delivery charge.
- Orders without an entered packaging cost now use ৳2.50 per order, and COD
  orders without an explicit payment fee deduct 1% of order value.
- A one-day Performance Trend now renders labeled revenue/profit/spend summary
  cards; multi-day views retain the line chart with an explicit series legend.
- `npm run build` passes and the dashboard's embedded JavaScript parses cleanly.
  Repository lint remains blocked by the existing all-files-ignored ESLint
  configuration.
- Changes are local and not yet deployed.

## Courier label pagination fix (2026-08-25)

- Corrected the custom order-list courier print template from 2 × 4 inches to the
  actual 50 × 75 mm sticker media used by the thermal printer.
- Compacted the header, barcode, QR/order metadata, recipient, product, COD, and
  footer spacing so the complete shipment stays on one physical sticker.
- Added explicit inside-break protection to prevent a courier label from being
  divided between adjacent stickers.
- Rebalanced the physical-print layout after a real sticker test: reduced the
  barcode and QR blocks, removed excess internal vertical padding, protected the
  COD box from product-text overlap, and added an automatic dense mode for
  orders containing five or more books or unusually long combined titles.
- Increased the compact and ultra-dense product-description fonts after a
  nine-line physical print showed that the reserved product area had ample room
  but the previous type was too small for reliable Bengali-title readability.
- Replaced fixed product sizing with item-count tiers plus a measured overflow
  fitter: single-item labels print largest, short lists remain spacious, and
  long lists shrink only as much as their actual rendered height requires.
- Enlarged the consignment ID and recipient details, added separation between
  name/phone/address rows, and retained a compact dense-label variant so those
  readability gains do not force the COD/footer outside the 50 × 75 mm page.
- Single-product labels now stack the COD/footer immediately after the larger
  product description instead of stretching an empty product area between them.
- Removed the nonessential Amol Books branding header and replaced it with an
  unprinted 10 mm feed-alignment band. A misaligned printer can consume that
  band across the preceding die-cut edge while the barcode and all operational
  order details begin on the intended sticker.
- Removed forced after-page breaks so consecutive fixed-height labels paginate
  naturally; a five-label mixed-density batch still produces exactly five
  50 × 75 mm pages without inserted blank document pages.

Living status doc. Update after meaningful progress.

_Last updated: 2026-08-26. Branch: `main`. Product-page sections and Meta Purchase EMQ coverage are corrected locally; publication is pending._

## Recently completed (git log, newest first)

- `991a080a` Incomplete orders: stop address landing on duplicate rows (pushed, not deployed)
- `032a9b10` Load GTM at window load instead of 10 seconds after it
- Ad-account picker for Meta spend sync (pending commit — see below)
- `add8d737` Fix Meta OAuth callback swallowing errors behind zlib crash
- `33dd40b0` Recover missed webhook transitions into Steadfast In Review
- `0b3e31b5` Checkout gift widget: margin tweaks + copy updates
- `b8796620` Checkout gift row: revert to display-only, fix alignment
- `7cb58b6d` Checkout gift widget: real cart-add with zero reload, fix comma-price bug
- `a8888799` Fix checkout gift widget math/image, add real free-gift cart line
- `3df026ff` Add checkout item-list free-notebook offer widgets

Recent work centered on the **checkout gift widget** (`gtm-snippets/lever5-checkout-gift.html`)
— free-notebook offer on the checkout item list. Iterated on: real cart-add with no page
reload, comma-in-price parse bug, math/image fixes, alignment, then reverted the row to
display-only, then margin/copy polish.

## In progress

**Authoritative Meta Purchase tracking correction (built locally, not yet deployed).** The
live settings have `IsManageFbPixelByTagManager=true` and intentionally blank direct Meta
Pixel/token fields. The API was nevertheless requiring direct-CAPI acknowledgement after
Tagioo accepted each Purchase, so valid GTM-managed orders were marked failed and retried.
Website and manual orders now treat a successful Tagioo handoff as authoritative in this
mode. Direct CAPI remains available when explicit server-side credentials are configured.

The existing browser Meta Pixel also sends a resilient Purchase companion from the pending
thank-you-page payload. It uses the same `event_id = order_<orderId>` as Tagioo, allowing
Meta to deduplicate Pixel and CAPI rather than count twice. This does not expose or add a
CAPI token to the storefront. Automatic real-order direct CAPI no longer inherits a saved
Meta Test Events code; test delivery must be explicit so production Purchases cannot be
diverted into the test stream.

Before deployment, verify in Tagioo preview that the Meta Purchase tag forwards the incoming
`event_id` unchanged. This is mandatory; without it, the browser/Tagioo copy cannot
deduplicate against the direct API copy.

Deployment order:

1. Verify/publish the Tagioo `event_id` mapping.
2. Deploy the API with `scripts/vps-safe-pull.sh`, then `npm install --legacy-peer-deps`,
   `npm run build`, and `pm2 restart amolbooks-api`.
3. Test one real website order without a Meta Test Events code in the request. Confirm the
   Browser and Server copies share `order_<orderId>` and Meta reports one deduplicated
   Purchase.
4. Test one incomplete-order phone conversion and one WhatsApp order through Tagioo.

`META_GAP_FILL_DISABLED=true` + PM2 restart disables website direct sending/retries as an
emergency rollback. It does not disable manual-order CAPI.

The Meta tracking-health panel now treats only Meta-acknowledged API sends as reported;
`browserFired` is diagnostic and no longer assumed to prove delivery to Meta. Incomplete
orders store `_fbc`/`_fbp`/`fbclid` + IP/UA and carry them into phone-converted orders.
Incomplete conversions are labelled `phone`, while ordinary admin orders still default to
WhatsApp.

After deploy, first thing to verify: click **Sync** on the profit dashboard and confirm ad
spend still populates. `syncSpend` now also requests `actions,action_values` with
`action_report_time=conversion`; if Graph rejects those params it returns
`{synced: 0, error}` and spend silently stops updating. Fix in that case is to drop
`action_report_time` + `action_attribution_windows` from the query — spend keeps working,
you only lose the conversions column.

Older item, still open: awaiting VPS deploy of the ad-account picker; user needs to set the
correct Meta ad account ID (`1025891126119809`, confirmed from Business Settings) via
the new "Ad account" button, then re-sync and confirm spend appears. Also awaiting
VPS deploy of `33dd40b0` and live confirmation that the Steadfast In Review count
climbs from 17 toward the real ~46.

## Completed this session

### Product Facebook/Open Graph preview correction

- Confirmed the saved product SEO title and description are already returned by
  `GET /api/product/og/:slug`; the live `www` storefront was bypassing that
  endpoint and serving Angular's homepage metadata to Facebook instead.
- Added `scripts/nginx-product-social-seo.conf.example`, which routes social
  crawler requests for `/product-details/:slug` to the product OG endpoint while
  leaving normal visitors on the Angular SPA.
- Product OG URLs now use the canonical live `www.amolbooks.com` host, collapse
  whitespace/limit oversized metadata, and retain valid public `apisub` product
  image URLs. The former `/uploads/` rewrite returned storefront HTML instead of
  an image and caused Facebook's invalid-content-type warning.
- Deployment requires the API build/restart plus installing the nginx map and
  locations, validating with `nginx -t`, and reloading nginx. Facebook must then
  scrape the product URL again to clear its cached homepage preview.

### Product page number-of-pages label

- The API-injected storefront runtime now replaces the product weight heading
  with `Number of Pages: N`; no GTM tag or compiled Angular edit is required.
- It reads the structured `totalPages` value first and falls back to a page count
  in the product description. If neither source is valid, the existing weight
  remains visible.
- The display-only behavior is SPA-safe and does not read or write the data
  layer, Meta Pixel, GA4, purchase events, cart, checkout, or order state.
- Verified the live product exposes `totalPages: 256` and the marked DOM heading
  is `.product-title h4`. Structured-field and description-fallback runtime
  checks pass, as does the Nest build. Repository lint remains blocked by its
  all-files-ignored config. Deployment requires the normal API build/restart.

### Meta Purchase Event Match Quality correction

Meta's Purchase customer-information report showed IP, user agent, and `fbp` at
100%, while phone/name/country/external ID appeared on only ~21% of submissions.
Test Events identified the cause: every order produced a rich authoritative API
Purchase plus a weaker Web Data Tag server Purchase. Meta deduplicated the pair,
but the weak copy still diluted parameter-coverage reporting.

- The focused Web GTM import now pauses `[Stape] DT - purchase`; the browser
  Pixel Purchase, GA4 Purchase, and authoritative API-to-Tagioo Purchase remain.
- Website and manual API Purchases now expose the available hashed phone, email,
  name, city, region, and country fields at the top-level event model as well as
  in `user_data`, matching the existing Server GTM Event Data variables.
- City falls back to the stored area/zone and region to the stored division;
  bilingual checkout labels prefer their English portion for matching.
- Bangladesh phone normalization now handles both `01...` and `1...` inputs as
  the same `8801...` E.164 value before hashing.
- Email remains optional and `fbc` remains limited to Meta-click traffic; neither
  is fabricated merely to improve a coverage percentage.

### Meta Purchase duplicate Event ID correction

Meta Test Events showed one real order twice at the same second and value: the
authoritative API copy used `order_7084`, while the browser/Data Tag copy used a
generated timestamp-like Event ID. Inspection of the supplied Web GTM export
confirmed that `[Stape] Meta - Purchase` and `[Stape] DT - purchase` both
discarded the storefront's stable `event_id` in favor of `{{Unique Event ID}}`.

- Added `gtm-snippets/GTM-NNZV54QJ_purchase-event-id-fix.json`, a minimal Web
  GTM merge import containing only the two Purchase tags, their existing trigger,
  and a new `dlv - event_id` Data Layer variable.
- The initial correction mapped both Purchase tags to `{{dlv - event_id}}`,
  matching the API's `order_<orderId>` ID. The later EMQ correction above keeps
  that mapping on the browser Meta tag and pauses the redundant Data Tag copy.
- No event names, values, Pixel IDs, tokens, or non-Purchase tags were changed.
  The corrections take effect only after importing, previewing, and publishing
  the Web GTM container.
- Corrected the focused import after GTM rejected the first draft as an unknown
  `cvt_KFNBV` entity. The file now bundles the exact Facebook Pixel by Stape and
  Data Tag custom-template definitions from the supplied Web-container export.

### GA4 purchase delivery hardening

The browser `purchase_stape` restoration works when the thank-you page and GTM
finish normally, but the authoritative API purchase was claimed by Tagioo's
Data Client and only routed to Meta. That left GA4 with no fallback when the
browser event was blocked, interrupted, or delayed.

- Storefront attribution now preserves the GA4 client ID and current session ID
  from the first-party Analytics cookies on each website/incomplete checkout.
- Website-order server purchases now carry the GA4 client ID, session ID,
  engagement time, stable transaction ID, ecommerce items, and the existing
  `order_<orderId>` event ID through Tagioo.
- Added `gtm-snippets/GTM-PZPN8VW3_ga4-purchase-fallback.json`. Its server-GTM
  trigger forwards Data Client purchases to the existing GA4 tag, with the
  measurement ID configured explicitly, only when `order_source` is `website`;
  Admin and Incomplete Order sales cannot inflate GA4 website ecommerce.
- The browser purchase remains the attribution-rich primary event. The server
  copy is a delivery fallback with the same `transaction_id`, which GA4 uses to
  deduplicate repeated purchase events in a web stream.

Deployment still requires importing/publishing the corrected server-container
JSON and deploying/restarting the API. Verify one fresh website checkout in
both web and server GTM Preview before judging GA4 Realtime.

Validation: `npm run build` passes. Storefront runtime checks confirmed GA4
client/session extraction for both current GS2 and legacy GS1 cookie formats.
The repository lint script cannot currently run because its configured source
glob is entirely ignored by the existing ESLint configuration.

### Web GTM Purchase event restoration

Tag Assistant confirmed that a completed checkout did not produce the
`purchase_stape` data-layer event. The storefront runtime had intentionally
cleared `_pendingPurchase` without pushing it while the API was made the
authoritative Meta sender. That also prevented the web container's GA4 Purchase
tag from running, so GA4 could show the thank-you page without a Purchase event.

- Restored the `purchase_stape` push after GTM is ready, with the stable
  `event_id = order_<orderId>` already present on the payload.
- Added a runtime-upgrade marker so an API restart replaces the currently
  deployed clear-only block without editing compiled Angular bundles.
- Prepared `GTM-NNZV54QJ_purchase-event-id-fix.json` from the supplied web GTM
  export. It adds `dlv - event_id` and maps both the browser Meta Purchase tag
  and the Data Tag Purchase request to that stable ID instead of Stape's
  generated `Unique Event ID`.
- The GTM container fix must be imported and published before deploying the API
  restoration. That order prevents the old random-ID browser Purchase from
  becoming a duplicate of the Tagioo server Purchase.

### Profit-dashboard order-source reporting

- Added a dedicated **Order sources** panel to the Profit & Growth dashboard.
  It shows placed orders, valid revenue, units, order/revenue share, delivery
  rate, and loss rate for Facebook, Instagram, Google, Direct, Website,
  Incomplete Order, Admin, and any captured custom UTM source.
- Source classification uses the same `orderOrigin`, attribution, Google Ads
  click-ID, and historical fallback rules as the custom order list. Manual
  profit-dashboard sales are classified as Admin.
- Cancelled, refunded, and returned orders remain visible in placed-order and
  loss counts, but are excluded from source revenue and unit totals.
- Product performance now includes a per-product **Source mix (units)** showing
  Facebook, Google, Instagram, Website, Direct, Incomplete Order, Admin, custom
  UTM sources, and the product's total valid units.
- This is reporting-only: no Meta, Tagioo, GTM, GA4, or Purchase event path was
  changed.
- Verified the Nest build, dashboard inline JavaScript syntax, source
  classification fixture, and `git diff --check`. Repository lint still exits
  before linting because its configured TypeScript glob is globally ignored.

### Order-list UTM/source visibility

- Added a durable `orderOrigin` value for new orders: `website`, `incomplete`,
  or `admin`.
- The custom order list now includes a **UTM / Source** column. Website orders
  show the normalized last-touch source (Facebook, Instagram, Google, Direct,
  or the captured referral/UTM source), plus medium and campaign when present.
  Recovered abandoned checkouts show **Incomplete Order** and manually entered
  orders show **Admin**.
- Storefront attribution now recognizes Google Ads auto-tagging (`gclid`,
  `wbraid`, and `gbraid`) even when `utm_source` is absent, and preserves those
  identifiers on incomplete and completed orders.
- Historical rows use `orderFrom` / `manualOrderSource` fallback inference, and
  the CSV export now includes source, UTM medium, and UTM campaign.
- Verified the inline page scripts and a clean Nest build. Repository lint still
  exits because its configured TypeScript glob is globally ignored.

### Purchase still doubled and InitiateCheckout value was zero

A later live test made both remaining paths explicit. Purchase `order_7017`
arrived alongside a timestamp-ID Purchase at the same second: the API's direct
Meta delivery was correct, but the thank-you page still sent an additional
browser/Tagioo Purchase whose container-generated ID could not deduplicate.
InitiateCheckout contained the right product ID but value `0`; checkout fired
from localStorage before the guest product-details request populated prices,
then `_checkoutFired` prevented the later priced event.

- `api/src/main.ts`: the thank-you-page flush now clears its pending browser
  Purchase without pushing `purchase_stape`. The API remains authoritative: it
  sends the order to Tagioo server-side for the existing analytics pipeline and
  directly to Meta as `order_<orderId>`. This removes the redundant random-ID
  browser copy without weakening closed-tab reliability.
- `api/src/main.ts`: InitiateCheckout now refuses to fire while its calculated
  cart value is zero and retries briefly while product prices load. It marks
  checkout as fired only after a positive value is available.
- Both are runtime upgrades, so the API can replace the previously written
  storefront tracking block on restart without editing compiled Angular files.

**Verified:** Nest build, `git diff --check`, upgrade anchors against the live
already-patched production HTML, generated JavaScript syntax, and a zero-price
cart becoming a correctly valued ৳250 checkout all pass. The repo lint command
still exits because ESLint ignores its entire configured glob. Deployment and
a fresh Meta Test Events run remain pending.

### Meta ecommerce events still duplicated after the first guard

The first 750 ms `_stape` guard deployed successfully, and the missing lazy
assets now return JavaScript 200 responses. A clean Meta Test Events run still
showed paired ViewContent/AddToCart events in the same second with consecutive
auto-generated Event IDs. Inspection of the published Tagioo web container
confirmed that each ecommerce trigger launches GA4, a Meta Pixel tag, and a
Stape Data tag. Both Meta delivery paths use custom macro `42`, whose generated
ID ends with `gtm.uniqueEventId`; two independent storefront pushes therefore
get different IDs and cannot deduplicate.

- `api/src/main.ts`: replace the narrow closure-local guard with a five-second,
  page-global cache keyed by event, all item IDs/quantities, transaction and
  value. It also gives every mirrored event a stable payload `event_id`, using
  `order_<transaction_id>` for Purchase.
- The runtime upgrader recognizes and replaces the already-written 750 ms
  guard on the VPS, so restoring the original compiled index is unnecessary.
- Tagioo still needs its shared Meta/Data Event ID variable changed to prefer
  the incoming data-layer `event_id` and use the existing generator only as a
  fallback. That is required for the browser/Tagioo Purchase to deduplicate
  against the authoritative direct API Purchase.

**Verified:** Nest build, `git diff --check`, both the original-index and
already-deployed-guard upgrade paths, generated JavaScript syntax, and the
five-second signature behavior all pass. The repo lint command still exits
because ESLint ignores its entire configured glob. Deployment remains pending.

### Duplicate ecommerce mirrors and missing storefront lazy chunks

Production's GTM container is now loading (`window.__amolGtmReady === true`) and
the data layer contains `view_item`, proving the analytics bootstrap is active.
However, one product view produced two `view_item_stape` events, and Angular
failed to load tracked lazy chunk `142.12b2a24faab58a18.js`. Several other
tracked storefront scripts were also absent. The missing chunk can break route
rendering independently of analytics, while the duplicate mirror can report two
GA4 ViewItem/Meta ViewContent events for one product view.

- `api/src/main.ts`: the runtime index patch now suppresses identical `_stape`
  mirrors generated within 750 ms. Its signature includes event, first item,
  transaction and value, so a different product/action is not discarded.
- `scripts/vps-safe-pull.sh`: deployment now restores every missing file tracked
  under the compiled storefront directory, not only runtime/main/polyfills and
  `dl-normalize.js`. Existing compiled files and all runtime uploads remain
  untouched. Core index references are still validated after recovery.

**Verified:** Nest build, shell syntax, `git diff --check`, runtime patch anchor
matching/JavaScript syntax, duplicate-signature behavior, and recovery of a
deliberately removed lazy chunk in an isolated git worktree all pass. The repo's
lint command still exits because ESLint ignores its entire configured glob.
Production deployment remains pending.

### GA4 blank-data recovery and storefront asset deploy guard

**Production diagnosis.** GA4 measurement ID `G-5VZPVFL0X9` and the GA4 ecommerce
tags are present in the published Tagioo web container, but the container never loaded.
Production returned the SPA HTML fallback for `/dl-normalize.js` instead of JavaScript.
The GTM bootstrap treated that optional normalizer failure as fatal, leaving `dataLayer`
empty and sending no GA4 collection requests. This was the same missing-asset class that
had already removed the referenced Angular `main.*.js` bundle and blanked the storefront.

- `api/src/main.ts`: Tagioo now loads after normalizer success, error, or a 1.5-second
  timeout, guarded so it loads exactly once. The optional normalizer can no longer disable
  GA4 and Meta together.
- `scripts/vps-safe-pull.sh`: even when source revisions have no differences, the deploy
  now inspects `index.html`, restores missing tracked runtime/polyfills/main/style assets
  plus `dl-normalize.js` from `origin/main`, and aborts if a referenced core asset cannot
  be recovered.

**Verified:** live Tagioo container contains `G-5VZPVFL0X9`; production
`/dl-normalize.js` currently returns 404/HTML pending the manual VPS restore; Nest build,
shell syntax, storefront core-asset validation, `git diff --check`, and a VM harness proving
Tagioo loads exactly once on normalizer failure all pass. `npm run lint` still cannot run
because the repository's ESLint configuration ignores its entire configured TypeScript glob.

### Incomplete Orders: empty Address column — root cause + fix (`991a080a`)

**Symptom.** The Address column on the Incomplete Orders page was `—` on almost every row.
A few rows showed fragments (`138/`, `1`), and the same phone appeared several times at the
same minute (the `5x` repeat badge).

**Root cause.** The compiled checkout (`ui/dist/.../583.*.js`,
`handleIncompleteOrderOnFormChange`) subscribes to `formData.valueChanges` with a 300ms
debounce and POSTs `add-incomplete-order-by-*` on every change **until the first response
returns an `_id`** (`isIncompleteOrderId`), only then switching to
`update-incomplete-order-by-id`. Address is the last field a customer types, so the extra
posts each created their own row holding phone only, and the address updates landed on
whichever add-response happened to win the race. Second, smaller leak:
`division`/`area`/`zone` were sent by checkout but absent from `IncompleteOrderSchema`, so
mongoose dropped them — a row where the customer picked a location but had not typed the
street showed nothing at all. Related to the earlier "Incomplete-checkout address capture
regression" entry below, but a different mechanism (that one was a 401 on the update route).

- `addIncompleteOrder` merges into the newest non-converted row for the same phone within
  `INCOMPLETE_ORDER_MERGE_WINDOW_MS` (6h) and returns that `_id`, so every later update
  funnels into one row instead of stacking duplicates.
- `buildIncompleteOrderMergePatch` skips empty strings, empty arrays and `0` totals, and the
  public update route (`allowConverted=false`) drops empty strings for the same reason — an
  early snapshot can never blank an address the customer already typed. Admin edits may
  still clear a field.
- Added `division`/`area`/`zone` to `IncompleteOrderSchema`, both DTOs, and both
  editable-field allowlists.
- `custom-orders.html`: new `rowAddress()` builds street → area → zone → division → city
  with dedupe; used by the list cell, the view modal, and the CSV export.

**Verified:** `tsc --noEmit` clean, `node --check` on the page's script block clean,
`rowAddress` cases → `"138/A Green Road, Dhanmondi, Dhaka"`, `"Mirpur, Dhaka"`,
`"Chittagong"`, `"—"`, `"Dhaka"`. Not verified against live data — no DB access from this
session.

**Still open:** the ~432 pre-existing rows stay fragmented; the fix only applies to new
checkouts. A one-off merge script (group by phone + day, keep the longest address, delete
the rest) has NOT been written or run — it touches production Mongo, so back up first.

### Meta Ads reported 5 purchases against 12 units sold — root cause + fix

**Root cause of lost website purchases.** `ui/dist/.../index.html:482` stashes the
`purchase_stape` payload in `sessionStorage` and only pushes it when the buyer reaches the
thank-you page (redirect fires on a 1.2s `setTimeout`). A closed tab, a dropped mobile
connection, or blocked storage loses that Purchase permanently. Meta's coverage stats
cannot reveal this: "percent of events sending" measures events that arrived, never the
ones that never fired — which is why Purchase showed fbc 98.2% / fbp 100% while the count
was short. Purchase CAPI had been deliberately removed from the API
(`gtm.service.ts:475`) to avoid duplicating Stape, leaving the browser as the single point
of failure.

**Current approach (supersedes the original gap-fill design).** The API sends every new
Purchase directly to Meta and requires `events_received >= 1`. It also sends the event into
Tagioo, while the browser keeps its existing Tagioo path. All copies use the stable
`event_id = order_<orderId>` and therefore require Tagioo's Meta tag to forward `event_id`
unchanged for deduplication.

- `gtm-snippets/meta-purchase-beacon.html` (new GTM tag): splices `attribution` into the
  `/add-order-by-*` POST (`_fbc`/`_fbp` cookies, `fbclid`, first/last-touch UTMs, the
  `_ab_xid` anonymous ID), stamps `event_id: order_<orderId>` on the `purchase_stape` push,
  and `sendBeacon`s the order id to `POST /api/order/purchase-fired`.
- `order.controller.ts` / `order.service.ts`: public `markBrowserPurchaseFired` sets
  `browserPurchaseFiredAt` + `browserPurchaseEventId` (idempotent).
- `addOrder` takes `req`, stamps `attribution.clientUserAgent` / `clientIpAddress`, and starts
  authoritative Tagioo + direct Meta delivery immediately after the order is saved.
- `scheduleWebsitePurchaseGapFill` is now a retry worker only: after 20 minutes it retries
  website orders explicitly marked failed/stuck, up to three attempts. It never sweeps old
  orders that have no tracking state.
- The API-served storefront patch adds `event_id` to the browser Purchase before its
  dataLayer push, so it matches the API copy even if the optional beacon tag is delayed.
- Incomplete-order add/update requests now persist attribution. Conversion by staff copies
  it into the real order and is forced to `manualOrderSource: phone`; ordinary admin orders
  continue to default to WhatsApp.

**Manual/WhatsApp order fixes.** The admin panel dist hardcodes `orderFrom:"admin"` and
sends no `manualOrderSource`, so every manually typed order fell through to `'other'` →
`action_source: 'other'`, the least attributable value Meta takes, and the existing
`whatsapp_ad → business_messaging` mapping was unreachable. Default is now `'whatsapp'`
(`chat`). `event_time` is clamped to `now - 6d` (`metaEventTime`) because `createdAt` on a
manual order is when an admin typed it — Meta rejects events older than 7 days outright.
Added `isDuplicateMetaPurchase` (same phone + same total within 24h, already reported) for
the case where a WhatsApp buyer also self-places on the site.

**Measurement, so this never needs a mongosh query again.**
`meta-tracking-health.service.ts` + `GET /api/dashboard/meta-tracking-health` and a new
**Meta tracking health** panel on `profit-dashboard.html`: per day, orders vs units,
website vs manual, browser-fired / website-API-sent / never-reported / manual-sent / failed,
coverage %, the last 10 failures with their error text, and sample beacon `event_id`s.
Only a direct Meta acknowledgement counts as reported; a browser push alone does not.

**Reconciliation.** `meta-ads.service.ts` pulled `spend` only. It now also requests
`actions,action_values` with `action_report_time=conversion` and
`action_attribution_windows=['7d_click','1d_view']`, storing `purchases`/`purchaseValue`
per day and per campaign. Conversion-time reporting is what makes Meta's count comparable
to our order records at all — the default credits a sale to the day of the click.

**Verified:** `nest build` passes; `git diff --check` clean. Attribution add/update harness
passes with fbc/fbp/fbclid and stable browser `event_id` injection. Snippet
exercised in a browser harness — attribution injected with fbc/fbp/campaign/fbclid,
existing attribution preserved, `event_id` stamped, inner (Stape) push still receives the
event, one beacon per order to the right URL as `application/x-www-form-urlencoded`,
repeat pushes deduplicated, non-purchase pushes untouched. Dashboard panel rendered against
fixture data (pill, 6 tiles, day rows, failure list). **Not verified live:** the API was
deliberately not started locally — `.env` may point at production Mongo. The repository's
`npm run lint` currently cannot run because no ESLint configuration exists, causing ESLint
8 to treat the configured source glob as ignored.

**Expectation check.** This closes the lost-browser-event bucket only. The rest of the
12-vs-5 gap is units vs orders (Meta counts purchase events, not copies), Ads Manager
reporting on click date, non-ad sales, and WhatsApp orders that stay unattributable until
`ctwa_clid` is available via the WhatsApp Cloud API. Campaign count should not equal order
count even when tracking is perfect.

- Meta Ads connected but ad spend stayed empty for every date range:
  - `syncSpend` logs (`Meta insights HTTP 200, body[0..300]: {"data":[]}`) showed a
    clean, error-free response with zero rows for both Today and Last 7 days —
    token/app/permissions were all fine. Root cause: `handleCallback` blindly took
    the *first* ad account from `/me/adaccounts`
    ([meta-ads.service.ts:61](api/src/pages/meta-ads/meta-ads.service.ts:61)), which
    only lists accounts the connecting Facebook user personally has a role on — not
    necessarily the one actually running Amolbooks campaigns. User confirmed the real
    ad account (`1025891126119809`, "Amol Books Ad Ac") via Meta Business Settings.
  - Fix: the backend already had `setAdAccountId`/`POST /api/meta-ads/set-account`
    for exactly this override, but no UI called it. Added an "Ad account" button next
    to Sync (visible once Meta is connected) that prompts for an ad account ID
    (prefilled with the currently stored one), posts it to `set-account`, then
    re-syncs automatically.
  - File: `api/upload/static/profit-dashboard.html`.
  - Inline-script syntax check, `git diff --check` → passed. Verified the button
    markup/handler render correctly via a static browser check (no live backend to
    exercise the full flow from this session).
  - Not yet verified end-to-end — user still needs to enter the correct ad account ID
    on the live dashboard and confirm ad spend populates after Sync.

- Meta Ads OAuth connect failing with "unexpected end of file":
  - Root cause: `handleCallback` used raw NestJS `HttpService` (axios) for the 3
    Graph API calls (short-lived token, long-lived token, `/me/adaccounts`), which
    requests gzip by default. A truncated gzip response crashes zlib decompression
    with the generic message "unexpected end of file", burying whatever real Meta
    error (or success) was underneath. `httpsGet()` in this same file already works
    around this with `Accept-Encoding: identity` (used by `syncSpend`/`diagnose`),
    but `handleCallback` predates that fix and was never migrated.
  - Fix: rewrote all 3 calls in `handleCallback` to use `httpsGet()` via a new
    `graphGetJson()` helper that parses the JSON and throws Facebook's actual
    `error.message` when present. Removed the now-unused `HttpService`/`firstValueFrom`
    import and constructor injection.
  - File: `api/src/pages/meta-ads/meta-ads.service.ts`.
  - `cd api && npm run build`, `git diff --check` → passed.
  - Not yet verified live — user confirmed `.env` values, app-live status, and
    restarts were already correct; diagnosis came from reading a real production
    log line (`pm2 logs amolbooks-api --lines 2000 --nostream | grep -i meta`)
    showing `Meta OAuth callback failed: unexpected end of file` twice. Verify by
    deploying and retrying Connect Meta — if it still fails, the log should now
    show Meta's real error text instead.

- Steadfast In Review count mismatch (dashboard showed 17, Steadfast panel showed 46):
  - Root cause: `runSteadfastInReviewSync` only re-checked orders already tagged
    `in_review` in our DB (to catch them leaving). Nothing re-checked orders stuck at
    `pending`/`hold`/`unknown`/`*_approval_pending` to see if Steadfast had since moved
    them into `in_review` — a missed or late webhook left those frozen forever. The
    existing "Backfill Courier" button didn't help either since it only targets orders
    with a completely empty `courierStatus.status`, and every order gets a status at
    creation.
  - Fix: the sync's candidate query now covers any non-terminal courier status
    (`$nin: ['delivered','partial_delivered','cancelled']`) instead of exact
    `in_review`, so the 60s live-check job also recovers orders that reached
    in_review without a webhook firing. The displayed count still queries exact
    `in_review` only. Added an `entered`/"recovered" count to the sync response and
    admin banner so the recovery is visible.
  - Files: `api/src/pages/sales/order/order.service.ts`, `api/upload/static/custom-orders.html`.
  - `cd api && npm run build`, inline-script syntax check, `git diff --check` → passed.
  - Not yet verified against live production numbers (no direct DB/Steadfast API access
    from this session) — verify by deploying and watching the "recovered" count in the
    In Review sync banner.
  - Note for future sessions: caught and fixed an unrelated Edit-tool side effect during
    this task — a targeted edit to `order.service.ts` silently normalized the entire
    file from mixed CRLF/LF to all-CRLF, producing a ~3500-line noise diff. Rebuilt the
    file from `git show HEAD` preserving original line endings before committing.
  - Pushed to `origin/main` as `33dd40b0`. VPS not yet deployed — run
    `scripts/vps-safe-pull.sh` then rebuild `api/` (source changed) per
    [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) deploy steps.

- Meta Ads OAuth diagnosis:
  - Meta callback failures now write a safe server-side error to the API logs and return to the dashboard with a clear configuration message instead of silently appearing disconnected.
  - The dashboard removes the one-time OAuth result query parameter after displaying it, keeping subsequent refreshes clean.

- Profit & Growth authentication recovery:
  - Fixed the standalone dashboard's re-login flow to use the admin API's `username` credential and top-level `token` response instead of incompatible email/nested-token fields.
  - Dashboard and custom-orders now share the refreshed admin token; a rejected/expired token is cleared and prompts for a new sign-in rather than leaving every profit metric stuck at `Unauthorized`.

- Steadfast missing-charge recovery:
  - Fixed the scheduled courier status poll so it updates nested courier-status fields instead of replacing the whole object and erasing an already-saved delivery charge.
  - Normalized Steadfast charge values from numeric strings and both `delivery_charge`/`delivery_fee` response variants across webhooks, status reconciliation, historical backfill, scheduled polling, and order creation responses.
  - A separate guarded background batch prioritizes delivered/partially delivered consignments missing a charge, then checks pending, held, and cancelled consignments. It retries each missing charge at most once per six hours and saves only an actual amount returned by Steadfast—never an estimated tariff.
  - Admin page initialization starts the guarded reconciliation automatically; the queue banner reports charges added, while failed or charge-less lookups retain Awaiting Charge with a diagnostic tooltip.
  - Separated missing-charge recovery from the visible In Review refresh after it made the tab wait for up to 50 courier lookups. The In Review response now processes only its own queue at a bounded concurrency of eight, then charge recovery continues independently at five concurrent requests; the browser also falls back to saved statuses after 35 seconds rather than leaving the queue spinner stuck.

- Live Steadfast In Review reconciliation:
  - Fixed the admin/Steadfast queue-count mismatch caused by stale saved `in_review` values: opening the tab now checks the current courier status server-side and repeats every 60 seconds while the tab is visible and no rows are selected.
  - Each run is admin-only, limited to 50 saved In Review consignments, uses five concurrent Steadfast requests, prevents overlapping runs, and reuses a result for 45 seconds to control courier API load.
  - Orders that Steadfast has advanced are updated in MongoDB and removed from the tab; unchanged orders only record their last check, while failed lookups retain their saved status and a bounded diagnostic instead of disappearing incorrectly.
  - Print Selected excludes orders moved out by the live check, and Print All refreshes the courier queue before fetching printable orders.

- Mobile order-view recovery:
  - Corrected the responsive table column map after Courier Status and Courier Charge shifted the View action from column 10 to column 12; mobile now keeps only the essential order fields and a large icon-only View button.
  - Reworked the order-details popup for phone viewports using safe-area padding, dynamic viewport height with `vh` fallback, a contained momentum-scrolling body, compact order/product sections, and a non-scrolling footer whose totals and actions remain reachable.
  - Added a narrower-phone layout that removes the name column from the list and stacks modal customer/address/payment panels to prevent horizontal clipping.

- In Review courier queue and thermal-label printing:
  - Added an exact courier-status In Review tab and count; orders leave the queue automatically after Steadfast changes their saved status, with a guarded 60-second refresh while the tab is visible and no rows are selected.
  - Added Print Selected and Print All In Review actions. Print All re-fetches the live queue immediately before rendering and caps a single print job at 300 labels for browser/printer safety.
  - Generated one 2×4-inch page per order with Amol Books merchant identity, consignment barcode, tracking QR, invoice/SF IDs, recipient details, COD, print time, and full Amolbooks product names/quantities. Long product lists use progressively compact typography.
  - Label generation stays in the browser; barcode/QR libraries receive no order payload over the network, and text fallbacks keep labels usable if either renderer is unavailable.

- Courier charge visibility:
  - Added a separate Courier Charge column beside Courier Status in the custom order list, showing the amount reported by Steadfast or an honest Awaiting Charge state when no webhook charge exists.
  - Added raw courier charge to CSV exports; the display remains separate from customer delivery fees and does not change profit calculations.

- Safe historical Steadfast status backfill:
  - Added a super-admin/admin-only endpoint and order-list button that retrieves missing historical courier statuses using saved Steadfast consignment IDs.
  - Backfill runs in resumable 15-order batches with at most three concurrent courier requests and a 10-second status-request timeout; closing the page or an API failure leaves untouched orders available for the next run.
  - Successful results are saved as courier status plus history without changing Amolbooks order/payment status. Failed consignments record a bounded error, are skipped so later orders continue, and require an explicit retry click to prevent infinite loops.

- Steadfast courier-status webhook and order-list column:
  - Added a bearer-authenticated Steadfast webhook endpoint that matches orders by consignment ID with invoice/order ID fallback, stores delivery/tracking updates and a capped event history, ignores duplicate deliveries, and prevents older events from replacing newer state.
  - Added a separate Courier Status column to the custom order list without changing Amolbooks order status, payment status, stock, or notifications.
  - Mapped all documented Steadfast delivery states, including in-review, hold, partial delivery, and approval-pending variants; tracking messages appear on badge hover and exports now include the raw courier status.
  - New Steadfast consignments immediately start as In Review. Corrected the existing six-hour fallback poll to match the configured courier properly and update only courier status, allowing recent pre-webhook orders to backfill.
  - Requires `STEADFAST_WEBHOOK_TOKEN` in production and the callback URL/token to be entered in the Steadfast panel.

- Checkout order-summary simplification:
  - The initial GTM-only delivery did not activate after a VPS pull because repository files do not publish a GTM container; moved the behavior into the existing API-injected storefront price script so the normal VPS build/restart deploys it automatically.
  - The enhancement removes the displayed list-price subtotal and discount rows from both mobile and desktop summaries.
  - The summary now shows the actual order value, shipping charge, and final payable total; actual order value is calculated as grand total minus shipping, with subtotal minus discount as a fallback.
  - Angular's original calculated values remain in the DOM, so quantity, coupon, and delivery-area changes continue to update the displayed amounts without hard-coding screenshot values.
  - Replaced the price script's fixed cache version with a content hash so nginx/Cloudflare cannot retain the pre-fix checkout script after deployment.
  - JavaScript syntax, a mobile/desktop checkout DOM fixture (৳602 plus a live recalculation to ৳710), `git diff --check`, and `cd api && npm run build` passed.
  - The API-injected script fixture also passed with the production screenshot values (৳250 − ৳55 = ৳195) and a live total/shipping update to ৳210 on both mobile and desktop summaries.
  - Follow-up fixture verified the restored final payable row: actual ৳195 + shipping ৳60 + final total ৳255, including recovery when the previous script had already marked the total row hidden.
  - `cd api && npm run lint` remains blocked before linting because ESLint reports the configured glob is fully ignored.

- Profit-dashboard sold-product completeness:
  - Removed the hard 50-row API cap that silently omitted sold products from longer dashboard ranges.
  - Product performance now returns every product with at least one unit in a valid order, excludes products found only in cancelled/refunded/returned orders, and sorts by units sold then net sales.
  - Added total distinct products and total units to the response and dashboard badge so the visible table can be reconciled against the selected period.
  - A 60-product fixture returned all 60 products and 1,830 units while excluding a cancelled-only product; dashboard inline-script parsing, `git diff --check`, and `cd api && npm run build` passed.
  - `cd api && npm run lint` still fails before linting because ESLint reports the configured glob is fully ignored.

- Stock management publisher filter:
  - Added an authenticated publisher-option endpoint sourced from publishers actually attached to products, including each publisher's product count.
  - Added a responsive publisher dropdown to the stock toolbar and publisher labels to product cards.
  - Publisher selection now scopes the paginated product list, all/low/out summary counts, and urgent-restock rail; free-text search also matches publisher names.
  - Stock page inline scripts parsed successfully, `git diff --check` passed, and `cd api && npm run build` passed (TypeScript deprecation warnings only).
  - `cd api && npm run lint` still fails before linting because ESLint reports the configured glob is fully ignored.

- Incomplete-checkout address capture regression:
  - Found that checkout first creates an incomplete order when the phone number becomes valid, then progressively updates that record as the customer enters the address and other fields.
  - The July 24 admin-editor security change put `AdminJwtAuthGuard` on the shared update endpoint, causing every storefront follow-up update to return 401 and leaving the initial phone-only record in the dashboard.
  - Restored the existing storefront update route with a strict checkout-field allowlist and protection against modifying converted records.
  - Added a separate admin-authenticated update route for editor changes, fraud results, and admin notes; conversion/audit fields remain immutable.
  - Existing address-less records cannot be backfilled automatically because the rejected address values were never persisted; they can be completed manually with Edit.

- Meta Purchase External ID coverage:
  - Confirmed the existing Web GTM Purchase tags already map `user_data.customer_id` to Meta `external_id` and the Data Tag's `user_id`; the missing source value, rather than the tag configuration, was the root cause.
  - Storefront Purchase payloads now include the existing persistent first-party anonymous ID as `user_data.customer_id` before the pending Purchase is released to GTM. Existing customer IDs are preserved.
  - Direct `/api/gtm/*` browser payloads now carry the same customer ID alongside the analytics anonymous ID.
  - Manual/admin purchases now send `user_id` through Tagioo and `external_id` through the direct Meta fallback, preferring the account ID, then attribution ID, then a deterministic non-plaintext customer key.
  - No event names, values, triggers, Pixel IDs, tokens, or Purchase deduplication IDs were changed.

- Manual admin-order Tagioo delivery:
  - Changed authenticated admin/AI-assisted Purchase tracking from direct-Meta-only to Tagioo server GTM first, using the already-published first-party Data Client endpoint at `https://server.amolbooks.com/data`.
  - Manual Purchase events now carry the stable order event ID, final grand total/currency, order and catalog product IDs, quantities/prices, source, and SHA-256 customer matching fields so the existing server-container Purchase tags can process them.
  - Kept the direct Meta CAPI integration as a same-event-ID fallback only when Tagioo transport fails, preventing lost conversions while retaining Meta deduplication safety.
  - Persisted whether each Purchase used Tagioo or direct fallback, the Tagioo event ID, and any Tagioo transport error for production diagnosis.
  - Sent a harmless `amolbooks_manual_transport_test` event to production `/data`; it returned HTTP 200 with a server `unique_event_id`, proving the Data Client is live without generating a fake Purchase.
  - After production showed the SDK-style POST as an incoming Purchase but omitted it from Purchase Inspector, aligned backend delivery with the web container's existing Data Tag transport: `event=purchase` plus Base64-encoded event metadata in `dtdc`. A harmless custom-event probe of this exact transport returned HTTP 200 and the expected tracking-pixel response.

- AI Assist definitive spinner/root-cause fix:
  - Fixed the actual browser exception: the separate AI Assist IIFE was calling private `getToken`, `authHeaders`, and `showLogin` functions from another scope after enabling the spinner, so execution stopped before either the request or timeout existed.
  - Made AI Assist authentication self-contained, exposed the existing order-list refresh intentionally, and added an authenticated request-ID status endpoint so a saved order is recognized even if the original POST response is delayed.
  - The modal now polls durable order state and has a hard 20-second terminal deadline on every path, while retaining duplicate-safe retries.

- AI Assist order-creation hang fix:
  - The authenticated admin endpoint now returns immediately after the order is durably saved; incomplete-order marking, sales counters, stock, invoice, fraud, cart, SMS/email, and Meta work no longer hold the modal request open.
  - Added a stable per-attempt manual-order request ID with database uniqueness, so a browser timeout or retry returns the already-created order instead of creating a duplicate.
  - Added a 30-second browser abort that always restores the Create Order button and gives a safe retry message rather than leaving the modal on “Creating…” forever.

- Manual admin-order Meta delivery reliability:
  - Detached the authenticated manual-order Meta CAPI Purchase from the shared stock/invoice/fraud/SMS/email background chain, so an unrelated operational failure can no longer skip the Meta event.
  - Added three bounded CAPI attempts using the same stable order event ID for safe Meta deduplication, plus a 10-second HTTP timeout and persisted sent/failed/attempt diagnostics on the order.
  - Added capped recovery on API startup and every five minutes for recent manual orders that were missed, failed, or left in a stale sending state; this also recovers across a process restart without replaying successful events.
  - Website orders remain on the Tagioo path and are excluded from this direct manual-order CAPI flow, preventing duplicate Purchase events.

- Offline/manual Meta Purchase tracking hardening:
  - Removed the public anonymous `source: admin_manual` marker. AI Assist now uses a dedicated authenticated endpoint that reloads selected products, computes discounted totals server-side, and delegates to the proven admin-order creation flow; website orders continue through Tagioo and cannot enter the offline CAPI branch.
  - WhatsApp orders now send Meta Purchase with `action_source: chat`; click-to-WhatsApp, phone, email, walk-in, and other manual sources map to their corresponding Meta action sources.
  - Manual Purchase payloads use final order totals and Mongo product IDs matching the Meta catalog, with normalized/hash-only customer matching data.
  - Added atomic MongoDB claiming plus persisted sending/sent/failed state and stable order event IDs, preventing repeated application submissions and recording real Meta acknowledgement or failure.

- Tagioo server-side tracking migration:
  - Added an idempotent API startup/response patch that replaces the hardcoded Stape web GTM loader and noscript URLs with Tagioo's first-party loader on `server.amolbooks.com`, without directly editing the compiled storefront.
  - Kept the existing Web GTM container ID, dataLayer event names, server event domain, and delayed-loading behavior unchanged.
  - Corrected ViewContent, AddToCart, and InitiateCheckout server-side values to use each product's final `afterDiscountPrice`, with the storefront's cash/percentage discount calculation as a fallback. Purchase remains unchanged and continues to include the final order total such as delivery charges.
  - Made Brave/Shields Purchase delivery resilient: the first-party Tagioo loader starts immediately on the order-success route, pending Purchase stays in session storage until the loader signals ready, and the normal 10-second GTM delay remains on every other route.

- Profit & Growth decision dashboard:
  - Added authenticated `GET /api/v2/dashboard/decision-analytics` without breaking the existing profit endpoints. The response contains summary/comparison metrics, trend, product performance, order quality, funnel, ranked opportunities, and data-quality coverage with actual/estimated/allocated/unavailable money bases.
  - Split contribution into expected profit for valid active/placed orders and realized profit for delivered orders, with cancellation/refund/return handling, equal-length previous-period comparisons, Dhaka date boundaries, allocated ad spend, and explicit missing-data warnings. Missing COGS or incomplete daily ad coverage now makes profit unavailable instead of silently subtracting zero.
  - Snapshot `costPriceAtOrder` on new order lines and added actual courier, packaging, payment, refund, and return-loss fields. Existing lines without snapshots remain unavailable until reviewed and backfilled; current catalog cost is never substituted into historical profit.
  - Added persistent first/last-touch order attribution plus a stable anonymous storefront ID, and made PostHog funnel queries reuse that identity when the required environment variables are configured.
  - Extended paginated daily Meta synchronization with campaign/ad-set/ad breakdowns, added product profitability/stock-cover decisions, frequent product-pair candidates, source/payment/location/customer/value-band quality segments, and new/repeat customer, second-purchase, reorder-interval, and customer-value metrics.
  - Standardized manual phone/WhatsApp sales with outcome, payment, campaign, phone, products, and operational-cost fields; moved all entry forms into a drawer.
  - Replaced the fixed-width report with a responsive Workbench dashboard: eight comparison scorecards, Action Center, funnel, daily/weekly trend, compact heatmap, product decision table, order quality, and data quality. Verified 320/375/414/768/1440px with no page overflow.
  - Added authenticated order-cost correction and recommendation-action endpoints. “Mark acted” stores the recommendation baseline and later returns before/after metric deltas for the experiment loop.
  - New optional funnel configuration: `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_PROJECT_ID`, and `POSTHOG_QUERY_HOST` (defaults to `https://us.posthog.com`).

- Incomplete-order editing:
  - Added an Edit action to unconverted rows in the API-served incomplete-orders dashboard, without changing the compiled admin bundle.
  - Added a responsive editor for customer/contact/address/payment details, customer note, delivery charge, products, quantities, and per-product unit prices.
  - Product add/replace uses Amolbooks' existing catalog search API; product, delivery, and grand totals recalculate immediately and the saved values flow into the existing Add Order and Send to Courier actions.
  - Added an API-served, cache-busted editor asset and restricted incomplete-order updates to authenticated admins plus an explicit editable-field allowlist, protecting conversion and audit fields.
  - Fixed VPS deployment of the editor button: the safe-pull script now permits only tracked `api/upload/static/*.html` application assets while continuing to exclude product images, invoices, CSVs, backups, and every other runtime upload path.

- Special-package detail redesign implementation:
  - Added an API-served storefront enhancement for `/special-package-details/:id`, leaving compiled Angular artifacts untouched.
  - Reframed the oversized offer banner as a responsive Split Studio layout with package title, description, book count, and package price alongside contained artwork.
  - Added sanitized short descriptions to every included book and replaced misleading list-price-only labels with calculated selling prices and savings (for example, ৳550 − ৳240 = ৳310 and ৳900 − ৳194 = ৳706).
  - Restyled the included-book rows, metadata, price summary, and mobile purchase actions using the existing Amol green/cream visual language.
  - Removed translator and category fields from package book rows, and simplified the package totals to book count plus the actual discounted package price only.
  - Package pricing is now dynamic: sum each included product's discounted unit price multiplied by its package quantity, then apply the backend package-level cash or percentage discount once.
  - Removed the duplicate injected bottom total so the page uses Angular's backend-calculated package total, and changed the injected script URL to a content hash so Cloudflare's immutable cache cannot keep serving stale pricing code after deployments.

- Profit-dashboard Dhaka date fix:
  - Profit analytics, product drill-down, and top-product queries now convert selected calendar dates to full `Asia/Dhaka` day boundaries before querying MongoDB.
  - This includes orders created from 12:00 AM through 5:59 AM Dhaka time that were previously omitted from a single-day selection because `YYYY-MM-DD` was parsed as UTC.
  - Dashboard-generated "today" date strings now explicitly use `Asia/Dhaka`, independent of the browser/device timezone.

- Urgent-restock prioritization:
  - Added authenticated `GET /api/product/stock-urgent?days=14`, which evaluates every tracked product against the existing weighted demand forecast rather than the current inventory page or manual low-stock threshold.
  - Urgent results include out-of-stock products plus products projected to run out within 14 days, sorted by out-of-stock, shortest coverage, and highest forecast demand; untracked/zero-demand products are excluded unless already out of stock.
  - Added a sticky, independently scrolling Urgent Restock rail beside the desktop stock grid, with compact stock/forecast/coverage cues and suggested 30-day reorder quantities.
  - At 1320px and below the rail moves above the inventory grid as a horizontally scrollable strip; verified no page overflow through 320px.
  - Rail Restock actions reuse the existing purchase modal and prefill the suggested quantity; successful purchases and manual stock edits refresh the rail immediately.
- Stock-management page modernization:
  - Replaced the wide product table in `api/upload/static/custom-orders.html` with a responsive three-column product card grid (two columns at tablet width, one on phones).
  - Each card now surfaces product image/name/SKU/price, live stock status, quantity stepper, low-stock threshold, restock/history actions, and inline save feedback.
  - Stock and threshold edits autosave after a short debounce; rapid edits are versioned so an older response cannot overwrite newer UI state.
  - Stock results are globally ranked by the existing `totalSold` counter before pagination, with sold quantities shown on cards; filters and search keep the same best-selling-first order.
  - Product cards show units sold today, units sold in the rolling last 30 days, and a next-30-day demand forecast. Forecasts weight the latest 30 days at 70% and the preceding 30 days at 30%, falling back to the latest period when no older sales exist; cancelled/refunded/returned orders are excluded.
  - Simplified the stock-mode top bar and responsive summary cards so the page has no horizontal overflow down to 320px.
  - Preserved the existing stock APIs, order deduction, cancel/return restocking, purchase logging, and movement history behavior.
- Salesman custom-order access tightening:
  - `api/upload/static/custom-orders.html` detects `role: salesman` from the stored admin JWT, hides Import WooCommerce, Profit Dashboard, Back to Admin, the analytics snapshot, and money summary cards.
  - Profit/ad-spend dashboard APIs require Super Admin/Admin role guards so hidden analytics are not exposed by direct API calls.
- Product price readability tweak:
  - Added API-served `/storefront-price-english-digits.js` injection in `api/src/main.ts`, leaving compiled `ui/dist` untouched.
  - Moved the storefront HTML injection middleware before `ServeStaticModule` registration so static storefront routes receive the script instead of bypassing the fallback.
  - Added `api/src/storefront-price-script.ts` to convert Bangla numerals inside product, cart sidebar, and checkout summary price blocks to English numerals and apply a clearer numeric font.
  - Hid the checkout `.condition-area` terms/instructions block and auto-check the hidden terms field defensively.
  - Added an API startup installer that writes the same script/tag into `ui/dist/angular-ui/browser` at runtime, so nginx-served `amolbooks.com` storefront pages receive the local patch without GTM.

## Files most recently touched (why)

- `api/src/pages/sales/order/order.service.ts` — incomplete-order add now merges by phone
  instead of inserting duplicates; empty values never overwrite filled fields.
- `api/src/schema/incomplete-order.schema.ts` / `api/src/dto/incomplete-order.dto.ts` —
  persist `division`/`area`/`zone` from checkout.
- `api/upload/static/custom-orders.html` — `rowAddress()` for the list, modal and CSV.
- `api/src/pages/dashboard/decision-dashboard.service.ts` — versioned decision analytics, trusted profit calculations, recommendations, cohorts, and experiment baselines.
- `api/src/pages/dashboard/schema/analytics-action.schema.ts` — persistent acted-on recommendations.
- `api/upload/static/profit-dashboard.html` / `profit-dashboard-tokens.css` — responsive decision cockpit and named visual tokens.
- Order/manual-sale/Meta schemas and order service — historical costs, attribution, operating-cost fields, richer phone sales, and granular ad spend.
- `api/src/storefront-attribution-script.ts` / `api/src/main.ts` — stable storefront identity and first/last-touch capture without editing compiled UI assets.
- `scripts/vps-safe-pull.sh` — explicitly permits the tracked dashboard token stylesheet while preserving runtime uploads.
- `api/src/main.ts` — injects the local storefront price script into served SPA HTML.
- `api/src/admin-incomplete-order-editor-script.ts` — responsive incomplete-order editor served by the API.
- `api/upload/static/custom-orders.html` — exposes Edit on unconverted incomplete-order rows.
- Incomplete-order controller/service — require admin authentication and safely persist editor fields.
- `api/src/storefront-price-script.ts` — storefront price digit/font override script.
- `api/src/storefront-special-package-script.ts` — special-package page redesign and dynamic package-price display.
- `api/src/shared/utils/special-package-price.util.ts` — shared product-subtotal calculation for special packages.
- Special-package, cart, and order services — populate package products and use their discounted subtotal before applying the backend package discount.
- `api/upload/static/custom-orders.html` — salesman restrictions plus responsive stock cards and autosaving quantity controls.
- `api/src/pages/product/product.controller.ts` / `product.service.ts` — authenticated global urgent-stock feed and forecast-based urgency ranking.
- `api/src/pages/dashboard/dashboard.controller.ts` — protect profit/manual-sales dashboard endpoints from salesman access.
- `api/src/pages/meta-ads/meta-ads.controller.ts` — protect Meta Ads spend/config/expense endpoints from salesman access.
- `gtm-snippets/lever5-checkout-gift.html` — checkout free-gift widget iterations (above).
- Backend free-gift/recent-buyers endpoints (`api/src/pages/order`, `OrderOffer` schema) —
  supporting the GTM levers.

## Known bugs / incomplete / TODOs

- Incomplete orders created before `991a080a` are still split across duplicate rows with the
  address on whichever row won the race. Needs a one-off merge script (group by phone + day,
  keep longest address, delete the rest) run against production Mongo after a backup.
- Historical orders created before this change need a reviewed COGS/courier/fee backfill to become fully actual; missing historical COGS makes contribution unavailable meanwhile.
- PostHog funnel stages remain unavailable until the personal API key and project ID are configured in production.
- No committed test coverage; `npm test` is scaffolding only.
- Deploy script TODO (per ops notes): finalize `/home/amolbooks/deploy.sh` wrapper on VPS
  with `.env` safety net.
- Meta Ads env vars may not be set in production.
- Secrets hardcoded in `api/src/config/configuration.ts` — should move to env.

## Next recommended tasks for Codex

1. Verify GTM snippet `API_BASE` values match the current `ui/dist` host before any snippet edit.
2. Move hardcoded secrets in `api/src/config/configuration.ts` into `.env` (SSL payment,
   Google OAuth, SMS token, Atlas fallback) — low-risk, high-value, source-side only.
3. Add a minimal smoke test / health endpoint check for the free-gift + recent-buyers flows.

## Commands already run this session

- `cd api && npx tsc --noEmit` after the incomplete-order duplicate/address fix → passed.
- `node --check` on the `custom-orders.html` script block containing `rowAddress` → passed.
- `rowAddress()` extracted and run against 5 fixtures (street+area+division, location only,
  whitespace-only address, empty order, duplicate city/street) → expected output.
- `git push origin main` → `032a9b10..991a080a`.

- Incomplete-order public/admin update allowlist smoke test: storefront address persisted, privileged/immutable fields were rejected, converted records were protected, and authenticated admin fields remained available → passed.
- `api/upload/static/custom-orders.html` inline scripts and the injected incomplete-order editor script syntax checks → passed.
- `cd api && npm run build` after the incomplete-order address fix → passed (TypeScript deprecation warnings only).
- `cd api && npm run lint` after the incomplete-order address fix → still cannot lint because the configured glob is fully ignored.
- `git diff --check` after the incomplete-order address fix → passed.

- Storefront External ID fixture: created a pending Purchase without `customer_id`, ran the injected attribution script, and confirmed the stable ID was persisted and added to the Purchase → passed.
- `cd api && npm run build` after Meta Purchase External ID coverage → passed (TypeScript deprecation warnings only).
- `cd api && npm run lint` after External ID coverage → still cannot lint because the configured glob is fully ignored.
- `git diff --check` after External ID coverage → passed.

- Tagioo Data Client production probe (`amolbooks_manual_transport_test`) → HTTP 200 with a server `unique_event_id`; no fake Purchase was sent.
- `cd api && npm run build` after manual-order Tagioo routing → passed (TypeScript deprecation warnings only).
- `cd api && npm run lint` after manual-order Tagioo routing → still cannot lint because the configured glob is fully ignored.
- `git diff --check` after manual-order Tagioo routing → passed.

- Profit decision fixture: verified cancelled revenue exclusion, expected contribution ৳218, allocated realized contribution ৳144.43, 67% historical COGS coverage, restock recommendation, 50% second-purchase rate, and recommendation baseline persistence.
- Historical-cost drift fixture: changed the catalog cost of a legacy line from ৳100 to ৳999; both overall and product contribution remained unavailable instead of rewriting history → passed.
- Profit-dashboard and storefront-attribution JavaScript syntax checks → passed.
- Profit-dashboard browser fixture: populated metrics, basis labels, Action Center, funnel, trends, product decisions, order-quality segments, and data warnings rendered with no browser errors.
- Profit-dashboard interaction checks: Daily/Weekly switch, data-entry drawer, and Mark acted controls → passed.
- Profit-dashboard responsive audit at 320/375/414/768/1440px: no document overflow, no wrapped buttons, responsive scorecard columns, and horizontally contained product table → passed.
- `cd api && npm run build` after the decision dashboard and experiment loop → passed (TypeScript deprecation warnings only).
- `cd api && npm run lint` → still fails before linting because ESLint reports the configured glob is fully ignored.
- `bash -n scripts/vps-safe-pull.sh` and `git diff --check` → passed.

- Live production check after the first deploy → confirmed the old dashboard HTML had no Edit button or editor script because `vps-safe-pull.sh` skipped all `api/upload/*` paths.
- Incomplete-order editor JavaScript syntax check → passed.
- Mocked DOM/load/product-search/totals/save flow → passed; verified Amolbooks catalog request shape and admin auth header.
- Incomplete-order update allowlist smoke test → passed; editable values persist while forged `status` and `orderId` values are ignored.
- `cd api && npm run build` after incomplete-order editing → passed (TypeScript deprecation warnings only).
- `cd api && npm run lint` after incomplete-order editing → still fails before linting because ESLint reports the configured glob is fully ignored.
- `git diff --check` after incomplete-order editing → passed.
- Storefront special-package cache-bust check: injected asset version is now the first 12 characters of its SHA-256 content hash (`d8e6e766a7c1` for this build), with no hardcoded package price or duplicate bottom-total element → passed.
- Live special-package API check: product subtotal ৳1,228, cash discount ৳20, final Angular package total ৳1,208 → passed.
- Live responsive audit at 320/375/414/768px: no horizontal overflow and purchase button labels remain single-line.
- Live production inspection: Angular's original package total was correctly ৳1,208, while Cloudflare served the old hardcoded ৳1,221 injected script from an immutable one-year cache under unchanged `?v=20260724-1`.
- Dynamic special-package cash-discount check: ৳310 + ৳706 + ৳212 = ৳1,228 product subtotal; backend cash discount ৳20 produces ৳1,208 → passed.
- Dynamic special-package percentage/quantity check: discounted product subtotal ৳230; backend 10% package discount produces ৳207 → passed.
- Special-package injected script syntax check after dynamic pricing → passed.
- `cd api && npm run build` after dynamic special-package pricing → passed (TypeScript deprecation warnings only).
- `cd api && npm run lint` after dynamic special-package pricing → still fails before linting because ESLint reports the configured glob is fully ignored.
- Special-package production data check: confirmed ৳550 − ৳240 = ৳310, ৳900 − ৳194 = ৳706, and ৳275 − ৳63 = ৳212; confirmed package and product descriptions are populated.
- Special-package injected DOM test: all three corrected prices, three descriptions, and package summary rendered from mocked API data.
- Special-package live-page browser verification at 320/375/414/768/1440px: no horizontal overflow; corrected prices and all descriptions rendered at every width.
- Special-package desktop and 375px mobile visual QA: constrained artwork, responsive Split Studio hero, compact book rows, and inline purchase panel verified.
- Special-package palette contrast check: body, muted, accent, and focus colors meet their applicable WCAG contrast thresholds on both offer surfaces.
- Special-package metadata/total refinement verified at 375px and 1440px: only author metadata remains; totals show book count and one final discounted package price, with no overflow.
- Special-package injected script syntax check → passed.
- `cd api && npm run build` after special-package redesign → passed (TypeScript deprecation warnings only).
- `cd api && npm run lint` after special-package redesign → still fails before linting because ESLint reports the configured glob is fully ignored.
- `git diff --check` after special-package redesign → passed.

- Profit-dashboard date diagnosis: confirmed single-day queries began at `00:00 UTC` (`06:00 Asia/Dhaka`) while calendar grouping already used `+06:00`.
- Profit-dashboard Dhaka range check: confirmed `2026-07-23` maps to `2026-07-22T18:00:00.000Z` through `2026-07-23T17:59:59.999Z`.
- Profit-dashboard inline script syntax check → passed.
- `cd api && npm run build` after profit-dashboard fix → passed (TypeScript deprecation warnings only).
- `cd api && npm run lint` after profit-dashboard fix → still fails before linting because ESLint reports the configured glob is fully ignored.
- `git diff --check` after profit-dashboard fix → passed.

- Urgent-restock rail: verified 0/1/7/14-day products are included, 15-day products are excluded, and untracked/zero-demand products are excluded unless out of stock.
- Urgent-restock browser preview: verified right rail at 1440px and horizontal above-grid rail at 1280/768/375/320px with no page overflow; suggested quantity prefill passed.
- Stock page inline scripts after urgent-restock changes → all 3 passed Node syntax checks.
- `cd api && npm run build` after urgent-restock endpoint → passed (TypeScript deprecation warnings only).
- Stock demand metrics browser preview: verified real card markup with four-digit forecasts at 1440/768/414/375/320px, no page or metric overflow, and no browser console errors.
- Stock page inline scripts after demand strip → all 3 passed Node syntax checks.
- `cd api && npm run lint` after demand metrics → still fails before linting because ESLint reports the configured glob is fully ignored.
- `cd api && npm run build` after demand metrics → passed (TypeScript deprecation warnings only).
- Best-selling stock sort: confirmed `totalSold` is the existing order-created sales counter and the stock query sorts by it before pagination.
- Stock card inline scripts after sold-count cue → all 3 passed Node syntax checks.
- `cd api && npm run lint` after best-selling sort → still fails before linting because ESLint reports the configured glob is fully ignored.
- `cd api && npm run build` after best-selling sort → passed (TypeScript deprecation warnings only).
- Stock redesign browser preview with mock inventory: verified 3 columns at 1440px, 2 at 768px, and 1 at 414/375/320px with no horizontal overflow; quick quantity autosave passed and browser console had no errors.
- Stock page inline scripts parsed with Node `new Function` syntax checks → all 3 passed.
- `git diff --check` after stock redesign → passed.
- `cd api && npm run lint` after stock redesign → still fails before linting because ESLint reports the configured glob is fully ignored.
- `cd api && npm run build` after stock redesign → passed (TypeScript deprecation warnings only).
- `git status` → clean before edits.
- Read `PROJECT_CONTEXT.md` and `CURRENT_WORK.md`.
- Inspected custom-orders static page and relevant admin/order/dashboard/meta controllers.
- `cd api && npm run lint` → failed before linting because ESLint reports the configured glob is fully ignored.
- `cd api && npm run build` → passed.
- `git diff --check` → passed.
- Added local product-price injection; API build is required for deployment.
- `node` syntax check for `api/src/storefront-price-script.ts` script body → passed.
- `cd api && npm run build` after local injection → passed.
- Moved storefront price injection earlier in `api/src/main.ts`; `cd api && npm run build` → passed.
- Extended local price font/digit script to cart sidebar and checkout selectors; Nest watch compile → passed with 0 errors.
- Hid checkout condition/terms block in the local injected script; Nest watch compile → passed with 0 errors.
- Added API startup static storefront patch installer; `cd api && npm run build` → passed.
- Storefront product-page repair: added a same-origin localhost catalogue proxy, including a reliable read-only library endpoint, so injected category shelves and author records use the published catalogue instead of fixture-only local data. Added a legacy profile-image fallback for the Khalid Abu Shadi author record. Verified the Moner Moto Salat category shelves populate and its author image resolves to the published profile image.
- Sticky product-page search now mirrors text and Enter submission to the compiled header's real search control, preserving the storefront's native search flow.
- `cd api && npm run build` after the storefront repair → passed. `npm run lint` remains blocked before linting because the configured glob is fully ignored.
- Cart recently-viewed shelf: moved it outside Angular's `app-cart` host so cart redraws cannot remove and recreate it, eliminating the visible flicker. `cd api && npm run build` → passed.
- Cart desktop layout: locked the recently-viewed shelf to one compact four-card row, normalized its card/image/text/button geometry, and suppressed the product-only sticky actions on the cart route. Mobile rules are unchanged. Verified at 1024/1440px with no horizontal overflow; API build passes, while lint remains blocked by the existing all-files-ignored ESLint configuration.
- Cart desktop offer panel: rebuilt the free-notebook progress area and three suggested-book cards into a compact, aligned grid with restrained typography and proper cart buttons. Rules start at 768px; phone layout remains unchanged.
- Cart popular-books shelf: restored the native “জনপ্রিয় কিছু বই দেখুন” carousel while keeping unrelated cart-route product sections suppressed.
- Cart popular-books desktop actions: replaced raw browser buttons with full-width Amol-green Add to Cart controls, including hover, focus, active, and disabled states. Mobile styling remains unchanged.
- Checkout cleanup: permanently hide the competing free-notebook offer widgets on the checkout route instead of repeatedly removing/recreating them, and constrain the Cash on Delivery icon to 40px.
- Cart synchronization: corrected the injected cart key to Angular's real `Amolbooks_USER_CART_1`, one-time merges/removes the wrongly cased legacy cart, keeps the native bottom-navigation count aligned, and forces full cart/checkout route loads so every surface rebuilds from the same product list.
- Cart gift offer add: cache gift-card product metadata before buttons render and use that cache for immediate cart-page repaint, so gift products add dynamically even from an empty local cart. Local cart reads now use the local cart snapshot to avoid stale authenticated responses.
- Product-detail category shelves: replaced the preview-only `/library` request with the production-supported `/product/get-all` catalogue request, so “বিষয়ভিত্তিক জনপ্রিয় বই” loads from published, in-stock products on both localhost and the live site.
- Special-package cart consistency: preserved `specialPackage`, `cartType`, and cart IDs while synchronizing guest/authenticated carts; package rows are no longer treated as missing ordinary products, hidden as stale, or allowed to overwrite the native cart total with a partial ৳0 value.
- Cart deletion reliability: guest and authenticated mutations now resolve both ordinary-product and special-package identities, return their async completion, and keep injected delete/quantity controls locked until the request settles to prevent duplicate mobile taps and overlapping mutations.
- Last-item cart deletion: when an injected guest-cart row removes the final item, the cart now reasserts the empty native/local/tab snapshots after Angular's unload teardown and reloads once, preventing Angular's stale in-memory cart from resurrecting the removed item before it switches to the separate empty-cart template. Multi-item removals continue without a route reload.
- Unified remaining cart entry points: cart-page popular-book buttons now retain their already-resolved product IDs and use the standard direct add flow; special-package Add/Buy actions now persist the backend-supported `specialPackage`/`cartType: 1` line through the same guest/authenticated bridge before cart or checkout navigation. Native package rows receive stable package IDs and shared remove/quantity controls so returning from checkout cannot strand an undeletable package.
- `node scripts/check-product-cart-state.cjs` after the package-cart fix → passed, including package identity, row visibility, total-preservation, authenticated lookup, and request-lock regressions.
- `cd api && npm run build` after the package-cart fix → passed (TypeScript deprecation warnings only).
- `cd api && npm run lint` after the package-cart fix → still cannot lint because the configured glob is fully ignored.
- Special-package cart rendering follow-up: the cart bridge now hydrates package metadata from `/special-package/get-products-by-ids`, converts it to the shared cart display shape, and renders package and ordinary rows together instead of trusting Angular's empty package-item container.
- Recurring cart repair now separates ordinary product IDs from special-package IDs. This stops the 900ms repair loop from clearing package rows, repeatedly querying the ordinary product endpoint with a package ID, and causing the multi-click deletion behavior.
- Mixed-cart mobile browser verification at 390×844: package and ordinary rows both appeared, the ordinary item was removed with one click while the package remained, then the package was removed with one click → passed.
- PDF dialog close regression: global mobile navigation handling now leaves `#ab-pdf-dialog` clicks to the dialog handler; the selected × control closes the preview in the browser → passed.
- `node scripts/check-product-cart-state.cjs` and `node scripts/check-special-package-redesign.cjs` after the cart-row repair → passed.
- `git diff --check` and `cd api && npm run build` after the cart-row repair → passed (TypeScript deprecation warnings only).
- `cd api && npm run lint` after the cart-row repair → still stops before linting because the configured glob is fully ignored.
- Facebook catalogue feed diagnosis: `https://apisub.amolbooks.com/api/fb-feed.xml` and the local API return XML, while `https://www.amolbooks.com/api/fb-feed.xml` returns the Angular `index.html`; the feed generator is healthy and the production `www` SPA fallback is intercepting the public path.
- Added an exact `/api/fb-feed.xml` proxy rule to `scripts/nginx-product-social-seo.conf.example`, forwarding the public URL to the Nest API before the generic SPA fallback. Production requires installing this location in the `www.amolbooks.com` server block, then running `nginx -t` and reloading nginx.
- Shipping-charge persistence diagnosis: the compiled admin submits `insideDhakaRules` and `outsideDhakaRules`, but the API's strict Mongoose schema omitted both paths, so Mongo update casting silently discarded rule edits while returning a successful response.
- Added the missing nested rule schema, DTO validation, shared interface fields, and a focused update-casting regression check. Existing base delivery-charge fields and the compiled admin remain unchanged.
- `node scripts/check-shipping-charge-persistence.cjs`, `git diff --check`, and `cd api && npm run build` after the shipping-charge fix → passed. `npm run lint` remains blocked by the existing all-files-ignored ESLint configuration.
- Special-package checkout diagnosis: the cart badge read the persisted package entry, but the checkout fallback intentionally skipped every cart containing a package and left Angular's route-time package request as the only source of rows, subtotal, and weight-based shipping. SPA/history transitions could therefore retain a non-empty badge while rendering a zero checkout until a manual reload.
- Special-package checkout recovery: checkout navigation now carries the persisted cart signature, stale package checkouts re-enter once as a full document navigation, and the fallback hydrates ordinary products and packages together. An empty native checkout shell no longer removes the populated fallback.
- `node scripts/check-product-cart-state.cjs`, `node scripts/check-catalogue-requests.cjs`, `node scripts/check-product-detail-polish.cjs`, and `git diff --check` after the package checkout recovery → passed.
- `cd api && npm run build` after the package checkout recovery → passed (TypeScript deprecation warnings only). `npm run lint` remains blocked before linting because the configured glob is fully ignored.
- Final localhost checkout browser verification without a manual reload: two persisted products render ৳420 subtotal, ৳60 Dhaka / ৳75 outside delivery, and ৳480 total; dev server restarted on port 3000.

## Do NOT touch / be careful

- `ui/dist`, `admin/dist` — compiled artifacts, no source. Don't hand-edit.
- `api/upload/*`, `api/backup/db/*` — runtime data, gitignored. Never track or wipe.
- `api/node_modules/` — never re-track (Linux/Mac native-binary crash history).
- On VPS: never `git clean` / `reset --hard` / `stash -u`; use `scripts/vps-safe-pull.sh`.
- Every `npm install` needs `--legacy-peer-deps`.
