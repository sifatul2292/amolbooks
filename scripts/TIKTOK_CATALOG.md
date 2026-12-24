# Amol Books TikTok Catalog — release and operations

## Status and audit (24 December 2026)

Implementation is staged on the authoritative Sunday branch
(codex/rollback-sunday-20260927, base 84fc1be5). No deployment, database write, GTM edit or catalog import
has occurred. Deploy only after explicit approval and production preflight.

The live Meta RSS endpoint redirected from amolbooks.com to www and rendered
417 items: all 417 in stock, 407 .webp primary URLs, 8 .jpg, 2 .png, no
duplicate IDs or missing primary links in that snapshot; seven records had
pictographic emoji in title/description. This counts URL suffixes, not
the actual remote image bytes. Separately, the local upload image sample
had 52 readable images: 32 WebP (16 below 500px in one or both dimensions),
9 JPEG (3 below), and 11 PNG (6 below). The sample is not a production
inventory or eligibility report. The current TikTok browser account
was for another business; actual Amol Books rejection reasons remain
unverified.

Official TikTok references:
- https://ads.tiktok.com/resources/help/article/catalog-product-parameters?lang=en
- https://ads.tiktok.com/resources/help/article/best-practices-for-a-high-quality-catalog?lang=en
- https://ads.tiktok.com/resources/help/article/list-of-catalog-product-issues-and-suggested-actions?lang=en
- https://ads.tiktok.com/resources/help/article/create-manage-catalogs?lang=en
- https://ads.tiktok.com/resources/help/article/how-to-group-catalog-products-with-item-group-ids?lang=en-GB

Nine commerce attributes: SKU identity, title, description, availability,
condition, price, link, image link, brand. TikTok accepts RSS XML files and
requires JPEG/PNG, at least 500x500, accessible landing pages and matching
prices/inventory. Other diagnostic possibilities include unsupported or
unreachable URLs, short/missing metadata, currency or target-market
differences, policy review, duplicate/source ownership, product-event ID
mismatch, and old import data. Do not infer product approval from this audit.

## Data contract

- Feed: https://amolbooks.com/api/tiktok-feed.xml (canonical www redirect).
- JPEGs: https://www.amolbooks.com/api/tiktok-images/<64-character-sha256>.jpeg.
- Read-only, projected MongoDB cursor across status=publish, independent of
  isFacebookCatalog. Deleted/unpublished records cannot be fetched into the
  new snapshot. Includes out-of-stock items with truthful availability.
- RSS 2.0 Google namespace, g:id is the unchanged Mongo ObjectId, matching
  Meta feed and the local TikTok purchase snippet's content_id=String(item._id).
  Server order payloads use the same product IDs. Confirm that TikTok maps
  g:id to sku_id in the first import preview and compare real observed
  events before enabling ads. Merchant SKU appears in custom_label_0 if
  present (100-character TikTok label limit); no SKU or ID is rewritten.
- salePrice is regular, positive afterDiscountPrice is the storefront
  effective price, otherwise calculate existing percentage/cash floor
  discount. Mismatches with discount rules are logged for review. Availability
  follows public storefront quantity (also used in JSON-LD); manual stock
  is independent and discrepancies and pre-order flags are flagged.
  Verify these against real landing-page purchase state before import.
- Condition assumes this new-book shop sells new copies (no condition field
  exists). Real publisher/brand and description required; no placeholders.
  Existing category, book taxonomy, checksum-valid ISBN-13 (including
  verified ISBN-10 conversion), SKU label where applicable.
- Only primary covers exported initially. Secondary photos/spreads are
  intentionally excluded rather than risking incompatible/misleading assets.
  Variant-level pricing/IDs are not established: hasVariations entries
  are excluded and logged. Non-local/external images are excluded; never
  download arbitrary remote URLs. Resolve missing data before importing.

## Infrastructure

Flag TIKTOK_CATALOG_ENABLED=true opts in; default disabled and returns
404 at both new routes. One background loop starts one second after module
initialization, then refreshes five minutes after each completed job; no
conversions, Mongo calls or client-supplied URL handling in public requests.
Snapshot retained up to 15 minutes, then 503 with Retry-After on failure.
No empty snapshot is published; after a healthy snapshot, widespread image
failure cannot replace it with a severely truncated feed. Individual
invalid products are skipped and logged by ObjectId and safe reason code.

Using installed Sharp: one source at a time; local strict host/path allowlist,
no symlink following, file size <=20 MiB, decoded pixels <=40M. Auto-orient,
contain on white 1080x1080 canvas, flatten alpha, sRGB, real JPEG quality 90,
4:4:4 chroma. Low-resolution originals can be upscaled but that cannot add
detail. Derivative key SHA-256(version + source bytes); source inode, size,
mtime, ctime memo prevents rereads/encoding on warm refresh. New bytes
produce a new URL. Atomic temporary-write/rename persists files to
api/.tiktok-catalog-cache/ (gitignored, separate from upload/). 1 GiB cache
ceiling; stale derivative cleanup ~7 days after last advertised. Failed
rows never refer to missing images. Inspect disk usage/logs periodically.
Single app/PM2 worker assumed; avoid enabling duplicate generator workers
until leader coordination is in place. Cached versions survive a restart.

Feed HTTP max-age=60 seconds; JPEG max-age=7 days, immutable. Keep CDN
format negotiation/Polish/image optimization OFF on /api/tiktok-images/
so even Accept:image/webp gets actual image/jpeg. Never apply new cache
rules to the website or Meta feed. Origin image route only accepts a
versioned hash filename and reads the cached artifact; route-specific
600/min request limit. Review actual proxy/CDN 429 or WAF behavior.

## Release procedure (approval required)

1. Compare branch base and live deployed commit; reconcile only the
   isolated source changes (app.module import/registration plus new
   feature). Do not merge unrelated work or deploy a stale origin/main.
   Capture current public Meta feed, actual sampled website image MIME +
   dimensions, representative product page/API prices, checkout smoke and
   GTM configuration versions without placing orders. Save the current
   TikTok product-source URL, sample available/unavailable IDs and upload
   log. If source images use different local paths/hosts, audit before
   enabling. Check current nginx config, Cloudflare and free disk.
2. Review the patch, run npm run build / npm run lint / node
   scripts/check-tiktok-catalog.cjs; lint is blocked by missing config on
   this baseline. No npm dependency or schema changes.
3. Push only this reviewed fast-forward commit to
   codex/rollback-sunday-20260927 if the remote still equals base 84fc1be5.
   Do NOT run an unscoped Sunday pull: production has newer scoped patches.
   On VPS /home/amolbooks, fetch that branch, verify the exact reviewed SHA,
   and extract the branch version of scripts/vps-safe-pull.sh to a temporary
   file (the live deployment helper may include other scopes and must remain
   untouched). Run the exact scope with explicit root and reviewed SHA:

      cd /home/amolbooks
      git fetch origin codex/rollback-sunday-20260927
      git show origin/codex/rollback-sunday-20260927:scripts/vps-safe-pull.sh > /tmp/amol-tiktok-safe-pull.sh
      AMOL_REPO_ROOT=/home/amolbooks AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 AMOL_DEPLOY_SCOPE=tiktok-catalog AMOL_EXPECTED_COMMIT=<REVIEWED_FULL_SHA> bash /tmp/amol-tiktok-safe-pull.sh --dry-run

   The literal placeholder must be replaced with the independently reviewed
   commit SHA. Verify the printed exact file plan. Snapshot existing API
   dist, .env, nginx configs and sources outside the tracked tree first.
   Run the same scoped command without --dry-run only after the dry-run
   and production baseline checks pass. This mode adds the independent
   files and splices just two registration lines into the **current live**
   AppModule, leaves HEAD/full deployment marker intact, snapshots uploads
   and records exact prior file bytes. No unrelated deletion or checkout.
   If app anchors or existing release-file bytes differ, STOP.
4. Build API in an isolated staging directory with server dependencies
   (npm install --legacy-peer-deps only if genuinely needed; no new deps).
   Deploy only successful build. Keep TIKTOK_CATALOG_ENABLED unset/false
   on initial restart and verify original Meta and storefront behavior.
5. With approval to enable, set TIKTOK_CATALOG_ENABLED=true in existing
   gitignored production env; restart the existing amolbooks-api process
   with updated env, monitor cpu/memory/disk/logs and wait for "catalog
   refreshed" log; localhost service should then serve XML and JPEG.
   Install ONLY the two locations from nginx-tiktok-catalog.conf.example
   in the correct HTTPS vhost, validate nginx -t, reload nginx.
   Exclude JPEG path from Cloudflare image transformations, bypass XML
   edge cache or respect very short origin TTL; no broad CDN purges.
6. Run read-only end-to-end validator:
      python3 scripts/validate-tiktok-catalog.py --limit 10
      python3 scripts/validate-tiktok-catalog.py --event-id ACTUAL_CONTENT_ID
   All XML rows checked even with --limit; omit limit for full HTTP check.
   Validator compares publicly accessible product API stock and price,
   IDs, landing page HTML, currency, image MIME and JPEG frame dimensions.
   It samples actual response bytes with a modern image Accept header.
   Compare live product/Meta feed outputs again (allow legitimate database
   changes), inspect logs and verify product count/errors. Confirm
   representative cover typography, padding, image URL and checkout
   behavior. No fake Purchase event. Observe actual event payload IDs.
   If any systemic mismatch, disable flag before proceeding.

## TikTok import (only after public validation)

Ads Manager > Catalog Manager > existing Amol Books catalog > Products /
Product Sources > Add products / Upload a feed > Scheduled feed. Prefer
updating the **existing product source** rather than creating a competing
source for the same SKU IDs. Record previous source settings first.
Set feed name Amol Books TikTok Catalog, URL
https://amolbooks.com/api/tiktok-feed.xml, daily frequency at 05:00 Dhaka
(or hourly if offered and required). Verify catalog target market/currency
BDT and the preview mapping g:id -> sku_id, title, image_link, price and
sale_price. Import/update while retaining original ID ownership; avoid
delete/replace options until missing-ID impact is reviewed. Check upload
log, new product review status, issue details and event match rate by
SKU. Fix issues before scaling campaigns. TikTok review is external and
not guaranteed. No claim that products have been approved.

## Rollback

Stop/pause the new scheduled source or restore previous source URL and
update settings; do not delete the existing catalog. Remove/disable flag
and restart API with previous environment. New routes return 404. Restore
only the two nginx location changes (nginx -t then reload); if code
rollback needed, restore only the installer manifest's prior files (the previous
AppModule and .gitignore are in snapshot/before); remove only explicitly
manifested originally absent integration source files after verifying hashes.
Restore saved previous API build and restart. Do not run a full branch
rollback or change the deployed ref. Keep generated JPEG cache untouched initially
to allow catalog recovery; later remove only the dedicated cache directory
after the source is disconnected and retention window elapsed. Never
touch api/upload, DB, UI/admin dist or advertising tracking.

## Local validation

- Build passed; lint failed before linting (no configuration); Jest reports
  no tests in existing baseline.
- New fixture checks Bengali XML using Python parser, price, sale/stock,
  unchanged IDs/SKU, duplicate rejection, genuine WEBP/PNG/AVIF/JPEG input
  to JPEG, dimensions and white letterboxing, cold/warm/restart cache,
  changed source invalidation, path traversal/remote/symlink/corrupt
  rejection, isolated bad-product failure and controller response settings.
- Local socket listen denied by sandbox, so response/header checks use
  controller doubles; real HTTP verification is a deployment gate.
- Real local covers converted successfully:
  al-adabul-mufrad-d138.webp 502x662 -> 1080x1080 JPEG (99,477 bytes);
  amr-nobi-cover-1207.webp 441x663 -> JPEG (172,483 bytes);
  billion-dollar-muslim-39ab.jpg 750x1159 -> JPEG (62,288 bytes);
  dua-bissokos-uccharon-03-copy-4c14.webp 493x791 -> JPEG (172,223 bytes).
  Originals were only read. Test generation ~322ms for four synthetic
  formats, ~3ms for 20 warm lookups, ~31ms fixture feed refresh; these are
  local timings, not VPS capacity measurements.
- Existing check-catalogue-requests.cjs passed on the original implementation baseline. Sunday scoped installer fixture verifies exact registration, unrelated source preservation, dry-run, backup, and conflict refusal. Existing Meta generator,
  upload service, tracking and storefront files unchanged by source diff.
