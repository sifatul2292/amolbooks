# Sales-boost widgets — install guide

Frontend ships as compiled Angular (`ui/dist`), no source. So all on-page UI is
delivered via **GTM Custom-HTML tags** in container **GTM-NNZV54QJ** (server-side
via Stape, `load.server.amolbooks.com`). The data comes from the NestJS API.

## Meta Purchase Event ID deduplication

`GTM-NNZV54QJ_purchase-event-id-fix.json` is a focused Web GTM merge import. It
adds the Data Layer variable `dlv - event_id`, maps `[Stape] Meta - Purchase` to
that stable value, and pauses `[Stape] DT - purchase`. The API already sends the
authoritative server Purchase with richer customer matching data, so the DT tag
was producing a second, weaker server copy that diluted Meta's customer-data
coverage even though Meta successfully deduplicated it.
The file also bundles the exact Facebook Pixel by Stape and Data Tag custom
templates required by those two tags, so it can be imported into a workspace
where GTM validates custom-template dependencies during import.

Import it into Web container `GTM-NNZV54QJ`, choose **Merge**, then choose
**Overwrite** for the two conflicting Purchase tags. Preview the workspace and
confirm the browser Meta Purchase tag shows `{{dlv - event_id}}` instead of
`{{Unique Event ID}}` and `[Stape] DT - purchase` is paused; then publish. Keep
the GA4 Purchase tag enabled. Do not import this file into the server container.

## Customer details for Meta and TikTok

`GTM-NNZV54QJ_meta-match.json` is a Web GTM merge import (built from workspace 26, equal
to live version 26 for every tag in it on 2026-12-29). It replaces
`GTM-NNZV54QJ_checkout-customer-data.json`, which was never imported. It changes nine tags,
adds two variables, and nothing else:

- `[Stape] DT - search`, `begin_checkout`, `add_payment_info`, `add_to_cart`, `view_item`:
  added `phone_number`, `city`, `region` (division) and `country`.
- `[Stape] DT - page_view`: had no customer fields; now the visitor id and all of them. Phone
  and email are named `phone` and `email` there on purpose: the server's PageView tag has no
  field list and reads those names from the event by itself.
- `[Stape] Meta - PageView`: same fields. The pixel keeps the details it starts with, and it
  starts with this tag.
- `TT-…-Pixel_Setup` (TikTok's base code): `ttq.identify` with the hashed visitor id, phone and email before
  the page view. All later pixel events, also the purchase, keep them.
- `TikTok - Send shopping event to server`: added `tiktok_external_id`, `tiktok_sha256_phone` and
  `tiktok_sha256_email`.
- New variables `dlv - tt_external_id` and `dlv - user_data.sha256_phone_number`.

For Meta the server container needs no change. Do not import this file there. TikTok needs the steps below.

**TikTok's hashes are not Meta's.** TikTok hashes a phone number with its `+`, Meta without. TikTok's pixel sends
an `external_id` on as it gets it, so the shop hashes it. TikTok's event tag reads `user_data.phone_number` by
itself, so Meta's hash stands under `user_data.phone` (the container's phone variable falls back to it) and
TikTok's under `user_data.sha256_phone_number`.

The shop supplies the values (`storefront/src/lib/visitor.ts`): a script in the page's head puts
the visitor id, and the hashes of a shopper who has typed an order here before, in the
dataLayer before the container loads. They stay there for the visit. Around `purchase_stape`
they are taken out, because GA4's purchase tag sends `user_data` to Google as typed details:
no other GA4 tag may read `user_data`.

1. Release the shop first. With the older shop the PageView pixel would lose the details it
   remembers by itself.
2. Web container `GTM-NNZV54QJ` → Admin → Import Container → this file → existing workspace →
   **Merge** → **Overwrite conflicting tags, triggers and variables**.
3. The summary must show 9 modified tags, 2 new variables and nothing deleted. If it shows more, or the live
   version is no longer 26, stop: another change would be undone.
4. Submit and publish. To go back, publish version 26 again.
5. Check in Meta Test Events (Tag Assistant is not reliable here): PageView from the server shows
   External ID; after typing an order, Add payment info shows phone, city and region.

### TikTok, in the server container `GTM-PZPN8VW3` (by hand, after the API release)

There is no import file: a tag import would replace the saved access token.

1. Variables → New → **Event Data**, twice: `ed - tiktok_external_id` with key path `tiktok_external_id`, and
   `ed - tiktok_sha256_email` with key path `tiktok_sha256_email`. The phone variable exists since version 40.
2. Open the TikTok Events API tag → Advanced Matching (Hashed) → **SHA256 Hashed External ID** =
   `{{ed - tiktok_external_id}}`, **SHA256 Hashed Email** = `{{ed - tiktok_sha256_email}}`. Leave the phone.
3. Open the transformation that hides customer fields from this tag. Leave it on. It must not list `ttclid` or
   a name that starts with `tiktok_`.
4. Submit and publish. To go back, publish the version before it.
5. Events Manager → Purchase, after a day: External ID, Phone, Email. Click ID can only cover buyers who came
   from a TikTok ad. The `_ttp` cookie needs no setting: the API passes it on as a cookie.

## GA4 website-purchase fallback

`GTM-PZPN8VW3_ga4-purchase-fallback.json` is a minimal corrected
server-container import for Tagioo. It intentionally excludes the container's
Meta token and unrelated configuration. Import it into server container
`GTM-PZPN8VW3`, merge the workspace, overwrite the conflicting GA4 tag, preview
the three-item diff, and publish only after confirming it.

The added trigger runs the existing `[Stape] GA4 - Base` tag, with the GA4
measurement ID set explicitly, only when a `purchase` is claimed by the Data
Client and `order_source` is `website`.
Admin and incomplete-order conversions therefore remain outside GA4 website
ecommerce. The API supplies the client/session, engagement, and stable
transaction fields. If the browser purchase also arrives, GA4 uses the
identical `transaction_id` to deduplicate the purchase.

Each `.html` file = one GTM Custom-HTML tag. Paste the file contents (including the
`<script>` tags) into a new Custom-HTML tag.

## Tags

| File | What it shows | Where |
|------|---------------|-------|
| `customer-account-mobile.html` | Compact mobile account navigation, safe native address actions, and saved-address checkout selection | All Pages |
| `cart-page-navigation.html` | Cart buttons open `/cart`; Catalogue opens `/category-list`; disables the cart drawer | All Pages |
| `lever2-urgency.html` | Countdown to discount end, low-stock "মাত্র N কপি বাকি", "N+ কপি বিক্রি হয়েছে" | Product page |
| `lever3-sticky-cta.html` | Sticky bottom Order bar (mobile) + rotating ticker: real recent buyers + bonus-urgency line | Product page, mobile ≤768px |
| `lever1-buy2-banner.html` | "২টি কিনুন — নোটবুক ফ্রি" banner | Only the configured book |
| `lever0-cart-threshold.html` | Live cart progress + free-notebook row after either gift rule is earned | Cart page / cart drawer |
| `lever7-checkout-summary.html` | Three-row summary: actual order value + shipping + final total | Checkout page |

## GTM setup (per tag)

1. Tags → New → **Custom HTML** → paste file contents.
2. Triggering: add **All Pages** AND a **History Change** trigger (the site is a SPA;
   History Change re-fires the tag on route changes). Each tag is idempotent and
   also self-polls `location.pathname`, so double-firing is safe.
3. Name it (e.g. `AB - Lever 2 Urgency`), Save.
4. Use **Preview** to test on a product page + the cart page before Publish.

## API base URL

`cart-page-navigation.html` makes no API calls and uses the current host's
`/cart` route. The API-served storefront injects it for local preview; for a
static/nginx storefront, publish it as an All Pages Custom HTML tag.

`customer-account-mobile.html` also makes no API calls. It delegates navigation,
address editing, and logout to the storefront's existing Angular handlers, then
uses the addresses already loaded by Angular to fill the checkout form. Publish it
as an All Pages Custom HTML tag when nginx serves the storefront directly.

Each snippet has at top:
```js
var API_BASE = 'https://apisub.amolbooks.com/api';
```
This is the value found in the current `ui/dist`. If production uses a different
API host, change this line in every snippet before pasting.

## Backend changes (already in this repo, deploy required)

- `GET /api/order/recent-buyers/:slug` — public, returns `[{ firstName, purchasedAt }]`
  for the social-proof ticker. **First name only** — no phone/email/address.
  (`order.controller.ts`, `order.service.ts`)
- Free-gift engine in `order.service.ts` `newOrderMake` → `evaluateGiftLine()`.
  Attaches a zero-price gift line (`orderType:'gift'`, `isGift:true`) when eligible.
  The ৳799 rule uses the payable/sale-price subtotal, matching the cart popup.
  Does **not** change subtotal/discount/grandTotal.
- Gift config fields added to the single `OrderOffer` doc
  (`order-offer.schema.ts`, `order-offer.dto.ts`) and the gift flag on
  ordered items (`sub-schema.schema.ts` `ORDER_ITEM_SCHEMA.isGift`).

### Configure the gift offer

The notebook must exist as a real **Product** (so the gift line has a valid product id).
Set the config on the OrderOffer doc via the existing admin `POST /api/order-offer/add`
(it upserts the single config doc). Example payload:

```jsonc
{
  "giftEnabled": true,
  "giftMinAmount": 799,                      // Trigger A: cart subtotal >= 799 (all products)
  "giftBuyXProductSlug": "<this-book-slug>", // Trigger B: buy 2 of this book
  "giftBuyXQty": 2,
  "giftLabel": "ফ্রি নোটবুক",
  "giftProduct": {
    "_id": "<notebook-product-objectid>",
    "name": "আকর্ষণীয় নোটবুক",
    "slug": "<notebook-slug>",
    "image": "<notebook-image-url>"
  }
}
```

Public read used by the widgets: `GET /api/order-offer/get` (returns the same doc).
Because the widget threshold is read from this config, the on-page promise always
matches real fulfillment — no customer hits ৳799 and gets nothing.

## Truthfulness guards (built in)
- Urgency rows render only when the value is real (future end date / low stock / sold>0).
- Ticker uses real buyer first-names; if none, shows the urgency line alone — never a fake name.
- Threshold copy is driven by `giftMinAmount` from the same config the backend honors.

## Live-site safety (high-traffic, made before VPS pull)

- **Order checkout can't be broken by gift config.** `evaluateGiftLine()` validates
  `giftProduct._id` with `Types.ObjectId.isValid` and is wrapped in try/catch returning
  `null` — a bad/missing config logs and is skipped, the order still saves. `giftEnabled`
  defaults `false`, so zero behavior change until you seed config.
- **recent-buyers won't hammer the DB.** Results are cached in-process for 120s per slug,
  so pageview volume does not translate to query volume. Query also has `.maxTimeMS(2000)`
  and degrades to an empty list on any error (never 500s a product page).
- **No new DB index is auto-created.** Adding a schema index would trigger a background
  index build on the live `orders` collection at deploy. Skipped deliberately. If you want
  the recent-buyers query faster at the source, build this index **manually, off-peak**:
  ```js
  db.orders.createIndex({ "orderedItems.slug": 1, createdAt: -1 }, { background: true })
  ```
  Optional — the 120s cache already protects the DB without it.
- **API call volume is deduped.** All four tags share `window.__abGet` (60s cache), so a
  product pageview makes at most one `get-by-slug`, one `order-offer/get`, one `recent-buyers`
  — not 3×/2× duplicates.
- **Deploy is API-only + GTM.** No `ui/dist` changes. Backend deploy ships new code; GTM
  tags publish independently. Roll back GTM instantly by pausing tags if anything looks off.

## Notes / limitations
- Lever 0 progress bar on the **cart page** reads the rendered total from the DOM
  (cart is server-side, not in localStorage). It falls back to the static teaser if
  the total can't be parsed. Re-verify the scrape after any Angular rebuild.
- The cart and checkout widgets also read the SPA cart mirror from `localStorage`
  for the "buy 2 of this book" rule. They show the notebook row immediately; the
  real ৳0 order item is still attached server-side at checkout.
- Sticky-CTA proxy-clicks the real Angular "অর্ডার করুন" button (located by text);
  re-verify the selector after an Angular rebuild.
- Analytics: sticky CTA pushes `ab_sticky_cta_click` to `dataLayer` for lift tracking.

### Product detail polish

Publish `product-detail-polish.html` as an All Pages Custom HTML tag for static storefront hosting. API-served pages inject it automatically. It compacts product metadata, hides the extra description, shows stored rating/review totals, and stacks the added-cart actions. Local/LAN catalogue calls use the current host proxy; production uses `https://apisub.amolbooks.com/api`. Popup naming, Bengali labels, and menu-event isolation are maintained in `api/src/storefront-product-sections-script.ts` and generated on API startup.

`product-detail-polish.html` also hides the title page count and empty rating rows, condenses review summaries, styles mobile cart actions, and repairs the catalogue menu icon.

`catalogue-local-requests.html` is a local/LAN preview bootstrap tag, injected before Angular by the API. It routes only public product-list XHR reads through `/storefront-catalog`; production and cart/order writes are unchanged. Do not rely on a late GTM trigger for these initial homepage requests.
