# Amol Bissokosh landing

Public URL after deployment: `https://www.amolbooks.com/product-list?collection=amol-bissokosh`.

`amol-bissokosh-landing.html` is an idempotent All Pages snippet, also included by the API's existing storefront document injector. It activates only for this collection and cleans up on SPA navigation. The existing Dua collection and ordinary book-detail URL are unchanged.

The page fetches the live `amolbissokosh` product for price, discount, availability, cover, page count, publisher and sample PDF. Localhost/LAN/trycloudflare uses its `/storefront-catalog` proxy and `/api`; production uses `https://apisub.amolbooks.com/api`. The প্রিয়জন অফার gives free delivery for two or more copies; ordinary notebook rules remain server controlled.

Hero and sticky order buttons now open the distinct form inside the final order section. The form quotes the selected number of copies (1–100, capped by stock) through `/order/collection-quote` and submits through `/order/collection-checkout`, using the existing server-calculated price, delivery, stock checks, ordinary gift rules and idempotent request token. The DTO/service require `amolbissokosh` for the `amol-bissokosh` collection and optionally allow one `duwa bishhokosh` copy. COD opens the native receipt; online payment uses the existing EPS config/status/initialization flow and returns to this collection. Failed/uncertain requests keep the same pending order, and saved unpaid orders retain a payment retry. Inline drafts/order state have separate `am-inline-*` session keys. Existing cart contents are not edited. Funnel and Purchase tracking reuse the Dua flow and its stable order event IDs; unpaid online orders do not emit Purchase.

The warm-gold প্রিয়জন section reuses the Dua offer's copy, quantity controls and stock limits with the Amol cover. The inline order, sticky total and saved draft follow the selected quantity. The shared backend and native cart/checkout shipping rule both waive delivery for at least two whole Amol copies; a single copy retains normal delivery charges.

The checkout has a contrasting blue-green surface, dark heading band, gold divider and ivory fields. FAQs follow the entire checkout section. Valid Bangladeshi phone numbers trigger debounced `/order/add-incomplete-order-by-anonymous` saves of name, phone, address, note, payment choice, book quantity and available quote totals. Saves serialize, skip unchanged/invalid snapshots, and stop when an order is pending/saved. A capture already in flight settles before checkout so normal order cleanup removes it. The existing six-hour phone merge updates one incomplete record and preserves campaign attribution through the global fetch enrichment. Free delivery (zero) updates only with a priced item snapshot; empty cart snapshots retain existing amounts.

`checkout_field_completed` dataLayer events report only `collection` and `field_name`, once per completed field per page. No raw name/phone/address values are sent in those events. Existing begin-checkout/shipping/payment/Purchase events and customer hashing remain intact. Preview mode disables external analytics.

PDF buttons reuse the existing storefront reader with a direct PDF fallback. The three silent 4-second videos now autoplay and loop only while visible. Each has a play/pause control, poster, deferred source, loading/error fallback and page-exit cleanup. Manual pause persists while navigating the page; hidden/offscreen videos stop. Reduced motion and Save-Data require explicit play. There are no Drive iframes.

The eight syllabus subjects now use matching accessible line illustrations with short descriptions on individual reading cards. The hero's second line is exactly `৩৬৫ দিনের আমল একসাথে`.

## Companion book purchase

Both Amol and Dua landings contain a separate reciprocal offer below the inline checkout with a live cover, current price, PDF sample and detail link. The cover and title open the other landing page. “কিছু পৃষ্ঠা পড়ে দেখুন” opens that companion’s PDF in the shared popup reader. The checkbox adds one copy of the other book to the existing inline order; no cart mutation or new checkout is introduced. Drafts retain the choice, selected unavailable books prevent submission, authoritative quotes/analytics include both items, and Amol incomplete orders retain both books. `collectionCheckoutCollection` on new orders preserves the original landing for EPS returns. The same-book Priyojon threshold remains unchanged; one copy of each is not two copies of one title.

Run `node scripts/check-bishwokosh-companions.cjs` in addition to the checks below. Ship both snippets, order schema and payment/collection service changes together.

## Assets and provenance

Tracked assets live in `gtm-snippets/assets/amol-bissokosh/`, served by Express at `/api/storefront-assets/amol-bissokosh/`. Do not move them into runtime uploads or compiled UI.

Owner-provided folder: https://drive.google.com/drive/folders/1FjhKEmX1sVqhM74PxaF0UHiG0Zmkox9A

- `cover.v1.mp4`: nested folder `Amol Bissokosh 2`, `20260610_183547.mp4`, Drive ID `1dUrdVrzB5lVslWKGyz_PBpghSLPCWltT`, first 4 seconds.
- `inside.v1.mp4`: `20260402_192137.mp4`, Drive ID `1kBi473IcqXysM9IqsVD2WyNxbXwByUXm`, first 4 seconds.
- `pages.v1.mp4`: `20260402_192145.mp4`, Drive ID `1fGkF4ULKwKIzgzwoctvTEyCNocfFaLaF`, 2–6 seconds.
- Matching WebP posters are frames from those videos.
- `syllabus.v1.webp`, `reading.v1.webp`, `tracker.v1.webp`: PDF pages 3, 28 and 31 from the product's published sample, `https://apisub.amolbooks.com/api/upload/files/amol-bissokosh-compressed-3527.pdf`. These are complete pages, not invented text or recreated layouts.

## Verification and release

Focused checks additionally cover multi-copy free-delivery parity, quantity limits, edited incomplete-order merging, zero-charge updates, successful-order cleanup and private field-completion events.

Build the API with `npm run build` in `api/`, then run `node scripts/check-amol-bissokosh-landing.cjs` and `node scripts/check-amol-bissokosh-checkout.cjs` from the root. The latter uses a disposable local database with background sends stubbed. Run the required `npm run lint` in `api/` too; the repository currently ignores its full source glob.

For a safe browser checkout preview, keep the local API on port 3000, then run `node scripts/check-amol-bissokosh-checkout.cjs --preview`. Open `http://127.0.0.1:3012/product-list?collection=amol-bissokosh`. The real storefront/snippets/assets are proxied from port 3000; orders and payment responses use the disposable fixture database. Payments never reach a gateway. The database drops when the fixture process stops. This also keeps quote/catalogue values consistent when the existing local database contains older book prices.

Browser checks cover 320/375/414/532/768/1440px, visible autoplay/pause, illustrated topics, PDF samples, name/phone/address validation, delivery changes, COD receipt, lost-response deduplication, saved online-payment recovery and navigation away/back.

Deploy the focused landing/snippet/assets and main.ts registration together with the new Amol collection utility and the DTO/order/payment service additions, shared free-delivery utility and `package-free-delivery.html` cart/checkout update. Use `scripts/vps-safe-pull.sh`, then build/restart the API. Preserve unrelated edits and runtime uploads. If nginx serves an independent storefront document, publish the snippet as an All Pages GTM tag as well. The existing order/payment/tracking scripts remain required; no credentials or payment configuration are changed.
