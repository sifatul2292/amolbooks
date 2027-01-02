## TikTok ad cost in Profit & Growth (2027-01-02, branch claude/tiktok-spend off the Sunday branch 2386904a, pushed to it the same day, not deployed when written)

- Owner asked for TikTok cost beside Meta. The server reads it every hour from TikTok's Marketing API (read only): 90 days the first time, then the last 30, by campaign and day. Cost, profit, trend, campaigns and the Ads tab include it, in taka.
- **Never a silent zero:** not connected, failed, late, missing days or no rate = a message on the page, "—" for the cost and profit marked as an estimate. A failed or half answer saves nothing.
- **Never twice:** one row per day for each account, replaced on every read. Only the connected account counts. A day with hand-typed Meta cost and TikTok cost gets a warning.
- **Money:** dollars need a rate (as for Google, with a start day). Google's rate is offered in the form but counts only after saving. A taka account needs none.
- Code: `api/src/pages/tiktok-ads/`, `joinAdDays` in `google-ads.util.ts`, `decision-dashboard.service.ts`, `profit-dashboard.html`. Owner steps: `scripts/TIKTOK_ADS.md` (developer account needs a company email, TikTok's review takes days; then `scripts/connect-tiktok-ads.cjs` on the server writes the two `.env` lines).
- **One book on all three platforms (owner asked, same day):** the product pairing (Ads tab, Customize campaigns) now lists Meta, Google and TikTok campaigns. A book gets one line: total cost, cost on each platform, its sales once. Before, only Meta campaigns could be paired. Google and TikTok pairings are saved as `google:<id>` and `tiktok:<id>` in `campaignproducts`; Meta ones are unchanged, so an older version still works with them. ROAS is left out only for books whose platform has missing cost. The Overview book table and the Team Tasks monthly report use the same numbers, so book ad cost there now includes Google and TikTok once paired.
- **Logos (owner: hard to understand without):** Meta, Google and TikTok logos in the Ads tab, the Ad accounts menu, the book table and the pairing window (`adLogo()` in `profit-dashboard.html`, drawn in the page itself). A dropdown cannot show pictures, so the pairing window has three logo buttons; the list below shows the campaigns of the chosen one.
- **Covers and best days (owner asked):** the Overview book table shows each book's cover (`image` in `productPerformance`: one more field in the same query; loaded by the browser only near the screen, live covers average 49 KB and are kept for a year). The calendar marks the days with the most copies sold with a star (one in four days with sales, at most three); `copies` is new in `trend`, and a day's details show it.
- Also fixed: on phones the buttons in the "Ad accounts" menu were squashed into circles.
- Release: API only. It can go live before TikTok is connected; the page then says "not connected".
- Checks: `scripts/check-tiktok-ads.cjs` (new; a stand-in answers as TikTok's documentation shows), `check-google-ads`, `check-profit-dashboard-ui` (both parts), `-packages`, `-publisher`, `check-campaign-products` (extended with the three platforms), `check-publication-costs`, `check-team-tasks`, `check-admin-live`, `check-live-visitors`, `check-customer-journeys`, type check, API build in a separate copy.
- Not checked: the real TikTok API (no access yet), a real phone.
- Limits: GMV Max is not in TikTok's report; TikTok's free ad credit may count as cost.
- Seen, not changed: Meta cost is not automatic. It comes in only when somebody presses "Sync ad spend for this period" or types it.

## OTP to confirm a cash order after checkout (2026-12-31, branch claude/barcode-scan, live since 2026-12-31)

- Owner: after an order is placed, ask for a code sent to the mobile number. Right code = "OTP confirmed" on the Orders page, and the parcel goes out without a call. Wrong code or no code: the thank-you page still comes. Purchase must fire either way.
- **Shop:** the step opens on `/checkout/order-success/<id>` before the thank-you content (`components/shop/OrderOtp.tsx`, `lib/orderOtp.ts`), so the order and its Purchase are already in. Landing-page orders use the same page. SMS service down or an API without this step: straight to the thank-you page. A reload does not send a second SMS.
- **API:** `POST /api/order-otp/:id/send` and `/verify` (`guest-orders/order-otp.*`, own collection, codes hashed). Cash orders under 30 minutes old and still waiting only. Four digits, and no order number in the SMS or on the code page (owner: people mix them up; the thank-you page still shows it). Code lives 10 minutes, 5 tries for each code; at most 3 SMS an order and 5 an hour to one number. It uses `GREENWEBSMS_TOKEN`, one more SMS for each cash order.
- **Order:** `customerConfirmation = { status: 'confirmed', via: 'otp' }`. The status is not changed, like a confirm on WhatsApp (owner, 2026-11-13). Unlike WhatsApp, the staff confirm still sends its SMS. The mark can no longer be sent in through order add/update.
- **WhatsApp (owner, same day):** a customer who typed the code gets another order message: "your order is confirmed" with only the "more books" button (template `order_confirmed`, text in `scripts/WHATSAPP_ORDERS.md`). Meta has to approve it first; until `WHATSAPP_TEMPLATE_ORDER_CONFIRMED` is set they get the order SMS ("confirmed") and no WhatsApp message, never the one that asks to confirm. The order message and its backup SMS wait for the code step, at most 3 minutes (`order.whatsappDueAt`). Cancelled while waiting = no message.
- **Fixed the same day (pushed to the Sunday branch, not deployed when written):** live, the code step never showed. The SMS gateway answers in plain text unless the address ends in `?json`, so `sendOrderAccessOtp` took every sent SMS for a failure (the guest order login used the same call). `check-order-otp.cjs` now runs the real SMS code against a gateway that answers like the real one. Also: the free notebook's picture now comes from the product (the copy in the gift offer pointed to a deleted file).
- Release: API first, then the shop. The WhatsApp part needs the template and one .env line after that.
- Checks: `scripts/check-order-otp.cjs` (new: API limits; real checkout in Chrome with right, wrong, skipped and closed page, SMS down, slow SMS, old API; one Purchase each time), type checks, API and shop builds, `check-guest-orders`, `check-whatsapp-orders`, `check-whatsapp-add-books`, `check-whatsapp-inbox`, and the badge on the sample Orders page. The WhatsApp timing is tested with a stand-in for Meta. Not checked: a real SMS, Safari or an iPhone.
- Seen, not changed: the order SMS sent when WhatsApp does not deliver says the order is already confirmed.

## Barcode scanner on Orders and Stock (2026-12-31, branch claude/barcode-scan on the newest Sunday code, live since 2026-12-31)

- Owner has a wired scanner (Asianwell AW-U4) and asked for: parcel label opens the order, book barcode finds the book. A USB scanner types like a fast keyboard, so nothing is installed. No manual for this model was found.
- **Orders:** a scan of our courier label (barcode = parcel ID, QR = tracking code) opens the order, whatever tab or filter is on. The order search now also finds a whole parcel ID or tracking code typed by hand.
- **Stock:** a scan shows the book, by ISBN (dashes or a list of ISBNs are fine) or by a saved barcode. An unknown barcode asks once which book it is. It is kept in the new product field `barcodes`, and fills the ISBN when that is empty and the code is a real ISBN-13, so it then shows on the shop. "Wrong book?" undoes both. With the Restock window open, each scan of that book adds one copy.
- **Safety:** keys less than 60 ms apart count as a scan. A scan into a stock box is taken out again (that box saves by itself), its Enter presses no button, and notes and customer fields keep what is scanned into them. A Bangla keyboard setting is understood for digits.
- API: `PUT /api/product/stock/:id/barcode`, `DELETE /api/product/stock/:id/barcode/:barcode` (admin login). Only the API needs a release; the page is part of it.
- On 2026-12-31, 103 of 516 published books had a valid ISBN-13; the rest need one scan each.
- The sample preview (`scripts/preview-profit-dashboard.cjs`) now runs the real Stock page too.
- Checks: `scripts/check-barcode-scan.cjs` (new; Chrome, keys at scanner speed), type check, API build in a separate copy, `check-admin-live`, `check-stock-buy-first`, `check-guest-orders`, `check-whatsapp-add-books` pass. Not tried: the real scanner on this page, Windows. The owner scanned a Steadfast label on 2026-12-31: it gives the parcel ID, which this search matches.
- Seen, not changed: saving a restock with an empty unit cost sets the book's cost to 0, unless its publisher has an automatic cost rate.

## TikTok match quality (2026-12-29, branch claude/meta-match, same release as Meta match quality)

- Owner showed TikTok's coverage (Email 26%, Phone 93%, IP and user agent 100%, Click ID 23%, External ID 0%) and asked for all fixes, without a deploy. Moved onto the Sunday branch's code on 2026-12-31 (with the order form fix); not deployed or imported when written.
- **Phone was about to be lost:** the 18 December code (`tiktok_sha256_phone`) was hot-deployed and never committed, so releases from the Sunday branch since 27 December do not have it. It is back in `OrderService.buildTiktokUserData`. Whether live has lost it was not checked.
- **New:** hashed visitor id, email when given, `ttclid` and `_ttp` with the order; the same visitor id, phone and email from the pixel and the server relay. Details and why the hashes differ from Meta's: `gtm-snippets/README.md`.
- The saved landing page no longer contains the `ttclid`.
- Release order: API, shop, web GTM import, then the server GTM steps by hand.
- Checks: `scripts/check-tiktok-match.cjs` (new, needs a built API); the live web container (version 26) with the import put in and TikTok's real pixel in Chrome, all events caught locally; the order event through TikTok's published server tag code. API build, shop type check and production compile pass.
- Checked again on 2026-12-31 together with the Sunday branch: API and shop builds, type check, the order form test (Chrome and WebKit), the tracking walk in Chrome with web container 26, `check-tiktok-match`, `check-delivery-zone`, `check-seo-routing`, `check-whatsapp-add-books`, `check-guest-orders`, `check-customer-journeys`, `check-live-visitors`, `check-google-ads` pass. `check-eps-payment` fails the same way on the Sunday branch without this work.
- Seen on the live site on 2026-12-31: neither 30ead2d3 (PDF header) nor d47669f3 (order form) was released yet.
- Not checked: the import in GTM itself, the real server container (its hiding rule was not seen), TikTok's own numbers, Safari.

## Meta match quality: more details for browsing and checkout events (2026-12-29, branch claude/meta-match off the Sunday branch)

- Owner asked how to raise Meta's match quality, then for the GTM fixes and the division. Moved onto the Sunday branch's code on 2026-12-31 (with the order form fix); not deployed or imported when written.
- Before (Events Manager, 1-28 December): Purchase 8.1, AddPaymentInfo 7.2, the others 6.1. PageView had the visitor id on 40%, InitiateCheckout the phone on 0.2%. The October GTM import was never published.
- **Shop:** visitor id and a known shopper's hashes are in the dataLayer from the page's head (`KNOWN_VISITOR`), so every event has them, not only checkout. Fixed: starting a checkout wiped the visitor id for the rest of the visit. Fixed: another phone number typed on the same device kept the last person's surname and email.
- **Division (st):** `metaRegion()` in both copies of `delivery-zone-core.js`; orders keep `deliveryLocation.metaRegion`; both server Purchase paths and the browser send it.
- **GTM:** `gtm-snippets/GTM-NNZV54QJ_meta-match.json`, steps in `gtm-snippets/README.md`. Order: API, shop, then the import.
- Checked: the live container's own code (version 26) in Chrome with these tag changes put in, every request answered locally: new and returning visitor, checkout, purchase, after purchase; no hash in GA4's purchase. The exported server Meta tag's code maps every PageView field. Type checks, API build, shop production compile and `check-delivery-zone.cjs` pass. `check-meta-match-data.cjs` stops at its first check of `main.ts`, as before.
- Not checked: the import in GTM itself, live Meta events, a real iPhone.
- Still open: `server.amolbooks.com` has no IPv6 (Meta: 84% of events have shared IP addresses, seen since 27 December); orders staff add without a customer IP probably carry the server's IP; the direct Meta fallback for those orders has no `event_source_url`, which Meta blocks for this site.

## Order form refused filled boxes (2026-12-31, branch claude/checkout-form off the Sunday branch)

- Owner showed three Customer Journeys from Facebook ads with "Mistake in form" up to five times and asked to find and fix it. Storefront only; pushed to the Sunday branch on 2026-12-31, not deployed when written.
- **Boxes filled by the browser were emptied:** when a browser fills a box without React noticing, React wrote its own empty text over it at the next redraw, and Order was refused with "name / phone / address missing". `useFilledBoxes` in `storefront/src/lib/orderForm.ts` reads the real boxes on every input event, every 0.4 seconds, before each redraw and before an order is checked. The same fault wiped a name typed on a landing page before its scripts were ready.
- **"Next" on the keyboard sent the form:** `nextBox` now goes to the next box.
- **Boxes hidden while typing:** with the keyboard open in a browser that shrinks the page, the order bar and the header covered the address box. Under 500px height both now scroll with the page.
- **First press on an untouched form** (the order button sits where the book page's order button was, above the form) now leads to the name box without red text and without a "Mistake in form" note. A second press shows what is missing. So "Mistake in form" counts will also drop for this reason.
- Checks: checkout and landing page, old and fixed build side by side, in Chrome at phone size and the landing page in macOS WebKit; orders answered locally. Type check and production compile pass.
- Not checked: a real phone, Facebook's own browser (no published proof was found of how it fills forms), a signed-in shopper, a gift order. Which fault each of the three visitors met is not recorded.

## Google ranking fixes (2026-12-30, branch claude/seo-ranking off a0c633de, pushed to the Sunday branch, not deployed when written)

- The owner asked why book pages rank low and why one result shows another book's cover. Found: a sample PDF on apisub ranked on page 1 where the book's own page did not; the test shop uisub is in Google; other books' covers in "take together" had an empty alt; each book's first HTML linked to only 2 other books.
- API: sample PDFs (`/api/upload/files/*.pdf`, `/upload/files/*.pdf`) answer `X-Robots-Tag: noindex`. They open as before. Do not block them in robots.txt: Google has to open them to see the header.
- Shop: covers of other books are named, `primaryImageOfPage` names the right cover, the author and subject shelves are in the first HTML (2 links -> 7 to 24 in 14 books, about 3 to 10 KB more after gzip), and an author saved under two addresses is linked by the main one.
- Test shop: `scripts/hide-test-shop.py` (look only; `apply` changes nginx). Needs the owner to run it as root.
- Checks: `check-seo-routing.cjs`, `check-seo-nginx.py`, `check-hide-test-shop.py`, API build, shop build, type check; desktop and phone width looked at in Chromium. Not tried: a real nginx, a real iPhone.
- After release: clear Cloudflare's copies of the PDFs (kept for a year), then ask Search Console to read a few book pages again.
- Books that need text, reviews or ISBN, best sellers first: `output/seo/2026-12-30/books-to-improve.csv` (on the Mac only, not in git: it has sales numbers).

## WhatsApp: books add themselves, and a true "To answer" count (2026-12-29, on the Sunday branch, not deployed yet)

- The owner showed order "আরও বই নিবো", customer writes "4", staff add the book by hand. Now a number or a clear book name in answer to the list goes into the order by itself, with the new total and an undo button. No AI, no extra cost. Rules and the off switch: `scripts/WHATSAPP_ORDERS.md`.
- Reader: `api/src/shared/whatsapp/whatsapp-book-choice.ts`. It never guesses: every word must be understood, otherwise it asks or leaves it to staff. Tried with all 516 live titles: no wrong book.
- Order side: `OrderService.changeWhatsappBooks`. One conditional write per change, so repeated webhooks and two messages at once are safe. Existing lines (gifts, special prices) are not touched; stock follows; staff get no points for these books.
- The count: every tap used to count as unread, also answered ones (about 1,700 chats). Settled messages no longer count; old chats are counted again once after the first start.
- Preview: `/customer-phone` is the sample customer's phone; the inbox there runs the real WhatsApp code against a stand-in server.
- Needs only the API deployed. Checks: `scripts/check-whatsapp-add-books.cjs` (new), inbox, orders, admin live, profit pages. Not tried: a real phone and Meta's real server.
- Failing before this work too: `check-customer-account-mobile`, `check-gift-order-panel`, `check-review-requests`, `check-staff-activity`.
- Not started, needs the owner's yes: AI conversation (step 2). TikTok cost is parked.

## Google Ads Shopping campaign — 29 December 2026 (ON, ad approved; 0 views and $0 spent at 17:44 on 29 December)

- Read-only review: two old Performance Max campaigns, both paused. Performance Max-2 (product list only) recorded $16.94 for 29.67 purchases; Campaign #1 recorded $8.85 for 3.33. Those old purchase counts were never checked against shop orders.
- Google Merchant Center account 5803685648 (Amol Books) reads `https://amolbooks.com/api/fb-feed.xml` daily: 417 books, all approved. The 8 best sellers were checked: page opens, sale price matches, `gclid` survives the redirect.
- Created with the owner's yes: `Shopping - 8 Best Sellers - BD` (campaign 24684285964). Turned on 29 December 2026 at the owner's request. $5 a day, manual click price $0.05 (raised from $0.03 on 29 December evening, owner approved), people in Bangladesh, search partners off, AI Max off, 29 December 2026 to 11 January 2027. 13 blocked searches (pdf, download, audiobook and similar). 8 books eligible, 409 excluded. Google first added the other 409 books as "Everything else"; that row is now excluded. No logo: saving one needs the owner's rights confirmation.
- Agreed stop rules (checked by hand, Google does not apply them): pause at $10 spent with no sale, or over BDT 200 in ads per sale; grow slowly under BDT 100.
- FOUND, NOT FIXED: `GET /api/product/meta-feed` (product.service.ts, `https://amolbooks.com/product/${p.slug}`) gives old addresses; 7 of 8 tested open the new shop's missing page. Not known which service reads this list.
- Merchant Center says 381 product photos are below 500 x 500, required from 31 January 2027.

## Google Ads conversions in Tag Manager — 29 December 2026 (LIVE, server container version 43)

- Google Ads tags live in the server container `GTM-PZPN8VW3`, not the web container. Purchase was already live there, so do not add a web purchase tag, and do not add the `AW-18176858056` Google tag to the web container.
- Version 43 turned on `[Stape] GADS - AddToCart` and `[Stape] GADS - BeginCheckout` with the labels of two new Google Ads conversions: `Add to cart (shop event)` (`h3QeCPyQidcdEMivs9tD`) and `Begin checkout (shop event)` (`NvKXCP-QidcdEMivs9tD`). To undo: publish version 42 again.
- Google Ads goals: Purchase is the only Primary one the two campaigns use. Add to cart, begin checkout and page view (GA4 import) are Secondary. The two old page-visit conversions (/cart, /checkout) were removed. Google shows "Misconfigured" on the three Secondary goals because they are still account defaults with nothing to bid on.
- Tested on the live shop with a test ad click ID: add to cart (BDT 179), begin checkout (BDT 179) and purchase (BDT 239) each sent a Google Ads request with the right label and the click ID; purchase also carried the encrypted order number. Not confirmed: that Google Ads records them, which needs a real ad click.
- Test order 20100 ("TEST ORDER do not send", the shop's own number) must be cancelled in the panel. It also sent one Purchase to Meta and GA4.

## Google Ads cost in the panel, and order labels (2026-12-29, branch claude/profit-dashboard, pushed, not deployed when written)

- **Label fix:** `orderSourceLabel` called every order with an `fbc` cookie "Facebook". That cookie lives 90 days and the shop saves it with every later click, so Google and TikTok orders of earlier Facebook visitors were counted as Facebook, and all Instagram ad orders too. Now the last click itself decides; the cookie only when nothing else is known. Read from saved orders, so old periods change as well.
- **Google cost:** `api/src/pages/google-ads/`. A script inside Google Ads (`google-ads.script.ts`, made in the panel: Profit & Growth, Ad accounts, Google ads) posts 90 days of cost, views, clicks and Google's sales per campaign to `POST /api/google-ads/cost` every hour. Its key is the sign-in; only the hash is saved; a new script stops the old one. No Google login or API token on the server.
- Each day (`googleaddays`) keeps the account's money and its own taka rate, so a new rate does not change last month. The owner enters the rate; there is no built-in one.
- **Profit:** ad spend is now Meta + Google everywhere on the page. Google alone does not make a day complete (Meta must be known). Missing Google days do not hide profit: they mark it as an estimate and show a warning. The first message also brings the older Google cost of the last 90 days, so profit of those days goes down.
- **Ads tab:** Meta, Google and TikTok side by side (orders = last click was an ad there), and warnings at the agreed stop rules ($10 without a sale, over BDT 200 per sale; `STOP_AT`). TikTok cost is not known here. "Campaigns & product ROAS" and "Books sold and ad cost" stay Meta only.
- Needed in Google Ads by the owner: paste the script made in the LIVE panel, set it to hourly, and Final URL suffix `campaign_id={campaignid}` on the campaign. API deploy only; the shop needs nothing for this.
- Checks: `scripts/check-google-ads.cjs` runs the script text with a stand-in for Google. Not tried: the real Google Ads account.

## Customer Journeys: buyers, ads and searches (2026-12-29, branch claude/profit-dashboard, pushed, not deployed when written)

- "What to improve" now also has: what buyers do that others do not, a table of campaigns with their ads, and a table of searches (with "Only what you do not have"). Every number opens the visits behind it.
- **Buyers:** saved per visit as `did` (`journey.util.ts`), only what happened before the first book went in the cart, only visitors who saw a book. Shown from 20 buyers; differences that may be chance say so.
- **Ads:** paid visits by campaign name, so Facebook and Instagram of one campaign are one row. Ad names need `utm_content` (or `ad`) in the ad link. No cost here: that is on the Profit page.
- **Searches:** the shop's search box now tells Customer Journeys too (step `s`, or `n` when the shop has no book by that name), also when a suggestion is tapped at once. Half-typed words are joined on the server. The existing Customer Searches page and the Google/Meta search event did not change.
- Needs the API and the shop deployed; visits from before have none of this.

## Customer Journeys (2026-12-29, branch claude/profit-dashboard, pushed, not deployed when written)

- Owner wants to see the whole way of each visitor (ad, first page, cart, more books, checkout, order or not) and what to change in the shop. New panel page `gtm-snippets/customer-journeys.html` in Analytics, same access as Live Visitors.
- **Journeys tab:** picture from source to first page to ending (click a name to filter), list of visits with every step and its time, all visits of one browser together. **What to improve tab:** where most buyers are lost, what people do after the first book in the cart, where checkout stops them, books and first pages. Suggestions based on shares need at least 30 visits.
- **API:** `journey.util.ts` (step kinds, clean notes, digest), `journeys.service.ts` (`GET live-visitors/journeys`, `/journeys/summary?days=`, `/journeys/person/:visit`). Each visit keeps at most 120 steps (`trail`) and a short digest. 100,000 visits in 30 days: summary 0.23 s, then a kept answer; list 0.06 s.
- **Shop:** `note(kind, value)` in `lib/visitor.ts`; `lib/live.ts` sends the notes with its usual message. New: search words, look inside, form begun, details filled, which boxes had a mistake (box names only), Order pressed, order failed with its error number, WhatsApp and phone taps. Never what was typed in the order form.
- **Privacy change:** search words are now kept with a visit (phone numbers and emails are cut out). Before, no search words were kept.
- Deploy needs both steps: API first, then storefront. With only the API, pages, cart and orders show but not the form steps. Visits from before the deploy show their pages without order or time.
- Checks: `scripts/check-customer-journeys.cjs`. The real shop build was walked in Chrome (ad to order, failed order, landing form, messages blocked, failing and never answered: orders still work). Not checked: Safari or a real iPhone, online payment, the live server.
- **Team Tasks fix:** when saving a tick failed and the connection stayed away, the task kept looking done. It now goes back at once.

## Live Visitors: last 30 minutes (2026-12-29, branch claude/profit-dashboard, pushed, not deployed when written)

- Owner deployed Live Visitors (a1cfecb1) and asked for the last 30 minutes like Google Analytics. New card under "In the shop now": people in the last 30 minutes, one bar per minute, their sources. "Pages visited" got a "Last 30 min" tab (`GET /api/live-visitors/pages?days=0`).
- Each visit keeps the minutes it was here as 30 bits (`marks`, also in `shopvisits`), so the bars survive a restart of the API. Pages of the half hour come from memory; for visits read back after a restart every page counts as opened at the last message.
- Only panel and API changed; the shop sends the same messages, so a deploy needs step 1 (API) only.
- `check-admin-live.cjs` failed between midnight and 8 am Dhaka time (no sample orders yet); fixed.

## Live Visitors page (2026-12-28, branch claude/profit-dashboard off the Sunday branch)

- Owner asked to see live traffic in the panel. First version: who is in the shop now, today's path (visited, book, cart, checkout, ordered) and today's sources with ad campaigns. Owner approved pushing it to the Sunday branch on 2026-12-28; not deployed when written. Owner then asked for the visited pages of today, the last 7 and the last 30 days.
- **Shop:** `storefront/src/lib/live.ts`, loaded by `LiveVisit.tsx` 3 seconds after a page opens (1.1 KB compressed, own file). It sends one short message on a new page, a cart change, and every 30 seconds while the page is on screen. Nothing waits for it. It stops until the next page load when the API answers `on: 0` or 404, so an old API is no problem. Messages are `text/plain` so the browser needs no preflight. Runs on amolbooks.com, or with a local API; never from a test shop against the live API.
- **API:** `api/src/pages/live-visitors/`. `POST /api/live-visitors/here` only touches memory; visits are saved in one batch every 45 seconds and before the panel reads today's numbers. It is outside the shop's 120-a-minute limit and has its own (1200 messages and 200 new visits a minute per address, 5000 visits in memory, 100000 a day). Memory is per process: with more than one API process each would know only its own visitors.
- **Private:** no name, phone number or IP address is kept (search words are, since Customer Journeys); the browser id is kept as a hash; `cleanPath` cuts order numbers and tokens out of addresses. Rows (`shopvisits`) delete themselves after 90 days. An order counts only when the id on the thank-you page is a real order of the last 24 hours.
- **Panel:** `gtm-snippets/live-visitors.html`, in Analytics, not for sales staff. Reads every 5 seconds, only while visible. Admins can turn the counting off there.
- **Pages visited:** `GET /api/live-visitors/pages?days=1|7|30` (today included, Dhaka days). Each visit keeps the pages it opened, each once (`seen`, at most 40), so a page counts once per visit. "Ordered" is visits that ended in an order, for any book. One answer is shared for 20 seconds (today) or 60 seconds. 30 days with 106,000 visits took 0.23 seconds. Names of books, sets, authors and blog posts come from the shop's own data.
- **Measured on this Mac** (local copy, production builds): API processor use 4% of one core with nobody, 7% with 400 people in the shop, 14% with 3000; the shop's own answers 4.6, 5.7 and 7.5 ms. Book page on a slowed-down phone: same speed and memory as before (5 loads each).
- Checks: `scripts/check-live-visitors.cjs` (needs Playwright). The real shop was also walked in Chrome against a copied database: ad link to order, landing-page form, and orders with the messages blocked, failing or never answered.
- Not checked: Safari or a real iPhone, the live server. Deploy the API first, then the storefront (built in a separate folder at low priority, then switched, old one kept).

## One menu, live numbers, live orders, stronger Team Tasks (2026-12-28, branch claude/profit-dashboard off the Sunday branch)

- Owner asked for a light, fast and live panel: the same menu on every tab, our logo, a number for orders in processing and for messages to answer, orders that appear without a refresh, and a better task page. Owner approved pushing it to the Sunday branch on 2026-12-28; not deployed when written.
- New shop checked before the push (no file in `storefront/` or `ui/` changed): old and new API side by side on a copy of the catalogue gave equal answers for all 516 books, lists, search, offers and sitemap, and equal bills for 8 orders. The shop built against the new API opened 22 pages on phone and computer without an error and placed 3 orders. Release needs only the API steps (safe pull, build, restart `amolbooks-api`); do not rebuild the storefront.
- **Delivered on the Orders page** (owner, 2026-12-28, after 7e1a3d67 went live): a Delivered tab with its number, and Delivered in the Order Status filter. Rule, the same in `deliveredFilter()` (`custom-orders.html`) and `DELIVERED` (`admin-live.service.ts`): courier status delivered or partial_delivered, or order status 5 (Completed); cancelled, refunded, returned and trashed orders are left out. A confirmed order that has arrived is in Confirmed and in Delivered. Also fixed: the Cancelled tab counted refunded and returned orders but did not list them; an open filter menu closed when the tab row was still sliding. Checked by `check-admin-live.cjs`; not deployed when written.
- **One menu:** `admin-sidebar.ts` is the only menu now. `custom-orders.html` had its own dark one, which is why the look changed between tabs. White with Amol green, Anek Bangla, logo mark `gtm-snippets/assets/amol-mark.v1.webp` (cut from the real logo). All panel pages lost their purple; WhatsApp Inbox keeps WhatsApp's colours.
- **Live numbers:** `GET /api/admin-live` (`api/src/pages/admin-live/`, all staff, no amounts for sales staff). One answer from the database is shared for 3 seconds. The menu asks every 8 seconds while the page is visible, slower when the server does not answer, and sends the event `amol:live`; `window.AmolMenu.refresh(true)` asks at once after a change. Its tab rules must stay the same as `buildRequestBody` in `custom-orders.html`.
- **Messages to answer** = not opened, or an open request, or read but not answered while WhatsApp's 24 hours last (`WhatsappInboxService.waitingFilter`). The inbox has the same "To answer" list, and "No answer needed" takes a chat off it until the customer writes again (`noReply` on the chat).
- **Orders list:** `stamp` tells the page that an order was added, edited or deleted; only then is the list read again, in place. It does not move while rows are ticked, a note is open or the pointer is moving in the table: a "1 new order" button shows instead. Tab counts and cards come from the one live answer (seven requests before). The first card counts the shown list when a search or filter is on.
- **Lighter:** pages are sent as `private, no-cache` with an ETag, so an unchanged page costs about 300 bytes instead of 75 KB; the sign-in check still runs first. The next page is fetched when the pointer rests on its menu item (Chrome). New indexes on orders (`createdAt`, `updatedAt`, `orderStatus` + schedule, courier status), unfinished orders, tasks: MongoDB builds them at the first start.
- **Team Tasks:** ticks show at once with Undo and go back if saving fails; urgent tasks first; steps to tick; move late tasks to today or a task to tomorrow; search and type filter; a warning when someone else changed the task; a repeated request adds one task (`requestId`); changes by others arrive by themselves; plain words and Try again when the server is away. `n` opens a new task.
- **Second round (same day):** status tabs and filters stay on one line and slide sideways on narrow screens (`.one-row`; the filter menus are moved to `<body>` because the fading edge would hide them); the number cards are smaller, one line each on phones. The repeat badge (`3×`) is a button: it lists all orders with exactly that phone number (`get-all` with a `phoneNo` filter, newest 100), and old finished orders opened there have no Courier button. Overview lists every sold book in its own scrolling list with a search, no "Show all" button.
- **Team Tasks look:** groups are separate cards, colours are the panel's greens and greys, a press on a task's words opens it, steps of tasks not started are folded, a Done group above five is folded. Movement is in `glide()` (rows slide to their new place) and the `prefers-reduced-motion` blocks; the list is drawn again only when its HTML changed, so keep `listHtml = null` wherever something else writes into `#list`. Days already seen open at once (`seen`) and are read again behind the screen.
- "Today so far" in the menu says "After ad spend" where the old widget said "Profit": it is revenue minus ads, not profit. It uses the Dhaka date.
- Fixed on the way: the last-page button of the order list did nothing.
- Preview: `node scripts/preview-profit-dashboard.cjs` now opens the whole panel with invented data; a sample order arrives every 25 seconds. `/preview?role=salesman` shows it as sales staff. Customer Manager, gifts, publications, searches, reviews and stock have no sample data there.
- Checks: new `scripts/check-admin-live.cjs` (about a minute, needs Playwright). `check-staff-activity.cjs` still stops at its courier-rejection step, as before on this branch; its menu part was updated and passes on its own.
- Not checked: live data, a real iPhone. Deploy pages, snippets, assets and API together, then rebuild and restart the API.

## Profit & Growth: new layout, books with ad cost, calendar, last 30 days (2026-12-28, branch claude/profit-dashboard off the Sunday branch)

- Owner asked for a redesign, then for three additions on the Sunday branch: books sold with their ad cost in Overview, a calendar with revenue and profit of every day, and a Last 30 days filter. Pushed with the panel round on 2026-12-28; not deployed when written.
- `api/upload/static/profit-dashboard.html` and its tokens now use the approved storefront look (white, calm, Amol green, Anek Bangla) with five sections: Overview, Products, Ads, Orders, Data health. Profit formulas and API responses are unchanged.
- This replaces the injected layer `gtm-snippets/profit-dashboard-design.html` (it rearranged the old markup) and its two demo scripts. They were removed; git has them. The stacked phone results of the campaign panel moved into `gtm-snippets/campaign-products.html`, which now mounts in Ads (`#campaignProductsSlot`). Multi-book pairing and its popup are unchanged.
- **Books sold and ad cost:** copies and sales come from `productPerformance`; ad cost, cost per copy and ROAS come from the campaign report (event `amol:campaign-report`, no extra request). Copies include every order source, so cost per copy is not an ad-only result. Books that share a campaign show the shared amount with a note; the total of unpaired spend is shown below. Cost per copy and ROAS are left out when campaign spend is missing for some days.
- **Calendar:** its month can be browsed without changing the period. It asks `decision-analytics` for that month only when it is about to be seen, and shares the answer with the period filter. Choosing a day shows its numbers and can open that day as the period.
- Loading: only the newest period request may change the screen; a failed period shows an error instead of the previous period's profit; a period seen within the last minute opens without a request; the period and section survive a reload. Phone sales ask before deleting.
- API: `getGa4Analytics` sent UTC dates, so every visitor funnel began one Dhaka day early. It now sends Dhaka dates and runs beside the database queries. Expect lower visitor numbers and higher conversion after deploy.
- Preview with invented data: `node scripts/preview-profit-dashboard.cjs`, then http://localhost:3000/preview (throwaway MongoDB, no Meta or Google requests).
- Checks passed: API build in a separate copy, `check-profit-dashboard-ui.cjs` behaviour and layout (320–1440px), campaign-products, publisher, packages, admin access. `check-staff-activity.cjs` still stops at its courier-rejection step, as it did before on this branch, so its menu part did not run.
- Not checked: live data, real Google Analytics, a real iPhone. Deploy page, tokens, snippet and API together, then rebuild and restart the API.

## New storefront in the Shobaz design, local only (2026-12-27)

- Owner wants amolbooks.com's full functionality in the Shobaz look (Amol green). Built as a Next.js 16 app in `storefront/`, talking to the existing API. Nothing is committed, pushed or deployed, and the live Angular shop is unchanged. Shobaz's repository was only read.
- Covers home, search and filters, products, packages, the six collection landing pages, cart, checkout (COD, online payment, gift orders), guest order tracking, accounts, reviews and the `/rate/<token>` page, blogs, info pages, manuscripts, sitemap and robots. Old addresses still work.
- Prices, delivery and gifts are decided by the API; `storefront/src/lib/freeDelivery.ts` must stay in step with `package-free-delivery.util.ts`. Category slugs mix one- and two-character forms of য়/ড়/ঢ়: never normalize them, or subject links open empty lists.
- Run: `storefront/.env.local` points to a local API on port 4010; `npx next dev -p 3007` in `storefront/`. Never test orders against the live API.
- Checked: `npx tsc --noEmit`, `npx next build`, and in Chrome at 390 and 1280 px against a local database: orders inside and outside Dhaka, package, collection, three-book set, free notebook, sign-up with code, account, tracking with code, review link, contact form.
- Second round (same day, owner missed features of the live shop): added-to-cart popup (phone lists keep a small note), free-notebook progress and book suggestions in popup, cart and checkout, recently viewed books, sample pages from every card, search with popular books, authors, publishers and Banglish (`src/lib/nameMatch.js`, a copy of the matching in `storefront-product-sections-script.ts`), moving offer strip, package banners, delivery dates, share, publisher and subject shelves, review photos, order note, saved addresses, small-order hint, payment logos.
- Fixed: online payment never opened, because `/payment/init-ssl` wants the order number and phone, not the database id. Checked with a pretend EPS gateway: paid, failed and cancelled, with gift orders.
- Book page top (`.bk-pdp-panel`): the owner wants every part of the live page's top section kept, only redesigned. One panel: book and video review (or promises) left, order info middle, five same-subject books right (four when the panel is short), facts strip below (`BookSpecs.tsx`: the live page's eight cells with English labels, as the owner asked). Phones and tablets keep the shorter layout. Calmer since the owner found it too bold and tight: only the name, the price and the order button are strong, the gift is the one tinted box, and the order row sits right under the price and gift on wide screens. The sections below (author, set offer, book rows, reviews) follow the same rule through `main.bk-calm` at the end of `shop.css`; the home page, book lists, offers, packages, author pages and wishlist use the same `.bk-calm` class. The cart page row still has the stronger cards. After the owner marked four spots on the phone page: the fixed order bar is 58px high (was 74), WhatsApp ordering is a thin outlined button, each book in "একসাথে কিনুন" shows author, first paragraph of its description, rating and pages (loaded by id), and every subject row has its own pale band plus a one-line note (`note` in `src/lib/subjects.ts`).
- Landing pages (`src/components/landing/`, words in `src/lib/landings.data.json`): the top takes the colour of the cover (`tone`) and shows the turning 3D book (`BookStage`); collections with several books use the 3D row (`BestDeck`). `PeekBook` is an opened book that turns through the real sample pages. One-book pages also have silent clips, the other encyclopedia as a 3D pair (`Companion`), the two-copies offer (`GiftCopies`), and on phones one bar that leads to the form and then sends it. The form text and book choice survive a reload (sessionStorage), and an unfinished order is saved 0.7 s after a valid phone number is typed, as on the live page. Header and footer are the same on every page, checkout included (the short checkout versions were removed at the owner's request).
- Options of the two encyclopedia pages follow the live pages as read on 2026-12-27: `Featured` (Dua: The Power of Dua = free delivery; Amol: Productive Muslim = free notebook), `Shelf` (four popular books under the Dua form), copies offer and companion on Amol only, outside Dhaka ticked first on all collections, order button with the total. The Dua page has no video or Rukaiyah offer any more.
- **Live bug found 2026-12-27:** the live API answers 400 "Select books from this collection" for `duwa bishhokosh` + `the-power-of-dua`, so the Dua page's main offer cannot be ordered. The 2026-12-21 rules were deployed from the Codex worktree `amol-productive-muslim-upsell` (commit 906829bb plus uncommitted changes) and never merged; release 057e25cc carries `order.service.ts` without them. The storefront needs those API changes (dto, order.service, dua/amol-collection, package-free-delivery utils) before it goes live.
- Opening the 3D book shows the sample PDF's real first page for a moment, then the reader. The picture is drawn once on the server (`lib/firstPage.ts`, `/first-page/<file>.pdf`) and kept in `.next/cache/first-pages`; it needs `@napi-rs/canvas` and `pdfjs-dist` (same version as `react-pdf` uses).
- The 3D book turns by itself between its page side and its spine side (`BookStage.tsx`: `PAGES`, `SPINE`, `STAY`); "একটু পড়ে দেখুন" is red vertical text with a green arrow beside it, as the owner asked.
- The 3D book (`Book3D.tsx`) follows the product: thickness from `totalPages` (200 when missing), paperback or hardcover shape from `currentVersion` (paperback when missing), spine colour read from the cover. Sets and photos of boxes are shown as plain pictures (`SEVERAL` in `BookStage.tsx`, `readCover` in `Book3D.tsx`).
- Phone bars (`.bk-buybar`, `.bk-tabs`, `.bk-paybar`) and the header are glass (`shop.css`, "Glass bars"). The header blur sits on `::before`, because a blur on `.bk-top` itself would trap the search list and menus.
- Slogan, owner's spelling: `SLOGAN` in `src/lib/seo.ts` (home title, description, h1, structured data, manifest, share picture).
- Unfinished orders: one hook, `src/lib/useUnfinishedOrder.ts`, for checkout and landing forms. Saves 0.5 s after typing and when the page is left, one row per visit, cleared by a real order. Tracking events and attribution (`gtm.ts`, `visitor.ts`) were compared with the live page's scripts and container on 2026-12-27.
- SEO: every public page uses `pageMeta()` in `src/lib/seo.ts` (live title patterns, ending in `| Amolbooks`); author, publisher and category pages use `catalogueSeo.ts`. Private pages carry noindex and are NOT blocked in robots.txt. Missing books and pages answer 404; when the API does not answer, the page still opens. The sitemap holds every address of the live one except three authors saved twice. Blog posts keep the live address `/blogs/blog-details/<id>`.
- `/islamic-books` and `/guides/*` (words from branch `codex/ai-book-discovery`, `guides.data.json`) are in the new shop. **On the live site these four pages answer 404 since a later release (seen 2026-12-27), while the live sitemap still lists them.**
- Special package pages (`PackageLanding.tsx`) look like the landing pages: all books standing together in 3D (`BookSet.tsx`; press one to read its sample), each book with its own words (`packageWords.ts`, from the shop's descriptions), an open book turning real sample pages (`/first-page/<file>.pdf?page=2…9`), the bill, and the order form on the page (`LandingOrder` with `pack`: billed like the cart through `add-order-by-anonymous` / `-user`, not the collection routes). Colours per package: `PACKAGE_TONES` in `packages.ts`; others are green. সফল উদ্যোক্তা বান্ডেল is always first in package lists.
- Homepage top row: no "কপি বিক্রি হয়েছে" line (owner). It shows single books only: sets are left out by name (`isSeveral` in `product.ts`); they stay in the lists below. Offers tile says "মেগা অফারের বই". Its covers are three own publications by slug (`OFFER_TILE` in `HomeView.tsx`), without The Power of Dua (owner).
- Author and publisher pictures (homepage rows, author list, publisher list, search): `components/shop/Face.tsx` shows the portrait or logo, or the first letter of the name, never a book cover. The homepage read `get-all-basic`, which returns ten records only; it now uses `getRecords`. The live publisher record of আমল বুকস holds the cover of the ৫০০ শব্দে book as its picture: `publisherImage` in `subjects.ts` puts our logo there until a new picture is uploaded in the admin.
- Search (2026-12-27): the storefront ranks by itself, in memory on its own server. `lib/searchEngine.ts` (scoring, topics, endings, sound-alike, typos), `lib/searchIndex.ts` (books, refreshed every minute), `app/find/route.ts` (`/find?q=`, used by the search box) and `getListPage` (results page, best match first). `lib/nameMatch.js` keeps only the letter folding, still in step with the API. The API's own search is unchanged; the box and the results page still send it the words (`noteSearch`) so the Customer Searches page keeps filling. Its "found no books" list is counted by the API's older search.
- "এই বইটির সাথে আরও কি কি বই নিতে পারি?" (owner, 2026-12-27): the two books come from real orders. New public API address `GET /api/product/bought-with/:id` (`bought-with.util.ts`, `ProductService.getBoughtWith`): orders of the last 180 days without cancelled, refunded, returned and held ones, distinct customers per pair, at least 3, gifts and orders above 15 books left out, sets holding the same book skipped, table kept one hour, no counts or customer data in the answer. The admin's picks fill places left over, and show alone while the API is older (404). **The API change must be deployed with the storefront.** Check: `scripts/check-bought-with.cjs`. Local test orders are too few, so localhost shows the admin's picks.
- Review names: the page always printed them; the local test copy of the reviews had been made without names. 398 of 399 live reviews have one.
- Owner, 2026-12-27: `/offers` ("মেগা অফারের বই") lists Amol Books titles only, with a button to every publisher's discounts; the homepage's top row always ends with রবের সাথে আলাপন (`TOP_EXTRA`, six books, two shown on each side); "বিশেষ সংগ্রহ" also has দুআ বিশ্বকোষ and আমল বিশ্বকোষ, linking to their landing pages.
- Release prepared 2026-12-27, pushed to the Sunday branch, not deployed: steps in `storefront/DEPLOY.md`. Base is the Sunday branch. Merged into this worktree what ran live but was in no branch: the Dua/Amol offers from the Codex worktree `amol-productive-muslim-upsell` (three snippets, four API files, checks), plus the parts of `order.service.ts` that release 057e25cc had put back. Pages made on the server read the API directly (`API_INTERNAL_URL`, `src/lib/serverApi.ts`) and `ClientIpThrottlerGuard` does not count those reads; otherwise all shoppers would share one limit of 120 a minute. Google's ownership file moved to `storefront/public/`. A production build answered all 827 addresses of the live sitemap with 200. `check-eps-payment.cjs` fails on the live branch too; the checks that need Playwright were not run.
- Orders page (`api/upload/static/custom-orders.html`, 2026-12-27): the owner saw orders without a district tag. Website orders were right (district named = charge corrected and tagged); orders staff add with AI Assist had no check and started at ৳60. Now the page reads the district from the address for orders that carry none (same `delivery-zone-core.js`), shows an amber tag when the address names no district or only "Dhaka", a red one when an outside-Dhaka staff order has under ৳75, and AI Assist fills the charge from address + weight + small-order rule unless staff typed one or the customer was told a price. Page file only: no build or restart.
- Older phones and slow internet (2026-12-27): the storefront was built for iOS 16.4 / Chrome 111 and up (Next's default); below that a file on every page could not be read, so no button worked. `browserslist` in `storefront/package.json` now targets iOS 14 / Chrome 80. The PDF reader uses pdf.js's `legacy` build (`turbopack.resolveAlias`), its normal one needs iOS 17.4. The thank-you page has one title (ধন্যবাদ) and sends a cash order's Purchase at once instead of after the order details arrive; online orders still wait for `paid`.
- **LIVE since 2026-12-27 (evening): everybody sees the new storefront**, release a93823ef, `amolbooks-storefront` on port 3010. Way back: `python3 scripts/storefront-switch.py old`. Do not run `npm run build` in the server's `storefront/` while visitors are on it (it replaces the files they are loading): switch to old first, or build a safe update method.
- `scripts/storefront-switch.py` (status, preview, new, old, remove) chooses the shop in nginx; written against the owner's live file, still to be run against a real nginx. Old links: the shop now obeys the dashboard's redirects, which are whole addresses with an optional `*`; the rule for `uisub.amolbooks.com` is skipped on purpose, it would catch the ৫০০ শব্দে page. Live-only edits in `api/src/pages/sitemap/` and `book-guides/` on the server (guides) are in no branch and are left alone by this release.
- 2026-12-27, after the switch: iPhones closed the homepage ("A problem repeatedly occurred"). Cause: scroll-driven animations on 139 covers and 18 sections, each kept in memory as its own picture (457 MB in WebKit, 132 without). They now run on computers only. Test new effects in WebKit, not only Chrome.
- 2026-12-27: API of this release is live and the owner's private preview is on; visitors still see the old shop. The preview showed two things, fixed: links loaded 200+ pages in the background per visit (use `@/components/common/Link`, never `next/link`), and guests' carts from the old shop (`Amolbooks_USER_CART_1`) are now brought over once (`src/lib/oldCart.ts`). Customers signed in on the old shop sign in once more: its login is stored encrypted.
- Before a switch: build with `NEXT_PUBLIC_SITE_URL=https://www.amolbooks.com` (`.env.local` says localhost, which would end up in canonical links) and set `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` to the Search Console code.
- On a phone (same Wi-Fi): `npm run dev:phone` in `storefront/` prints the address to open. The API's CORS list must also allow that address; the local test backend does.
- Left out: the live cart's "win points" line (no customer points exist in the API), widgets the owner hid on the live shop, app-store links (empty on live).
- Not checked: a real online payment, Google login (left out), tracking in Meta Test Events, live server set-up. After a switch, signed-in customers must sign in again. The offer's saved notebook picture (`free-notebook-a015.webp`) is missing on the live server; the new shop shows the notebook product's own photo.
- Delivery area for "Dhaka" with no area named (owner, 2026-12-27, order #19931): inside Dhaka, as the old checkout did, on landing pages, Orders page and AI Assist. A shopper's own pick still wins. `delivery-zone-core.js` (both copies) splits glued words, so "NewEskaton" is read.
- Next opens a page at its top by scrolling to the page's first element. Never render `<meta>`/`<title>`/`<link>` first in a page component: React moves it to `<head>` and Next then does not scroll at all (book pages opened half way down until 2026-12-27). Keep them last.
- Speed (2026-12-27): logo through the resizer (`Logo.tsx`, 73 KB before), fewer picture widths in `next.config.ts`, and the `EARLY` script in `layout.tsx`: holds presses made before the page's code has arrived, `data-lite` (no blur on phones with 2 GB or data saving), `data-first` (homepage draws only the rows near the screen on a first visit; off when going back, so the old place is found). Splitting the district list out of shared code saved nothing.

## Sign-in for admin pages (2026-12-26)

- Owner asked that nothing of the admin pages shows before signing in. `admin-page-gate.ts` sends visitors only a sign-in form for every `/upload/static` page. The pages keep the token in localStorage, so a cookie `ab_admin_page` (path `/upload/static`, never used by the API) carries it. Staff already signed in go straight in; an expired login keeps the open page so typed work is not lost.
- Admin data routes use `AdminJwtAuthGuard`; the compiled admin sends its token on every request. The shop still reads `setting/get` (fields in `public-setting.ts`), `order/get-order-by-order-id` (right after ordering) and `order/:id` (thank-you page).
- Invoice links carry a key (`invoice-link.ts`); links in older emails stop working.
- Checked: `node scripts/check-admin-access.cjs` (real controllers over HTTP; `--serve` shows the pages on port 3124), a Chrome walk of sign-in, sign-out and expiry, and the existing admin page, order and checkout checks. Not deployed yet.

## Homepage bundle card refresh (2026-12-26)

- Owner changed the live bundle `6abe2123b1f44997b7ca5950` (admin panel, live data only): Productive Muslim out, সম্পদ ও রিজিকের গোপন রহস্য in, new banner and description, price ৳929 → ৳984. The separate three-book free-delivery offer still uses Productive Muslim.
- Tabs opened before the change kept the old card and price, also after a reload: `homepage-redesign.html` kept the package in `sessionStorage` with no time limit. It now keeps it five minutes like the catalogue, under a new key (`ab-home-packages-v2`) so old copies are ignored. If the shop is slow or fails, the last known card stays.
- Checked: `check-homepage-redesign.cjs` (new cases) and the live homepage in Chrome with only this code swapped in, for a new visitor, an old tab and an expired copy. Not deployed yet.

## Team Tasks: daily to-do list and monthly report (2026-12-26)

- Owner asked for a to-do list in the admin panel: everyday tasks, assigning to a person, current progress, and a month view with marketing videos per book and what sells well. Built on branch `claude/team-tasks`, based on `codex/rollback-sunday-20260927` (7d011bb7). Owner approved pushing it to that branch on 2026-12-26; not deployed yet.
- New page `/upload/static/team-tasks.html` ("Team Tasks", under Staff Performance in the shared menu), source `gtm-snippets/team-tasks.html`; API `api/src/pages/team-tasks/` (`/api/team-tasks`). New collections `teamtasks`, `teamroutines`, `teambooks` and `teamtaskaccess`; no existing data is changed.
- Day view: progress per person, quick add, late tasks carry over, coming 7 days. Repeating tasks (every day, except Friday, weekly) get one copy a day when someone opens the page; a missed copy disappears from the day list when the next copy is due but stays counted as "not done in time".
- Month view: tasks done, plan finished, videos per book, copies sold compared with the same days of the month before, sales, and ad spend/ROAS from the campaigns paired on Profit & Growth (`CampaignProductService`, now exported by `MetaAdsModule`). Sales are all orders for the book, not sales caused by a video; the page says so.
- Owner's rules (2026-12-26): the two owners share the Super Admin account, so "Sifat" and "Ridom" are fixed people in `OWNERS` (`team-tasks.service.ts`; tasks store their ids, never change them). Each device asks once who is using it and sends `?as=`, ignored for other accounts. Owners see, create, assign and delete everything. Every other role, Admin included, is an employee: sees, edits and ticks only their own tasks, enforced by the API. An owner can switch on "see everyone's tasks" per employee (account button); that is view only, plus taking unassigned tasks. Sales and ad money go to owners only. Tasks give no Staff Performance points.
- Books tab (`team-books.service.ts`, `/api/team-tasks/working-books`): which books are being worked on now, next and done, with a person in charge, a note and progress counted from tasks linked to that book. A book not in the shop can be added by name and linked later; the same book is open only once but can be worked on again after it is done. Same visibility rules as tasks. The Month tab lists books finished that month.
- Phone: one "+ Add task" button, forms slide up from the bottom with Save always in view, 44 px buttons.
- Checked: `npx nest build`, `node scripts/check-team-tasks.cjs` (throwaway local database; `--serve` shows a sample month on port 3123), `check-campaign-products.cjs`, a full backend start on an empty database, and the page in Chrome as owner and employee at 320/390/768/1360 px. `check-staff-activity.cjs` fails on "Test courier rejection" with and without this change (its expectation predates the Steadfast booking change).
- Release: `AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh`, then build in `api/` and restart `amolbooks-api`.

## TikTok catalog feed on authoritative Sunday branch (2026-12-24)

- Owner explicitly requested the Sunday rollback branch and production safety. Ported only the isolated TikTok feed and derivative JPEG cache to codex/rollback-sunday-20260927 (base 84fc1be5), preserving all unrelated source and uploads.
- Added a guarded, exact-SHA TikTok-only safe-pull scope. Installer splices only the two AppModule registration lines into existing live source and refuses conflicting paths, preserving newer production hotfixes and the full deployed ref. Recovery manifest and prior bytes are captured before applying; dry-run is read-only.
- Sunday build, TikTok fixture, guarded installer fixture, catalogue routing, catalogue SEO and cart-state regression checks passed. Lint remains blocked by the missing ESLint configuration.
- No production change made: remote GitHub DNS/network access is blocked in the current environment. See scripts/TIKTOK_CATALOG.md for scoped release instructions and validation.

## Abdullah Jahangir English digits and three videos on Sunday (2026-12-13)

- Owner requested moving this task from the separate release branch onto the authoritative Sunday checkout and `codex/rollback-sunday-20260927`. Added only `collection-jahangir-polish.html`, its asset folder and loader registration beside the existing collection widget. Reused Sunday's shared `/api/storefront-assets/` route; no separate installer, deployment-helper changes or replacement of current collection/checkout source are needed. Preserved the local-only quick-checkout registration and unrelated work.
- Keeps English digits across prices, savings, counts, phone text and accessible labels, including later selection updates. The larger existing full-set price comparison has a calculated rounded discount badge. Hero and conditional mobile delivery banners read “আজকে অর্ডার করলেই 155 টাকা ডেলিভারি চার্জ সম্পূর্ণ ফ্রি”; the six-book condition stays visible and backend quote/order/shipping rules are unchanged.
- Three silent 4-second shots from the supplied `20261125_174857.mp4` now sit directly below the hero, before the existing discussion video: full stack at 9–13s, cover reveal at 30–34s and page turning at 70–74s. All six hero covers and the discussion player remain intact. Versioned 288×512/16fps faststart H.264 Main clips total 168,043 bytes; JPEG posters add 37,244 bytes. Media/provenance files match the reviewed release byte-for-byte. Originals remain untouched.
- Both posters and videos load only when visible; loops pause offscreen/background and release their sources on SPA exit. Reduced-motion preference keeps posters. Prior slow-network measurement was 3.5s to start all three clips at 400 kbps / 400ms after reaching the row, with zero gallery media before scrolling. The legacy Angular cold-load bottleneck remains; no whole-page speed or production PageSpeed improvement is claimed.
- Sunday verification: API build, snippet syntax, unchanged full collection regression and new browser integration against Sunday's actual widget at 320/390/768/1440px pass. Verified English digits, discount/selection totals, conditional delivery copy, lazy media, all three silent autoplay loops, six covers/discussion preservation and no horizontal overflow. All three files return HTTP 206/video-mp4/immutable caching through Sunday's existing shared static route. Restored/hash-verified all 1,803 pre-existing generated API/storefront files after validation. Lint retains the existing all-source-files-ignored failure. Browser evidence: `tmp/jahangir-sunday-verification.txt`, `tmp/jahangir-sunday-mobile.png`.
- Publishing only this focused landing-page work on the requested Sunday branch; no unrelated source, compiled UI/admin, uploads, database, GTM settings or production deployment changes are included. Use `AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh`, then build in `api/` and restart `amolbooks-api`. Instructions: `gtm-snippets/JAHANGIR_LANDING.md`.

## Islami Orthonity silent product videos on Sunday (2026-12-13)

- At the owner’s request, applied this task to the authoritative `/Users/sifatulalamshohan/.codex/worktrees/rollback-sunday/Amolbooks-local` checkout on `codex/rollback-sunday-20260927` and attached that checkout to this chat. Preserved unrelated edits, including the local quick-checkout registration.
- Added `gtm-snippets/product-orthonity-videos.html` and `gtm-snippets/assets/islami-orthonity-o-uddokta-47/`; reused Sunday’s existing `/api/storefront-assets/` route. The only backend edit is the new snippet-loader registration. Gallery targets only `/product-details/islami-orthonity-o-uddokta-47`, leaving the existing Story of Muhammad gallery unchanged. API_BASE uses the local origin plus `/api`, otherwise `https://apisub.amolbooks.com/api`.
- Carried over the reviewed follow-up: no play/pause or sound controls, no sound instruction/audio tracks; every visible clip autoplays and loops silently. Offscreen/background clips pause; mobile swiping, lazy downloads, SPA cleanup and reduced-motion posters remain. Source cuts are cover display 0.5–5.5s from `20260901_135709.mp4`, page turning 80–88s from `20260805_174057.mp4`, and highlighting 72–78s from `20260901_140911.mp4`. Original Downloads footage is unchanged.
- Three versioned faststart H.264 Main clips total 330,783 bytes (19 seconds, 360×640, 18 fps, two-pass 140 kbps with 180 kbps peak), 91.9% smaller than the initial 4.08 MB encoding. Three source-derived JPEG posters bring the complete media payload to 425,640 bytes. Relative provenance and sizes are in `selection.json`.
- Verification on Sunday: API build, snippet syntax/whitespace, unchanged existing featured-video regression, matching media hashes and real HTTP 206 streaming pass. Actual Sunday product page at 320/390/768/1440px confirms no controls/overflow, visible muted autoplay/looping, swipe/offscreen pause, lazy loading, reduced-motion posters and SPA cleanup/remount. All three desktop clips began playing in 2.8s under simulated 400 kbps / 400ms latency and looped. Results/screenshots: `tmp/orthonity-videos/`. Lint retains the existing all-source-files-ignored failure. Restored and hash-verified all 1,432 pre-existing generated API/storefront files after the build/watch reload.
- Release: owner authorized publishing this focused snippet/media and installer registration to `codex/rollback-sunday-20260927`. Unrelated local work and generated outputs are excluded. No VPS deployment, production data, uploads or GTM settings were changed. Activate with `AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh`, then build the API and restart `amolbooks-api`. Sunday preview remains `http://localhost:3002/product-details/islami-orthonity-o-uddokta-47`.

## Poro landing release to Sunday branch (2026-12-12)

- Owner authorized publishing the reviewed Poro changes to `codex/rollback-sunday-20260927`: individually selectable five-book defaults, full-set free delivery with paid partial selections, compressed author discussion video/poster, red delivery highlights and original-price comparison in the mobile bar. Included matching backend/native checkout rules, media provenance and existing focused regression updates.
- API build, checkout/tracking/shared-delivery regressions, snippet syntax and actual mobile review passed during implementation; lint remains blocked by its existing ignored-source configuration. Rechecked compressed-media checksums and production/local API hosts before release. Unrelated campaign/design work, local-only previews and generated output are excluded. Production activation remains the Sunday safe pull, API build and PM2 restart.

## Poro mobile discount comparison (2026-12-12)

- Added the crossed-out original price beside the mobile sticky price: the default five books show ৳1,280 and ৳1,600 struck through, including while the checkout form is visible. The original value follows the selected catalogue books and optional companions. When the sticky bar shows a paid-delivery grand total, both comparison totals include the same delivery charge; no discount hides the old price.
- Actual mobile browser verified full-five hero/checkout states, changing to four books (৳1,032 versus ৳1,290), restoration and no horizontal overflow at 532px. JavaScript syntax, focused whitespace and API build pass; lint retains the existing all-source-files-ignored failure. Hash-restored 1,594 pre-existing generated files. Local/production API hosts remain unchanged and correct. Updated localhost:3009 preview; changes remain local and undeployed.

## Red Poro free-delivery highlights (2026-12-12)

- Applied a shared deep-red background with white text to the hero offer, five-book selection status, mobile five-book caption, checkout’s free delivery value and explanatory/FAQ free-delivery phrases. Paid-delivery messages retain their normal styling; deselecting a volume removes the dynamic red free-delivery badges, and restoring all five restores them. The checkout mobile caption includes the selected book count while showing the confirmed free-delivery quote.
- Verified the current Sunday preview in the actual mobile browser: red/white hero and sticky badges, five selected books at ৳1,280, partial selection removing live highlights, restoration, free checkout label and no horizontal page overflow at the current 532px viewport. JavaScript syntax, focused whitespace and API build checks pass. API lint still fails because its existing configuration ignores all source files. Preserved/hash-restored all 1,594 pre-existing generated files. API hosts remain current-origin locally and `https://apisub.amolbooks.com/api` in production. Preview: `http://localhost:3009/product-list?collection=poro-series`; changes remain local, uncommitted and undeployed.

## Individually selectable Poro books (2026-12-12)

- Owner clarified that all five Poro titles should start selected and customers must be able to deselect individual books. Added a checkbox to each real volume card, a five-book restore button, selection/status totals and a direct hero “বই বেছে নিন” link. Choices persist across reloads, including an intentionally empty selection. No Poro title selected disables ordering; unavailable selected books can be removed. Existing video, samples, optional companions and inline COD/EPS form remain intact.
- New landing orders send the selected individual catalogue books instead of the single `Poro Collection` record. Expanded the shared Poro allowlist and existing DTO/payment/notebook paths through that constant; the server requires at least one Poro volume (or a legacy collection request) and rejects mixing the legacy bundle with individual volumes. Existing saved bundle requests remain valid for retries/payment recovery. No catalogue price, stock or product record is rewritten.
- Free delivery requires all five specific Poro titles. Deselecting any title restores the normal address/weight charge and delivery-area controls; adding companions cannot substitute for a missing Poro book. Restoring all five removes delivery again. Selected titles, prices, saved lines and browser/server tracking payloads reflect the actual selection.
- Verification: API build, Poro real-service/disposable-MongoDB/actual Angular/Chrome checks, native/shared free-delivery checks and existing Jahangir collection checkout checks pass. Tested all 31 nonempty Poro subsets × four companion choices × two zones (248 quotes), partial/full persisted orders, legacy request compatibility, stock/no-gift rules, partial retry fingerprints, empty/reloaded/restored choices, paid delivery and matching Purchase data, plus existing samples/video/COD/online/retry/mobile regressions. Actual localhost browser confirmed five checked boxes, deselecting Poro 5 changes the quote to ৳1,032 + ৳75 delivery = ৳1,107, and restoring all five returns to ৳1,280 with free delivery. API lint retains the existing all-source-files-ignored failure; syntax and focused whitespace checks pass.
- Refreshed the isolated preview at `http://localhost:3009/product-list?collection=poro-series` with all five selected for review. Preserved/hash-restored pre-existing generated API/storefront files and unrelated user work. API_BASE remains current-origin `/storefront-catalog` and `/api` locally and `https://apisub.amolbooks.com/api` in production. This work and the preceding compressed-video/free-delivery changes remain local and uncommitted; no push, VPS deployment, production order or payment was made.

## Poro free delivery and author discussion video (2026-12-12)

- Matched the Abdullah Jahangir full-collection offer for Poro: the existing five-book `Poro Collection` product now grants nationwide free delivery, including optional companions and weight surcharges. A normal cart containing all five individual Poro volumes also qualifies; partial, zero/fractional and special-package lookalikes do not. Added one shared server eligibility helper and matching native-checkout ID rules/notice. Existing collection validation, prices, COD/EPS, stock checks, retry/order recovery, cart preservation and notebook exclusions are retained.
- The Poro hero, mobile bar, companion description and FAQ explain free delivery. The authoritative quote shows “ফ্রি”, and the unnecessary delivery-zone chooser is hidden once the server confirms zero shipping. Existing sample cards, book photos, reader reviews, short silent clips and the inline form remain in place.
- Inspected the owner-supplied author discussion and retained its complete 75.52-second duration/audio. Encoded a 960×540 / 24fps H.264 faststart MP4 with AAC speech audio: 9,409,454 → 2,446,436 bytes (74% smaller), plus a 51KB poster. Assets and provenance/checksums are under `gtm-snippets/assets/poro-author-discussion*` and `poro-media.v1.json`; the original Downloads file is untouched. Added a responsive author-video section immediately after the hero using Jahangir’s poster-first explicit-play behavior: no MP4 source/download before Play, native controls, error retry, hidden-page pause and SPA cleanup.
- Verification: API build, real-service/disposable-MongoDB + actual Angular/Chrome Poro checkout/tracking regression, shared native free-delivery/server regression and existing Jahangir collection-checkout regression pass. Covered both zones/all companion combinations, persisted zero delivery/totals/costs, a heavy set, stock/validation, COD/online, idempotent/lost-response/reloaded retries, native thank-you and stable browser/server Purchase values/IDs. Browser checks also cover author playback with audio, no initial media element, full duration, background pause, existing silent clips/photos/samples, contrast and 320–1920px fit. Actual asset HTTP returns 206 / video/mp4 for byte ranges; MP4 moov precedes mdat. Snippet syntax and focused whitespace checks pass. API lint retains the existing all-source-files-ignored configuration failure.
- Opened the current Sunday landing preview at `http://localhost:3009/product-list?collection=poro-series` and verified playback advances at 960px with a free-delivery ৳1,280 fixture quote. Preview catalogue/order data are isolated samples; all order/payment calls go to the disposable fixture API (no real gateway). Runtime proxy and logs are only under `/tmp/amolbooks-poro-*`; no production orders/payments/messages were made. Restored/hash-verified pre-existing generated API/storefront bytes after validation. Source/assets are implemented locally on `codex/rollback-sunday-20260927`, not committed, pushed or deployed. Deployment needs the focused utility/snippet/assets together, Sunday safe pull, API build and restart.

## Separate publication-only and mixed supplier orders (2026-12-12)

- Applied the reviewed supplier-report split on the authoritative Sunday branch. The first row contains only orders whose complete book selection belongs to the chosen publication; the second contains mixed orders, including mixed bundles and unidentified remaining lines/components. Saved publication IDs take precedence over catalogue fallback, including string IDs. The mixed admin table and expanded phone cards show other books separately.
- Each row has independent book/order counts, grouped Bengali supplier text, Steadfast IDs, Copy text feedback, Download PDF and WhatsApp preparation. Exports contain only the selected publication’s books, and mixed lists identify the need for combined packing. Missing IDs/quantities block only the affected row. The PDF endpoint validates an optional `section` selector and recomputes that section; existing combined-PDF requests keep separate headings.
- Preserved Sunday’s current catalogue Sale Price cost calculation, Sale Price total tiles/table, six-book-set grouping, embedded Bengali PDF downloads, all-date/day scope, desktop comparison tables and mobile expand/collapse state. API_BASE remains local-origin `/api` on localhost/127.0.0.1 and `https://apisub.amolbooks.com/api` in production. Demo seeds/preloads/accounts from the separate preview are excluded.
- Verification: API build, isolated MongoDB/guarded HTTP/Chrome publication-report regression and focused syntax/whitespace checks pass. Covered separate groups/IDs, snapshots/deleted/unknown books, bundles, independent copy/PDF/WhatsApp and missing-ID gates, unchanged financial examples and six-book sets, direct PDF downloads, desktop and 320/375/390/545px cards including expanded mixed-book details. Extracted both generated PDF texts and verified each contains its own Steadfast IDs without the other row’s IDs or other publications’ titles. API lint retains the pre-existing all-source-files-ignored configuration failure.
- Prepared only the two report API files, report snippet, its regression script, usage notes and this work-log entry for the requested Sunday-branch push. Preserved unrelated working changes and pre-existing generated API bytes. Production activation still requires the Sunday safe pull, API build and restart; no VPS deployment or production data/message changes were performed.

## Remove featured-video source link (2026-12-12)

- Removed the “পুরো ভিডিওটি দেখুন ↗” link below the product-page video row at the owner's request, along with its unused URL/style. Kept all three clips and playback controls intact. Updated the asset note; API_BASE remains unchanged (local-origin `/api`, production `https://apisub.amolbooks.com/api`).
- Verification: browser reload confirms zero source links and all three clips/play controls remain; featured-video regression and API build pass. Lint retains the pre-existing ignored-source-glob failure. Publishing the focused follow-up on the Sunday branch.

## Product-page featured videos on Sunday release (2026-12-12)

- Moved this task to the authoritative Sunday worktree/branch `codex/rollback-sunday-20260927` at the owner's request. The cancelled landing redesign is excluded. Only adds a compact video row after the existing product area at `/product-details/the-story-of-muhammad`; native product content, URL, purchase controls, description and reviews remain intact.
- Added `gtm-snippets/product-featured-videos.html`, three optimized 14-second H.264/AAC clips, three posters, provenance and `scripts/check-product-featured-videos.cjs`. Excerpts at 00:00, 00:18 and 00:48 come from the owner's finished subtitled Drive reel. MP4 payload totals about 3.3 MiB; the 103 MB original is not tracked.
- Reused Sunday's existing `/api/storefront-assets/` route, so the only backend source change is one snippet registration. API_BASE is the local origin plus `/api` for previews, otherwise `https://apisub.amolbooks.com/api`. One visible clip autoplays muted; pause/sound controls, offscreen/background pause, manual-pause persistence, error retry and SPA cleanup are included. Reduced-motion/data-saver preferences require manual playback. No order/payment/analytics logic changes.
- Verification on Sunday: API build and the featured-video regression pass using Node 20; lint retains the existing ignored-source-glob failure. Regression checks preserve native nodes, scope to the exact product URL, prevent duplicate tags, verify autoplay/pause/sound/error/SPA behavior and preference handling, and exercise real HTTP 206 streaming from the existing asset route. Previously verified browser playback advances and 320/390px layouts do not overflow. Pre-existing generated API bytes were restored after validation.
- Existing unrelated uncommitted work and generated API/storefront output are preserved and excluded from this release. Deploy with `AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh`, build the API and restart `amolbooks-api`. Static/nginx storefronts receive the snippet through the existing injected document route or GTM All Pages + History Change tag. No production deployment was performed.

## Customer review submission fix on Sunday release (2026-12-11)

- Owner corrected the release destination to the authoritative Sunday worktree and `codex/rollback-sunday-20260927`. Applied only the customer review creation changes from the separate `45ff485a` commit; preserved this branch's optional WhatsApp service, approval notifications, verified-order review schema, admin protections and existing review pagination/converted-photo recovery. No branch merge or deployment-helper replacement is needed.
- Customer creation explicitly saves pending status, authenticated identity, server date and an empty photo array when photos are absent. Validates product/text/rating and returns 400/401/404 for bad input, expired/deleted customers or missing products. The exact screenshot failure remains unconfirmed; omitted status was independently reproduced as an HTTP 500 before the fix. Public rating totals remain unchanged until approval.
- The existing GTM snippet now locks Submit during an in-flight review with a 30-second bound, unlocks on failure, clears stale errors on retry and displays Bengali messages for login/validation/product/rate-limit/network/server failures. Cached-photo preservation is claimed only when photos exist. Existing production upload/API hosts remain `https://apisub.amolbooks.com/api`; preview routing is unchanged. No compiled UI/admin files were edited.
- Verification uses the Sunday branch's existing review/photo/show-more/star checks and the disposable MongoDB + actual guarded HTTP/Chrome submission checks in `scripts/check-review-submission.cjs` (Node 18+; Playwright on NODE_PATH). Covers exact compiled payload, absent status, null/no/five photos, six-photo rejection, client approval/identity/reply rejection, approved totals, input/auth/product errors, busy/retry state and photo-cache recovery/clearing. API build, review submission/photo/pagination checks and the existing WhatsApp review-request regression pass. Lint remains blocked by the existing all-source-files-ignored configuration. Existing unrelated work and generated output are preserved. Production activation remains the normal Sunday safe pull, API build and restart.

## Companion sample button styling (2026-12-11)

- Styled both companion PDF actions with a forest-green surface, ivory text, an outlined book icon, rounded corners, subtle shadow and visible focus/hover states. The responsive button has a 48px minimum height and keeps the existing sample popup behavior. Specific foreground/background rules prevent the shared preview styles from creating green-on-green text.
- API build, focused landing/companion checks and whitespace checks pass. Browser verified the icon, 48px height, contrasting computed colors and PDF popup opening/closing. API_BASE is unchanged. Existing lint configuration still ignores its source glob; production deployment remains pending.

## Companion section placement and PDF popup (2026-12-11)

- Moved the reciprocal book section below the complete inline checkout on both landings. Companion cover and title links open the corresponding landing page. Renamed the sample action to “কিছু পৃষ্ঠা পড়ে দেখুন” and reused the existing delegated PDF dialog with the companion book's own PDF/title.
- API build, focused companion/Amol checks and whitespace checks pass. Browser verified checkout-before-companion ordering, both cover/title navigation, popup opening/closing and rendered PDF canvases. API_BASE remains current-origin `/api` locally and `https://apisub.amolbooks.com/api` in production. Lint retains its existing all-files-ignored failure; no production deployment performed.

## Reciprocal বিশ্বকোষ purchase sections (2026-12-11)

- Added matching sections to Amol and Dua landings with the other book's live cover/price, short benefit, sample/detail links and an explicit optional checkbox. Selection persists in the draft and updates the same inline checkout, sticky subtotal, tracked quote items and Amol incomplete-order items. A missing/out-of-stock selected companion blocks checkout until removed or available.
- Collection validation allows exactly the counterpart alongside the required main book. The copy count applies only to the primary title; the optional book has one copy. Existing same-book Priyojon delivery rules stay intact. Persisted collection identity ensures EPS success/failure/retry returns to the originating landing even when both books are present; legacy orders retain the existing fallback.
- API build, both-offer VM checks, real Mongo mixed-order/quantity/free-delivery/EPS/incomplete checks, delivery/cart regressions and Dua server assertions pass. Browser confirms real covers/prices, opt-in totals, reload recovery, removal and mobile fit. Lint remains blocked by the existing ignored-source configuration. Only focused landing work is committed/pushed on the Sunday branch; unrelated working changes and generated artifacts are preserved. Production awaits the safe pull/build/restart command.

## Amol checkout, incomplete orders and প্রিয়জন অফার (2026-12-11)

- Worked on `codex/rollback-sunday-20260927`. Made the embedded order form distinct with a blue-green surface, dark header, gold divider and ivory inputs. Moved FAQs below the entire checkout. Added the same প্রিয়জন offer as the Dua landing with the actual Amol cover, editable stock-limited copy count and free delivery for two or more copies.
- Extended Amol collection quantities and the shared server/native cart shipping rule; quote, persisted order, sticky totals and saved drafts agree. Existing gift, COD/EPS, stock validation and request-id retry rules remain in use.
- Added debounced incomplete-order saves with normalized valid phone, name/address/note/payment/book quantity and available quote totals. Existing phone merge updates one row, global attribution enrichment stays active, and pending/saved orders block further capture. Checkout waits for in-flight saves before normal successful-order cleanup. A priced zero delivery charge can update an abandoned record without letting empty cart snapshots erase stored totals. Added field-completion dataLayer events containing field names only, with no customer values.
- API build and focused landing, real Mongo checkout/incomplete-order, shared delivery and existing cart checks pass; Dua server regression passes. Browser confirms edits/reload preserve quantity, two copies cost ৳১,২৬০ with free delivery, one copy restores normal charges, one incomplete row updates, and a successful two-copy COD order deletes it. Actual 320/532/1440px layouts fit; the preview remains blank for review at http://127.0.0.1:3012/product-list?collection=amol-bissokosh. All browser orders used a disposable database with sends/gateway disabled. Lint remains blocked by the existing all-source-files-ignored configuration. No deployment performed.

## Amol landing browser-comment refinements (2026-12-11)

- Applied the four requested changes on `codex/rollback-sunday-20260927`: exact hero line “৩৬৫ দিনের আমল একসাথে”; eight illustrated syllabus cards with consistent line icons and readable summaries; visible-only silent looping autoplay with explicit play/pause; and a distinct embedded checkout in the former final order card. Reused the Dua reel and direct-checkout behavior with separate Amol selectors/session keys. Motion/Save-Data preferences, manual pauses, offscreen/hidden pause, deferred loading, errors and SPA cleanup are preserved.
- Hero/sticky actions scroll to the local form; the sticky bar shows delivery-inclusive totals and submits the form when in view. Added name/phone/address/instructions, delivery selection, COD/available online payment, authoritative quote, retry/error states, saved unpaid-payment recovery and native receipt. One Amol copy is quoted/ordered directly, preserving existing cart contents and ordinary gift/shipping rules. Added only the exact `amolbissokosh` collection allowlist to the existing DTO/order service and Amol EPS return routing; no new order/payment engine or gateway credentials. Existing stable request/Purchase IDs and unpaid-online tracking gating are reused from Dua. API_BASE remains local-origin `/api` and `/storefront-catalog`, otherwise `https://apisub.amolbooks.com/api`.
- API build, expanded `scripts/check-amol-bissokosh-landing.cjs`, new real-service `scripts/check-amol-bissokosh-checkout.cjs`, existing product-cart-state checks and existing Dua server assertions pass. The disposable service checks validate collection/slug restrictions, totals, stock/current-price rejection, persisted costs, concurrent/reloaded retry deduplication and COD/online return routes. Existing lint still stops because all source files match the ignored glob; no lint repair was added.
- Browser verification used only disposable fixture orders: exact headline, all eight SVG icons, automatic muted looping video and manual pause, valid/invalid phone handling, inside/outside-Dhaka quote changes, native COD confirmation, injected lost-response recovery without an extra order, and online gateway failure with a retained payment retry after reload. Final fixture count is three orders (two independent COD attempts and one online attempt), despite lost-response/repeated-payment checks. No real order, payment, message or analytics was sent. Form fields/page fit 320/375/414/532/768/1440px, with no document overflow. The receipt shows the actual book and server totals.
- Safe review URL: `http://127.0.0.1:3012/product-list?collection=amol-bissokosh`; run with `node scripts/check-amol-bissokosh-checkout.cjs --preview`. It proxies the real Sunday storefront from port 3000 and uses an isolated database for all order/payment test activity. The existing local catalogue has older prices than the published product, so this fixture keeps preview catalogue/quote values aligned without editing that database. Fixture log: `/tmp/amol-bissokosh-checkout-preview.log`. Main local API still uses tracking-disabled/local-database preloads and the in-memory storefront overlay. Production activation requires the focused snippet plus DTO/order/payment/helper changes and API build/restart. Restored and byte-verified the 1,423 pre-existing generated API files; startup-generated storefront files remain in memory and their original saved bytes are unchanged. Not committed, pushed or deployed; unrelated work is preserved.

## Amol Bissokosh landing page (2026-12-11)

- Added `/product-list?collection=amol-bissokosh` through `gtm-snippets/amol-bissokosh-landing.html`, registered in the existing storefront injector. Matches the owner's Dua landing reference: forest-green/ivory hero, actual cover and live price, inside-look videos, eight weekly subject areas, readable sample gallery, weekly tracker, book details, FAQs and sticky order action. Existing header/footer and Bengali font are retained. Product content comes from the published `amolbissokosh` record and its sample; no unsupported free-delivery/notebook promotion is added.
- Downloaded the owner-provided Drive footage for authoring and derived three silent 4-second 540×960 H.264 clips with posters. Combined tracked assets are about 1.8 MB, including complete WebP pages 3/28/31 from the book's published 31-page PDF sample. Videos are manual-play with native controls and no preload; images below the fold are lazy. Asset origins/cuts are recorded in `gtm-snippets/AMOL_BISSOKOSH_LANDING.md`. Assets use the branch's existing `/api/storefront-assets/amol-bissokosh/` serving route; runtime uploads are untouched.
- Order clicks re-fetch the published product, check stock, then reuse the existing Sunday `__abCommerceBridge.buyProduct` cart/checkout flow. Adds one copy, preserves other cart items, and leaves copy changes, delivery, COD/online payment and confirmation to normal checkout. No new cart/backend order/payment logic or Purchase events were introduced. PDF actions reuse the existing reader with direct-link fallback, and scoped preview colors remain readable after the shared reader styles load. API_BASE is current-origin `/api` locally (catalogue via `/storefront-catalog`), otherwise `https://apisub.amolbooks.com/api`.
- Corrected the working location to `/Users/sifatulalamshohan/.codex/worktrees/rollback-sunday/Amolbooks-local` on `codex/rollback-sunday-20260927` as requested. Moved only this task's new page/assets/tests/tokens and reverted only this task's temporary source additions in the original checkout. On the authoritative branch the only backend source diff is one snippet registration; existing commerce and PDF code is reused without changes. All unrelated local edits are retained.
- Verification: API build, `scripts/check-amol-bissokosh-landing.cjs`, existing product-cart-state check and focused whitespace checks pass. Checks cover live-price math, unsafe URLs/escaping, unavailable/invalid products, failed purchase propagation, failed-fetch retry, stale responses/SPA cleanup, scoped token equality and required assets. Actual browser verified 320/375/414/768/1440px without document overflow, samples rendering in the PDF overlay, maintained preview contrast, silent video playback, correct-book native checkout with the original cart preserved, and navigation away/back without duplicate roots. No orders or payments were submitted. Video byte ranges return HTTP 206; all three files are 4 seconds, 540×960 H.264 with no audio.
- Existing checks outside this change remain limited: API lint stops on the already-ignored source glob; the unchanged special-package-redesign script fails its pre-existing toast-selector assertion, and the separate package-actions script requires Playwright module resolution. These unrelated checks were not repaired. Restored/byte-verified all 1,423 pre-existing generated API files and 168 storefront root files after verification.
- Local preview stays at `http://localhost:3000/product-list?collection=amol-bissokosh`, running the Sunday API against existing local MongoDB with tracking disabled. Process-only `/tmp/amol-bissokosh-preview-overlay.cjs` holds startup-generated storefront files in memory so the saved compiled UI bytes remain intact; existing local database preload is reused. Log: `/tmp/amol-bissokosh-sunday-preview.log`. Not committed, pushed or deployed. Production needs the focused snippet/assets, token/log/note/check files and main.ts registration via `scripts/vps-safe-pull.sh`, then API build/restart (and a GTM All Pages publication if nginx serves an independent storefront document).

## Remove Poro review footer link (2026-12-10)

- Removed the publisher source-link footer beneath the review strip at the owner's request. Kept the existing review source description, screenshots and all media/checkout behavior. Refreshed the localhost:3009 preview and verified its installed snippet contains no publisher footer link. API_BASE is unchanged.
- Snippet syntax, focused whitespace check and API build pass. Lint retains the existing ignored-source-glob failure. Restored/hash-verified all pre-existing generated API/UI-root files; preserved unrelated local work. Publishing the focused change on the existing Sunday branch.

## Poro book photos, external reader reviews and compressed clips (2026-12-10)

- Added all six real book-page photos and all six published review screenshots from https://somokalin.com/step/poro-series/. Optimized WebP assets total 577,234 bytes, with original wording/marks preserved, explicit publisher attribution and no claim that these are verified Amolbooks purchases. Photos open at full size; reviews use a keyboard-focusable swipe strip with full-size links. Dimensions and lazy loading prevent unnecessary initial image traffic. Recorded source URLs, image dimensions/checksums and video cut provenance in poro-media.v1.json.
- Extracted three 5-second, 360×640/24fps H.264 clips from the owner's 20261210_142354.mp4 at 12s, 46s and 65s. They show covers/interior pages, the five-book set in hand and close-up paper/print; total 832,716 bytes, no audio, fast-start MP4, with still posters. Reused the existing Dua reel controls: visible-only muted playback, explicit play/pause, manual-pause persistence, reduced-motion/Save-Data opt-in, hidden/offscreen pause, loading/error fallback and SPA cleanup. Mobile has a swipe strip; desktop shows three clips. Original video remains untracked.
- Added only Poro content/media; price, stock, COD/EPS, no-notebook rule, checkout, tracking and thank-you behavior are preserved. API_BASE remains current-origin /storefront-catalog and /api locally, and https://apisub.amolbooks.com/api in production. Refreshed the isolated localhost:3009 preview; actual browser confirms clips, photos and readable reviews.
- API build, full disposable real-service/Angular Poro checkout/tracking regression, media playback/pause, reduced-motion/Save-Data, full-size image navigation, lazy images and 320–1920px fit pass. All three videos verified at five seconds, 360×640, under 350KB each, with no audio. Syntax and focused whitespace checks pass; lint retains the pre-existing ignored-source-glob failure. Restored/hash-verified all 1,591 pre-existing generated API/UI-root files. No live orders, payments or analytics sent. Publishing on the existing Sunday branch; production activation remains pending safe pull/build/restart.

## Dua Priyojon copy offer and three-color reading samples (2026-12-10)

- Replaced the two optional-book cards with the owner's exact “প্রিয়জন অফার” copy, emphasizing “একের অধিক”, “ডেলিভারি চার্জ একদম ফ্রি” and “প্রিয়জনকে উপহার দিন”. Added the requested smaller sadaqah-jariyah sentence. Warm gold/ivory offer surface, the actual main-book cover/sample, current unit price, labeled plus/minus/numeric quantity controls, live copy total and eligibility status replace the old three-title promotion. Arabic is burgundy, Bangla pronunciation blue and Bangla meaning green, including corresponding labels, across all four written duas. Existing Bengali/Arabic text and reading layout are preserved; colors meet text contrast checks.
- Quantity defaults to one and is restricted to whole copies within tracked stock (up to 100 per request). The existing collection quote/checkout DTO and service accept main Dua quantity, multiply real prices and persisted order-line quantities, reject invalid/over-stock counts and enforce the current total. Other collection routes retain their existing one-per-title behavior. Quantity is part of retry fingerprints for multiple copies while legacy one-copy fingerprints stay unchanged. Existing legacy add-on request bodies remain accepted for pending-order compatibility, but the removed three-title free-delivery condition no longer applies to new orders.
- Shared server and native-cart delivery rules now grant free delivery for two or more whole ordinary-book copies of the same Dua edition, including split lines. One copy restores the normal delivery quote; zero/fractional/package quantities and the former three distinct titles do not qualify. Updated native offer text, hero reassurance and server-rendered SEO fallback to the new condition. Existing notebook exclusions are retained.
- Copy quantity is retained in the draft, frozen pending request, restored retry, backend order, receipt and quote-derived funnel/Purchase items. Existing COD/EPS handling, verified-payment thank-you, attribution, customer hashes, stable browser/server Purchase IDs, cart preservation and lost-response recovery are preserved. No artificial add-to-cart tracking or gift was added. The two optional product records/assets remain intact; their selection controls and product fetches are removed from this landing.
- API build, full real-service/Angular Dua regression, server SEO HTTP/DOM checks, shared free-delivery parity, collection checkout, full Poro regression, book-gift checks, snippet/script syntax and focused whitespace checks pass. Verified one/two/three-copy inside/outside-Dhaka totals, stock limits, invalid counts, reducing back to one, quantity-tampered retry rejection, concurrent/reloaded retry idempotency, saved unit cost snapshots, no notebook, COD/online results, matching quantities/values in server/browser tracking, all four distinct reading-color groups and 320–1920px fit. Actual browser confirms the offer, two-copy status and colored text; review default restored to one copy. Lint retains the existing all-source-files-ignored failure. Restored/hash-verified all 1,591 pre-existing generated API/UI-root files.
- Refreshed the disposable preview at http://localhost:3010/product-list?collection=dua-bishwokosh#du-addons. API_BASE remains current-origin `/storefront-catalog` reads and `/api` orders/assets locally, and `https://apisub.amolbooks.com/api` in production. No real order, charge, message or production write. Publishing only the focused Dua source/snippet/token/check/note changes on the existing Sunday branch; production needs safe pull, API build and restart.

## Poro product sample installer and distinctive checkout (2026-12-10)

- Prepared the exact Poro 2 and Poro 4 publisher previews as PDFs: 13 and 16 pages, respectively, from https://somokalin.com/book/poro-2/ and https://somokalin.com/book/poro-4/. All 29 embedded JPEG streams match the publisher originals byte-for-byte; rendered pages were visually inspected. Tracked assets and page/file checksums are under `gtm-snippets/assets/poro-*-sample.v1.pdf` and `poro-sample-provenance.v1.json`. Original marks/credits are preserved.
- Added `scripts/install-poro-samples.cjs`, dry run by default, with `--apply` to write content-addressed files under runtime `api/upload/files` and update only pdfFile for products `69d4d8d9f87b62b239b68dc2` / `poro-2-89` and `69d4d9ecf87b62b239b68e20` / `poro-4-56`. Reads the VPS api/.env and existing Mongoose dependency; refuses an unexpected product, differently assigned sample or mismatched existing upload. Saves the exact previous link/field presence in `api/backup/db/poro-samples-*.json`, uses compare-and-set updates and verifies saved links/files. Reruns are idempotent. Runtime uploads/backups remain untracked.
- Also packaged `output/pdf/install-poro-samples.cjs` as a single downloadable Node.js file with both PDFs embedded; it can run from `/home/amolbooks` without admin login, separate assets or new dependencies. Source installer works after safe pull because the two assets are included in this focused commit. Production installation remains pending: run `node scripts/install-poro-samples.cjs` to preview, then `--apply`, and restart `amolbooks-api` to clear catalogue caches.
- Gave only the Poro inline checkout a dark forest header, pale green body, cream fields, clearer selected delivery/payment options and a bounded total summary. Preserved Bengali type, labels, field names, layout, validation, quotes, payment handling, tracking and thank-you behavior. Mirrored scoped tokens in tokens.css; no compiled UI/admin or uploaded HTML edits. API_BASE remains current-origin `/storefront-catalog` reads and `/api` orders/assets locally, and `https://apisub.amolbooks.com/api` in production.
- API build, installer checks in disposable MongoDB, full real-service/Angular Poro regression, snippet/script syntax and focused whitespace checks pass. Verified preview makes no writes, exact product-only edits, unrelated upload/product preservation, backup values, checksums, idempotent reruns, conflict refusal and the standalone embedded package. Browser checks retain the unavailable/incorrect legacy-sample case, then install both correct samples and verify all five reading actions, exact Poro 2/4 dialog titles, real canvas rendering and 13/16 page counts. Also verified contrast, 320–1920px fit, optional-book selections, COD/EPS, retries, native thank-you and matching/deduplicated Purchase events. Lint retains the pre-existing ignored-source-glob failure. Restored/hash-verified all 1,591 pre-existing generated API/UI-root files.
- Refreshed the local preview at http://localhost:3009/product-list?collection=poro-series with the new checkout and preview-only PDF pointers to the two prepared local assets. The actual browser confirms the forest/cream form. No live product, upload, order, payment or analytics write was made. Publishing the focused change on the existing Sunday branch; safe pull/build/restart and the sample installer are required for production activation.

## Dua visible free-delivery offer, teal checkout and SEO (2026-12-10)

- Removed the optional-book disclosure and now show both book cards directly under the exact owner heading “ফ্রি ডেলিভারি পেতে এই দুটি বই যোগ করুন”. Both remain optional/unchecked, with the existing book-specific sample buttons and independent selection controls. Added the matching three-book free-delivery condition to the authoritative order/quote utility and native checkout patch: one or more whole copies of the main Dua book, Rukaiyah and Hisnul Muslim waive delivery; partial/zero/fractional/package selections do not. Selecting both shows free delivery in the receipt/sticky caption; removing either restores the actual charge. Existing notebook exclusions remain unchanged, so this promotion does not add a notebook.
- Gave only the inline checkout a distinct teal-and-cream token palette, dark teal border/actions, cream input surfaces and an amber focus ring. Mirrored its scoped tokens in tokens.css; surrounding book/hero/clip styling remains intact. Hero reassurance now describes the conditional three-book free delivery rather than suggesting a charge on the full offer.
- Read the public page before changes: it returned a generic book-list title/description and canonical `/product-list`. Added a dedicated server-rendered landing document using the existing product renderer's current price, availability, real publisher/book facts and approved rating logic. Added descriptive Bangla title/description, clean query-preserving canonical, social tags, Product/Book and Breadcrumb structured data, readable no-JS fallback/offer product links and a published-book sitemap entry. The same document is served through the SEO endpoint and direct storefront route for all visitors. Changed the visible H1 to name the book. No fabricated ratings or blanket free-shipping schema.
- The actual Angular runtime overwrote the initial description with “undefined”; scoped the existing metadata-navigation guard to retain this landing's server tags, clear that guard when leaving, and refresh it after SPA navigation. Updated SEO and browser checks verify that behavior, clean UTM-independent canonical, real price/stock updates, missing-book 404/noindex and sitemap omission, normal/Googlebot/social HTML parity, and rendered metadata. Guidance checked against Google's Product markup documentation (https://developers.google.com/search/docs/appearance/structured-data/product-snippet). No Search Console submission or ranking promise; production deployment/crawling remain pending.
- API build, full real-service/Angular Dua regression, new isolated Nest SEO HTTP/DOM regression, shared collection checkout, native package/free-delivery parity and existing storefront SEO/HTTP navigation regressions pass. Verified both delivery zones, full-offer saved shipping zero/total ৳1140 in fixture, partial/removal behavior, unchanged gift exclusions, COD/EPS/thank-you/Purchase deduplication, current metadata after Angular bootstrap, contrast and 320–1920px layouts. Actual browser confirms two visible cards, teal form and free delivery when all three are selected; restored the unchecked review defaults afterward. Lint retains its existing ignored-source-glob failure. Restored/hash-verified 1,588 pre-existing generated API/UI-root files; no live orders or payments.
- Refreshed the disposable preview at http://localhost:3010/product-list?collection=dua-bishwokosh#du-addons with the current order rule and server SEO document. API_BASE remains current-origin `/storefront-catalog` reads and `/api` checkout/assets locally, and `https://apisub.amolbooks.com/api` in production. Publishing only these focused source/snippet/check/token/note changes on the existing Sunday branch; production remains unchanged until safe pull/build/restart.

## Restore Dua hero cover and move three clips below it (2026-12-09)

- Restored the original high-priority `dua-cover.v1.webp` image and existing cover/metadata layout in the hero. Added a separate “বইয়ের ভেতরে এক ঝলক” section immediately after the entire hero and before the written Dua examples. It shows three portrait clips across on desktop and a native horizontally swipeable, keyboard-focusable strip on phones, with a peek of the next clip and independent visible play/pause buttons/titles.
- Reused the previous 4s cover/pages preview and derived two additional 4s clips from the owner's same source: approximately 45–49s for the contents and 125–129s for Arabic/Bengali page details. All are 360×640/24fps H.264, muted/no audio, fast-start MP4s: 301,396 + 254,787 + 274,674 bytes (830,857 bytes total), each under 350KB, with selected still posters. Original video remains untouched/untracked. Adapted the existing viewport/motion/data guards per video so controls, pause preferences, loading/error messages and offscreen/hidden cleanup operate independently.
- API build and expanded real-service/Angular Dua regression pass, including restored cover/no hero video, exact section order, three real 4s media play/pause controls, opt-in under reduced-motion/Save-Data, failed-media fallback, phone strip/desktop layout at 320–1920px, optional-book totals, COD/EPS/native thank-you and Purchase deduplication. Snippet/script syntax, whitespace, each clip's duration/no-audio/fast-start/size budget pass. Actual in-app browser and rendered hero capture confirm the cover and video strip. Lint retains its existing ignored-source-glob failure. Restored/hash-verified 1,588 pre-existing generated API/UI-root files; no live orders or charges.
- Refreshed the existing isolated preview at http://localhost:3010/product-list?collection=dua-bishwokosh#ab-dua-landing. API_BASE remains current-origin `/storefront-catalog` reads and `/api` checkout/assets locally, and `https://apisub.amolbooks.com/api` in production. Publishing only the focused snippet, four additional media assets, browser check and this note on the existing Sunday branch. Production deployment remains pending.

## Dua sample highlight, compact add-ons and short book preview (2026-12-09)

- Highlighted the hero's “একটু পড়ে দেখুন” sample action with the existing gold/forest tokens, a book icon, full-size touch target and a short reading hint. It continues to open the same product-specific native PDF reader. Kept the established landing layout/type/colors and the existing click-to-play publisher discussion.
- Turned the oversized optional-book section into a collapsed card with the two actual cover thumbnails. It expands to show both book descriptions, current prices, sample actions and independent choices. The header reports selected-book count; closing it preserves selections, quotes and the inline checkout. Verified click and native Space-key activation (Chrome on this Mac does not activate a plain summary with Enter either), compact closed height under 145px at phone widths, focus and 320–1920px fit.
- Created `dua-book-preview.v1.mp4` from the owner's `20261207_162150.mp4`: approximately 0.5–1.7s for the cover and 106–108.8s for the inside pages. The result is exactly 4 seconds, 360×640, 24fps H.264 with no audio, fast-start metadata and 301,396 bytes, plus a 35KB poster. Original 472MB/221s video is untouched and is not tracked/uploaded. The short preview replaces the static hero cover, plays muted only in view, has an explicit play/pause control, pauses offscreen/when hidden, and waits for a click under reduced-motion or Save-Data. Failed playback leaves the poster and PDF reading action usable.
- API build, full real-service/Angular Dua checkout/tracking regression, snippet/script syntax, fast-start/size checks and focused whitespace checks pass. Expanded browser coverage proves real 4s playback/pause, no initial video fetch with motion/data preferences, manual opt-in, failed-media fallback, native sample reader, compact card/selection preservation, current totals and unchanged COD/EPS/Purchase deduplication. Actual browser confirms the moving hero, highlighted sample and collapsed/expanded card. Lint retains its existing ignored-source-glob failure. Restored/hash-verified 1,588 pre-existing generated API/UI-root files; no live orders/payments or external tracking sent by the fixture.
- Refreshed the isolated preview at http://localhost:3010/product-list?collection=dua-bishwokosh#ab-dua-landing. Current-origin `/storefront-catalog` reads and `/api` checkout/assets locally, and `https://apisub.amolbooks.com/api` in production remain correct. Publishing only the snippet, two derived assets, focused browser checks and this note on the standing Sunday branch; production deployment remains pending.

## Dua landing inline checkout (2026-12-09)

- Replaced the Dua landing's cart redirect with an embedded checkout in its existing final order section, immediately after the two optional books. Hero/mobile order buttons lead into the form; the phone bar confirms the form with delivery-inclusive totals when it is in view. Name, mobile, full address, optional instructions, delivery area and COD/online payment reuse the proven Poro collection flow, including draft retention, authoritative quotes, phone validation, stock/price checks, retry tokens, saved-order payment recovery and native thank-you. Existing Arabic examples, real samples, video, optional unchecked books and native product link remain. No notebook is added.
- Added the exact three-book Dua allowlist to the existing DTO/order service, requiring the main book. EPS paid/failure/pending returns identify this collection, and paid direct orders preserve an unrelated cart. Existing notebook exclusions by the three product IDs already cover this selection; gift rules did not need changing. Funnel dataLayer events, customer hashing, attribution and stable browser/server Purchase event IDs reuse the established tracking path; unpaid online orders do not emit Purchase.
- API build, updated real-service/Angular Dua checkout tests, full Poro regression, shared collection checkout regression, book-gift regression, syntax and focused whitespace checks pass. Checks cover all four selections, actual delivery totals, gift exclusion, persisted cost snapshots, stock/price rejection, lost-response/reload retries, COD and verified online thank-you, failed gateway retry, disabled-online COD fallback, cart preservation, tracking deduplication and 320–1920px fit/contrast. Actual in-app browser confirms the phone form and payment/totals section. Lint retains the existing all-source-files-ignored failure. Restored and hash-verified 1,585 pre-existing generated API/UI-root files; no live orders or charges were made.
- Isolated review preview runs at http://localhost:3010/product-list?collection=dua-bishwokosh#du-checkout, with disposable fixture catalogue/orders; its online payment transport deliberately cannot charge. Source API_BASE is current-origin `/storefront-catalog` for local reads, `/api` for local checkout and `https://apisub.amolbooks.com/api` in production. Publishing only this focused change on the existing Sunday branch under the standing push instruction. Production deployment remains pending.

## Poro companion cards and missing-sample source review (2026-12-09)

- Changed the companion heading to the owner's exact “পাঠকেরা একসাথে নিয়ে থাকেন”. Rebuilt both optional books as separate readable cards with larger clickable covers/PDF badges, live author/title/price, a distinct full-width “একটু পড়ে দেখুন” action and a separate selection row. Selected/disabled states remain clear; viewing samples never selects or adds a book. Existing unchecked defaults, selection totals, server quotes, COD/EPS, tracking, thank-you and notebook exclusion are unchanged.
- Located the requested missing-volume retail pages at https://www.rokomari.com/book/204762 and https://www.wafilife.com/poro-4/pd/25663, then found official publisher previews at https://somokalin.com/book/poro-2/ and https://somokalin.com/book/poro-4/. The publisher HTML exposes 13 and 16 preview images respectively, with no downloadable PDF link observed. No retailer watermark was removed, no Amol logo was substituted into third-party pages, and no replacement PDF or product record was uploaded/edited. Publisher-approved sample PDF files are still required for the requested product attachments; the known incorrect volume-2 sample and missing volume-4 sample remain unadvertised on the landing.
- API build, full real-service/Angular Poro order/tracking regression, syntax and whitespace checks pass. Expanded assertions cover the exact heading, two companion PDF badges/buttons, clickable cover and both companion reader actions, unchanged unchecked selection after reading, and 320–1920px card/control fit. Actual browser confirms the companion reader and both complete cards. Lint retains its existing ignored-source-glob failure. Restored/hash-verified pre-existing generated API/UI-root files; no live orders/payments or external analytics sent.
- Refreshed the isolated preview at http://localhost:3009/product-list?collection=poro-series#pr-order. API_BASE remains current-origin `/storefront-catalog` for local catalogue reads, `/api` for local order/payment calls and `https://apisub.amolbooks.com/api` in production. Publishing only the snippet, focused browser assertions and this note on the standing Sunday branch; production deployment and missing-file attachment remain pending.

## Clear Poro PDF sample cards (2026-12-09)

- Restyled the five-volume shelf into bounded, equal-height book cards with consistent cover space, compact metadata and a distinct reading action. Valid samples have a PDF badge, clickable cover, a full-width “একটু পড়ে দেখুন” button (owner-selected label) and a short invitation to read before buying. Both targets reuse the existing native PDF reader and carry book-specific accessible names. Unavailable samples retain an explicit neutral note and a separate details link; volume 2's known incorrect PDF and volume 4's missing PDF stay unadvertised. No new images, libraries, product edits or checkout/payment/tracking changes.
- Kept two cards on phones, three on tablets and five on desktop; controls remain readable at 320–1920px. Updated same-page shelf links to preserve the current query/advertising parameters, avoiding a reload and missed anchor when arriving from an ad. The existing browser fixture now loads the native reader helper, checks all three available sample covers/buttons/badges and two unavailable notes, opens/closes the reader through both targets, and checks card/control fit. Full real-service/Angular COD/online/thank-you/tracking regression, API build, syntax and whitespace checks pass. Actual 532px browser confirms the new cards and renders the real sample PDF. Lint retains the existing ignored-source-glob failure; pre-existing generated API/UI-root bytes restored and hash-verified.
- API_BASE remains local-origin `/storefront-catalog` for reads and `/api` for checkout, or `https://apisub.amolbooks.com/api` in production. Refreshed the isolated local preview at `http://localhost:3009/product-list?collection=poro-series#pr-books`. No live orders/payments/analytics sent. Publishing only the card snippet, focused browser assertions and this note under the standing Sunday-branch instruction; production deployment remains pending.

## Poro author redesign and inline COD/EPS checkout (2026-12-09)

- Refined the existing Poro campaign in place: five real covers form the hero showcase; added Omar Al Jabir's verified catalogue portrait and a short sourced biography, warmer section rhythm, selected-option states and restrained one-shot reveals with reduced-motion support. Author artwork adds only 2,516 bytes (nine cover/portrait assets total 106,916 bytes). Kept existing fonts, native product pages and verified samples. The campaign hides the general notebook promotion banner to avoid contradicting its offer.
- Hero/mobile actions now open the landing's own accessible order form. Supports name, Bangladeshi mobile normalization, full address, optional note, inside/outside-Dhaka delivery and COD or enabled EPS online payment. The existing collection quote/checkout API calculates current product and delivery totals, locks in-flight requests and rejects changed prices. Preserves form drafts and one request token across failures/reloads; failed or uncertain payments retain the saved order and offer payment/status retry. Direct collection orders preserve unrelated guest/authenticated cart data. The mobile bar submits the visible form and can retry a pending request; phone errors receive focus and accessible feedback.
- Added the Poro bundle and two companion slugs to shared collection validation. Requires the main five-book set, rejects outside/mixed/duplicate selections, and reuses existing order persistence, cost snapshots, idempotency and EPS initiation/verification. Successful COD and verified online payments reach native thank-you; failed/pending EPS returns point to the Poro campaign. Notebook eligibility excludes Poro campaign lines on server and shared storefront, including threshold, legacy buy-X and book-trigger offers. No free-delivery offer or database migration introduced.
- Reuses existing dataLayer contracts: view_item, begin_checkout_stape, add_shipping_info_stape, add_payment_info_stape and purchase_stape, with quoted selected IDs/prices, delivery and payment type, existing attribution/customer hashing, and stable order-based browser/server Purchase deduplication. Unpaid online orders do not convert. Customer phone/name remain out of plain-text dataLayer fields; pending Purchase uses the established handoff to thank-you. No artificial add_to_cart event for an order that bypasses the cart.
- API build, real-service/disposable-MongoDB Poro checks and actual-Angular browser tests pass. Covered all four selections, current delivery totals, all notebook triggers enabled with no gift line, allowlists/main-set/stock validation, persisted order snapshots, concurrent/lost/reloaded retries, mobile retry, field and quote errors, EPS failure recovery, verified paid return, unchanged unrelated cart, native COD/paid thank-you, matching hashed browser/server payloads and refresh deduplication. UI checks cover 320/375/414/768/1440/1920px, readable controls, contrast and reduced motion; actual browser inspected desktop/mobile, author and form. Existing collection checkout, book-gift, product-cart and commerce-event regressions pass. Lint retains the existing ignored-source-glob failure.
- Catalogue reads remain current-origin `/storefront-catalog` locally and the production API host otherwise; quotes/orders/payments use local-origin `/api` or `https://apisub.amolbooks.com/api`. Restored and hash-verified 1,582 pre-existing generated API/UI-root files. Local preview at `http://localhost:3009/product-list?collection=poro-series` routes collection order/payment requests exclusively to a disposable local fixture API; online gateway transport is mocked in tests and cannot charge from this preview. No live orders, payments, messages or external analytics sent. Publishing to the standing Sunday branch; production activation and live gateway/analytics receipt remain unverified until safe pull, build and restart.

## Poro series storefront landing page (2026-12-09)

- Added the separate `/product-list?collection=poro-series` campaign through `gtm-snippets/poro-series.html` and the existing NestJS snippet installer. Warm ivory/umber Bengali editorial layout retains the storefront header/footer, presents the existing five-book set, a five-volume shelf, factual reading context, published PDF samples, FAQs and a compact mobile order bar. Matched the owner's Somokalin reference to eight actual Amol catalogue records; no product records, uploaded HTML or compiled UI are edited.
- Main set is existing product `6a200fbcf058f729024a239f` (Poro Collection), currently ৳1,280. কুরআন সংকলনের ইতিহাস (৳495) and শিকড়ের সন্ধানে (৳337) are optional, initially unchecked, for a current all-seven total of ৳2,112 before ordinary delivery. Prices/availability are fetched live; the five volumes and companion metadata load only near the shelf. Reuses `__abCommerceBridge.buyProducts` for the bundle plus up to two companions, preserving existing quantities, retry handling, native checkout and tracking. No cart mutation when choosing extras. No fabricated reviews, urgency, publisher discounts or free-delivery promise.
- Eight optimized real cover assets total 104,400 bytes, with provenance and catalogue snapshots in `poro-series.v1.json`. Kept existing fonts, reserved image sizes, high-priority bundle cover and lazy lower covers; no dependencies. Rendered the five distinct sample PDFs. Volume 2 incorrectly shares volume 1's catalogue PDF, so its sample button is omitted until that URL changes; volume 4 has no sample. The bundle's volume-3 sample is not represented as a full-set PDF. Native product detail links remain available.
- API build, focused actual-Angular browser regression, existing product-cart check, commerce-event browser check and focused whitespace checks pass. Covered guest and native signed-in checkout, all four companion selections, live price/stock, deferred reads, failed catalogue retry, partial authenticated cart retry without duplicate additions/events, existing quantities, correct view/add/checkout values, native product-page return, same-page navigation despite Angular's base URL, 320/375/414/768/1440/1920px layouts, text/focus contrast and reduced motion. Actual browser confirms live totals, default-unchecked options and mobile/desktop layout. Lint retains the existing all-source-files-ignored failure. No live orders/payments/analytics sent.
- API_BASE is current-origin `/storefront-catalog` locally and `https://apisub.amolbooks.com/api` in production; media is local-origin `/api/storefront-assets` or the same production API host. Restored and hash-verified 1,582 pre-existing compiled API/UI-root files after checking. The current local preview is retained through an in-memory generated-asset snapshot at `http://localhost:3009/product-list?collection=poro-series`, with the local API still on 3000. Publishing under the standing Sunday-branch instruction; production deployment and external analytics receipt remain unverified until safe pull, build and restart.

## Compact mobile campaign result groups (2026-12-09)

- Reduced the highlighted campaign/product result cards on phones to the product/group heading plus Spend, Orders and ROAS. Removed the repeated Product group label and tightened row spacing. A 44px Details/Less button expands the other six existing statistics in place, independently per group, with accessible names, aria-expanded and aria-controls. Product lists retain their own expansion. Desktop retains all ten columns without a Details button; no spend/order/revenue/ROAS calculations or saved mappings changed.
- API build, expanded real-calculator demo/browser regression, real guarded HTTP/MongoDB campaign regression, both snippet syntax checks and focused whitespace checks pass. The demo checks collapsed rows under 125px at 320/375/390/414/438/768px, four visible cells by default, ten after keyboard expansion, six valid controlled IDs, independently collapsed sibling groups, unchanged cell figures and full desktop columns. Inspected the focused screenshot and refreshed actual browser preview. Lint retains its existing all-files-ignored failure; 1,414 pre-build API output files restored and hash-verified.
- Restarted only the memory demo on localhost:3008 so its fictional date-relative fixtures cover the new Dhaka day, then refreshed the existing campaign preview. Actual application data is unchanged. API_BASE remains current-origin `/api` locally and `https://apisub.amolbooks.com/api` otherwise. Publishing only campaign/design snippets, the focused demo check and this note under the standing Sunday-branch push instruction. Production deployment remains pending; unrelated working changes are preserved.

## Mobile dashboard details, sales rows and readable trend (2026-12-08)

- Addressed all four browser comments in the existing profit design snippet. At widths up to 768px, Actual profit calculation and Meta tracking health keep their compact headers and open/close with View details buttons. Keyboard activation, aria-controls/expanded, date refreshes and desktop/phone breakpoint changes preserve the underlying nodes and full data. Desktop keeps both details visible.
- Mobile Product performance now shows only each product title and units sold in a compact row; publication, source mix and financial/decision columns stay available on desktop. Hidden phone columns also hide their unused accessible headers. Existing publication filtering and total product/unit counts still work.
- Added a small response-middleware trend event exposing the existing renderer's selected daily/weekly rows, without changing aggregation or profit formulas. The design snippet uses those rows for selectable Revenue/Expected profit/Delivered profit/Ad spend period totals and a chart sized to the actual container. Phone axes use readable dates/compact taka values with three date labels and a 190px plot; desktop uses more labels and a 250px plot. Shows exact values in an expandable table, preserves missing-data gaps and negative values, labels unavailable figures and explains daily delivered-ad allocation versus the scorecard. Single-day/week selections show amounts and ask for a longer range instead of implying a trend. Replaced the redundant colored date tiles in the multi-period chart. No new dependency or financial API behavior.
- API build, full real guarded HTTP/MongoDB campaign regression, expanded real-calculator demo browser checks, package/publisher regressions, snippet syntax and focused whitespace checks pass. Verification covers mobile collapse/reopen by click/keyboard, two-cell sales rows under 95px at 320/375/390/414/438/768px, desktop's full eleven columns, real-width SVG labels, daily/weekly total preservation, retained keyboard focus, missing/negative/unavailable chart values, single-day/week cases and unchanged campaign total spend/weighted ROAS. Inspected four focused mobile screenshots and the actual refreshed demo tab. Lint retains the existing all-files-ignored failure; 1,414 pre-build API files restored and hash-verified.
- Demo restarted on localhost:3008 with the new middleware and remains memory-only; production is unchanged. API_BASE remains current-origin `/api` locally and the existing production API host otherwise. Publishing only middleware/snippet/check/this note on the Sunday branch under the standing push instruction. Deployment requires Sunday safe pull, API build/restart and dashboard reload. Existing unrelated work remains intact.

## Local profit dashboard demo (2026-12-08)

- Added `scripts/preview-profit-dashboard-demo.cjs`: an explicitly labeled, memory-only preview on `http://localhost:3008/upload/static/profit-dashboard.html`. Reuses the real dashboard page/snippets, DecisionDashboardService and CampaignProductService with fictional orders, cost snapshots, sources, four products and four campaigns across the last 90 Dhaka dates. Opens on Last 7 days with comparisons, trend, profit ledgers, multi-product pairing, an unpaired campaign, low stock and conversion recommendations. Return to live dashboard links to localhost:3000. No application database connection, real orders, Meta/GA4 request or stored admin token is used.
- Campaign pairing edits work only in the demo process and reset when it restarts. Live data-entry/account/sync/action controls are hidden; unrelated API mutations return 405 and other admin pages are not served. Only the existing dashboard and its exact token stylesheet are exposed. Sample tracking/funnel values are fictional and are not evidence of external analytics receipt. The actual dashboard API_BASE remains current-origin `/api` locally and the production API host otherwise; no application/snippet/runtime-upload behavior changed.
- API build, script syntax and `scripts/check-profit-dashboard-demo.cjs` pass. The browser fixture verifies reconciled profit/weighted ROAS, default week/date changes, actual campaign search/save, no admin credentials/live API traffic, blocked unrelated writes, loaded design tokens and 320/390/768/1440px layouts including a settled hidden mobile sidebar. Actual populated in-app browser and desktop/mobile screenshots inspected. Lint retains its existing all-source-files-ignored failure. Restored and hash-verified 1,414 pre-build API output files.
- Demo is running locally from the Sunday worktree; production is unchanged. Start after an API build with `node scripts/preview-profit-dashboard-demo.cjs` (optional PROFIT_DEMO_PORT). Browser verification needs Node 20+ and Playwright through NODE_PATH as with the existing campaign check. Publishing only the two demo scripts and this note under the standing push instruction; unrelated working edits remain intact.

## Compact profit dashboard and campaign popup (2026-12-08)

- Replaced the repeated inline campaign/product editors with a compact paired-campaign count and Customize campaigns button. A single native dialog lets the owner choose a campaign, see its spend, search/add/remove multiple books or packages, and Save campaign. Draft selections survive switching campaigns and closing/reopening; only Save writes. Existing saved pairings and all spend/order/revenue/weighted-ROAS calculations remain unchanged.
- The popup fits narrow and short screens, scrolls its body while keeping Close/Save reachable, locks background scrolling, traps keyboard focus and returns focus to Customize when closed. Escape dismisses search results first, then closes the popup; outside clicks close it. Save errors retain selections and show retry feedback. Long product lists and calculation notes are collapsed in the report.
- Reduced desktop text, card sizes, spacing and control heights; the overview uses four columns on desktop and two on phones. Profit ledgers remain compact and stack vertically on phones. Mobile product/source/result tables become labeled cards with wrapped content; campaign results use three small statistic columns. Date presets scroll in one row, custom dates remain together, source/quality summaries stay in compact grids and empty states use less padding. Preserved actual comparison deltas and existing motion/reduced-motion behavior.
- API build, isolated MongoDB/real guarded HTTP/headless Chrome campaign checks, existing package/publisher profit checks, snippet JavaScript syntax and focused whitespace checks pass. Browser checks cover 320/375/390/414/768/1440px, no horizontal table/document overflow, phone multi-selection/save, 320x568 and 844x390 popup bounds with search open, visible Save, focus/Escape, cross-campaign drafts, failed-save/reload persistence and unchanged total-spend/weighted-ROAS values. Desktop/mobile/popup screenshots inspected. Lint retains the pre-existing all-files-ignored failure. Restored and hash-verified all 1,414 pre-build API output files.
- Updated the existing Sunday-checkout localhost preview and retained the same requested section order. API_BASE is current-origin `/api` locally and `https://apisub.amolbooks.com/api` otherwise. Only snippets/check/documentation are published on `codex/rollback-sunday-20260927` under the standing push instruction; unrelated working changes remain intact. No production mappings/orders or uploaded HTML changed. VPS activation remains safe pull, API build/restart and dashboard reload.

## Profit dashboard rearrangement, direct product search and motion (2026-12-08)

- Replaced the campaign picker's native dropdown with live search results: type a Bengali/English book or package title, click + Add, or use arrows/Home/End and Enter; Escape closes results without clearing the query. Search normalizes text, matches multiple words, excludes selected/removed titles, caps visible results at 12, exposes result counts/no-match feedback and uses combobox/listbox semantics with visible labels/focus. Multi-selection chips, removal, draft preservation, Save/retry and existing mappings remain supported. No extra product lookup requests or new dependencies.
- Added `gtm-snippets/profit-dashboard-design.html` through the existing dashboard response middleware. The DOM reading order now follows the owner's requested sequence: From orders to the next decision (including the scorecard), Actual profit calculation, Campaigns & product ROAS, Product performance, Order sources, then the original remaining sections. Existing nodes/IDs/events are moved rather than replaced. Added section jump links; preserved shared sidebar, date controls, connection/account tools and data-entry drawer.
- Motion Brew's public Search modal, Mix chart and Pill tabs examples informed the search and transition patterns. Implemented in the existing vanilla page without React/Motion/GSAP dependencies or copied component code. Preserved Inter/Inter Tight and violet/neutral app identity; new stat-led hierarchy, readable paired expected/realized profit ledgers, larger spacing and three supporting cards per desktop row. Phone ledgers stack; campaign controls stay reachable. Unavailable profit gets a neutral result surface. Financial values remain final figures while transform/opacity animations confirm loading/updates; filter indicators glide, panel entry is one-shot and motion preferences disable spatial effects immediately.
- Full-page verification exposed the legacy hard-coded localhost port in the uploaded dashboard template. The response middleware now uses the current origin for localhost/127.0.0.1 while keeping the production API host unchanged. No runtime upload HTML or compiled storefront/admin was edited. Campaign API_BASE is still current-origin `/api` locally and `https://apisub.amolbooks.com/api` otherwise.
- API build, expanded isolated MongoDB/real guarded HTTP/headless Chrome campaign fixture, existing product-dashboard package/publication checks, snippet parsing and focused whitespace checks pass. Tests now exercise the complete dashboard analytics render at an ephemeral local port, exact section order, no native product select, click/keyboard search, bounded/no-match results, drafts/reload/failed saves, phone selection, weighted figures, animated controls, contrast (body/muted/active tab >=4.5:1 and focus >=3:1), reduced motion and 320/375/390/414/768/1440px layouts. Actual full-page desktop/mobile and ledger screenshots inspected under `tmp/campaign-products/`; they contain labelled fixture data only. Pre-build API output restored byte-for-byte. Lint retains its existing all-files-ignored configuration failure.
- Publishing only the focused Sunday-branch follow-up under the standing push instruction. No production deployment, live orders, Meta requests or mapping writes were performed. Deploy with `AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh`, rebuild/restart the API and reload the dashboard to receive both snippets. Existing unrelated edits remain intact.

## Multiple products per campaign, total spend and average ROAS (2026-12-08)

- Expanded the existing campaign picker to add multiple products/packages with searchable choices, removable selected-product chips and a Save button. Draft selections in other rows survive saving one campaign. The mobile campaign rows stack so selection/Save remain on-screen. Existing single-product mappings still load without a data migration; old request bodies remain accepted for single selections, while stale single-product clients cannot erase a multi-product selection. New writes retain the legacy primary-product fields plus the complete saved product/name/kind list. Removed catalogue selections remain reportable and can be retained while editing other selections.
- The summary shows Total ad spend, Paired ad spend, Linked product revenue and Average ROAS (weighted). Total spend includes synced unpaired/manual spend; average ROAS is unrounded deduplicated linked revenue divided by paired spend, rounded only for display. Missing spend coverage/prices or a zero denominator keep ratios unavailable. The existing all-source, Dhaka order-creation date, loss/gift exclusions and merchandise revenue/refund allocation rules remain in force.
- Generalized the original same-product campaign grouping: campaigns connected by any shared product form one group with the union of selected products and campaign spend. Each campaign and product revenue is included once, including transitive overlap. An order containing several selected products counts as one order per group, while quantities still count as units. This avoids inventing a per-book allocation of shared campaign spend. Package lines are still matched directly without expanding their component books.
- API build, expanded isolated MongoDB/actual-module/guarded HTTP/Chrome campaign checks, existing product-dashboard package/publication checks, script syntax and focused whitespace checks pass. Coverage adds old saved records/new arrays, duplicate/malformed/missing IDs, all-or-nothing updates, deleted products, overlapping campaigns, weighted averages, unpaired/manual totals, draft preservation, search/removal/reload and real multi-selection saves at 390px. Layout verified at 320/390/768/1440px; panel screenshots are under `tmp/campaign-products/` with fixture data and surrounding fixed chrome hidden only for screenshots. Lint retains its existing ignored-source failure. Pre-build API output restored byte-for-byte; unrelated user changes remain intact.
- API_BASE remains current-origin `/api` on localhost and `https://apisub.amolbooks.com/api` otherwise. Publishing this follow-up only on `codex/rollback-sunday-20260927` under the standing push instruction. No production mappings or orders were changed. Deploy with the Sunday safe-pull command, build/restart the API and reload Profit & Growth; no database migration command or new dependencies are required.

## Campaign/product ROAS on the Sunday branch (2026-12-08)

- Corrected the release base to the authoritative `codex/rollback-sunday-20260927` worktree after the owner flagged the separate branch. Ported only campaign/product pairing, its report endpoints/schema/snippet and focused check; no merge of `codex/campaign-product-roas` or its earlier history. Adapted injection to this branch's existing shared-sidebar page renderer.
- Profit & Growth now pairs a synced Meta campaign with one product/package, saves or clears the pairing across browsers/date ranges, and combines spend from campaigns paired with the same product. Results show valid product orders, units, net merchandise revenue, ROAS, cost per order and delivered outcomes for orders created in the selected Dhaka dates. Mixed baskets allocate the final merchandise total after shipping/refunds; cancelled/returned/refunded orders and marked gifts are excluded. Packages match directly without component expansion. Pairings apply to historical dates. Results include every order source and are labelled product-based estimates.
- Admin/super-admin guarded GET/POST `/api/meta-ads/campaign-products` validate dates, synced campaign IDs and catalogue IDs. Missing/unallocated spend days disable ratios until Meta sync completes the range; missing order prices/totals/quantities remain unavailable. API_BASE uses the current localhost origin, otherwise `https://apisub.amolbooks.com/api`. Runtime upload HTML and compiled UI/admin were not edited.
- Verification on the Sunday branch: API build, isolated MongoDB/actual MetaAdsModule/guarded HTTP/Chrome `scripts/check-campaign-products.cjs`, existing product-dashboard package/publication checks and focused whitespace checks pass. Coverage includes saved/reassigned/cleared mappings, reload, dates, aggregation, mixed baskets/refunds, order/unit counts, gifts/losses/packages, missing/zero data, roles, failed saves, escaping and 320/390/768/1440px. Lint retains its existing all-source-files-ignored failure. Pre-build generated API files were restored byte-for-byte and unrelated edits preserved. Browser check needs Node 20+ and Playwright through NODE_PATH.
- Publishing this focused correction to the Sunday branch under the owner's existing push instruction. Production activation remains pending: `AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh`, then API build and `pm2 restart amolbooks-api`. The earlier separate-branch pull command is superseded. No live Meta requests or production order/mapping writes were made.

## No notebook gift for the three Dua editions (2026-12-07)

- Reproduced the owner's checkout issue: the three selected books total ৳1,140 and wrongly earned the general notebook threshold. Added explicit product-ID exclusions for Dua Bishwokosh (699306ee0d6f5e6e26335390), Rukaiyah (699309020d6f5e6e263353ea) and Hisnul Muslim (69d4b8c8f87b62b239b68b19). Their prices/quantities no longer contribute to threshold, legacy buy-X or book-specific notebook triggers, regardless of landing-page source. Applied to shared cart/checkout gift presentation and server order gift evaluation. Ordinary books in a mixed cart can still qualify independently; no price, shipping, add-on-selection or tracking changes.
- Added failing-before/fixed-after server and actual-Angular checkout regressions with the general offer enabled at ৳799. Verified guest/authenticated add-on combinations, excluded multiple quantities/book triggers, mixed carts below/at threshold, existing Productive Muslim/legacy offers and HTTP role gates. Complete Dua landing/checkout/COD thank-you tracking fixture and API build pass. Actual localhost checkout retains all three books with zero notebook rows. Lint retains the existing all-source-files-ignored failure. No live orders/payments/analytics sent; pre-build compiled API bytes restored exactly.
- API_BASE remains published `https://apisub.amolbooks.com/api`, catalogue reads use local-origin `/storefront-catalog` in preview. Publishing under standing GitHub instruction; deployment requires Sunday-branch safe pull, API build and restart. No production deployment performed.

## Dua order card after add-ons (2026-12-07)

- Moved the complete final `du-order` section directly below `du-addons`, as marked by the owner. All card copy, selected-book summary, totals, checkout controls and sticky action remain intact; no new styles/assets or runtime behaviour.
- Browser confirms the add-on section immediately precedes the order card. Complete isolated landing/cart/checkout/thank-you fixture, API build and focused whitespace checks pass. Lint retains the existing all-source-files-ignored failure. No live writes/analytics; pre-build API bytes restored exactly. API remains current-origin `/storefront-catalog` locally and `https://apisub.amolbooks.com/api` in production. Publishing under standing instruction; not deployed.

## Dua video text cleanup (2026-12-07)

- Removed the owner's highlighted video description, publisher-credit line and external YouTube link from the Dua landing page. Kept the section heading, original poster, accessible play control and click-to-play privacy-enhanced embed. Removed the now-unused URL constant/credit style; checkout, tracking, sample cards and assets unchanged.
- Updated the existing video assertion. Complete isolated landing/cart/checkout/thank-you fixture, API build, browser visual review and focused whitespace checks pass; lint retains the existing all-source-files-ignored failure. No live writes/analytics. Restored pre-build compiled API bytes exactly. Catalogue API stays local-origin `/storefront-catalog` in preview and `https://apisub.amolbooks.com/api` in production. Publishing under standing instruction; not deployed.

## Four owner-selected Dua examples (2026-12-07)

- Replaced the three earlier examples with the four passages selected in the owner's book photographs: সফল হওয়ার দুআ (printed 419), চরিত্রবান হওয়ার দুআ (270), সকল গুনাহ থেকে মাফ চাওয়া (page not visible), and বিপদ দূর করার দুআ (401). Arabic, Bengali pronunciation and meaning follow those photos, with web punctuation normalization. Preserved the forgiveness passage's repeated wording; did not infer its missing page number or add claims about authenticity/outcomes. Source photo basenames and provenance recorded in metadata.
- Balanced the four text cards into two desktop columns and one mobile column. Updated the introduction and further-sample button. No image downloads, new media, font/library dependencies, product-page, add-on, pricing, cart or tracking changes. API_BASE remains current-origin `/storefront-catalog` in local preview and `https://apisub.amolbooks.com/api` in production.
- Updated the existing four-card/Arabic-markup assertions. The complete isolated actual-Angular landing/checkout/thank-you tracking fixture and API build pass; mobile visual review confirms readable Arabic/Bengali cards. Lint retains the existing all-source-files-ignored failure. No live orders/analytics sent. Restored all pre-build compiled API bytes exactly. Preview remains `http://localhost:3007/product-list?collection=dua-bishwokosh`; publishing under the standing GitHub instruction, not deployed.

## Dua examples, optional companion books and tracking (2026-12-07)

- Applied the owner's six browser comments only to the separate Dua campaign. Replaced the general learning list with three Arabic/Bangla example cards (after wudu and entering/leaving the mosque), visually checked against PDF pages 31/36, printed pages 88/95. Arabic/pronunciation follow the sample; meanings are faithfully paraphrased for readability. Removed the marked description block and consolidated its actual page image into the existing sample gallery. Replaced the family-library copy with the requested headline, changed the hero's second headline to “১২০০ দুআ এক সাথে একই বইতে” and the cover label to “বাংলা উচ্চারণ ও অর্থসহ”. Native catalogue product page remains untouched.
- Added the two matching existing catalogue books: রুকইয়াহ (`rukaiyah`, 699309020d6f5e6e263353ea) and হিসনুল মুসলিম (`hisnulmuslim`, 69d4b8c8f87b62b239b68b19). Both have actual optimized covers, tailored descriptions, live prices/stock, shared PDF reader buttons and explicit unchecked options. Checkbox changes never mutate the cart. Only the main book and checked available add-ons enter Buy; current all-three book price is ৳1,140 before ordinary delivery. Updated sticky/order totals and selected-item breakdown. Source/sample URLs and provenance are recorded in metadata; the Hisnul catalogue sample uses its translated title “মুসলিমের সুরক্ষা”.
- Seven WebP assets total 340,316 bytes. Optional cover files add only 33,218 bytes; their two catalogue reads run in parallel only near the add-on section. Kept high-priority main cover, lazy below-fold images, reserved dimensions, click-to-play video and native Arabic font fallback; no new libraries/fonts. Local catalogue API stays current-origin `/storefront-catalog`, production `https://apisub.amolbooks.com/api`; local media stays `/api/storefront-assets` and production the same API host.
- Added a validated three-book cart bridge using existing cart/cache/checkout helpers, preserving existing quantities and unrelated items and skipping books already saved when retrying. Extended the existing add_to_cart helper compatibly to emit one item array with correct BDT value for each completed batch. Partial failures track only successfully saved additions; retries do not duplicate books/events. Ordinary native checkout/shipping/payment/thank-you flow and customer-data matching contract remain authoritative.
- API build, existing product-cart/homepage and commerce-event checks, focused syntax/whitespace and the expanded actual-Angular browser fixture pass. Verified all four selections for guest/authenticated customers, no startup add-on reads, no cart writes on selection, add/remove totals, unavailable/failed add-on handling, partial cart failure/retry, existing quantities, correct view/add-to-cart/checkout data, native COD thank-you item/value/stable event ID and no duplicate Purchase on refresh. Browser fixtures intercept every transport; no live order/payment/analytics sent. Actual browser verifies Arabic cards, responsive desktop/320px offers, initial unchecked state, ৳1,140 selected total and real sample reader. Lint retains its existing ignored-source failure. Restored pre-existing compiled API bytes exactly.
- Preview remains `http://localhost:3007/product-list?collection=dua-bishwokosh`. Publishing under the standing GitHub instruction. Activate source/snippet/media together using Sunday-branch safe pull, API build and restart. Production performance and actual GA4/Meta receipt remain unverified until deployment.

## Separate premium Dua campaign page (2026-12-07)

- Owner rejected turning the catalogue product page into a landing page. Moved the campaign to `/product-list?collection=dua-bishwokosh`; `/product-details/duwa%20bishhokosh` now keeps its original native layout and behaviour. Rebuilt the campaign with a deep-forest hero, warm ivory reading sections, muted gold accents, larger book presentation, six explicit learning outcomes, specialized description, real sample pages, family-library context, FAQ and repeated purchase actions. Scoped styles and campaign title are cleaned up on SPA exit.
- Added the exact catalogue-linked publisher video, “দুআ বিশ্বকোষ বই নিয়ে মাওলানা আবদুল্লাহ আল মাসউদ,” verified through YouTube oEmbed from the Darul Falah channel. Includes an explicit YouTube link and click-to-play privacy-enhanced embed with a local 22,494-byte WebP thumbnail. It is labelled a publisher discussion, not a customer testimonial. Five artwork files total 307,098 bytes; cover high priority, other images lazy, reserved dimensions and no YouTube request/player before a click. No new fonts or libraries.
- Replaced the product-page-only bridge with a validated single-product Buy action built on existing cart/cache/checkout helpers. Preserves unrelated cart items and ordinary shipping/payment/thank-you behaviour; no collection-source tagging or invented free delivery. Campaign view_item and native add_to_cart payloads use the real product ID/current BDT price, with repeated-click protection and retry feedback. Catalogue API remains current-origin `/storefront-catalog` locally and `https://apisub.amolbooks.com/api` in production; media remains local-origin `/api/storefront-assets` or the production API host.
- API build, existing product-cart/homepage checks and focused syntax/whitespace checks pass. Updated actual-Angular isolated fixture passes guest/authenticated checkout/cart preservation, one view and add-to-cart event, repeated clicks, price/stock changes, failures/retries, video activation, SPA transition back to the native product page, 320–1920px layouts, button readability and light/dark text contrast. All transports intercepted; no live orders or analytics sent. Actual browser confirms separate mobile/desktop presentation, restored native product page and real PDF reader. Lint retains its existing all-source-files-ignored failure. Pre-existing compiled API bytes restored exactly.
- Preview: `http://localhost:3007/product-list?collection=dua-bishwokosh`. Publishing this focused follow-up under the standing GitHub instruction. Production activation requires the Sunday-branch safe pull and API rebuild/restart. Live Core Web Vitals, conversion lift and external analytics receipt remain unmeasured.

## Dua Bishwokosh landing page and design revision (2026-12-07)

- Added a focused storefront snippet on `/product-details/duwa%20bishhokosh`, activated through the existing snippet loader. Redesigned after owner feedback with soft sage, off-white and forest green, a compact mobile cover/price/order area, clear sample preview, shorter reading sections and a fixed mobile purchase bar. Existing header/footer, shared PDF reader, cart, ordinary checkout and tracking remain authoritative. Local catalogue API uses the current origin `/storefront-catalog`; production uses `https://apisub.amolbooks.com/api`; artwork uses local-origin `/api/storefront-assets` or the same production API host.
- Read the actual 38-page sample PDF and verified the publisher, compiler, original authors, Arabic/Bengali pronunciation/meaning, context and references. Added the actual cover and three sourced PDF page images with provenance metadata. Descriptions say approximately 1,200 duas and dhikr combined, 672 pages and hardcover; current catalogue price/stock remain live (verified sale price ৳630, regular ৳900). No invented ratings, guarantees or free-delivery offer.
- Four WebP assets total 284,604 bytes; cover is high priority, sample images are lazy with reserved dimensions. No additional fonts/libraries/player dependencies. Deferred the hidden native YouTube iframe before Angular mounts it: the isolated browser confirms zero YouTube requests. Button state polling avoids unchanged DOM writes. Native current-product Buy now is exposed through the existing commerce bridge; repeated clicks are locked and errors allow retry.
- API build, existing product-cart/homepage checks, focused script syntax/whitespace and new isolated actual-Angular browser fixture pass. Fixture covers guest/authenticated cart preservation, checkout navigation, one correct add_to_cart payload despite repeated clicks, current price/stock, retry feedback, lazy media/byte budget, FAQ, route cleanup, 320–1920px widths, CTA readability and text contrast. All external transports intercepted; no live orders or analytics sent. Actual localhost browser confirms the revised mobile/desktop layouts, lazy hidden video and working real PDF reader. Lint still fails before source checks because the existing configuration ignores all source files. Restored pre-existing compiled API bytes exactly.
- Review preview: `http://localhost:3007/product-details/duwa%20bishhokosh`. Publishing this focused change under the owner's standing GitHub instruction; production activation requires safe branch pull plus API rebuild/restart. Production load-time/Core Web Vitals and live analytics receipt have not been measured.

## Pause the Jahangir five-volume add-on (2026-12-07)

- Removed the optional Ramadan/Jiggasa O Jobab offer and its wrapper from the Jahangir landing-page checkout. Product loading no longer requests the five add-on books, and the selected-items helper now returns only the six original titles, so restored eleven-book selections cannot enter quotes, orders or Purchase payloads. Preserved catalogue records, existing orders, backend compatibility and dormant offer rendering for the owner's temporary pause. API remains local-origin `/api` in preview and `https://apisub.amolbooks.com/api` in production.
- Updated the browser regressions for the paused offer and an old saved selection. Full Jahangir UI and real collection-checkout fixtures pass, covering six-item quote/order/Purchase data, free/partial delivery, existing-cart preservation, COD/paid thank-you, failures/retries and 320–1440px layouts. API build, script syntax and focused whitespace checks pass; lint retains its existing all-source-files-ignored failure. Actual localhost browser confirms no offer/empty wrapper and the correct six-book total. Pre-existing generated API bytes restored exactly. Publishing this focused follow-up under the owner's standing push instruction; VPS activation remains pending.

## Homepage link to the Seerat collection (2026-12-05)

- Added a matching cream/green collection card immediately below the Abdullah Jahangir homepage card and before the book finder. It links directly to `/product-list?collection=seerat-sunnah`, shows the four actual optimized covers, and states four titles/seven hardcover volumes with free delivery for all four. Reuses existing collection-card styles with a four-column desktop/two-column mobile cover grid. Images reserve dimensions and load lazily; no new catalogue request or checkout mutation. Assets use the current localhost `/api` in preview and `https://apisub.amolbooks.com/api` in production; the existing catalogue API_BASE is unchanged.
- Homepage regression/script syntax and API build pass. Actual browser checks confirm immediate sibling order, all four images loaded, click-through to the collection and return, and no overflow at 320/375/493/768/1440px. Lint retains the existing all-files-ignored failure. Pre-existing generated API files restored byte-for-byte, with unrelated edits preserved. Owner's existing push instruction applies to this focused follow-up; VPS activation still requires the safe branch pull and API restart (rebuild if the earlier Seerat release has not been deployed).

## Seerat landing-page GitHub release (2026-12-05)

- Owner authorized publishing the completed four-title landing page, premium copy/artwork, sourced reviews, compressed click-to-play video/opening thumbnail, checkout/free delivery and verified tracking. Prepared one focused release on `codex/rollback-sunday-20260927`, excluding unrelated generated/storefront files and local data. Build and collection/tracking/EPS checks passed; lint retains its existing ignored-source failure. Deployment requires the safe branch pull, API rebuild and PM2 restart. Live GA4/Meta receipt remains unverified until production activation.

## Seerat landing-page tracking and thank-you verification (2026-12-05)

- Audited the four-title collection against the published GTM event names and exercised the actual compiled storefront, native order-success renderer, collection checkout, attribution wrapper and tracking snippets in an isolated browser fixture. Added the missing once-per-visit `view_collection_stape` payload with all four actual product IDs, BDT prices and collection/list identifiers. Existing begin-checkout, shipping, payment and Purchase handoffs remain intact; localhost preview deliberately keeps analytics disabled. API_BASE remains local-origin `/api` in preview and `https://apisub.amolbooks.com/api` in production.
- Fixed a reproduced browser/server mismatch: online collection orders could send server Purchase before payment verification. Collection server Purchase now waits for paid status; COD still converts at placement. Verified EPS payment triggers the same sender with stable `order_<orderId>` event IDs and existing atomic deduplication. The existing recovery job also covers verified-paid collection orders with no prior tracking attempt, while excluding unpaid collection orders. Ordinary non-collection purchase policy is unchanged.
- Added `scripts/check-seerat-tracking.cjs`, invoked by `scripts/check-seerat-sunnah.cjs --tracking`, and extended the EPS fixture. Checks pass for collection/funnel payloads, actual COD and paid native thank-you pages, correct four/partial-book totals and delivery, hashed customer data, saved campaign attribution, cart preservation, failed/lost-response retries, payment failure/verified returns, browser/server event-ID matching, refresh/callback deduplication and recovery after an interrupted paid handoff. Missing collection view and premature unpaid server Purchase were reproduced before their fixes. All analytics/network transports were intercepted, using disposable local orders: no production orders, payments, messages or analytics were sent.
- Complete Seerat tracking/checkout, existing collection-checkout/browser regression and EPS payment fixtures pass. API build, script syntax and focused whitespace checks pass. Required lint still stops before checking source because the existing configuration ignores its entire source glob. Restored pre-existing compiled API files byte-for-byte after building; unrelated storefront/generated work is preserved. Source/API and snippet changes need deployment together. Not pushed or deployed; live GA4/Meta receipt has not been tested.

## Opening-frame video thumbnail (2026-12-05)

- Replaced the end-card thumbnail with a clear frame at 0.5 seconds from the owner's original reel; the literal first frame has a black speaker panel during the opening transition. Both the initial button and native player's poster now use `seerat-book-reel-poster.v2.jpg`, avoiding the immutable v1 cache. Reserved dimensions and lazy/click-to-play loading remain unchanged; compressed video bytes are untouched.
- Verified the image visually on the landing page, source references/lazy poster/no initial media via focused DOM checks, and the locally served poster's exact SHA-256 match. Snippet syntax, whitespace checks and API build pass. Lint remains blocked by the existing ignored-source configuration. Pre-existing generated API files restored byte-for-byte. Not pushed or deployed.

## Compressed collection video and lighter page media (2026-12-05)

- Added the owner's supplied “Nobijir Jibon O Adarsho Set (reel v2).mp4” to the Seerat landing page, between the keepsake introduction and book selection. Original download remains unchanged. FFmpeg output `seerat-book-reel.v1.mp4`: 13,115,557 → 2,109,507 bytes (83.9% reduction), full 36.866667-second duration, 540×960 H.264/yuv420p, original 30fps, AAC stereo audio at 64kbps. CRF 28, slow preset, 400kbps VBV video maximum/800kbps buffer, 2-second GOP, and faststart (moov before mdat) support progressive playback. No crop or removed content.
- Lightweight native player reuses the existing Jahangir click-to-play pattern: initial markup contains only a lazy 43KB JPEG poster extracted from the reel's end card; no video/source/iframe is mounted and no MP4 URL is attached until an explicit Play. Native controls and inline playback, reserved 9:16 layout, error/retry state, and SPA-exit pause/source removal preserve usability without an external player dependency or autoplay download. Versioned media use the existing production immutable asset caching and HTTP byte ranges.
- Optimized the four actual cover images into versioned `.v2.webp` files at up to 960px width / quality 86: combined 4,737,967 → 310,242 bytes (93.5% reduction). Metadata now references those optimized files for both hero and book cards. Original high-resolution assets/source provenance remain available; no cover content changed. First cover remains high-priority, remaining covers and poster are lazy; dimensions reserve layout. API_BASE remains the current origin `/api` in preview and `https://apisub.amolbooks.com/api` in production.
- Extended the focused collection fixture with artwork byte budget, no initial media/MP4 URL, lazy poster, user-triggered source/controls/playsInline/preload policy, failure/retry, compressed-video byte budget and faststart atom ordering. Complete rendering/checkout fixture and API build pass. Full FFmpeg audio/video decode passes; local HTTP Range returns 206 with video/mp4 and correct Content-Range. In-app browser confirms no initial player, real 540×960 playback advancing with 36.866667-second duration, and no overflow at 320/375/414/768/1440px. Lint remains blocked by the pre-existing ignored-source config. Preserved pre-existing compiled API bytes. Local preview stays on port 3006; no production speed benchmark, push or deploy performed.

## Premium collection presentation and review cleanup (2026-12-05)

- Applied the owner's three browser comments: removed external “মূল রিভিউ পড়ুন” buttons, inline Rokomari/rating-count labels and per-card written-review counts. Kept sourced star scores, original short excerpts, authors/dates, and the source/date note. Original source URLs/counts remain in metadata for provenance.
- Replaced the four small hero/catalogue covers with visually checked, matching-edition source images: Shamayele 1080×1080 (Ekota Mart), Rahikul 1080×1080 and Riyadus 1950×2667 (MuslimDome), Adab 1938×2668 (Boibitan). Added unchanged original image bytes under versioned `gtm-snippets/assets/seerat-*.v1.*`, with source URLs in collection metadata. Rejected a watermarked Riyadus candidate. No fabricated cover art or watermark removal. Hero artwork now has larger covers, title captions and a restrained premium hardcover frame, without duplicate sample overlays; selection cards retain the actual PDF reader controls. These originals total approximately 4.5 MB and use lazy loading below the first image plus normal versioned asset caching.
- New headline: “প্রিয় নবিজি ﷺ-এর আদর্শ, আপনার ঘরের সংগ্রহে”. Supporting copy highlights the seven-volume hardcover collection, learning about Prophet Muhammad ﷺ, family reading, keeping books carefully on the shelf, and returning to them over the years. Added a short “আজকের পাঠ, আগামী দিনের সংগ্রহ” section. Hardcover format verified against all four catalogue records; no paper specification, lifespan warranty or conversion claim was invented. Prices, stock, chosen titles, checkout and free-delivery rules unchanged.
- Extended the existing focused fixture for removed buttons/counts, four local asset URLs, and absence of duplicate hero preview links. Complete Seerat checkout/rendering fixture, image-dimension checks, snippet/script syntax, CSS balance, API build and focused whitespace checks pass. In-app browser verified all four full-resolution images loaded, removed controls/counts, no overflow at 320/375/414/768/1440px and correct partial/full selection pricing. Lint remains blocked by the existing ignored-source configuration. Existing generated API bytes restored after build; API_BASE remains local-origin `/api` in preview and `https://apisub.amolbooks.com/api` in production. Local port 3006 preview remains available; not pushed or deployed.

## Reader reviews for the four-title landing page (2026-12-05)

- Found and verified public Rokomari reviews for the exact Pathik editions: Shamayele Tirmiji two-volume set (270747), Ar Rahikul Makhtum tahkik edition (510392), Riyadus Salihin first/second volumes (339055), and Al-Adabul Mufrad first/second volumes (220843). Recorded source URLs, reviewer names/dates and one verbatim excerpt per title (under 25 words each). Ratings/counts read from the matching public Product JSON-LD on 5 December: 4.79/60 ratings/53 reviews, 5.00/2/4, 4.69/32/22, 4.79/47/44 respectively.
- Added a responsive “পাঠকরা কী বলছেন” section and compact per-book source ratings through the existing GTM snippet/metadata. Cards link directly to the original #reviews and show authors, dates and review counts; the source/date note distinguishes book opinions from Amolbooks service reviews. No customer-service praise was copied, no rating average was invented and no own-store review schema was added. The unpublished v1 metadata file remains the active asset; API_BASE remains local-origin `/api` for preview and `https://apisub.amolbooks.com/api` for production.
- Added focused rendering assertions for all four quotes/source links/dates, quote length, invalid rating/source rejection and escaped review text. The complete Seerat checkout fixture passes with these checks; API build and focused syntax/whitespace checks pass. Lint still stops on the pre-existing ignored-source configuration. Browser review confirms all four source cards and responsive 320/375/414/768/1440px layouts, with no document overflow. Pre-existing compiled API files were restored byte-for-byte after the build. Local preview remains on port 3006; not pushed or deployed.

## Four-title Seerat, Sunnah and Adab landing page (2026-12-05)

- Added `/product-list?collection=seerat-sunnah` using the established collection checkout and cream/green storefront treatment. New `gtm-snippets/seerat-sunnah.html` and immutable `assets/seerat-sunnah.v1.json` reference the four verified Pathik editions: Shamayele Tirmiji, Ar Rahikul Makhtum, Riyadus Salihin and Al-Adabul Mufrad. Three are two-volume editions, so the page explicitly shows four titles / seven volumes, with real covers, authors, summaries, sample readers, per-title choice, order summary, inline order form and mobile ordering bar. No copied ratings/testimonials or extra bundle discount.
- Catalogue prices are read dynamically (verified total ৳2,345; list ৳4,900). Owner confirmed free delivery for the full four-title set. Added authoritative backend eligibility, collection DTO/slug validation, shared cart free-delivery notice, EPS return routing and ordinary-cart preservation after collection payment. Partial selections use existing weight/zone shipping. Collection orders follow existing notebook exclusion policy. Existing Jahangir/Sahabi policies remain intact.
- Added `scripts/check-seerat-sunnah.cjs`: disposable local Mongo fixture exercises all 14 nonempty partial selections inside/outside Dhaka, full-set free delivery, current-price changes, invalid/mixed/duplicate choices, stock, order totals/cost snapshots, concurrent idempotent retries, EPS return routes, metadata and the existing Jahangir collection. New checks and existing Sahabi service regression pass. Snippet and preview-script syntax plus focused whitespace checks pass. API build passes; lint is still blocked by the existing all-source-files-ignored configuration.
- Actual compiled storefront verified in the in-app browser: four real editions/author names, sample PDF opens and closes, individual choice changes partial delivery, mobile layouts at 320/375/414/768px have no document overflow, and a disposable local COD order reaches the native confirmation with four lines, total ৳2,345 and free delivery. Standalone Chrome automation could not launch (timeout), so UI verification used the in-app browser instead.
- Local preview: `node scripts/check-seerat-sunnah.cjs --preview` (Node 20+) serves `http://localhost:3006/product-list?collection=seerat-sunnah`; all order writes use a named disposable local DB with courier/messages/payments stubbed. API_BASE is current origin `/api` on localhost/private/tunnel hosts and `https://apisub.amolbooks.com/api` in production. Pre-existing generated API bytes and unrelated user work are preserved. Not pushed or deployed.

## Collection intermittent load recovery (2026-12-04)

- Reproduced the owner's live “বইয়ের তথ্য লোড হয়নি” screen after the release. Live v2 metadata returns HTTP 200 with six entries and valid origin CORS; all six book records remain in the public catalogue. One parallel read observed HTTP 404 for ইসলামী আকীদা and আল-ফিকহুল আকবার, and subsequent identical reads returned HTTP 200. Clicking the live Retry button restored the complete collection without catalogue changes. The upstream cause of those intermittent responses remains unconfirmed; the observed frontend failure is its single-attempt Promise.all loader rejecting the entire collection on any failed read.
- Added bounded automatic recovery only to the collection's public GET helper: up to three attempts, delayed 350ms then 700ms, for temporary HTTP 404/408/429/5xx and network/JSON read failures. Successful reads are not repeated; other HTTP errors fail immediately, and persistent failure retains the manual retry screen. No automatic order/payment POST retries or new writes are introduced. API_BASE remains the local origin in preview and https://apisub.amolbooks.com/api in production.
- Added a regression with initial 404s for those same two books. It fails against eb22a492 and passes with the fix, showing six books without a manual retry, one call for unaffected products, exactly three attempts on persistent failure, and no cart/order writes. API build, full collection UI checks, full isolated collection checkout checks, snippet/script syntax and focused whitespace checks pass. Lint remains blocked by the pre-existing ignored-source configuration. Pre-existing generated API bytes and unrelated local work are preserved.
- Prepared the focused follow-up for the previously requested release push on codex/rollback-sunday-20260927. The live Retry button already recovers the current incident; the automatic recovery needs the new snippet activated via the normal safe pull and API restart. No production data, orders, payments, courier actions or customer messages were changed. Server/proxy-level diagnosis remains a separate unresolved question if the intermittent API errors recur.

## Ramadan five-volume add-on Git release (2026-12-04)

- Prepared the owner-requested focused release on codex/rollback-sunday-20260927: optional জিজ্ঞাসা ও জবাব ১–৫ খণ্ড, authoritative eleven-book checkout, explicit opt-in, amber selection card, Ramadan/free-delivery highlights, author portrait/name, hero savings and shorter descriptions. Only the related source, metadata, preview/check scripts and work-log entries are included; unrelated generated/UI files and another chat's work-log entry remain uncommitted.
- Release check caught immutable one-year caching on storefront assets. Published the changed landing metadata as abdullah-jahangir-books.v2.json and updated the landing/fixture/preview callers; v1 bytes and its homepage/SEO consumers are preserved. This gives returning visitors a new metadata URL without changing the older cached resource.
- Final verification passes: API build, collection UI checks, collection checkout checks, version/immutable-v1 assertions, script/snippet syntax and focused whitespace checks. Earlier Sahabi regression also passes. Lint remains blocked by the existing all-source-files-ignored configuration. Restored all pre-existing generated API file bytes after the build. API_BASE remains environment-aware, using https://apisub.amolbooks.com/api in production.
- VPS activation remains pending. Deploy this release's backend, snippet and v2 metadata together using AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh, then rebuild the API and restart amolbooks-api. Git push alone does not activate the site. No catalogue write, live order, payment, courier action or customer message was made.

## Ramadan wording and author portrait on the add-on (2026-12-04)

- Reworked the requested Bengali title as “আসন্ন রমজানের প্রস্তুতিতে, একই ফ্রি ডেলিভারিতে সঙ্গে নিন ইসলামিক প্রশ্নোত্তরের ৫ খণ্ড।” Ramadan appears as a separate lead-in, free delivery has a pale-green highlight, and ৫ খণ্ড uses bold green emphasis. The heading spans the card above the five covers. Partial selections explicitly say free delivery applies with the original six books, preserving the existing eligibility condition.
- Added the existing unchanged author portrait and full catalogue author name, ড. খোন্দকার আব্দুল্লাহ জাহাঙ্গীর (রহ.), beside the জিজ্ঞাসা ও জবাব title. Reuses the same versioned portrait URL as the page hero, with fixed dimensions and lazy loading; no new image asset or dependency. Prices, stock, opt-in selection and order/payment logic remain intact. API_BASE remains the local origin for preview and https://apisub.amolbooks.com/api in production.
- API build, existing collection checks (including selection and 320–1440px layout), snippet syntax and focused diff checks pass. Reviewed the rendered title/highlights/name and confirmed the portrait loads in the in-app browser. Lint remains blocked by the existing ignored-source configuration; pre-existing generated API files were restored after verification. Updated at http://localhost:3002/product-list?collection=abdullah-jahangir; not committed or deployed.

## Five-volume offer attention and opt-in design (2026-12-04)

- Redesigned only the existing জিজ্ঞাসা ও জবাব add-on: amber banner/background, warm border and book display, larger title/price, savings badge, and an outlined checkbox-style selection button with the extra amount. Explicitly labels the offer optional and says it joins the order only when selected. Selected state uses a visible checkmark and green confirmation; the same control removes all five volumes. Keeps the existing real covers, prices, delivery conditions, stock/load failures and checkout path. No compiled storefront/admin files or production data were edited.
- Kept explicit opt-in behavior: fresh selection is false, the main six-book CTA buys six, and only a deliberate click/keyboard selection (or a previously saved deliberate selection) includes the five volumes. Existing carts are never changed by viewing/choosing this direct-checkout offer. Expanded checks assert the actual server quote contains six original slugs before selection, eleven after selection, and six after removal; removal stays deselected on reload. Keyboard selection, checkmark/status, extra price, summary and control boundaries are covered.
- Verification passed: API build, check-jahangir-books.cjs, check-collection-checkout.cjs, script/snippet syntax and focused diff checks. Responsive checks cover 320/375/414/545/768/1024/1440px; selected/unselected styles were also reviewed in the in-app browser at 375, 587 and 1440px. Lint is still blocked by the existing all-source-files-ignored configuration. Restored pre-existing generated API file bytes after the verification build. API_BASE remains local origin in preview and https://apisub.amolbooks.com/api in production.
- Updated preview remains http://localhost:3002/product-list?collection=abdullah-jahangir, with the add-on left unselected for review. Test orders ran only in disposable fixture databases with mocked transports. Uncommitted and not deployed; activate the complete add-on source/snippet/metadata change together using the existing safe-pull/build/restart workflow.

## Abdullah Jahangir five-volume add-on (2026-12-04)

- Added optional জিজ্ঞাসা ও জবাব ১–৫ খণ্ড as one add/remove offer inside the existing order panel, before the customer fields, so the main Buy button exposes it. The original six books remain the default purchase. Shows five actual covers, current catalogue prices, savings, availability and an explicit delivery condition; selection survives reload. Missing add-on data/stock leaves the original collection available. No popularity claim or invented delivery deadline is used.
- Fresh public reads verified the five existing slugs and IDs: customer prices ৳142/179/156/156/156, total ৳789 (list ৳1,110; saving ৳321). Original six total ৳2,090; all eleven total ৳2,879 with delivery free. No catalogue record or price was edited. Prices and stock are still quoted server-side, with the existing stale-total, retry, stock, payment and purchase-tracking flow.
- Extended only the Abdullah Jahangir checkout allowlist to the five existing titles, maximum eleven distinct books, one copy each. Free delivery still requires all six original titles, not an arbitrary count of six; the add-on alone and partial original selections retain normal delivery calculation. Collection purchases remain excluded from notebook qualification. Sahabi collection validation/pricing and ordinary carts are preserved.
- Made the author/offer headline explicit, brought current list price/savings beside the hero price, collapsed the longer book-description paragraphs behind আরও জানুন, and removed the unsupported “today only” wording. Kept the existing samples, author photo/video, reviews, payment options and support link. API_BASE remains the current local origin for local/private/tunnel previews and https://apisub.amolbooks.com/api in production. No compiled storefront/admin files were hand-edited.
- Verification passed: npm run build; check-jahangir-books.cjs; check-collection-checkout.cjs; check-sahabi-series.cjs; snippet/script syntax and focused git diff --check. Added checks for optional default, all-five add/remove, totals/reload, stock/load failure, eleven-item HTTP validation/order/cost snapshots/Purchase payload, and no free delivery for one original plus five volumes. Browser tests cover 320/375/414/545/768/1024/1440px; final desktop/mobile layout and real-price total were also reviewed in the in-app browser. Lint still stops before checking files because the existing configuration ignores the entire source glob. Existing generated API files were snapshotted before the build and restored afterward to preserve pre-existing user work.
- Safe review preview is running at http://localhost:3002/product-list?collection=abdullah-jahangir using COLLECTION_CHECKOUT_PREVIEW=1 and the existing disposable-database harness. It seeds only public product/shipping data, serves collection product reads from that isolated snapshot, and routes any test orders exclusively to the sandbox; no live order/payment/courier/message is created. Preview tooling now includes all eleven catalogue titles. Work is uncommitted and not deployed. Deploy source, metadata and snippet together through scripts/vps-safe-pull.sh on codex/rollback-sunday-20260927, then rebuild/restart the API.

## Steadfast recovery HTTP error diagnostics (2026-12-04)

- Owner ran recovery for live #17125 and received “Steadfast lookup failed or timed out. Lock retained”; subsequent Send to Courier therefore still hits the existing lock. The exact VPS HTTP/network failure remains unknown because the first script discarded Axios error-response details. The Mongoose deprecation warning is unrelated.
- Reproduced a specific gap: Axios rejects HTTP 404 before the script inspects a valid JSON missing-invoice response. The recovery script now inspects that response and accepts HTTP 200/404 only with the same explicit API 404/missing-invoice checks. Authentication/server errors, bare HTML/route 404, existing parcels, uncertain network outcomes and changed orders remain locked. No blind unlock or rebooking was added.
- Failure diagnostics now print HTTP/API status and a credential-redacted message, or a safe network error code. Raw Axios config/headers are never printed; explicitly set the CLI's strictQuery option to suppress the unrelated warning. No application source changed; the follow-up needs only a safe pull and rerunning the recovery script, without rebuilding/restarting the API.
- Verification passes: the new regression failed against the first script, then passes including real Axios against a disposable local HTTP JSON-404 server, HTTP-404 dry run/apply, authentication/server/HTML failures, credential redaction, timeout diagnostics and all existing booking/recovery checks in scripts/check-steadfast-booking.cjs. API build passes; lint retains its pre-existing all-files-ignored failure. No live database, courier booking or message was changed locally. Preparing the focused follow-up for the previously requested push; live recovery still requires the VPS command output.

## Steadfast long-book-list rejection and booking-lock recovery (2026-12-04)

- Investigated the owner's eight-title order and exact “Order cancelled, already booked, or processing” error for invoice #17125. The attached Ihdah checkout lacks that guard; the deployed Sunday worktree contains it and its AGENTS.md requires all new work there. Verified the authoritative worktree/branch and preserved its existing compiled/UI work.
- Reproduced the supplied titles as a 256-code-point courier description. Added a 255-code-point cap to the shared Steadfast request only; full saved books, quantities, totals and printed Amolbooks invoices remain intact. Excess length is the likely initial rejection, not a live-confirmed provider diagnosis.
- Single and bulk sends now await booking and require a successful response with a consignment ID. Provider field errors are readable. Only explicit HTTP/API 400/422 known-field validation rejects release that attempt's exact lock; duplicate-invoice errors, timeouts, malformed responses and server errors retain it. Compare-and-set release preserves newer claims, saved consignments and cancellation protection. Other couriers are unchanged.
- Added scripts/recover-steadfast-booking.cjs: dry-run by default, checks one invoice against Steadfast, and permits --apply only for an old eligible lock with an explicit missing-invoice response. It never books a parcel and changes only that unchanged lock. scripts/STEADFAST_BOOKING.md documents the exact #17125 check/recovery commands and deployment path. The live order has not been inspected or unlocked from this workspace.
- Verification passed: API build, scripts/check-steadfast-booking.cjs, existing scripts/check-courier-schedule.cjs and scripts/check-guest-orders.cjs, script syntax and focused diff checks. New fixtures cover the exact 256-character list, preserved order/COD data, explicit validation with corrected retry, duplicate/server/timeout/malformed results, concurrent clicks, changed-claim/saved-parcel preservation, both admin update callers and fail-closed invoice recovery including dry run, stale/new locks, changed state and unchanged other fields. Lint still fails before checking files because the existing configuration ignores the complete source glob. No dependencies, uploads, production data or live messages changed; invoice 17125 appears only in the disposable local fixture. Release prepared on codex/rollback-sunday-20260927 for the owner-requested push. Production deployment and recovery of live #17125 remain pending.

## Resume uploaded backup after retention failure (2026-12-03)

- VPS now authenticates successfully with the automatically created scoped S3 key. The initial run subsequently failed in phase `retention`, after Restic returned a completed snapshot and recorded its ID/last_backup_at. The exact Backblaze cleanup error remains unknown because the old runner discarded provider output. No claim that cloud retention, read-back or scheduling has passed is made.
- Added installer `--resume` and a guarded retry-retention operation. It requires an eligible post-upload phase, the recorded host/tag snapshot still present and younger than 48 hours, then retries seven-day retention and normal repository/MongoDB read-back before enabling initial timers. It does not repeat the database export/upload; a failed/partial upload cannot use an older snapshot to bypass the guard. Existing normal daily behavior and encryption credentials are preserved.
- Restic failures now report command/phase and redacted provider details, masking B2 credentials, encryption password and configured MongoDB password. Corrected the false “No retention is run” message on cleanup failure, print the completed upload before cleanup, and print/persist stage transitions to avoid displaying stale failures during a new operation. `forget --prune` now receives the same disk monitoring as standalone pruning.
- Verification includes real Restic 0.12.1 encrypted upload, retry on the actual recorded snapshot, MongoDB/file restore and seven-day history retention, plus error redaction, failed-upload/missing/stale snapshot guards, resume installer ordering and disk monitoring. API build passes; lint retains its pre-existing ignored-glob failure. Actual cloud cleanup still requires the owner to run --resume and return its now-visible error if it fails. Unrelated work remains unstaged.

## A Woman From Desert listing (2026-12-03)

- Owner requested the missing As Sunnah title using its Rokomari URL and confirmed matching the retailer's price: list ৳40, customer ৳28. Prepared data/new-books/a-woman-from-desert with supplier cost ৳19.20 under the owner's 52% discount rule and existing import quantity default 20. Existing Dr. Khondaker Abdullah Jahangir author, As Sunnah publisher and ইসলামে নারী category are linked. Public catalogue (515 published products) and a separate all-status title/English-title/ISBN check found no duplicate.
- Verified English paperback, 32 pages, ISBN 9789849328278 and the listed 2021 edition against the supplied retailer/publisher. Included the complete publisher cover compressed to 63,824-byte WebP, original Bengali description and search metadata, with source URLs/checksum in manifest.json. No retailer reviews/ratings or sample PDF copied. Fixed the importer's hardcoded Bangla language using an optional book.language field; existing packages retain Bangla by default.
- Real importer/schemas in a disposable isolated MongoDB pass exact price/cost/stock/language/specification checks, existing author/publisher linkage, cover integrity, canonical/Book offer metadata, dry run, duplicate-safe published rerun and preservation of unrelated records. Existing 87-book Sattayon import checks and API build pass. Lint remains blocked by its existing all-files-ignored configuration. No GTM/API_BASE changes. Authenticated production import is still required; local fixture checks do not create a live product. Runtime uploads, dependencies, compiled output and unrelated work remain unstaged.

## Backblaze master-key repair (2026-12-03)

- VPS setup repeatedly failed at S3 initialization with `Malformed Access Key Id`. Direct native authentication succeeded and identified the stored key as the master/account key, which Backblaze's S3 interface does not accept. Manual replacement did not resolve the reported error; no first successful cloud backup is confirmed.
- Added `scripts/repair-backups.py`: authenticate saved credentials, detect master keys, locate the exact existing backup bucket and create a bucket-restricted standard key through Backblaze's API. It copies the returned credentials internally, verifies Restic repository initialization/open/read-back before saving them, preserves the encryption password and all other settings, keeps the original config root-only and revokes only a newly created unused key if verification fails. Standard keys are tested without replacement; unexpected bucket/prefix/region is rejected. Errors redact credentials and tokens. After verification it runs the normal upload/read-back-gated installer, preserving daily 03:30 Dhaka scheduling and seven-day retention. Suppressed the expected missing-timer diagnostic during first setup.
- Seven repair checks pass, including automatic key scope, save-after-verification, rollback/revocation, secret redaction, stale environment removal, installer ordering/error propagation and real encrypted Restic initialize/reopen/wrong-password preservation. Verified with official checksum-checked Restic 0.12.1 (matching the VPS) and local 0.20.0. The existing nine-check backup suite and actual MongoDB/file restore pass with both versions; API build passes; lint retains its pre-existing all-files-ignored failure. No live B2 credentials or server access are available locally; actual B2 upload/timer activation remains to be confirmed by running the pushed repair on the VPS. Unrelated compiled outputs remain unstaged.

## Defer package-triggered restarts during backup setup (2026-12-03)

- Owner encountered Ubuntu's needrestart checklist with MongoDB/nginx selected while installing Restic. Advised clearing all selected services and choosing OK to defer restarts until a maintenance window after backup verification.
- Scoped NEEDRESTART_MODE=l and DEBIAN_FRONTEND=noninteractive to the installer's single apt-get install command. This defers needrestart prompts/automatic service restarts for that operation without changing global update policy. Added a regression guard and documented the current-screen recovery. Backup schedule, seven-day retention and credentials are unchanged.
- Backup regression/shell syntax and API build pass; lint retains its existing all-files-ignored failure. This does not alter the already-running remote installer; the owner must dismiss the current prompt as instructed. No services were restarted locally or remotely by this change.

## Seven-day-only backup retention (2026-12-03)

- Owner requested backups only for the last seven days. Changed retention to a rolling seven-day window after each successful fresh backup, removing the daily-count/monthly archival rules. Pruning now follows that retention operation immediately; current snapshots retain any shared data they still need. The daily 03:30 Asia/Dhaka schedule is unchanged.
- Updating an installed setup now takes one fresh backup before applying the tighter retention, while preserving encryption credentials and any already-running backup. Failed/partial uploads still never expire older recovery points. Backblaze hidden versions remain subject to the separate bucket lifecycle policy, documented in the recovery guide.
- Verification: actual encrypted Restic history with synthetic 30-day, 8-day and 2-day points proves old copies expire even when fewer than seven backup days exist, recent copies survive and other backup sets remain untouched. All nine backup checks, actual MongoDB/file restore, installer-update fixtures, syntax and API build pass; lint retains its pre-existing ignored-glob failure. VPS activation requires the Sunday safe pull and rerunning the backup installer; no live storage was modified locally.

## Daily Backblaze schedule (2026-12-03)

- Owner changed the requested frequency from hourly to daily. The backup timer now runs once per day at 03:30 Asia/Dhaka, with persistent catch-up after downtime. Retention keeps 30 daily and 12 monthly recovery points; the hourly retention rule is removed. Weekly maintenance remains separate.
- The installer now updates an already-enabled hourly installation: it copies the reviewed runner, rewrites/reloads/restarts only the backup timer and preserves the existing credential/encryption configuration. Any running backup service continues. Fresh installations retain first-upload/read-back gating. Existing Healthchecks checks should be changed to a 24-hour expected period; docs now reflect that and the daily recovery window.
- Verification: backup tests include executing the existing-install Bash update path against isolated command/filesystem fixtures, preserving an existing password and checking the actual daily timer text/new runner without restarting a backup or requesting credentials. Full encrypted Restic/MongoDB/file restore regression, script syntax and API build pass; lint retains its existing ignored-glob failure. Live VPS schedule activation still requires safe pull and rerunning sudo bash scripts/install-backups.sh. Unrelated report work remains unstaged.

## Automated Backblaze backups (2026-12-03)

- Prepared the owner's private Backblaze destination amolbooks-backups-shohan-2026 / s3.us-east-005.backblazeb2.com using Restic's S3-compatible backend under amolbooks/. No credentials were requested in chat, no Backblaze upload was made locally and no live database/site process was changed.
- Added scripts/install-backups.sh and a separate root-only Python runner. Hidden terminal prompts save scoped B2 credentials, a user-chosen encryption password and an optional Healthchecks ping URL in /etc/amolbooks-backup/config.json (600). The password must be retained outside the VPS. The installer uses Ubuntu/Debian packages, validates the existing production DB settings and enables systemd timers only after a first successful upload, repository check and MongoDB-dump checksum read-back. Existing active installations/passwords are retained on rerun.
- Hourly backups include a DB-specific BSON dump, all uploads/static pages, deployed source/compiled API/UI/admin, .env and available nginx/TLS/Mongo/service/cron/PM2 recovery configuration. Reinstallable dependencies/caches, old snapshots, logs, shell history and personal SSH/AWS material are excluded. Symlinked upload/build targets are covered. Free-space monitoring reserves 1 GiB; exports use one collection worker. No production write lock, replica-set change, application restart or migration is added.
- Keep 24 hourly / 30 daily / 12 monthly recovery points; weekly pruning and a rotating quarter-repository data check share a local lock. Failed/partial uploads do not trigger retention. Root-only status records separate backup, read-back and maintenance timestamps. Optional Healthchecks start/success/failure signals contain no customer data; without a ping URL external alerts remain unconfigured. Monitoring outages do not stop backups.
- scripts/BACKUP_RECOVERY.md documents scoped-key permissions, B2 hidden-version lifecycle/costs, encryption-key custody, installation, monitoring and fresh-server recovery. Live logical dumps are not transaction-consistent across collections during writes; strict point-in-time recovery requires a separate topology/permissions review. This is not immutable/ransomware-proof storage because the VPS holds a scoped write/delete key. DNS/GTM account settings remain external.
- Verification: real local Restic encryption/upload/read-back plus actual mongodump/mongorestore into uniquely named disposable fixture DBs preserve products/orders, stock/prices, covers/PDFs/static pages and .env, while excluding dependencies/SSH material. Safety checks cover invalid/nonproduction config, file modes, credential-safe failure output, partial uploads, retention guards, disk reserve, mounted uploads, timestamp compatibility and timer gating. Python/shell syntax and API build pass; lint remains blocked by its existing ignored-glob configuration. Actual B2 connectivity, Linux service execution and full fresh-server disaster recovery remain pending the owner's VPS installation/test.
- Only backup files and this new documentation section belong to this release. Existing uncommitted publication-report source/snippet/font/preview changes and their CURRENT_WORK entries, compiled output, dependencies, uploads and ISBN work are preserved.

## Compact mobile orders and copy confirmation (2026-12-03)

- Owner requested smaller mobile cards for queues of fifty orders and visible feedback after copying. Below 768px, each order now starts collapsed with its order number, Steadfast ID, book count and gross profit. View details expands the existing book list and four financial tiles; Hide details collapses it. Expanded orders remain open across report refreshes. Desktop retains its table. No financial, report-scope, supplier-message or PDF logic changed.
- Successful copying shows a green Copied ✓ button with a brief pulse, then restores Copy text after 2.2 seconds. Repeated clicks restart feedback. Reduced-motion users retain the color/text confirmation without animation. Clipboard failure selects the message and shows Select & copy instead of claiming success. API_BASE remains same-origin /api on local hosts and https://apisub.amolbooks.com/api elsewhere.
- Focused report regression checks pass with fifty matching orders, compact/expanded six-book cards at 320/375/390/545px, keyboard toggling, refresh preservation, no horizontal overflow, desktop restoration, successful/failed copying and reduced motion. Existing money, scope, permissions, PDF and WhatsApp checks pass. API build and scoped whitespace/script syntax checks pass; lint retains the existing all-files-ignored configuration failure.
- Reloaded the actual localhost:3003 Codex browser preview and verified DEMO-007 collapses to about 108px, opens its complete details, and closes again. Clicking Copy text visibly produced Copied ✓ with the green background and pr-copy-success animation. Work remains on the Sunday rollback branch; no deployment or live message occurred.

## All-dates In Review supplier report (2026-12-03)

- Owner confirmed the report must include every currently In Review order for a publication, even when orders span several days. All In Review — all dates is now the default scope; Single day exposes an optional Dhaka creation-date input. The native order list's separate date/search/payment filters do not silently restrict supplier procurement. Source, snippet, copy text, PDF and financial totals all use the same selected report scope.
- Omitting date from POST /api/order/publication-report and /pdf queries all dates; supplying a valid YYYY-MM-DD retains the previous one-day behavior. Empty/null/malformed dates are rejected rather than silently broadening scope. All-dates JSON returns date:null, supplier text explicitly says all dates, and PDF filenames use supplier-orders-all-in-review.pdf. Canonical full six-book bundles remain first in the supplier message even when older partial selections are returned first chronologically. No money rules or data writes were added.
- Extended the disposable localhost:3003 demo to twenty matching As Sunnah orders across three dates, plus one other-publication order and a delivered order to demonstrate exclusion. Default native list dates are blank. All-dates totals: 20 orders / 62 books, merchandise revenue 21,855 BDT, Sale Price basis 31,560 BDT, estimated supplier cost 15,148.80 BDT, gross profit 6,706.20 BDT. Single day still gives the previous 11 orders / 53 books. The banner clearly identifies sample orders and synthetic courier IDs.
- API build and focused MongoDB/guarded HTTP/Chrome checks pass. Added coverage for all-date boundaries/status/publication exclusions, two new orders entering a report, a delivered order leaving it, default all-date UI even with native date filters, optional-day switching, strict bad-date validation, all-date PDF attachment downloads and previous one-day behavior. Existing calculations, copied message, WhatsApp draft, font/PDF, desktop table and mobile card checks still pass. Formatting and scoped whitespace checks pass; lint remains blocked by its existing all-files-ignored configuration.
- Verified in the actual Codex browser: default All dates reports 20 orders / 62 books; Single day reports 11 / 53; returning to All dates restores 20 / 62. Downloaded supplier-orders-all-in-review.pdf to the user's Downloads folder, rendered both PDF pages and visually inspected the all-date scope and grouped content. Left All In Review — all dates selected in the preview. Work is on codex/rollback-sunday-20260927; no production deployment, production data change or live message occurred.

## Mobile publication report cards (2026-12-03)

- Owner selected the cramped mobile report rows. Changed only the tracked report snippet and its focused browser checks on the authoritative Sunday rollback branch. Below 768px, report rows become individual cards with full-width order/Steadfast ID headers, readable numbered book lists, separate quantity/Sale Price metadata, and four labeled financial tiles in a two-column grid. Gross profit has a subtle purple highlight. All values remain visible without truncation or sideways scrolling; the desktop comparison table remains intact.
- Reused the same table/data/DOM for desktop and mobile, with scoped styles overriding the native page's generic column hiding and ellipsis rules. Column header semantics are retained with a visually hidden mobile header and explicit table/header roles. Book names and IDs remain text-safe. No calculations, supplier text, PDF or WhatsApp behavior changed. API_BASE remains local-origin /api for localhost/127.0.0.1 and https://apisub.amolbooks.com/api elsewhere.
- Focused MongoDB/HTTP/Chrome report checks pass, including the existing calculations/copy/PDF/WhatsApp checks plus card layout at 320/375/390/545px, full-width titles, four visible metric labels, no amount clipping or horizontal report overflow, and desktop table restoration. Visually inspected the card screenshot. Reloaded the actual user browser and confirmed the six-book DEMO-001 card is 419px wide with a 389px book area and all 2090/3020/1449.60/640.40 financial values visible, then left that card in view.
- API build passes. Lint is still blocked by the existing all-files-ignored configuration. Scoped whitespace and script syntax checks pass. The local demo remains on localhost:3003; no production deployment or data change was performed.

## Readable supplier message and real PDF download (2026-12-03)

- Owner found the grouped supplier message hard to follow and Print / PDF unresponsive. Reproduced the print failure in the actual Codex in-app browser: the old popup/print action produced no PDF download or usable print dialog. Kept all work on the authoritative Sunday rollback branch.
- Reworked supplier text into a Bengali header/date/order-and-copy count, numbered sections, explicit full six-book bundle/set counts, per-set contents and clearly labeled Steadfast ID lists. Partial selections each have an independent book list and courier ID. Full bundles are recognized only by the existing canonical six collection slugs for As Sunnah, rather than any arbitrary six products; multiple sets per ID are counted. Copy, WhatsApp draft and PDF share the same supplier sections. Book prices and internal financial totals remain outside the supplier output.
- Replaced popup printing with Download PDF. Added admin/super_admin guarded POST /api/order/publication-report/pdf returning an actual application/pdf attachment. Uses the already-installed PDFKit and a tracked Google Fonts Noto Sans Bengali font plus OFL license under gtm-snippets/assets/fonts, with no npm dependency or system-font requirement. PDF layout keeps reasonably sized sections together across pages. The user can print/share the downloaded PDF in a PDF viewer. Invalid dates, unauthorized staff and empty/unshareable reports are rejected by the PDF route.
- Updated and restarted the disposable localhost:3003 demo. In the actual Codex browser, verified the eight-set/partial-order wording and clicked Download PDF successfully: the browser saved /Users/sifatulalamshohan/Downloads/supplier-orders-2026-12-03.pdf. Also generated output/pdf/as-sunnah-demo-2026-12-03.pdf from the real guarded demo route and rendered its full page; Bengali text, labels, all eleven IDs, spacing and section boundaries are readable. The demo uses verified prices and synthetic orders/IDs; no live message or production write occurred.
- API build, isolated report MongoDB/HTTP/Chrome regression checks and existing order-publication checks pass. Regression coverage now verifies canonical full-bundle headings, separate partial selections, PDF permissions/date/empty-report validation, Content-Type and attachment headers, real file downloads with Bengali font embedding, no popup, clipboard/WhatsApp equivalence, and mobile layout. Rendered both the eight-bundle fixture PDF and complete 11-order demo PDF and visually inspected them. Lint retains the pre-existing ignored-glob failure. The font binary/license must accompany this feature on deployment; no commit, push or deployment was performed.

## Six-book set reconciled to verified Sale Prices (2026-12-03)

- Owner confirmed the six-book set totals ৳3,020 before customer discount and costs ৳3,020 × 48% = ৳1,449.60 (৳1,450 as a whole-taka payment). The remaining visible mismatch was the disposable preview's illustrative product prices totaling ৳3,450, rather than the current catalogue's actual ৳3,020. The report's 48% cost formula did not need another change.
- Read the six public catalogue records without writes and verified Sale Prices in collection order: রাহে বেলায়াত 550, হাদীসের নামে জালিয়াতি 540, পোশাক/পর্দা/দেহ-সজ্জা 360, ইসলামী আকীদা 550, এহ্ইয়াউস সুনান 540, আল-ফিকহুল আকবার 480. Corresponding customer prices are 336, 378, 249, 410, 360 and 357, totaling ৳2,090 exactly as the supplied screenshot. The read-only verification is stored under `tmp/publication-report-live-price-read.json` (no secrets/customer data).
- Replaced the preview's illustrative prices with these verified values, removed intentional old-price mismatches from the visible demo, and set complete-set delivery to zero to match the screenshot. Partial selections retain their sample delivery charge. Real catalogue, original local DB and production records were not changed. Whole-set rows now visibly show ৳2,090 revenue / ৳3,020 Sale Price total / ৳1,449.60 cost / ৳640.40 estimated gross profit. At an actually paid rounded supplier amount of ৳1,450, the corresponding gross profit is ৳640. The report retains two-decimal computed estimates rather than silently rounding payments.
- Added `baseSaleTotal` per order and for the whole report, a Sale Price total card/column, and each book's unit Sale Price in the private financial table. Supplier copy/PDF text still contains only book names, quantities and courier IDs. This makes the calculation's input visible for review. Eleven current-day As Sunnah demo orders / 53 books now give ৳18,453 merchandise revenue, ৳26,700 Sale Price basis, ৳12,816 cost and ৳5,637 gross profit; the preview seed asserts those totals and the exact full-set case.
- Rebuilt the Sunday branch API, restarted the disposable localhost:3003 preview and reloaded the actual Codex browser. Verified DEMO-001's six unit prices, 3020/1449.60/640.40 row and daily totals in the visible UI. Expanded isolated regression coverage to eight sets at these actual prices: total cost ৳11,596.80 and per-set profit ৳640.40. API build, full publication-report MongoDB/guarded HTTP/Chrome checks, formatting and scoped whitespace checks pass. Lint retains its existing all-files-ignored failure. Work remains on `codex/rollback-sunday-20260927`; no deployment or live message was performed.

## As Sunnah Sale Price cost correction (2026-12-03)

- Owner clarified the supplier basis is the product's Sale Price field before customer discount: ৳550 less a 52% discount gives ৳264 supplier cost; at ৳336 customer revenue, gross profit is ৳72 before expenses. Implemented on `codex/rollback-sunday-20260927` in the authoritative Sunday worktree.
- Reproduced the wrong-source bug with a catalogue Sale Price of 550, old regularPrice 1000, customer sale 336 and saved cost 286: the report previously returned 480 from regularPrice. Ordinary books now use the current product Sale Price, like bundle components already did. No fallback to order regularPrice, after-discount sale or saved cost is allowed. Missing/deleted catalogue prices make cost/profit unavailable while still retaining supplier names/IDs. The report still performs no product/order cost writes. Other stored data and order snapshots are retained.
- Renamed report item metadata to `baseSalePrice`; formula text and usage notes explicitly name product Sale Price before customer discount. All As Sunnah books use 52% off that basis. The shared publicationCost helper already calculates 48% correctly and needed no modification.
- Updated the disposable demo so DEMO-009 has product Sale Price 550, old regularPrice 700 and old cost snapshot 286, yet visibly shows ৳336 sales / ৳264 supplier cost / ৳72 profit. Restarted and reloaded the localhost:3003 preview; verified those exact values in the real Codex browser. Illustrative day totals are now ৳18,646 revenue, ৳14,712 supplier cost and ৳3,934 gross profit for the same 11 orders / 53 books. Production records and the original local database are untouched.
- API build and the focused isolated MongoDB/guarded HTTP/Chrome publication-report regression checks pass, including the exact 550→264 and 336→72 case, differing snapshots, all-book quantities, bundles and missing prices. Preview seeding asserts its exact totals and example. Formatting and scoped whitespace checks pass. Lint remains blocked before checking files by the existing ignored-glob configuration. No commit or deployment performed.

## Daily publication report and populated Sunday preview (2026-12-03)

- Owner requested work on the authoritative Sunday rollback branch. Reused `/Users/sifatulalamshohan/.codex/worktrees/rollback-sunday/Amolbooks-local` on `codex/rollback-sunday-20260927` and attached it to this chat. Ported only this report's controller/service, snippet, usage notes and regression check; registered the controller/service/Publisher model in OrderModule. Extended the branch's existing scoped order-list request hook and shared-sidebar middleware without replacing its gift/staff/sidebar work. Existing uncommitted generated files and the older checkout's work remain intact.
- Added the daily report for In Review plus publication plus one Dhaka creation date. All matching pages contribute selected-publisher books, quantities and Steadfast IDs; identical sets group into copyable supplier text and Print / PDF. Mixed publishers, bundle components and quantities, current product Sale Prices, missing data and order-level discount allocation are handled. As Sunnah's estimated cost is 48% of the product Sale Price before customer discount (52% discount), and per-order/daily gross profit excludes shipping, packaging, payment fees, ads and returns. The protected report endpoint accepts only admin/super_admin JWTs. Supplier copy/PDF excludes customer details and financial figures. No order, stock or price writes occur in the report.
- WhatsApp follows the owner's confirmed prefilled-sharing choice: draft to +880 1730-747001, then the user presses Send. Automatic sending is not included. Recognizes the actual `Steadfast Courier` provider label as well as legacy `steadfast` records; previous short-label-only logic would have incorrectly blocked sharing valid orders. API_BASE uses the local origin on localhost/127.0.0.1, otherwise https://apisub.amolbooks.com/api. Report table cells explicitly remain visible when native mobile styles hide other admin-table columns; horizontal scrolling contains the five-column financial table.
- Populated, auto-opened preview: `http://localhost:3003/upload/static/custom-orders.html`. Uses the Sunday branch's compiled report controller/service and order-filter service against a disposable MongoDB on 127.0.0.1:27045 (`publication_report_preview`). The visible LOCAL DEMO banner, [DEMO] publisher, DEMO order numbers, illustrative prices and synthetic 900000xxx courier IDs distinguish it from real orders. Eight six-book sets plus the three individual-book selections give 11 matching orders / 53 books, ৳18,646 merchandise revenue, ৳14,712 estimated supplier cost, and ৳3,934 gross profit after the Sale Price correction documented above. One other-publication and one previous-day record demonstrate filtering. JWT is injected only by this temporary preview server; the real app's authentication stays intact. Verified in the actual Codex browser with the As Sunnah dropdown, date, grouped text, enabled buttons, order rows and expected totals visible.
- Local preview runner is `tmp/preview-publication-report.cjs` (untracked, excluded from release); run with the Codex bundled Node 20 runtime. It starts only the required report/publisher/filter paths, does not construct OrderService or start its scheduler/courier/WhatsApp/payment services, and blocks order writes/external API actions. Credentials, production databases and the pre-existing local database are untouched by this demo. Cleanup closes its server/MongoDB and removes only its own disposable database directory. The older full development server remains separately on port 3000; use port 3003 for this populated Sunday-branch demo.
- API build and the new `scripts/check-publication-report.cjs` plus existing `scripts/check-order-publication.cjs` passed with bundled Node 20 and Playwright; system Node 16 cannot run Playwright. Report coverage includes eight six-book sets, actual provider label, all-page scope, Dhaka boundaries, mixed publishers, bundles, preserved snapshots, gift costs, missing values, permissions, clipboard, exact WhatsApp draft, Bengali PDF and desktop/mobile layout. Browser report calls exercise the real guarded controller. Preview seeding asserts the expected counts and money totals, and all served inline scripts parse. Lint retains the existing all-files-ignored configuration failure. No commit, push, production deployment or live message was performed. Usage: `gtm-snippets/PUBLICATION_REPORT.md`.

## Amol Books category and homepage priority (2026-12-01)

- Confirmed রবের সাথে আলাপন is now live/published with the expected Amol Books publisher, two topic categories and quantity 20. Existing curated sorting could leave it off the first category page; the homepage's indefinite session cache could retain a pre-import catalogue. A regression fixture also reproduced a missing prayer-shelf title when equivalent Bengali category names used different Unicode forms.
- Default storefront lists now place Amol Books publications first, newest first within that group, before pagination. Other publishers retain their existing priority/newest ordering. This is computed in the product aggregation; no stored priorities, stock, products or publisher records are modified. Searches and explicitly selected price/sales sorts retain their behavior.
- Topic homepage shelves still include only relevant books and now order their Amol Books titles newest first. Category matching normalizes Bengali Unicode; publisher matching recognizes the canonical Bengali publisher and English labels/slugs. Fetches include createdAt, and the separate own-title request fetches newest first so zero-sale new books reach the homepage. The existing popular shelf's explicit pins/sales order remains intact.
- Replaced the indefinite homepage session cache with a versioned five-minute cache, including expiry of the in-memory promise and reset of stale shelf picks. API_BASE is unchanged: same-origin /storefront-catalog on Amolbooks/local hosts, https://apisub.amolbooks.com/api elsewhere. No compiled UI or admin files edited.
- Verification: reproduced the prayer-shelf omission before fixing it; actual shelf renderer now places raber-sathe-alapon first ahead of older Amol Books and other publishers. Cache fresh/expired reuse checks pass. Real ProductService/disposable local MongoDB checks prove publisher/newest ordering before pagination, category/draft filtering, preservation of explicit price sorting and zero database mutations. Homepage, list sorting, catalogue routing and full search regression checks plus API build pass; lint remains blocked by its existing all-files-ignored configuration.
- VPS activation requires the Sunday safe pull, API build and PM2 restart. No data import or priority-migration command is needed. Runtime uploads, unrelated compiled output/dependencies and existing ISBN work remain unstaged.

## Raber Sathe Alapon product (2026-12-01)

- Prepared the owner's new Amol Books title রবের সাথে আলাপন — যে সালাতে হৃদয় জাগে in data/new-books/raber-sathe-alapon using the supplied cover/manuscript. Explicit MRP ৳800, customer price ৳430 (fixed ৳370 discount), cost ৳120 and earlier stock preference 20. Linked existing publisher and two relevant categories; supplied translator and 295-page manuscript count. No binding or Bengali ISBN inferred. New cover title and owner pricing take precedence over older working titles/৳650 inside the source manuscript; sample contents remain unchanged.
- Complete cover compressed to 29 KB WebP. Public preview is exactly manuscript PDF pages 14–30 inclusive (17 pages), losslessly optimized/linearized to 355 KiB. All 17 pages preserve source text and media boxes and were rendered/visually checked. Rejected a smaller Ghostscript version because it changed extracted Bengali characters. Full manuscript is not packaged/published. Author bio verified against Bassam Saeh's own site; named publisher-profile portrait compressed to 4.8 KB WebP. Provenance/checksums in package manifest.
- Added original Bengali description, English search name, concise SEO title/description and relevant keywords. Existing import-books.cjs now accepts optional per-book seoTitle/seoKeywords while retaining the old title fallback and all duplicate/upload guards. Existing storefront renderer supplies canonical, social cover and Book/Product offer data; no API/storefront/GTM source or API_BASE change.
- Verification: disposable local MongoDB exercise of the actual importer passes exact retail/sale/cost/quantity, dry run, author bio/photo and PDF linkage, published import, duplicate-safe rerun and unrelated-record preservation. Actual SEO renderer checks pass for title/canonical/meta/OG/Book price/in-stock state and omission of unverified ISBN/ratings. Product SEO regression, the existing 87-book Sattayon importer regression and API build pass; lint still fails before linting due to the existing ignored-glob configuration.
- Live publication subsequently confirmed read-only on 2026-12-01: slug raber-sathe-alapon is published, quantity 20, with the expected publisher/categories. No authenticated VPS session is connected; the owner completed the production import. The README retains the duplicate-safe import commands for reference. Existing compiled changes, uploads, dependencies and unrelated ISBN work remain unstaged.

## Sahabi public URL (2026-12-01)

- Confirmed the previous landing page commit a52fbde6 is on remote codex/rollback-sunday-20260927, but absent from origin/main. A normal main pull does not deploy it. Continue using only the authoritative Sunday worktree/branch.
- Changed the public URL to https://www.amolbooks.com/sahabi-series, as accepted by the owner. Added it to the storefront route policy, backend document response and SPA metadata refresh. Both new/trailing-slash URLs and the old product-list?collection=sahabi-series link render the collection with the clean canonical/share URL. WhatsApp shares and failed/pending/cancelled EPS return links use the new URL; successful-order URLs retain their existing collection marker.
- The compiled Angular router still boots its known product-list route through a scoped GTM URL adapter, then restores the public path after its native host mounts. Legacy links canonicalize the same way; order/payment parameters, attribution query parameters, hash and Angular history state survive. Back navigation maps to the native route before Angular handles the event. No compiled UI files are edited; API_BASE remains local-origin for preview and https://apisub.amolbooks.com/api in production.
- Verification: API build, the extended isolated Sahabi checkout/route checks, storefront SEO/title-sync/HTTP checks and SEO routing regressions pass. Lint is still blocked by the existing ignored-glob configuration. Browser verified direct load, refresh, legacy links and tracking parameter retention, normal book-list navigation/back, all five books and ৳1,250 total, clean canonical/title, no overflow and visible order form on localhost:3006/sahabi-series. No order was submitted. The preview now serves the five previously verified catalogue records from its disposable local DB, avoiding intermittent live-proxy 404s during repeated navigation; other preview catalogue reads retain their normal proxy.
- Activation still requires the VPS safe pull with AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927, API build and PM2 restart. No production or nginx change was made locally. Unrelated compiled changes, uploads and dependencies remain unstaged.

## Sattayon catalogue import (2026-11-30)

- Prepared 87 eligible listings from the publisher's complete 70-product Rokomari catalogue, both Wafilife publisher pages, all 67 official publisher entries and the owner's shared Drive assets. Excluded এক নজরে কুরআন (449989), including from mixed collections. Includes separately priced sets and multi-copy offers. Skipped already-existing ডাবল স্ট্যান্ডার্ড ২.০; public comparison found no other matching listings; the VPS importer rechecks at execution.
- Every listing has an original Bengali description, verified MRP/customer sale price, explicit cost MRP × 57% (43% wholesale discount, two decimals), quantity 20, cover, sample PDF, author/category references and available physical specifications/ISBN/translators. Existing canonical author aliases and categories are reused. Prepared 20 new profiles, six verified portraits and one verified team logo and eight missing categories. Owner approved blank photos for the 13 remaining profiles, listed in the package README/review. Publication-based introductions are identified where personal biography was unavailable; no portraits/biographical details were fabricated.
- Publisher covers compressed to WebP; cropped two wraparound covers to their front panels; combined actual covers for thirteen Sattayon-only collections. Wafilife supplied the two missing previews (প্রচেষ্টা / বিশ্বাসের স্বাধীনতা). All 87 listings have previews. Standalone samples shrink from 112.3 MB of source PDF/images to 53.9 MB (52.0%); shared files deduplicate repeated offers. Sample page counts preserved and 48 representative pages rendered/checked, including Arabic, illustrated children's series and all three ঘ্যাচাং parts. Source credits retained. The planner preview uses publisher-provided page images. Corrected retailer author errors for নবিজির পরশে / পরিমিত খাবার গ্রহণ against official/printed publisher credits; no David Hyndman profile is created. Mixed-publisher retailer sets are omitted. Human review: data/new-books/sattayon/REVIEW.html; CSV and source/checksum/size manifest alongside.
- Extended the existing scripts/import-books.cjs with explicit --publish (other sets still default to draft), per-set categories, normalized title/English title/slug/SKU duplicate guards, price/quantity/completeness validation and asset collision preflight. Existing catalogue entries and uploads remain unchanged. No API/storefront source or GTM API_BASE change.
- Verification: disposable scripts/check-sattayon-import.cjs passes all 87 published records, exclusion, cost/retail/customer values, stock, references, entity/upload preservation, dry-run, conflicting-file rejection, rerun/renamed duplicate handling and retained default draft behavior. API build passes; lint remains blocked by the existing ignored-glob configuration. Unrelated compiled changes, local uploads/dependencies and ISBN work remain unstaged.
- Not imported on the live VPS: no authenticated VPS session is configured. After safe pull from codex/rollback-sunday-20260927, run node scripts/import-books.cjs sattayon --publish for a dry run, then repeat with --apply. Data/script-only import needs no service restart. The package README contains exact safe deployment commands and the missing-photo list.

## Sahabi landing-page release (2026-11-30)

- Prepared the requested release on `codex/rollback-sunday-20260927`: five existing Ihdah books, ৳1,250 complete-set checkout with free delivery, sample PDFs, verified ratings/excerpts, larger hero covers and the owner's final source-label cleanup. Stage only this task's 15 source/snippet/asset/check/documentation files; unrelated compiled changes, uploads, local dependencies and ISBN work remain local.
- Final isolated `scripts/check-sahabi-series.cjs` passes, including the final rating renderer, all partial/full offer cases, idempotent checkout, gift exclusion, payment return links and existing-collection behavior. API build and focused whitespace checks pass; existing lint ignore configuration still blocks linting.
- VPS activation: in `/home/amolbooks`, run `AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh`, then `cd api`, `npm run build` and `pm2 restart amolbooks-api`. No dependency or product-data import is required. The safe pull snapshots uploads and preserves runtime assets. After activation visit `https://www.amolbooks.com/product-list?collection=sahabi-series`. Pushing code does not deploy the VPS.

## Book-card rating-label cleanup (2026-11-30)

- Removed the selected “রকমারি · Nটি রেটিং ↗” text and link from all five book cards too. The shared renderer now shows plain stars and precise scores on both book cards and testimonials; removed its unused linked variant. Source metadata and the section attribution remain intact.
- Refreshed and verified all five book scores in the 544px preview, zero rating links and no horizontal overflow. Snippet syntax, focused whitespace checks and API build pass. Lint remains blocked by the existing ignored-glob setup. API_BASE unchanged; local preview only, not deployed.

## Testimonial rating-label cleanup (2026-11-30)

- Removed the selected “রকমারি · Nটি রেটিং ↗” text and link from every testimonial. Those cards now display a plain star and the precise score; book-list ratings retain their existing attribution. Existing excerpts, authors, dates and source metadata remain intact.
- Refreshed and visually verified the 544px preview: all five testimonial scores are present, no testimonial rating links remain, and there is no horizontal overflow. Snippet syntax, focused whitespace checks and API build pass; lint remains blocked by the existing all-files-ignored setup. API_BASE unchanged. Local only, not deployed.

## Sahabi preview refinements (2026-11-30)

- Removed the selected “উৎস দেখুন ↗” footer link from all five feedback cards and cleaned up the separator. The rating attribution, rating link and written-review count remain visible.
- Enlarged hero covers from 126px to 146px maximum on desktop and from 118px to 144px on mobile/tablet. Expanded the mobile cover grid from 440px to 520px and reduced its gaps so all five covers still fit the centered three-plus-two arrangement. Verified 144px covers and no horizontal overflow in the user's 544px preview; visually checked both the larger covers and testimonial footer removal. API_BASE remains unchanged (local origin / production apisub).
- Snippet syntax, focused whitespace checks and API build pass. Lint remains blocked by the existing all-files-ignored configuration. Presentation-only change; no new tests added. Local preview refreshed; not deployed.

## Sahabi book ratings and reader excerpts (2026-11-30)

- Verified all five exact Ihdah editions against live Rokomari product pages and their AggregateRating data: মজলুম সাহাবি 5/5 (31 ratings, 7 written reviews); মজলুম নারী সাহাবি 5/5 (33, 6); সাহাবিদের ইসলাম গ্রহণ 5/5 (29, 4); নারী সাহাবিদের ইসলাম গ্রহণ 4.97/5 (31, 4); সাহাবিদের শাহাদাত বরণ 5/5 (22, 0). Stored individual source URLs, counts and check date in the existing Sahabi JSON asset. Raw read-only source evidence is in ignored `tmp/sahabi-ratings/`.
- Added source-linked ratings below each book title and a matching reader-feedback section containing four short, exact excerpts with reviewer/date/source attribution. The fifth card explicitly has ratings but no written review; no quote was invented. Every excerpt was matched against its named review in the downloaded live HTML and limited to fewer than 25 words. A visible note identifies Rokomari book feedback, the verification date and that these are not Amolbooks service reviews. Rating precision is retained (4.97, not rounded to 5). No catalogue, checkout, price or delivery changes were made in this follow-up.
- Verification: snippet syntax, focused whitespace checks, API build and the expanded isolated Sahabi check pass (all five scores/counts, four excerpts, no fabricated fifth review, source URL safety and existing checkout regression cases). Desktop and 375px Chrome previews show all ten rating links (five book cards and five feedback cards), readable feedback and no horizontal overflow. Lint still stops before linting because the existing configuration ignores the entire source glob. Same local preview on port 3005; still uncommitted and not deployed.

## Sahabi series landing page (2026-11-30)

- Built `/product-list?collection=sahabi-series` to match the existing Abdullah Jahangir collection: cream/green hero, five real covers, book descriptions and existing sample PDF viewer, individual selection, order summary, inline checkout, mobile sticky ordering and support link. New `gtm-snippets/sahabi-series.html` is loaded through the existing snippet installer. Book metadata lives in `gtm-snippets/assets/sahabi-series.v1.json`; all five canonical slugs and live IDs were verified. No duplicate products or product edits are needed.
- Full set: ৳1,250, versus ৳1,730 printed price (৳480 saving), with free delivery throughout Bangladesh. Price follows the owner's supplied Ihdah reference. Fewer books use current individual catalogue prices plus the current delivery rules. The server validates each selection, resolves published/in-stock products, computes the offer, rejects stale totals and retains existing idempotent checkout. Whole-taka allocation to the five real order lines keeps invoices, confirmation totals and cost snapshots consistent. The offer does not add a notebook or stack another order discount; future cheaper individual prices are never increased to the bundle price.
- Reused the collection checkout/payment flow; existing callers without a collection key still use Abdullah Jahangir. EPS return URLs identify the Sahabi order from its saved book slugs. Added server-rendered title, canonical, description and share image. Normal cart orders containing the complete five-book set also qualify for free delivery; the special ৳1,250 price applies to the landing-page checkout.
- Verification: API build passes; isolated `node scripts/check-sahabi-series.cjs`, existing `check-storefront-seo.cjs` and `check-storefront-title-sync.cjs` pass. Checks cover all partial selections, inside/outside free delivery, line totals/costs, unknown/mixed/duplicate selections, DTO validation, stock changes, stale totals, concurrent and saved retries, gift exclusion, EPS returns and preservation of the six-book collection. Chrome reviewed at 320/375/414/768px and desktop with no horizontal overflow; sample PDF rendered, partial delivery repriced, normal-list navigation/back restored correctly, and one disposable local COD order reached confirmation at ৳1,250/free delivery. No production order, payment, message or catalogue write was made. Lint remains blocked before linting by the existing all-files-ignored ESLint setup. Focused source/snippet whitespace checks pass; existing unrelated compiled-file changes remain untouched.
- Local review: `http://localhost:3005/product-list?collection=sahabi-series`, served by the disposable fixture preview (`PORT=3005 <modern-node> scripts/check-sahabi-series.cjs --preview`). API_BASE uses the local origin for local/private/tunnel hosts and `https://apisub.amolbooks.com/api` in production. Work is uncommitted and not deployed. Production activation needs the focused source/snippet/asset changes via `scripts/vps-safe-pull.sh`, API build and PM2 restart; do not publish unrelated working-tree files.

## WhatsApp messaging-account selection repair (2026-11-30)

- Rechecked live orders around 10:59 Asia/Dhaka. Order #16755 (10:43) and twelve other recent badges report Meta `132001 Template name does not exist in the translation`; this is a current send failure, not only stale badges from the earlier permission error. The three newest rows had no WhatsApp badge and do not establish a successful send (staff-created orders intentionally skip WhatsApp).
- Live Meta verification: account `1601860898413696` (`Default AM PMA-Amol Books-1025891126119809`) has zero message templates. Existing account `1647000126524022` (`Amol Books`) has active Bengali `order_confirm_v2`, `order_confirm`, `order_received`, `order_feedback`, and `review_published` templates. Its Phone numbers page confirms the same +880 1302-771586 sender is Connected with High quality. No templates were copied/recreated, and no billing, token, access or phone configuration was changed.
- Meta's official new-account-model documentation says an explicit `messaging_account_id` selects the template/billing account when a sender/token reaches multiple accounts. Added optional `WHATSAPP_MESSAGING_ACCOUNT_ID` to the shared send method, covering both order templates and inbox/automatic replies. Configure it as `1647000126524022` on the VPS. With no value, existing single-account behavior is retained. Send errors now retain Meta's `error_data.details` to identify future template/language failures.
- Sources: https://developers.facebook.com/documentation/business-messaging/whatsapp/account-model-evolution/messaging/ and https://developers.facebook.com/documentation/business-messaging/whatsapp/account-model-evolution/ . The existing app omitted the selector, leaving Meta to resolve the account. Explicit selection is the targeted repair; real delivery still needs verification after activation.
- Verification: API build and isolated `check-whatsapp-orders.cjs` / `check-whatsapp-inbox.cjs` pass. Added regression checks for the account selector on template/text sends, whitespace normalization, omission when unset and detailed template errors. Lint remains blocked by the pre-existing all-files-ignored configuration. Tests use a fake Meta server and disposable local databases; no live messages were sent.
- Prepared for the Sunday rollback branch. Live VPS activation is pending: rebuild, restart PM2 with `WHATSAPP_MESSAGING_ACCOUNT_ID=1647000126524022` and `--update-env`, then `pm2 save` (or set the same value in `api/.env`). No configured VPS SSH connection is available in this session. Existing failed order badges remain failed; this patch does not bulk-retry old customer messages.

## Publication order filter and wholesale costs (2026-11-30)

- Ported only these two requested features from the original detached checkout into the authoritative Sunday worktree. Preserved the original checkout, unrelated source changes, and current landing-page/checkout behavior. No production settings or product costs were changed.
- The Orders panel now has an All publications dropdown. Selecting a publication combines with existing date/status/search filters and pagination, matches any book in a mixed order (including current catalogue packages and saved publisher snapshots), and returns each complete order once with matching totals. Reset clears the publication. Stock, incomplete-order and insights views keep their own filters. Integration targets the current order-list request function, avoiding the earlier bundle-save response in the newer panel.
- Added Inventory → Publication Costs to the shared admin sidebar and a responsive page served from `gtm-snippets/publication-costs.html`. Admin/SuperAdmin can save a 0–100% wholesale discount (up to two decimals) for each publication. Saving replaces existing book Cost Prices using Sale Price before customer discount: 850 less 55% = 382.50. Missing/invalid Sale Prices are skipped and reported. Clearing a rule retains current costs and restores manual costing. The page explains the overwrite before Save.
- New, edited, cloned, imported and restocked products honor the saved percentage; stock purchase records retain the actual entered purchase cost. Existing order cost snapshots are retained. The profit dashboard consumes new product costs through its existing snapshot/catalogue/package costing flow. Catalogue caches are invalidated. Ordinary publisher writes cannot bypass the protected rule endpoint, and public publisher responses exclude wholesale percentages.
- Both snippets use the current localhost/127.0.0.1 origin for local APIs and `https://apisub.amolbooks.com/api` in production. Compiled admin/storefront and runtime uploads were not edited for these features.
- Verification: `npm run build` passes; isolated MongoDB/HTTP/Chrome checks `check-order-publication.cjs` and `check-publication-costs.cjs` pass (matching, Dhaka dates, pagination/totals, resets, validation, rounding, all product write paths, guarded access, public-rate exclusion, order snapshot preservation, dashboard/package COGS, persistence/login, and desktop/mobile layout). Existing `check-profit-dashboard-packages.cjs` passes. Mobile screenshot reviewed after the shared sidebar transition completes. Lint remains blocked by the pre-existing all-files-ignored configuration. Prepared for release on `codex/rollback-sunday-20260927`; VPS deployment remains pending. A disposable sample-data preview runs locally on port 3003; its script/database are excluded from this release.

## WhatsApp account-access investigation (2026-11-30)

- Read 19 failed WhatsApp badge tooltips on the live Orders page: every one reported Meta error `10 (#10) Viewer cannot access the provided Paid Message Account 1601860898413696`. Source inspection confirms the badges reflect stored send errors, and the outgoing Cloud API request does not supply a paid-message-account ID. Meta documents Graph API code 10 as permission denied.
- Located that exact account in Meta Settings → Messaging accounts: `Default AM PMA-Amol Books-1025891126119809`. Its People tab initially listed only the owner's personal profile. The existing `Conversions API System User` has other WhatsApp/messaging assets assigned, but this account is missing. This account's summary also says no payment method found; no billing changes have been made.
- Owner assigned the existing system user. Live verification after reloading Meta confirms two assigned users and `Conversions API System User Full access` on the exact rejected account. No access, token or billing changes were made by the agent. The account summary still shows no direct payment method; this has not been established as a remaining sending blocker.
- The account's linked WhatsApp number is live-verified as +880 1302-771586, Connected, High quality. The owner's initially approved test recipient was that same sending number; no send was attempted. The latest failed order observed (#16730, 2026-11-30 00:26 Asia/Dhaka) predates the assignment; historical errors do not establish current delivery failure. Existing `notifyOrder` deduplication does not automatically resend already-recorded failed kinds. No customer messages, order retries or payments were triggered. The prior uncommitted landing-page video work remains intact.
- Owner approved a different personal recipient for one plain-text delivery test. The live Inbox finds the matching chat, but its reply window is closed (last inbound message more than 24 hours ago). No test was sent; asked the owner to send a fresh “test” to the API number so the existing Inbox can reply without creating an order or adding a new endpoint.

## Collection video (2026-11-30)

- Added the supplied 45.9-second clip between the collection introduction and book selection, with neutral book-discussion copy. Original download remains untouched. Assets are `gtm-snippets/assets/jahangir-book-discussion.v1.mp4` and `jahangir-book-discussion-poster.v1.jpg`.
- Compressed the video from 6,183,783 to 2,552,940 bytes (59% smaller), using H.264/AAC at 540×550 with MP4 fast-start metadata. The JPEG poster is 16,763 bytes. The native player and its source URL are created only after the visitor presses Play; the lazy poster has reserved aspect-ratio space. No autoplay, YouTube iframe, new dependency or video request on initial load. Playback errors retain a retry button, and leaving the collection pauses/removes the player.
- Existing static asset serving handles the versioned files and byte-range playback. API_BASE remains the local origin for preview and `https://apisub.amolbooks.com/api` for production. This adds no catalogue/order API calls or changes to shipping, checkout, payment or tracking.
- Verification: full media decode and fast-start checks pass; local HTTP Range returns 206 with the requested bytes and `video/mp4`. Real-Angular browser checks pass for no initial video transfer, click-to-play decoding, failure/retry, responsive layouts, selection, book readers and route cleanup. API build passes; lint remains blocked by the existing all-files-ignored configuration. Production load speed has not been measured. Prepared for release on `codex/rollback-sunday-20260927`; deployment remains pending.

## Collection free delivery and on-page checkout (2026-11-29)

- Implemented in the authoritative Sunday worktree on `codex/rollback-sunday-20260927`; the older detached checkout and its unrelated uncommitted work are untouched. Release targets this Sunday rollback branch; VPS deployment is pending.
- The six existing Abdullah Jahangir titles together now qualify for free delivery throughout Bangladesh, including normal cart/checkout orders. At least one whole copy of every title is required; partial selections keep the existing district/weight/small-order rules. Existing package/three-book offers remain intact. Selling prices are unchanged, and collection books remain excluded from the notebook offer. The collection hero and order summary announce free delivery; its conflicting global delivery ticker is hidden only on this route. Native checkout no longer shows a contradictory weight-charge note for the full set.
- Added name, mobile, full address, optional instructions, delivery choice for partial selections, and COD/online payment directly to the landing page. Buy actions open this form; the landing-page Add to Cart action was removed after owner review, leaving a single direct order path. The fixed mobile button submits when the form is in view and shows the delivery-inclusive total. Typed details/selection and pending or completed request state survive reload in tab-scoped session storage. The direct purchase does not alter guest/account carts or unrelated items.
- Follow-up presentation changes: the supplied author photo is served unchanged from `gtm-snippets/assets/abdullah-jahangir-portrait.v1.jpeg` beside his name. The exact offer “৬ টি বই একত্রে নিলে ডেলিভারি চার্জ একদম ফ্রি” is highlighted in warm yellow in the hero, full-set receipt and fixed mobile bar. The receipt buy button is burnt orange; the bottom bar includes an accessible WhatsApp link to the existing support number with only a public collection inquiry prefilled. The offer remains conditional on buying all six; partial-order charges are unchanged. Photo loading, button color, WhatsApp target and non-overlapping 44px mobile controls pass the focused collection checks at 320–1440px. API_BASE still uses the local origin in preview and `https://apisub.amolbooks.com/api` in production.
- Bottom-bar refinement after review: the site navigation (`app-header .bottom-nav`) is hidden only while the collection route class is active. The collection order bar now sits at the viewport bottom, uses a warm cream background, tighter spacing and 44px order/WhatsApp controls, with safe-area padding retained. The full free-delivery wording remains visible. Other routes restore the normal bottom navigation. Checks pass at 320/375/414/545px for a bar height under 100px, bottom positioning, background contrast and non-overlapping touch targets; ordinary-route navigation restoration and return-to-collection hiding also pass. API build passes; lint retains its existing all-files-ignored failure. These follow-up changes are included in the Sunday rollback release; VPS deployment is pending.
- Offer copy follow-up: changed the shared hero/receipt/mobile message to the owner-supplied “৬ টি বই একত্রে নিলে শুধুমাত্র আজকের জন্য ডেলিভারি চার্জ একদম ফ্রি”. This is a copy-only change; no automatic offer expiry or shipping-rule change was added. This wording is included in the Sunday rollback release; VPS deployment is pending.
- Red offer styling after review: free-delivery highlights in the hero/full-set receipt and the message strip inside the fixed mobile order bar now use a red background with white text. The surrounding compact bar retains its cream background. The existing responsive collection checks pass, including the compact-height limit at 320px after keeping the red strip padding minimal. API build passes; lint retains its existing ignored-source configuration failure. This CSS-only follow-up is included in the Sunday rollback release; VPS deployment is pending. API_BASE remains environment-aware.
- The order form now has its own pale-green section, bordered white card, dark-green heading, payment cards and highlighted total so it is visually distinct from book cards and reviews.
- Added validated POST `/api/order/collection-quote` and `/api/order/collection-checkout`. Only these six catalogue slugs are accepted, one copy per selection; prices, stock and delivery are resolved server-side. The customer must confirm the current quoted total. Orders reuse the normal creation, cost snapshot, stock/background, incomplete-order cleanup and server Purchase pipeline. Draft fields alone do not create an order.
- A unique sparse `collection_checkout_request` index plus request fingerprint and an in-process pending map make retries idempotent across double taps, reloads, lost responses and separate API processes. Checkout waits for model/index initialization. Old orders are not rewritten. New ordinary checkout calls retain their existing behavior.
- COD now opens the existing `/checkout/order-success/<id>` thank-you page. Online payment is labeled বিকাশ / নগদ / রকেট, follows the existing EPS enablement configuration, and uses the existing initiation/status verification. Verified paid returns open that same native thank-you page; failed/pending collection payments retain the saved-order retry/status view. A collection query marker preserves unrelated carts on the paid thank-you page. Failed initiation retries payment against the saved order; pending/review payments ask for status checks instead of another payment. Paid query parameters are never trusted. Existing ordinary EPS return URLs remain unchanged.
- Added inline begin-checkout, shipping and payment funnel events using the existing Stape/customer-hash helpers, and the existing pending-Purchase/Meta deduplication flow. The shared native thank-you helper releases browser Purchase after COD submission or a server-verified paid return, with the same stable order event ID. The pending payload carries customer hashes and collection item IDs/totals; local analytics-disable guards are honored. Attribution enrichment recognizes the new order endpoint. No credentials, gateway settings, production orders, payments, courier jobs or messages were changed.
- Verification: API build and focused disposable-MongoDB/real-Angular browser checkout checks pass, covering full/partial delivery, forged fields, stock changes, price changes, preserved carts, cost snapshots, concurrent/cross-process retries, lost-response/reload recovery, native COD/paid thank-you navigation, saved phone/address/note/payment fields, UTM/click attribution, real dataLayer funnel/Purchase helpers, refresh deduplication, gateway failure/retry, direct verified gateway callbacks, disabled-EPS behavior, unrelated-cart preservation on paid return and 320/375/414/768/1440px layouts. Existing collection, package delivery, three-book offer, notebook-gift and fake-EPS backend/browser checks pass. Lint remains blocked by the pre-existing all-source-files-ignored configuration. Whitespace checks pass for changed source/snippets/scripts; an unrelated pre-existing whitespace change in generated `ui/dist/.../index.html` is preserved.
- Safe preview: `COLLECTION_CHECKOUT_PREVIEW=1 NODE_PATH=<bundled-node-modules> <Node-20> scripts/check-collection-checkout.cjs` starts the page at `http://localhost:3002/product-list?collection=abdullah-jahangir`. It reads current public catalogue/shipping data into an isolated local fixture database and routes order writes only to that sandbox. The page is labeled LOCAL CHECKOUT PREVIEW; real payment and all external order writes stay blocked. Production deployment requires the focused source/snippets, API rebuild/restart via `scripts/vps-safe-pull.sh`, and verification that the new unique index exists.

## Desktop checkout notebook eligibility correction (2026-11-26)

- Cause: the embedded legacy `ab-co-progress` / `ab-co-giftrow` checkout overlay totals all visible book prices and does not read collection exclusions. Existing responsive CSS suppressed it only below 1024px, leaving false notebook claims on desktop. Backend and the shared gift renderer already exclude marked collection books.
- Retired those legacy displays at every checkout width through `gtm-snippets/package-free-delivery.html`, retaining the shared eligibility-aware `ab-checkout-gift` row and giving it compact desktop styling. Regular qualifying books still earn a notebook, including in mixed carts; collection books do not contribute. Added a placement repair when a valid gift remains inside the now-hidden desktop/mobile list after a viewport change. No shipping, eligibility threshold, backend order behavior or compiled UI files changed; this snippet adds no API calls or API_BASE change.
- Expanded the existing real-Angular collection fixture to run the actual legacy widget. Reproduced the desktop failure at 1186px before the fix. Regression coverage includes collection-only carts, ordinary qualifying carts, mixed qualifying carts and desktop/mobile/desktop transitions. Free-delivery wrapper checks pass; API build passes; lint remains blocked by the existing ignored-source configuration. Visually confirmed both false displays absent from the owner's local desktop checkout. No order/payment was submitted.
- Release branch remains `codex/rollback-sunday-20260927`; VPS activation is pending. Use the same safe-pull/build/restart command supplied for the preceding release.

## Collection and 30-day follow-up release (2026-11-26)

- Owner authorized publishing all completed work from this chat on `codex/rollback-sunday-20260927`: final collection/review presentation, selected/cart weight explanations, 30-day review-request default, related checks and documentation. Release includes source/snippets only. Generated API/storefront build output, local node_modules, temporary screenshots/databases and unrelated ISBN data remain local and untouched.
- Collection browser checks, API build and fake-WhatsApp/disposable-local-database follow-up checks pass. Lint remains blocked by the existing all-source-files-ignored configuration. No production orders or messages were created, and no VPS activation was performed.
- Deploy from `/home/amolbooks` using `AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh`, set any existing `api/.env` REVIEW_REQUEST_DAYS entry to 30, rebuild in `api/`, then `REVIEW_REQUEST_DAYS=30 pm2 restart amolbooks-api --update-env`. This synchronizes both the dotenv override and PM2 environment. No dependencies need installing.

## Reader review visual redesign (2026-11-26)

- Reworked only the collection review section into a cream band with a stronger Bengali heading, white review cards, large quotation marks, larger quote text, reviewer initials/names, and the corresponding book cover/title. Kept the original excerpts, removed retailer details, and retained the generic provenance note below the cards. No ratings or purchase-verification claims were added.
- Reused existing design tokens and catalogue cover images. Layout is one column on phones, two on tablets and three on desktop; no new dependencies, routes or purchase behavior. API_BASE remains same-origin `/api` locally and `https://apisub.amolbooks.com/api` in production.
- Updated the existing collection browser check for the heading, covers and reviewer names. Full collection checks pass across 320/375/414/768/1024/1440px and API build passes. Visually checked the refreshed 502px preview, 320px and 1440px layouts. Lint remains blocked by the repository's existing ignored-source configuration. Local preview refreshed; not deployed.

## Reader review presentation correction (2026-11-26)

- Removed retailer names, source links, source rating/count and verification dates from the six review cards; kept the original short quotations and reviewer names. Replaced the retailer names in the introduction with a generic explanation that these are selected book opinions published on other book websites, rather than Amolbooks service reviews. Original provenance remains in the collection manifest for maintenance.
- Updated the existing collection browser check to verify reviewer names and absence of retailer/source details. Collection checks and API build pass; lint remains blocked by the existing ignored-source configuration. Visually verified the refreshed in-app preview. API_BASE and shipping behavior are unchanged. Local preview only; not deployed.

## Landing page annotated corrections (2026-11-26)

- Removed the hero price/list-price/saving row and the hero weight/delivery block as marked in the browser comments. Kept selected-book totals and delivery information in the receipt and checkout.
- Changed the selection heading to “আপনার পছন্দ অনুযায়ী বেছে নিন”. Removed the unused hero price styling and update code; purchase actions and sourced reviews remain intact. API_BASE remains same-origin `/api` locally and `https://apisub.amolbooks.com/api` in production.
- Updated the existing collection browser checks for the simplified hero and exact heading, retaining selected-weight and checkout coverage. Collection browser checks and API build pass; lint remains blocked by the existing ignored-source configuration. Visually confirmed all three corrections in the in-app preview. Local preview only; not deployed.

## Collection purchase clarity, sourced reviews and delivery weight (2026-11-26)

- Updated the Abdullah Jahangir landing snippet with the live six-book price, list-price saving, a direct full-collection checkout button and a separate custom-selection action. Kept the existing cart bridge, stock recheck, quantity preservation and notebook exclusions. Shortened the introduction, collapsed the author biography and added payment/help reassurance.
- Added one verified, short reader-review excerpt for each of the six books: five from Wafilife and one from Rokomari. The shared collection manifest records the public source URL, reviewer, available review date, source rating/count and verification date. The page links every excerpt to its source and identifies these as selected book opinions from other retailers; editions can differ. They are static snapshots checked on 26 November, not Amolbooks purchase/service reviews or newly created review records.
- Delivery estimates reuse catalogue weights and the existing shared delivery-zone rules. Current live books total 4,680 g (4.68 kg), charged in the 5 kg slab: Dhaka ৳60 + 4 × ৳20 = ৳140; outside Dhaka ৳75 + 4 × ৳20 = ৳155. The hero and selected-book receipt explain the first kilogram and each additional kilogram or part. Checkout shows the actual cart weight and selected-zone calculation beside the delivery choices, including existing quantities and unrelated items; missing weights are disclosed instead of estimated. This adds explanation without modifying shipping configuration or actual charge calculation.
- Corrected the collection checkout hook to accept the prototype supplied by the existing checkout patch queue. API_BASE remains same-origin `/api` in local preview and `https://apisub.amolbooks.com/api` in production. No compiled UI files were edited for this task.
- Verification: the real-Angular collection browser check passes for price/savings, six attributed excerpts, full/custom purchase paths, 320–1440px layouts, all sample readers, guest/account carts, duplicate/retry protection, selected location, actual quantities, missing weights, shipping-fetch failure and route cleanup. Delivery-zone checks and API build pass. `npm run lint` remains blocked by the existing configuration that ignores every matching source file. Visually checked the live-data desktop/mobile landing and attributed-review layouts, plus the 375px checkout calculation for both zones. No production cart/order/payment writes were made.
- Local preview: `http://localhost:3002/product-list?collection=abdullah-jahangir`. Not committed, pushed or deployed. Existing 30-day follow-up work and unrelated changes remain separate.

## Customer review follow-up: 30 days after delivery (2026-11-26)

- Changed the ReviewRequestService default delay from 14 to 30 days after delivery, plus the Review Requests heading/rules, related source comments and WhatsApp setup guide. Work is in the designated `codex/rollback-sunday-20260927` worktree; the original attached checkout predates this feature. Explicit `REVIEW_REQUEST_DAYS` overrides still apply. Send hours, daily cap, three-day catch-up, opt-outs, repeat-contact protection and reorder analytics are unchanged; orders with an existing reviewRequest are not resent.
- Updated the existing fake-WhatsApp/disposable-local-MongoDB regression check: default 30, explicit override, no send at day 14 or one millisecond before day 30, eligibility exactly at day 30, courier delivery dates, catch-up and duplicate-send protection. Confirmed the default assertion fails against the old build (14), then the complete check passes under Node 20.20.2 after the change. API build and focused diff whitespace check pass. Lint remains blocked by the existing all-files-ignored glob; the default shell Node 16 lacks fetch, so the message check uses Node 20. No real messages were sent.
- Not committed, pushed or deployed. Production activation needs the focused source/snippet release via `scripts/vps-safe-pull.sh`, API rebuild/restart, and any existing `REVIEW_REQUEST_DAYS=14` environment override changed to `30` or removed. The page API_BASE remains production `https://apisub.amolbooks.com` (requests append `/api/...`) and same-origin on localhost. Existing unrelated work is preserved.

## Read-only post-deployment Clarity review (2026-11-26)

- Owner reports lower purchases after deployment about 12 hours earlier. Compared Clarity Today and Yesterday snapshots (today incomplete, calendar-day comparison rather than equal hours). At capture: 352 sessions / 15 order-success sessions / 4.26% purchases today; 926 / 44 / 4.75% yesterday. Explicit begin_checkout cohorts: 31 today with 48.39% purchases, 103 yesterday with 42.72% purchases. Checkout entry share is lower (8.81% vs 11.12%); these small samples do not establish a release-caused conversion regression. Actual backend orders and Meta reporting were not reconciled.
- Read eight checkout timelines and one compatibility-error timeline. Three of the checkout timelines showed successful orders, including shoppers who subsequently returned to checkout; exit URL alone misclassified those as abandonment. Another shopper submitted before completing fields, typed afterward and left without resubmitting. Collection journeys reached checkout; one returned to selecting books. No consistent failed-submit mechanism was established.
- Priority performance evidence from Clarity URL performance: homepage LCP 6.3s; Productive Muslim LCP 3.7s / CLS 0.56; checkout LCP 1.7s / CLS 0.35; product-list LCP 2.6s / CLS 0 (query parameters grouped, so not a collection-only metric). These are candidates for investigation, not proven causes. About 81% of sessions use FacebookApp. Most JavaScript errors were native postMessage/Java-object-gone messages; observed one after an order succeeded and the app was hidden. Two Promise.allSettled errors belonged to one 9-second ChromeMobile/Android 10 product-page session; no such call exists in the new snippets or inspected live main/product/package scripts, so its originating script remains unproven.
- Read-only live checks: home/product/cart/checkout/collection return 200, latest collection/home-cover/scroll snippets are deployed, no COEP header. Mobile product buttons enabled; existing guest cart navigates through its checkout button; ordinary COD and EPS options/required fields/totals render; down-scroll checkout bar is fully opaque, with no captured console errors. No cart quantities, personal fields, real orders, payments or production settings changed. No fix or rollback performed; audit only.

## Collection and scrolling GitHub release (2026-11-26)

- Prepared all completed landing-page, homepage-cover, collection cart/checkout/notebook and scroll-stability source changes for `codex/rollback-sunday-20260927`. Earlier gift checkout and desktop-cart commits are already on this branch. Generated builds, dependency trees, uploads, temporary files and the unrelated ISBN draft remain excluded.
- Verified an isolated copy exported from the staged Git tree against tracked storefront bundles: API build; collection browser checks (including PDF readers, guest/account selection reconciliation, cart edits and notebook exclusion); homepage, scroll rendering, checkout wiring, product-cart state, book gifts, SEO HTTP, gift backend/browser, free-delivery and thank-you checks pass. Lint remains unavailable: the working checkout ignores all sources and the tracked snapshot has no ESLint configuration. The older special-package action script points to the separate localhost:3000 server and fails its hardcoded ৳1,208 assertion against the current ৳1,132 catalogue price; it does not exercise this staged release. No production order/payment/cart writes were made.
- VPS command: from `/home/amolbooks`, run `AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh`, then `cd api && npm run build && pm2 restart amolbooks-api`. No new dependencies are required. GitHub publication and VPS activation are separate steps.

## Scroll rendering stability (2026-11-26)

- Disabled leftover native header transforms: crossing 100px of scroll previously switched the header rendering layer and scaled its logo/search despite the redesigned header remaining in normal flow. Header geometry now stays constant without changing menu or navigation behavior.
- Removed the mobile checkout bar entrance animation, which left blank/translucent frames after the bottom navigation was hidden. Added a 24px direction threshold and clamped browser overscroll so small finger movements do not repeatedly switch the bottom controls. Keyboard hiding, native submit validation, gift checkout and route cleanup remain intact.
- Verification: focused browser rendering checks pass at 375/492/1024/1440px, including immediate opaque bar coverage, direction jitter, typing and route cleanup. Existing checkout wiring and real Angular gift/ordinary checkout regression checks pass; API build passes. Lint remains blocked by the existing all-source-files-ignored configuration. Visually checked actual local checkout scrolling in both directions. These presentation snippets add no API calls or API_BASE changes. Local preview updated; not deployed.

## Abdullah Jahangir six-book landing page (2026-11-26)

- Added a compact, accessible homepage collection link immediately after the bestseller-combo shelf and before the book finder: “ড. খোন্দকার আব্দুল্লাহ জাহাঙ্গীর (রহ.)-এর সেরা বই”. The entire callout opens the existing six-book landing route, with responsive cream/green styling. All six existing cover images now appear in a three-by-two grid on phones and one row on larger screens, using the shared collection manifest; the small asset request does not block the homepage. Header/footer and existing shelves/finder remain intact.
- Selection-sync follow-up: the two collection purchase actions now reconcile the six catalogue IDs, removing unticked titles, adding newly selected titles and preserving selected quantities plus all other books/packages. Saved draft selection is compared with a cart snapshot on return/back navigation, so normal cart removals and quantity changes remain authoritative. This behavior is limited to the landing-page bridge; ordinary product Add to Cart remains unchanged.
- Increased the mobile hero covers (up to 118px), reduced the receipt-to-footer gap, removed the inherited green reader-button background after opening its shared reader, and made Add to Cart confirmation visible in the button and a green status panel with a direct cart link. API_BASE stays same-origin for local preview and `https://apisub.amolbooks.com/api` when published.
- Follow-up refinements: removed the hero price, added a short introduction from the existing author bio, expanded the six summaries from their catalogue descriptions, and show live page-count/binding/publisher details. Each card opens its existing sample PDF in the shared canvas reader, above the mobile purchase bar. The shared navigation handler now excludes that reader, fixing its close button being swallowed as a header-menu action.
- Collection cart lines carry `collectionSource: abdullah-jahangir` through guest hydration, checkout and persisted account carts. Both purchase actions mark already-present selected lines without changing quantities. These six marked titles are excluded from all notebook eligibility triggers and the qualifying subtotal in the order service; unrelated items keep their normal offers. The cart/checkout offer UI agrees with the backend, and the collection header strip avoids advertising the notebook.
- Scroll stability: activate the collection shell before the native catalogue can paint, reserve loading space, avoid compositor filters on hero covers, skip the global cover decorator, and ignore landing-internal mutations in the mount observer. Real preview instrumentation shows no card remounts while scrolling and fewer initial layout shifts.
- Added `/product-list?collection=abdullah-jahangir` through `gtm-snippets/abdullah-jahangir-books.html` and the existing startup snippet loader, keeping the native header, footer, mobile navigation and ordinary catalogue intact. Shared static catalogue copy/slugs live in `gtm-snippets/assets/abdullah-jahangir-books.v1.json`; all six IDs, cover images, prices and availability are loaded from their existing published product records, not a new package/product. The Al-Fiqhul Akbar listing remains identified as translation/commentary.
- Book-led editorial hero, six-cover display, individual checkboxes/select-all, responsive book cards and a live receipt show catalogue prices, discounts and selected-book total. Each chosen book adds at most one missing cart line. The selection survives reload/back-to-details; existing cart quantities and unrelated items are retained. Unavailable books are disabled, stock is rechecked before mutation, load errors can retry, and both purchase controls share a busy guard. The receipt has separate Add to Cart (stays on the collection with confirmation) and Buy Now (uses the existing checkout bridge) actions on desktop and mobile; no new checkout/payment flow.
- Added a small `AmolBookSelection` bridge to the existing cart renderer so guest storage, product cache, signed-in cart writes and UI synchronization are reused. Only this caller opts into explicit cart-save failures; legacy callers retain existing behavior. Failed/partial account writes remain visible and retry skips previously successful lines. No live cart/order/payment mutation was used in tests.
- Added collection-specific canonical/title/description and a six-book HTML fallback in the existing storefront-document renderer, plus query-aware metadata refresh. Existing homepage/product/publisher/author routes remain unchanged.
- Verified all six public product pages and read-only catalogue records. Focused real-Angular browser checks cover one/two/all-six selection, zero selection, totals, guest/signed-in carts, preserving quantities/items, double click, partial failure/retry, changing stock, loading recovery, shell preservation and route cleanup at 320/375/414/768/1024/1440px. API build, SEO HTTP checks, product-cart/free-delivery/book-set/gift checkout regressions pass. Lint is blocked by existing ignored-source configuration. Local preview: `http://localhost:3002/product-list?collection=abdullah-jahangir`. Not deployed; unrelated working-tree changes preserved.

## Desktop cart design and Gift Order action (2026-11-25)

- Fixed the desktop gift link being relabelled as ordinary checkout by the shared CTA updater and overlapping the normal action through inherited grid positions. Gift Order retains its label, has its own column, and opens the online-only gift route. Native/fallback footers now place their existing controls in one shared action layout without replacing native event bindings.
- Refined the existing cart card from 768px: one header, white surface with restrained border/shadow, aligned cover/title/author/prices and quantity/line total, separated discount badge, compact free-notebook row, one total and a quiet continue-shopping link. Purple-outlined Gift Order and Amol-green regular checkout sit together in the footer. Mobile sticky controls and gift-only wrapping behavior are retained. All presentation stays in the existing source/snippet injection; no compiled UI files are hand-edited.
- Kept one source header outside the item area in both native and locally generated carts; duplicate inner headers stay hidden. Desktop quantity controls are positioned in their own column rather than over the title, including the locally generated row path.
- Browser checks cover the real Angular native cart and localhost-generated rows at 768/1024/1113/1440px: exact Gift Order label, visible/non-overlapping 44px+ actions, one header, no quantity/text overlap, plus/minus totals, normal COD checkout and online-only gift checkout. Phone 320/375/414px, gift input/wrap/payment/thank-you checks, product-cart/free-delivery/summary checks and API build pass. Live local cart visually reviewed/refreshed. Lint is still blocked by the existing source-ignore configuration. Follow-up stays on the Sunday branch; not deployed to VPS.

## Gift checkout typing lag and thank-you preview (2026-11-25)

- Reproduced a client-side performance issue in the real Angular checkout: repeated delivery-total reads rescanned the same recipient address during typing and gift-message edits. Under 4× CPU throttling, a short unknown-address/message sequence triggered 1,336 detections, ~7.8 s of detection work and 106 long tasks. This is a browser-code issue, not local-server latency.
- Cached the detected place until the address text or loaded rules change. The identical profile now makes 46 detections (~0.3 s detection work, zero long tasks); displayed delivery pricing still updates for Dhaka/Feni and backend pricing remains authoritative. No field/submission behavior changed.
- Extended the real Angular browser check to cover typed characters, message edits with zero additional address scans, address-change pricing, gift payment/ordinary COD, wrapping, duplicate submission, and the paid gift thank-you page with a separate wrapping row and cleared draft.
- Added opt-in `GIFT_SUCCESS_PREVIEW=1` to the existing read-only dev preview. Port 3004 shows the actual thank-you page for TEST-GIFT-001 using the order calculator/schema fixture in memory (৳315 books + ৳60 delivery + ৳30 wrapping = ৳405). It has a visible demo banner and sample paid confirmation; no real order/payment is created. Separate origin preserves the current cart; external tracking is blocked by a preview-only CSP and API writes stay blocked. URL: `http://localhost:3004/checkout/order-success/000000000000000000000030?payment=paid`.
- Verification: API build, gift backend/browser checks, thank-you summary/free-delivery regressions, real preview mobile layout, paid status/charge breakdown, write rejection and scoped diff checks pass. Lint remains blocked by existing ignores. Follow-up targets the same Sunday rollback branch; VPS activation remains a separate step.

## Gift-order GitHub release (2026-11-25)

- Prepared the gift checkout, gift-only ৳30 wrapping, summary/order actions, API validation/pricing, invoice/thank-you breakdown and custom-order-panel details for `codex/rollback-sunday-20260927`. No generated `api/dist`/UI files, uploads, dependency trees, credentials or unrelated ISBN draft are included.
- Built and tested an isolated snapshot of the exact staged source against the tracked storefront bundles: build/module imports, gift backend/browser/admin, EPS initialization/retry, delivery rules, cart/free-delivery/book-set offers, thank-you/redirect, custom-order editor, profit packages and real Nest homepage/SEO HTTP checks pass. Updated the older delivery-test fixture to supply its browser `window` after the shared hook change. Lint remains blocked by existing configuration; no lint configuration changes were made.
- VPS activation is pending. From `/home/amolbooks`, use `AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh`, then `cd api && npm run build && pm2 restart amolbooks-api`. No dependency installation is required by this release. The safe-pull script snapshots uploads and preserves runtime data.

## Gift checkout final fields, charge breakdown and order-panel visibility (2026-11-25)

- Removed occasion/date, alternate phone, country and district selectors from Gift To as requested. Retained sender name/phone, recipient name/phone/address and gift message. Old optional draft values are not submitted. The address uses existing shared district detection for the displayed delivery estimate; the API independently detects the district and calculates the saved charge. No manual district choice is required.
- Wrapping now has a white tick when selected and a separate Gift Wrap / ৳30 summary row; deselecting removes the charge and row. Added an “অর্ডার করুন” button immediately below the summary using the same native validation, online payment handoff and duplicate-submit guard as the fixed action. Ordinary checkout has no wrapping controls/fees.
- Added `gtm-snippets/gift-order-admin.html`, injected by the existing custom-order page middleware without editing compiled/admin/upload files. Order-list projection includes gift metadata, gift orders have a badge, and the native View modal displays recipient delivery details plus sender, message and wrapping instructions. Wrapping is a separate total row; product/order discounts are shown so the breakdown reconciles. Historical optional occasion/alternate-phone information remains readable on already-saved orders.
- Added a read-only local order-panel demonstration on localhost:3003 (`scripts/dev-gift-order-panel.cjs`). TEST-GIFT-001 is calculated by the actual OrderService and cast/validated by OrderSchema entirely in memory; there is no database connection or real order/payment/courier/SMS activity. All write endpoints are blocked. Storefront preview stays on localhost:3002.
- Verification: API build, gift backend and real Angular browser checks, custom-order editor checks and actual injected order-panel browser checks pass. Verified removed fields, checkbox tick, address-based delivery changes, separate wrapping row, inline submit, duplicate-click protection, gift/COD rules, metadata/total persistence, safe text rendering and mobile layouts. Lint remains blocked by the existing all-source-files-ignored ESLint configuration. Full-tree diff check also reports an existing whitespace line in compiled `ui/dist/.../index.html`; scoped source checks pass. Not deployed.

## Gift-only wrapping and Bengali cart action (2026-11-25)

- Cart sticky checkout action now reads exactly “অর্ডার করতে এগিয়ে যান”. Gift wrapping is available only in `/checkout?gift=1`; ordinary checkout has no wrapping control or wrapping fee, even when the session retains a selected gift-wrap draft. The native order request sets `giftWrap: false` outside gift mode, and API normalization independently ignores wrapping requested on ordinary orders. Existing saved orders are unchanged.
- Gift checkout's wrapping choice now says “গিফট কভারে মুড়িয়ে দিন”, shows the additional ৳৩০ price, and explains that the books will be wrapped in a gift cover and sent to the recipient. The whole outlined option is clickable; selected state and accessible fee announcements follow the checkbox.
- Verified cart text and responsive layouts, gift wrapping toggles/totals, returning to normal checkout with a selected gift draft (no control/no ৳30 surcharge), restoring the choice on gift checkout, and API ordinary-order fee exclusion. API build and focused browser/backend/cart/shipping/summary checks pass; lint is still blocked by the existing ignored-source configuration. Preview remains on localhost:3002; not deployed.

## Gift checkout corrected to the supplied Rokomari reference (2026-11-25)

- Removed the unwanted cart gift card and all cart wrapping checkboxes. Cart now has the compact gift instruction, purple-outlined Gift Order action and blue ordinary-checkout action together; phones use one sticky action area. Wrapping is offered only below gift-checkout totals, with Bengali gift-cover copy and the additional ৳৩০ price.
- Replaced the previous green gift cards with the supplied pink Gift To letter, red/purple striped envelope border, two-column name/phone and alternate-phone/country rows, required district/area/zone selector, address, occasion/date, gift message and 120-character counter. Sender details stay separate as Gift From. Recipient fields are bound to the native checkout form and survive reload; COD is hidden/blocked for gift orders. The fixed blue gift submit button shows the payable total and uses the real native submission/validation, with a duplicate-submit guard.
- Reused `delivery-zone-core.js` for the recipient's 64 districts/Dhaka areas, weight tiers, outside-Dhaka small-order charge and free-delivery rules. Served this shared source at `/api/storefront-assets/delivery-zone-core.js` in the API and localhost preview. Gift API_BASE is production `https://apisub.amolbooks.com/api`, same origin for localhost/LAN/tunnels. Added validated/stored optional alternate phone and occasion date, including them in staff fulfilment notes.
- Kept the real EPS payment handoff: current integration uses EPS's hosted wallet/card selector. The checkout explains that selection occurs in the next step rather than presenting disconnected bKash/Nagad/Rocket/card controls or an unsupported saved-payment checkbox. No live payment/provider configuration was changed.
- Verified real compiled Angular cart → gift checkout → order request → gateway handoff, required fields, alternate phone/date/location/message payloads, repeated wrapping toggles, reload persistence, delivery changes, responsive 320/375/414/768/1440px layouts, ordinary COD, server-side gift COD rejection, saved wrapping totals, real delivery-zone calculations and EPS gift payment/retry fixtures. Build and focused regressions pass; lint remains blocked by existing ignored-source configuration. Local preview remains on `http://localhost:3002`, with live order/payment writes blocked. Not deployed.

## Gift orders and optional ৳30 wrapping (2026-11-25)

- Local review server: `PORT=3002 node scripts/dev-storefront.cjs` serves this Sunday worktree at `http://localhost:3002` (ports 3000/3001 belong to the separate staff checkout). Fixed preview snippet discovery to read only actual `.html` array entries, excluding quoted names in comments. Uses the public catalogue and blocks live order/payment writes.

- Added `gtm-snippets/gift-checkout.html` through the existing before-Angular snippet installer. Cart has the Gift Order action beside checkout; the optional ৳30 wrapping checkbox is in gift checkout only. Gift Order opens `/checkout?gift=1` with the reference-style pink gift letter, required sender/recipient details, optional occasion/date and a 120-character message. Draft and wrapping selection survive reload/payment retry; completed-order navigation clears them. Ordinary checkout remains available.
- Reused the checkout hook in `package-free-delivery.html` instead of adding a competing webpack wrapper. Native cart, address, weight/shipping, offers and payment services remain responsible for checkout. Gift mode selects online payment and hides COD; the order API independently rejects gift orders using COD/unknown payment types. Wrapping is restricted to gift orders; a stale wrapping selection never adds a charge to an ordinary order.
- API validates and saves gift details, derives the wrapping charge as exactly ৳30 (ignores submitted fees/totals), adds it once after existing discounts/shipping, and appends gift details to the existing fulfilment note for staff. Wrapping appears separately in checkout, generated invoices and the thank-you summary. Existing EPS initialization/retries charge the saved order total; the legacy fallback also uses the saved total for gift/wrapped orders. The small-order delivery threshold continues to use book value only.
- Verified the designated Sunday worktree/branch. It was 60 commits behind its published recovery ref, so preserved local files in named Git stashes plus `/tmp/amol-gift-sunday-sync-backup`, fast-forwarded to `a9022b51`, and reconciled/restored local work before final checks. This retains the current storefront-document renderer, staff work and verified EPS integration. No uploads, backups, dependencies, credentials or production data were modified; compiled UI/admin files were not hand-edited.
- Validation: API build; gift validation/guest/signed-in/package/discount/notebook checks; real compiled Angular browser checkout and cart at 320/375/414/768/1440px; gift/ordinary COD states; wrapping toggles and delivery changes; native order/gateway handoff; existing cart, free-delivery, thank-you summary and redirect regressions; fake-EPS/disposable-Mongo payment checks including wrapped-gift initialization and retry. Browser/API fixtures do not place live orders or charge money. Screenshots are under `tmp/gift-checkout/`.
- `npm run lint` remains blocked by the existing all-files-ignored ESLint configuration. Gift snippet loads the shared delivery rules; it and existing EPS/thank-you snippets retain production `https://apisub.amolbooks.com/api` and same-origin localhost behavior. Prepared for GitHub release; VPS activation pending. Deployment must use `scripts/vps-safe-pull.sh` from this Sunday branch, then API build/restart; no separate GTM publication is required by the startup installer.

## Sunday profit fix and storefront recovery (2026-11-19)

- The profit fix was mistakenly released from the obsolete prod-release branch. Its source lacks the Sunday storefront-document renderer expected by production nginx; rebuilding that source caused the homepage to return `Cannot GET /api/storefront-document/`. Use the Sunday branch for recovery and future work.
- Ported only special-package COGS resolution, DashboardModule registration and the isolated regression fixture. Legacy package cost is the sum of component cost × quantity, then multiplied by ordered package count; saved snapshots win and genuinely missing component costs remain unavailable.
- Recovery release on `codex/rollback-sunday-20260927` is based on the existing EPS checkout redirect release `f2de01ea`, which descends from the latest Sunday/staff source `dfed9a26`. This preserves the real storefront renderer, recent storefront/order work and verified EPS payment integration. Do not merge the obsolete prod-release branch.
- Deploy with `AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh`, build the API and restart only `amolbooks-api`. Existing unrelated local changes remain untouched. Direct SSH access with the default Mac key is rejected, so live activation requires the owner running the supplied command.

- Validation: exact recovery source passes the Nest build, package-contribution regression, real Nest storefront-document HTTP checks (including the homepage), and COD/EPS checkout-redirect checks. Lint remains blocked by the pre-existing ignored-source configuration. Production is still returning the homepage 404 until this recovery is activated.

## EPS live payment and thank-you return confirmed (2026-11-19)

- Owner completed a real online checkout for order **15659** and supplied a mobile thank-you screenshot showing BDT 108 paid through bKash, the book/delivery totals and the matching order number. This confirms a fresh checkout reached payment and returned successfully after the redirect correction.
- Independently read the saved order through the live API with a payment-only projection: `paymentType: online_payment`, `paymentGateway: eps`, `paymentStatus: paid`, `paymentGatewayStatus: paid`, `grandTotal: 108`, `paidAmount: 108`, `paymentFinancialEntity: BKash`; `paidAt: 2026-11-18T19:47:55.854Z` (19 Nov, Bangladesh time). The payment is verified in the backend as well as visible on the thank-you page.
- The previously untested real bKash payment and success-return path is now confirmed. Existing Steadfast individual/bulk booking logic sends `cod_amount: 0` for paid orders, retaining the original invoice/order total. No courier booking was submitted during this verification; actual prepaid courier acceptance and other EPS payment methods remain untested.
- Recorded confirmation only; no code, deployment, payment or order-status changes made in this verification step.

## EPS checkout interrupted by legacy COD redirect (2026-11-19)

- Owner's order 15658 was saved as `online_payment`, `unpaid`, with an initialized EPS attempt for BDT 108. An existing tracking interceptor scheduled an unconditional thank-you redirect 1.2 seconds after order creation, interrupting EPS initialization/session-key persistence. No payment was received on that attempt at investigation time.
- Minimal fix in `api/src/main.ts`: the existing served-HTML patch now limits that tracking fallback to explicit `cash_on_delivery` requests. Online checkout continues through its normal gateway initialization and verified return. Compiled storefront files are not edited as source. COD and the staff's manual online-to-COD conversion workflow are preserved.
- `scripts/check-checkout-payment-redirect.cjs` executes the actual tracking handler with simulated time: reproduces the old online redirect, proves the patched online handler schedules no competing redirect even beyond 1.2 seconds, preserves pending purchase data, preserves COD fallback and verifies repeated patching is safe. Passed against the live served HTML and local compiled template.
- API build passed. Lint is still blocked by existing ESLint ignores-all-files configuration. Patch authored in the verified rollback-sunday checkout; release artifact will apply only this fix/test/docs onto deployed EPS ref `6d61da1d`, preserving the newer deployed source and all unrelated local changes. Production activation and gateway-page verification follow separately.

## EPS live payment release preparation (2026-11-19)

- Owner authorized enabling EPS online payment, with production safety emphasized. Hostinger console confirms `/home/amolbooks` runs PM2 `amolbooks-api` from `api/dist/main.js`, Node 20.20.0, deployed marker `dfed9a2679c24d1c924586afc30a56900d5b767c`. Source/snippets match that marker. No EPS environment entries exist; public `/api/payment/eps/config` returns 404. No live files or data changed during preparation.
- Prepared isolated branch `codex/eps-live-20261119` from that exact deployed marker in the managed `eps-live-release` worktree. The older designated rollback checkout and Claude's original uncommitted draft are preserved; do not deploy the older checkout or unrelated generated output.
- Ported Claude's EPS client, payment initiation/verification/returns/status/retries, order attempt schema, session-key whitelist and checkout snippet. Existing COD/WhatsApp notification behavior stays on the deployed version; verified online payments call its existing notification sender. Used the official EPS checkout image supplied with the live merchant kit. API_BASE is `https://apisub.amolbooks.com/api` in production, same origin locally.
- Live API guide V5 confirms GetToken/InitializeEPS/CheckMerchantTransactionStatus flow. Merchant ID is required for activation; `EPS_ENABLED=false` disables EPS. Added admin authentication to the general order update route (otherwise an anonymous caller could forge paid state/totals), reject legacy SSL callbacks for EPS orders, require matching transaction identity, hold changed-total payments for review, and reconcile every recent unresolved attempt so a missed earlier callback or second payment is detected.
- Checks: API build; expanded `check-eps-payment` against a fake EPS server + disposable MongoDB (including real HTTP admin authentication); `check-eps-checkout` at 375/1440px (paid/fail/cancel/review/pending/retry/off); checkout-phone; guest-orders; WhatsApp orders; custom order editor; staff activity. Lint remains blocked before linting by the existing all-files-ignored ESLint configuration. See deployment runbook `scripts/EPS_LIVE.md`.
- Release source committed and pushed as `16970d3c` on `codex/eps-live-20261119`. VPS fetched it and compiled an isolated Linux candidate successfully (`EPS_CANDIDATE_BUILD_OK`) at `/root/amol-eps-preflight-16970d3c/api/dist`, using the existing production node_modules. Running `/home/amolbooks/api/dist` was not touched and no PM2 process was restarted. Safe-pull dry-run lists exactly the 19 reviewed EPS files, no deletions/runtime uploads/compiled storefront changes. Public homepage and checkout still return HTTP 200.
- NOT ENABLED / NOT DEPLOYED during preparation: live credential DOCX is encrypted; its password is still needed. SSH key is rejected, but owner signed into the Hostinger web console. Validate live credentials before any runtime change, build candidate away from live `api/dist`, back up code/dist/.env, dry-run and use `scripts/vps-safe-pull.sh`, swap the completed build and reload only `amolbooks-api`, with rollback on a failed health check. A real-money payment has not been performed.

## New Amol Books title দ্য পাওয়ার অব দুআ + all Amol Books titles on the popular shelf (2026-11-16, branch claude/staff-performance; NOT committed, NOT on live)

- `data/new-books/amol-books/books.json`: দ্য পাওয়ার অব দুআ (slug `the-power-of-dua`, hardcover, MRP ৳800, ৳327 off = ৳473, cost ৳120, stock 500, category দোয়া, দরূদ ও যিকর). Author আলিয়া উম্মে রাইয়ান (Aliyah Umm Raiyaan) is new; her bio (rewritten from Penguin's author page, not copied) is in the new `data/new-books/amol-books/authors.json`; photo (owner gave Rokomari author 121618) in `author-images/author-aliyah-umm-raiyaan.webp`, 145px as Rokomari serves it. Translator এ. এম. মাহির ফয়সাল. Cover = owner's image as 600px webp; sample = owner's 15-page PDF as is. Description written in the same style as সম্পদ ও রিজিক.
- `scripts/check-new-books.cjs`: an exact Taka discount no longer also needs a percentage, and owner-title descriptions may use `<strong>`/`<br>` (the existing সম্পদ ও রিজিক entry failed both rules).
- `gtm-snippets/homepage-redesign.html`: জনপ্রিয়তার শীর্ষে now always holds every Amol Books title (owner: "all the books from amol books publication will be in this section"), Amol Books titles FIRST (by sales; owner follow-up "put all the amolbooks publication books at first in every section" — confirmed: each topic shelf keeps its own topic-matching Amol Books titles first, as before), then best sellers, pins kept (new book pinned beside সম্পদ ও রিজিক). Own titles are fetched next to the 180-best-seller catalogue (`requestOwnBooks`, failure = left out), so unsold new titles still show. More than 12 own titles grows the shelf by rows of 12. Dua shelf: `the-power-of-dua` first in picks. Session cache key → `ab-home-catalogue-v5`. Simulated on the live catalogue: 9 own + 3 best sellers; `check-homepage-redesign.cjs` + `check-new-books.cjs` pass. Not checked in a browser (book isn't on live yet).
- To go live: commit + push (both branches), on VPS safe-pull, `node scripts/import-books.cjs amol-books --apply` (adds only the new book; সম্পদ ও রিজিক is skipped as existing), `node scripts/publish-books.cjs amol-books --facebook-catalog --apply`, restart API (snippet injected at start).

## District box OFF at checkout; delivery charge set from the address when the order is placed (2026-11-16, branch claude/staff-performance; committed and pushed 2026-11-16 to claude/staff-performance and codex/rollback-sunday-20260927; not deployed)

Owner, after the Clarity review: remove the জেলা field and the automatic (locked) delivery choice "for now". The customer picks inside / outside Dhaka by hand as before; at order time the charge follows the address they typed; the thank-you page shows the books, delivery charge and total.

- Checkout: `checkout-location-loader.html` is no longer in `storefrontSnippetFiles` (`main.ts`, with a comment on how to bring it back). No জেলা box, no lock, the page's own heading and radios as before. The ৳100 small-order rule and its note still show when the customer picks "outside" (they read the radio).
- API `DeliveryZoneService`: new `fromAddress(address)` — the place the address names when it is clear enough to charge by (another district, a Dhaka outskirt, a named Dhaka city area; "Dhaka" alone or no place = null). `forOrder` and `describe` use it when the order carries no district. Then the same rule as before: a charge that is right for the place is kept, anything else becomes the place's charge — raised (picked ৳60, address Feni → ৳75, or ৳100 under ৳294) or lowered (picked ৳75, address "Mirpur 10" → ৳60). Null = the customer's choice stands. The address is stored as typed; `city` = the district in English (Meta); `deliveryLocation` keeps `clientCharge` (what was picked) and `charge`. A district sent by the checkout (box on again) still wins. Abandoned checkouts get the place from the address too (`applyIncompleteDeliveryLocation`).
- Thank-you page: new `gtm-snippets/order-success-summary.html` (in `storefrontSnippetFiles`): under the "অর্ডার কনফার্ম হয়েছে" heading — each book × quantity and price (৳0 lines = "ফ্রি উপহার"), বইয়ের মূল্য, ডেলিভারি চার্জ (zone), ছাড় if any, সর্বমোট, a note "আপনার ঠিকানা (ফেনী) অনুযায়ী ডেলিভারি চার্জ ৳৭৫ ধরা হয়েছে।" when the charge differs from the one picked, and "বই হাতে পেয়ে ৳X পরিশোধ করবেন।" for cash orders. Reads GET /api/order/<id> (the call the page already makes). Built without p / div / span on purpose: the older thank-you script in `ui/dist/.../index.html` rewrites the smallest p/div/span that mentions "ডেলিভারি" (it overwrote the first version).
- Checked: `check-delivery-zone.cjs` (service cases for addresses, wiring), new `check-order-success-summary.cjs`, sticky-confirm, free-delivery and book-pair checks pass; type-check + build pass. Local API, six guest orders "TEST address-charge A–F" (#1031–1036, left in the local DB): Feni picked ৳60 → ৳100 (৳200 book); Comilla ৳60 → ৳75; Mirpur ৳75 → ৳60; "House 5, Dhaka" ৳75 kept; address with no place ৳60 kept; ফেনী সদর ৳75 kept. Browser (local, phone width): checkout has no জেলা box, both delivery options can be picked and the total follows; thank-you page shows the summary and the note.
- Known trade-off (owner's choice): the customer can see ৳60 at checkout and ৳75/৳100 on the thank-you page and at the door. Confirmation SMS / WhatsApp use the order's stored total. Wrongly read addresses are possible (the reader was tuned on 32 real addresses; "Dhaka" alone is never used).
- Not done: a full click-through order in the browser (local guest cart limits), real phone / Facebook in-app browser.

## Checkout: taps on the locked delivery-charge choice get an answer (2026-11-16; superseded the same evening — the district box is OFF, see the entry above; this code stays in checkout-location.js for when the box comes back)

Clarity, begin_checkout sessions of the last 3 days (100 of 239 listed, 17 timelines read, 3 watched): customers scroll to "ডেলিভারি চার্জ (যেকোনো একটি সিলেক্ট করুন)" before choosing a district and tap the options; since 2026-11-14 the choice is locked to the district (`.ab-dl-locked{pointer-events:none}`), so nothing happened. One recording: 4+ taps on "ঢাকা সিটির বাইরে ৭৫ টাকা", gone 19 s later. 5 of 17 sessions touched the delivery choice, 3 with repeated taps. These customers leave before typing a phone number, so Incomplete Orders never showed them (my same-day "no friction from the district field" reading was wrong on this point).

- `gtm-snippets/checkout-location.js` `deliveryTap` (document click, capture; the locked group lets the tap through to its parent, so the tap point is compared with the group's box): no district yet → the district box's error line "ডেলিভারি চার্জ জানতে আগে আপনার জেলার নাম লিখুন। ..." + scroll to the box + focus (the list opens). District chosen and the other option tapped → a note under the choice (`.ab-dl-why`): "আপনার জেলা “X”, তাই ঢাকা সিটির বাইরের চার্জ প্রযোজ্য। ..." with a "জেলা বদলান" button (scrolls to the district box, selects its text); the note goes when the district changes. Free-delivery orders are left alone. The choice itself stays locked.
- `deliveryHeading`: the page's `<h4>ডেলিভারি চার্জ <span>(যেকোনো একটি সিলেক্ট করুন)</span></h4>` now reads "(আপনার জেলা অনুযায়ী ঠিক হয়)". The payment heading is untouched.
- Checked: `check-delivery-zone.cjs` (new wiring cases). Local site, phone width: district set + tap on the other option → note with the button, choice unchanged; no district + tap → scrolled to the district box, focused, error set; heading changed. Taps were sent as click events at the option's position (the pane's real taps were unreliable today); not tried on a real phone / Facebook in-app browser.
- Other things the recordings showed, not changed: email (optional) is the second field; customers go checkout → book page → checkout again (9 of 17); the page is hidden mid-form in the Facebook app (5 of 17); two Buy Now buttons on the book page and two "অর্ডার করতে এগিয়ে যান" on the cart.

## Checkout: sticky "অর্ডার কনফার্ম করুন" bar on phones (2026-11-16, branch claude/staff-performance; committed and pushed 2026-11-16 to claude/staff-performance and codex/rollback-sunday-20260927; not deployed)

Owner: on the checkout, scrolling down should show a sticky order button where the bottom navigation is; scrolling up shows the navigation again. (Clarity the same day: the phone checkout is long and the order button is at the very end.)

- New `gtm-snippets/checkout-sticky-confirm.html` (listed in `main.ts` after `checkout-phone.html`): bar `#ab-checkout-confirm-bar`, yellow button on the nav's green. Shown while the last scroll went down (past 80px); hidden on scroll up and while a text box has focus (keyboard); it stays up when the page's own order button comes into view (owner asked, same day), off `/checkout`, and where the bottom navigation is not shown (wide screens). `body:has(...is-visible)` hides the bottom navigation meanwhile.
- The bar only presses the page's own submit button, so required fields, the district picker and the address warning all still run; it never sends an order itself. If something stops the order, that field is scrolled into view and focused; otherwise the bar's button is disabled for 4 s (no double tap).
- Checked: `node scripts/check-checkout-sticky-confirm.cjs` (wiring + safety rules). Local site at 375px: down → bar, up → navigation, at the real button → bar stays; tap with an empty form → no order, "This field is required" shown, name box scrolled to and focused; 1280px → no bar. The book-pair offer popup sits above the bar. NOT tested: a real order placed through the bar, and a real phone / Facebook in-app browser (80% of visitors).

## Search: related books when nothing matches (2026-11-16, branch claude/staff-performance; committed and pushed 2026-11-16 to claude/staff-performance and codex/rollback-sunday-20260927; not deployed)

Owner: "whatever people search, show related books". Live Customer Searches, 30 days: 591 searches, 389 terms, 141 terms logged as "found no books"; 117 of them still find nothing with the current live search (half-typed or badly misspelled titles, topics like "parenting" / "জীবনী বই", books the shop does not have like "rich dad", and non-book text like "delivery").

- `api/src/pages/product/product-search.util.ts` `relatedSearch(candidates, query, limit = 12)`: used only when `rankSearch` returns nothing. Scores each book by the typed words it shares (word start; close spelling up to a quarter of the word wrong, also against the start of a longer word; Bengali from 4 letters, Latin from 6), by topic (`RELATED_TOPICS`: parenting, জীবনী/সীরাত, বিয়ে, আরবি, business, wealth, নামাজ, দুআ, productivity, নারী, ইতিহাস, তাফসীর, হাদিস, রমাদান, ঈমান), ignores filler words (`RELATED_STOP_WORDS`), drops weak likenesses (score under 3), fills a short list up to 8 with best sellers (`totalSold`). Nothing shared at all = best sellers, kind `popular`; otherwise `similar`.
- `product.service.ts`: `rankedSearchIds` returns `{ ids, related }`; `getAllProducts` adds `related: 'similar' | 'popular'` to the answer (count = the related books). `SEARCH_FIELDS` now reads `totalSold`. `product.controller.ts`: a search answered with related books is still logged with 0 results, so the "Found no books" tab keeps working as the list of books to bring in.
- Storefront (`storefront-product-sections-script.ts`): header dropdown shows “<search>” নামে কোনো বই পাইনি। কাছাকাছি বইগুলো দেখুন। (or আমাদের জনপ্রিয় বইগুলো দেখুন।) above the books, only when no author/publisher matched; the results page `/product-list?searchQuery=` gets the same note above the list (`mountSearchRelatedNote`, one extra get-all?q= with pageSize 1; the search log merges it with the page's own request).
- Checked: `check-product-search.cjs` (new 2b unit cases + service cases; the old "xyzqwe gives []" case now expects related books), `check-search-insights.cjs` pass; type-check + build pass. 76 real not-found terms run against the live catalogue: 45 similar, 31 best sellers ("পোডাক্টেট মুসলিম" → প্রোডাক্টিভ মুসলিম, "দি বারাকা" → দ্য বারাকাহ ইফেক্ট, "উদ্দোক্তা" → মাইন্ডম্যাপ, "parenting" → সন্তান/ছোটদের books, "rich dad" → সম্পদ books). Local site: results page and dropdown both show the note and the books.
- Known: `check-search-authors.cjs` fails at "one entry per publisher 9 !== 11" (duplicate ids in `data/publisher-profiles/publishers.json`) — not from this change, not fixed. Topic list is hand-made; add words there when the Customer Searches page shows new ones.

## Small orders outside Dhaka pay ৳100 delivery (2026-11-16, branch claude/staff-performance; committed and pushed 2026-11-16 to claude/staff-performance and codex/rollback-sunday-20260927; not deployed)

Owner: an order with books under ৳294 going outside Dhaka city is charged ৳100 delivery (normal outside charge is ৳75).

- Rule lives in `gtm-snippets/delivery-zone-core.js`: `SMALL_ORDER = { below: 294, outside: 100 }`, `smallOrderCharge(zone, charge, productTotal)`, and `chargeFor(zone, weight, shipping, productTotal)` (4th argument optional; left out = old behaviour). "Books total" = regular price minus product discounts (checkout `cartSubTotal - cartDiscountAmount`; coupons not counted). ৳294 exactly pays the normal charge. At least ৳100: a heavier weight tier above ৳100 stays. Free delivery (0) stays free. Inside Dhaka city unchanged.
- Checkout: `gtm-snippets/package-free-delivery.html` `patchCheckout` (the one place that reaches the Angular checkout class on the live build; `app-checkout.__ngContext__` is a number there, so an instance patch from checkout-location.js never attached — tried first, removed). It wraps `calculateDeliveryCharge` and `previewDeliveryChargeOutsideDhaka`, so the charge line, grand total, the "বাইরে .. টাকা" label and the order request show ৳100. Its own copy of 294/100; `check-delivery-zone.cjs` fails if it differs from `SMALL_ORDER` in the core. Outside = radio not "1", or the saved-address Savar/Dohar/... case.
- Note under the delivery choice while the ৳100 applies (owner, 2026-11-16): "আর ৳X টাকার বই নিলে ডেলিভারি চার্জ মাত্র ৳75" + "৳২৯৪-এর কম অর্ডারে ঢাকার বাইরে ডেলিভারি চার্জ ৳১০০।" (`.ab-small-order-note`, `setSmallOrderNote` in package-free-delivery.html; X = 294 − books total, rounded up; ৳75 = the normal charge for that cart). Gone when the cart reaches ৳294, inside Dhaka is chosen, or delivery is free. Text checked by unit test only; not yet seen on the page (the pane cart was ৳567).
- API (`DeliveryZoneService.forOrder` / `chargeForSaved`, called from `order.service.ts`): same rule from the server's own prices, so a wrong client charge is corrected; abandoned checkouts with a district follow it too (`subTotal - discount`).
- Not changed: orders without a district (staff manual orders, WhatsApp orders, old pages) keep whatever charge they are given; the top strip still says "ঢাকার বাইরে ৳৭৫" (true for ৳294+).
- Checked: `check-delivery-zone.cjs`, `check-package-free-delivery.cjs`, `check-book-pair-offer.cjs`, review-request and custom-order checks pass; API type-check + `nest build` pass. Local dev server (2026-11-16): real checkout page label reads "ঢাকা সিটির বাইরে ১০০ টাকা" for a small cart; 5 guest orders posted to the local API: ৳200 book Feni sent ৳75 → saved ৳100 (total ৳300); sent ৳100 → kept; ৳294 book Feni → ৳75; ৳200 book Mirpur → ৳60; 2 × ৳200 Feni → ৳75. They are still in the local test DB as "TEST small-order A–E" (#1026–1030). NOT done: a full click-through order in the browser — the local checkout did not load the guest cart (৳0 summary), so the summary line/total with a real cart were not seen; look at one small order on live after deploy. Local DB only: copied live shipping-charge rules in (was empty), gave test book `test-ss7fx7` an author + weight.

## Review Requests page: list who wrote a review, with phone and order (2026-11-16, branch claude/staff-performance; committed and pushed 2026-11-16 to claude/staff-performance and codex/rollback-sunday-20260927; not deployed)

Owner asked how to see the customers who reviewed, contact them and open their order. Before: table showed only the latest 50 requests, no phone, no filter.

- `GET /api/order-review/admin/stats?days=&show=` — `show` = `reviewed` | `replied` | `problem` (anything else = all). Filters only the table (`recent`, max 50); the six totals are unchanged. Each row now also has `phone`, `wa`, `reviewList` (book, slug, rating, text, published).
- `gtm-snippets/review-requests.html` — "Customers" dropdown; the Tapped / Wrote a review / Had a problem cards are buttons that set it (click again = all). New Phone column: number (tel:), "Chat" (whatsapp-inbox.html?wa=), "WhatsApp" (wa.me). Review stars + text + Published/Waiting shown under the row. Order number still opens custom-orders.html?q=.
- Approving reviews is unchanged (admin Reviews / Customer Manager Feedback).
- Checked: `node scripts/check-review-requests.cjs` passes (new assertions for `show`); page looked at with a mock stats server. `api/dist` not committed (local build includes the uncommitted EPS draft).

## Delivery charge by district at checkout (2026-11-14, branch claude/staff-performance; committed and pushed 2026-11-14, not deployed)

- Owner: customers outside Dhaka pick "ঢাকা সিটির ভেতর" (৳60 tier) by mistake; the charge should follow the address. Rule (owner said "Yes, build it" to this): Dhaka city areas = inside; every other district (Gazipur, Narayanganj included) and the Dhaka-district outskirts Savar, Ashulia, Keraniganj, Dhamrai, Dohar, Nawabganj = outside. Address naming another place = warn, not block.
- `gtm-snippets/delivery-zone-core.js` (browser + API, one file): 64 districts (Bengali/English/Banglish spellings), Dhaka city areas, outskirts, near-Dhaka places (Tongi, Fatullah, ...). `detect(address)` (last other district named wins), `zoneFor`, `mismatch`, `chargeFor` (same weight rules + fallback as the Angular checkout), `withLocation`. Town names every district has (Kotwali, Cantonment, New Market, ...) never guess Dhaka alone. Both য় forms handled (NFC).
- `gtm-snippets/checkout-location.js` (served with the core by `GET /api/storefront-page/checkout-location.js`, loaded on /checkout by `checkout-location-loader.html`, listed in `main.ts`): জেলা select (ঢাকা first) + Dhaka area select under the address box, filled from the address unless the customer picks by hand, remembered in localStorage. Sets and locks the inside/outside radio, shows the charge. "অর্ডার কনফার্ম করুন" is stopped until a district (and Dhaka area) is chosen; an address naming another place asks once ("... ঠিক আছে, অর্ডার করুন" / "জেলা বদলান"). The order request gets `deliveryLocation {district, area, confirmed}`.
- API: `api/src/shared/delivery-zone` (`DeliveryZoneService`, imported by `OrderModule`, `@Optional` in `OrderService`). In `newOrderMake`: with a district, the charge the checkout sent is kept if it is the zone's weight tier or base charge (the saved-address checkout uses base), else replaced by the tier (cart weight from product `weight`, packages 0, like the checkout). Free delivery stays 0. Order saves `deliveryLocation` (district, area, names, zone, mismatch, confirmed, weight, client and final charge); area/district appended to `shippingAddress` when it does not name them (not when it names another place). Orders without a district (other order forms, old pages) unchanged.
- Dashboard (`custom-orders.html`): district chip under the address (blue = Dhaka city, purple = outside) and a red "ঠিকানা মিলছে না: <place>" flag; order popup shows the zone from the district.
- Checked: `node scripts/check-delivery-zone.cjs` (detection, mismatch, charges, wiring) + the other order/checkout checks pass; API type-check and build pass. Local API (port 3001): 8 guest orders (Feni sent ৳60 → saved ৳75; Mirpur ৳60 kept; Savar → ৳75; heavy 1.5 kg Feni ৳80 → ৳95, base ৳75 kept; no/unknown district unchanged) — removed afterwards, stock put back. Browser (logged in, phone and desktop width): auto-detect Mirpur/Feni, locked radio, blocked without district, mismatch warning then order with district saved, dashboard chip + flag; test order removed. Guest checkout UI not clicked through (same page, same order call).
- Round 2 (owner: a dropdown makes people in a hurry give up; fill it from the address, else let them search; send the district to Meta CAPI as town):
  - The জেলা field is one type-to-search box (combobox): all districts, Dhaka city areas ("মিরপুর, ঢাকা"), Dhaka outskirts ("সাভার, ঢাকা"), Bengali or English, typos one letter off ("comila", "sylet"), and upazila names find their district ("gafargaon" → ময়মনসিংহ). Before typing it lists ঢাকা সিটি + busy districts. Leaving the box with one clear match takes it; Enter never sends the order from the box. The separate Dhaka area select is gone.
  - Address auto-fill: "Dhaka" alone now means ঢাকা সিটি (inside); spelling folds (gonj/ganj, doubled letters, ড়/র, ী/ি, ূ/ু, ণ/ন); upazila table (370 upazilas from github.com/nuhil/bangladesh-geocode, MIT, credited in the file; rebuilt with `scripts/build-delivery-zone-upazilas.cjs <folder>`; leaves out "Sadar", names two districts share, district/Dhaka-area names and everyday words/names like Kasba, Bandar, Ruma) used only when the address names no district. 32 addresses from the owner's order list are tests in `check-delivery-zone.cjs`; all pass.
  - Meta town: order `city` = district in English ("Feni", "Cox's Bazar", Dhaka areas = "Dhaka"; staff pages, EPS and dashboards read it); `deliveryLocation.metaCity` = Meta form (letters only, Facebook spellings: chittagong, comilla, bogra, jessore, barisal). Both server Meta Purchase paths (manual orders + website gap-fill, direct and via Tagioo) use it first as ct / city. The checkout sends `city` = Meta form in the order request; the storefront's purchase tracking already copies `req.city` into `user_data.city` and the `[Stape] DT - purchase` Data Tag already maps `city`, so browser Purchases carry it with no GTM change. `meta-match-data.html` keeps the town hashed (ct) for the visitor's storefront CAPI events (PageView/ViewContent/AddToCart/InitiateCheckout) and adds `city` to the begin_checkout/add_payment_info Data Tag pushes; those two tags need the updated `GTM-NNZV54QJ_checkout-customer-data.json` merge import (city row added) to forward it — optional.
  - Dashboard address no longer repeats the city when the district chip shows.
  - Banglish by ear (owner typed "borishal", nothing picked): Latin words are folded to a sound key on both sides (ph=f, no h next to a consonant, h between vowels kept so Meherpur ≠ Mirpur, silent final e, v=b, z=j, c=k, y=i, w=o, o=a, e=i, no doubled letters) — borishal, rongpur, vola, nowakhali, komilla, gajipur, joshor, silet, pobna, brammonbaria all match; a few odd ones are aliases (rajshai, moymonsingh, tangile, moulovibazar). The check now fails if any two places fold to the same name or if an everyday address word (road, house, bazar, para…) folds into a place. Upazila table rebuilt with the new folding (369).
  - Owner's export of the last 100 orders (2026-11-14): 96/100 right at first; fixed the rest and now 100/100 (district and inside/outside, no false warning). Added: Mirpur also answers to Shewrapara/শেওড়াপাড়া/Kazipara, Gendaria to "gendria"; Bengali folds শ/ষ→স (কুস্টিয়া) and ন্জ→ঞ্জ (চন্দ্রগন্জ); a last-resort typo match against district names (a word of 7+ letters one letter off, only if one district fits: "patuakhili"). Note: "চকবাজার থানা" alone is read as Dhaka (Chattogram also has a Chawkbazar thana). The tests hold these addresses with names, phone numbers, house numbers and workplaces removed; the CSV itself is not in the repo.
  - Second export, 300 more orders (2026-11-14), with the courier charge as ground truth for the zone (৳55–75 = Dhaka city, ৳85+ = not): 200 of 201 delivered orders match (the one left is a Sylhet city order the courier charged ৳60; outside Dhaka for us, correct). Every detected district reviewed by hand; fixed: a division named after the district ("kaligonj, Lalmonirhat, rongpur" was Rangpur — now the district wins when it is in that division; DIVISIONS table), "নারায়ন গঞ্জ"/"Narayan gonj" with a space, "Keranigong" (-gong = -ganj), "।" and "•" as separators, typo fallback also for Bengali words of 5+ characters and Dhaka areas ("বগুডা", "ককসবাজার", "sectetariat"), Secretariat/সচিবালয়/Segunbagicha → Ramna (Dhaka city), "n.gonj" → Narayanganj. 3 of 300 give no district and need a pick: an address cut off mid-word, "katakhali" (several districts), a street with no city. First 100 still 100/100; no false mismatch warning on any of the 400. Cleaned cases from this batch added to the tests.
  - Incomplete Orders (owner: "would the abandoned-order capture work with these changes?"): capture was never blocked — the storefront saves the form on phone/address changes (debounced), on leaving, and by keepalive fetch on tab close, all independent of the order button. Gaps fixed: the saved row had no district and could keep a stale charge. `__ngContext__` is only a number in this Angular build (no component access), so `checkout-location.js` adds `deliveryLocation` + `city` to the storefront's own incomplete-order requests (XHR and the keepalive fetch, as `storefront-attribution.js` does for attribution), remembers the row id, and sends one PUT with just the district when it is picked later. API: `applyIncompleteDeliveryLocation` checks/describes it (`DeliveryZoneService.describe`, city = English district) on add/merge/update ('deliveryLocation' added to the public update whitelist and merge fields, schema field on IncompleteOrder); `syncIncompleteDeliveryCharge` + `chargeForSaved` keep the row's charge right for the district (its own if valid, else the weight tier; total adjusted; 0/free and converted rows left alone). Converting (`addOrderAdmin`, POST /order/add from the dashboard) copies the row's district and city onto the order (chip, Meta town). Incomplete rows show the district chip. Tested locally on the logged-in checkout: address typed → row saved (no district); district picked by hand → row got ফেনী/Feni; switched to Mirpur → charge 75→60, total 385→370 as on screen; a stale keepalive save with ৳75 came back to ৳60; converted via /order/add → order #1029 with Mirpur/Dhaka, ৳60/৳370. Test order removed, stock and the test row restored.
  - Checked: all related checks pass, API type-check/build; local API orders saved city "Cox's Bazar"/metaCity "coxsbazar" etc. (removed, stock put back); browser at phone width: search + tap, typo auto-take on leaving, address auto-fill (Dhaka/Ashulia/ময়মনসিংহ/গফরগাঁও/Habigonj), hashed town saved. Not run: `check-meta-match-data.cjs` (needs Playwright; its assertions still hold for a new visitor).
- To go live: commit + push, safe-pull, `cd api && npm run build && pm2 restart amolbooks-api` (snippet list and new module need the restart). Optional: import the updated `GTM-NNZV54QJ_checkout-customer-data.json` into Web GTM (Merge, overwrite the two Data Tags) so begin_checkout/add_payment_info also send the town.
- Live check after deploy (2026-11-14): district box, ৳75 for Barishal, review page and account scripts work on www.amolbooks.com; admin routes 401 without login. Fix found there: "Bogra sherpur" said Sherpur district. Three upazilas share a district's name (Sherpur in Bogura, Kishoreganj in Nilphamari, Faridpur in Pabna; left out of UPAZILAS): `NAMED_LIKE_DISTRICT` in the core drops such a district when its parent district is also named. Charge was right either way (both outside); only the label and Meta town change. check-delivery-zone +10 cases. Deploy: safe pull + `pm2 restart amolbooks-api` (the API caches the core; the checkout script is read per request). Committed and pushed 2026-11-14.

## Author/publisher link audit; authors for 5 books; covers + 1 PDF for the last 7 drafts (2026-11-13, branch claude/staff-performance; committed and pushed 2026-11-13 as ed67e722 to claude/staff-performance and codex/rollback-sunday-20260927; not run on live)

- Audit (owner: "any more issue like this with any other author and publication links"): live 255 authors, 12 publishers, 18 categories, 417 published books. Only ( ) broke pages (27 authors + 1 book, fixed in the review-request work). Dots in 62 author slugs, `%` in "500 shobder kuraner 75%", `/` in "quraner-shounorjo/" all open fine from search, cards and direct links (Angular routerLink commands and the shop's own links encode them). No book points at a missing or renamed author/publisher.
- Found: the author page (`365` chunk, filter only `author._id`) and the book page's "more by this author" + related lists (`158` chunk) send no `status`, and public `POST /product/get-all` adds none, so all 52 live drafts show on 42 author pages and open with Buy Now. Publisher/category list pages filter `status: publish`. Admin uses the same unguarded endpoint, so a server-wide default would hide drafts from staff; not fixed yet (owner asked to complete the drafts first).
- `data/book-authors/2026-11-13.json` + `scripts/set-book-authors.cjs <set> [--apply]`: links authors to books with none (keeps any existing author), creates missing authors (name, English name, slug without ( )), backup in api/backup/db/, `timestamps:false`. Amol Notebook → আমল বুকস টিম (owner); জীবন যদি হতো নারী সাহাবীর মত → ড. হানান লাশিন and যাকাত : হ্যান্ডবুক → ড. মোহাম্মদ মানজুরে ইলাহী (Wafilife 4614 / 3309); তত্ত্ব ছেড়ে জীবনে → শরীফ আবু হায়াত অপু (our cover; not on Wafilife/Rokomari); উম্মাহর কিংবদন্তিরা → মুহাম্মাদ আম্মারুল হক ("অনুবাদ ও সংকলন" on our sample's title page). 3 new authors. Amol Notebook still has no publisher.
- `data/book-media/2026-11-13-drafts/` (run with the existing `scripts/attach-book-media.cjs`): covers for the 6 new Samakalin titles + প্রিয় নবিজির গল্প শুনি, and its sample PDF (11 pages). Still not on Wafilife; Rokomari covers are 260x372 with a stamp. Stamp removed by inverting the overlay (fitted from 12 plain Rokomari covers; per-part position and strength per cover; the no-phone variant sits 31 px right; corner badge and logo patched from a matching nearby area), saved 520x744 webp. Faint trace left only on জীবনের বাঁকে বাঁকে at 2x. PDF: Rokomari look-inside centre logo inverted the same way (fit from 19 white pages of other books + the book's own pages), rim smoothed, Amolbooks logo added; page 12 dropped (Rokomari's scan has a white box over the text).
- Tested both scripts on a throwaway DB on the preview Mongo (dry run, apply, second run no-op, existing author kept); DB dropped, test backups removed. All 96 existing live draft cover/PDF files load.
- To go live: commit + push, safe-pull on VPS, `node scripts/set-book-authors.cjs 2026-11-13` then `--apply`; `node scripts/attach-book-media.cjs 2026-11-13-drafts` then `--apply`. Then all 52 drafts have a cover and a sample PDF.
- Logged-in local testing (owner asked to log in to look for issues): `local-api-only.html` now also drops the `Authorization` header on any request that still goes to apisub (XHR and fetch), so a local login sends no token to live; reload of /account/profile while logged in: every account call local, only the public book list (credentials omitted) live. Snippets are baked into index.html at server start: restart the preview after editing one.
- Owner: "why the delivery charge is more while logged in" — delivery is by cart weight (≤1 kg 60/75, 1–2 kg 80/95…). On localhost only, `renderCheckoutCartMirror` lists the browser cart while Angular prices delivery from the account cart; the test account cart had 3 books (1,022 g) vs 1 shown. Live has no mirror (same cart for list, subtotal and delivery). Not changed.
- Owner: "why the review star shows two times" (book list page): `homepage-redesign.html` `decorateCovers` adds a text-star `.ab-card-rating` row to every native card whose book has ratings, and the list page's native cards also render icon-font `ul.star`. Now the card gets `ab-card-rated` and its `.text-aria ul.star` is hidden; cards without our row keep the native stars. Checked: /product-list 15 cards, 0 doubled; homepage 234 cards, 0 doubled; check added to `check-homepage-redesign.cjs`. Affects live too (same snippet).
- Owner: "why this preview is not showing any pdf" (একটু পড়ে দেখুন on localhost): the viewer fetches `apisub…/api/upload/files/<pdf>`; `local-api-only.html` rewrote it to the local API, which has no such file (404), so the viewer spun forever. Public GETs under `/api/upload/` and `/api/storefront-assets/` now stay on live (no account data; the login token is dropped there anyway). Local only — live was never affected. Checked: Barakah Effect sample loads from live (200) and renders.
- Owner (2026-11-14): editing an order in the order dashboard (`api/upload/static/custom-orders.html` + `admin-incomplete-order-editor-script.ts`) jumped back to page 1 after Save — the editor did `location.reload()`. Now it closes and calls the dashboard's new `refreshOrdersInPlace()` (re-fetch the same page/filters without the skeleton, restore the window and table scroll, refresh the counts); pages without that function still reload. Opening the editor also reset the page to the top (body overflow lock), so Cancel lost the place too: the editor now remembers the scroll on open and restores it on close. Also: on localhost the dashboard used a hard-coded `http://localhost:3000` API while the editor used the page origin (list and saves could hit different servers; 127.0.0.1 even pointed at the live API) — both now use the page's own origin locally; production unchanged. Editor script tag bumped to `?v=20261114-1`. Checked locally: page 3 (51–75), scrolled to 1307 px, edit → save: same page, same 1307 px, same row, no reload, "Order updated" toast; a ৳5 discount change showed immediately (৳1,620 → ৳1,615) and was put back. Needs API deploy (editor is served from api/dist).
- Owner (2026-11-14): "fix the wishlist wording and empty notifications page". The compiled storefront's `assets/i18n/bn.json` calls the wishlist "উপহার তালিকা" (heading, footer link, add/remove buttons and messages); `main.ts` (`patchStorefrontTranslations`, at startup like index.html) rewrites only those texts to উইশলিস্ট / উইশলিস্টে রাখুন / "আপনার উইশলিস্টে N টি বই আছে", keeping the file's layout and CRLF; য় is matched in both stored forms. Dashboard heading map and the mobile account menu label too. `customer-dashboard.js` `polishNativePages`: Bengali digits in the wishlist count; empty wishlist → "আপনার উইশলিস্ট এখনো খালি" + "বই দেখুন" (/product-list); empty notifications → "এখনো কোনো নোটিফিকেশন নেই"; shown only 1.2 s after the page opens (no flash before the list loads). Checked: wishlist "২ টি বই", footer/menu/book-page texts, empty wishlist (rows removed in the page only), empty notifications. Needs API deploy (bn.json patch runs at start).
- Owner: "there should be a section customer bought together with + icon" (book page, localhost): the native `app-bought-together` ("পাঠকেরা একসাথে কিনে থাকেন", + between books, Add All) reads `GET /api/product/get-bought-together?productSlug=` — sets made by staff in the live admin; the preview DB has none, and the local launcher (`.claude/staff-dev/guard.cjs`, LOCAL_PRODUCTS=1) plus `local-api-only.html` sent that read to the local API, so it came back empty. First fix (read it from live) showed the shop-wide fallback set, not "this book + 2" (owner: "products here are wrong"): live's book read (`get-by-slug`) carries `boughtTogetherProducts` (self + picks / shop-wide set), and locally that read comes from the preview DB, which had no `boughttogetherconfigs` record and per-book `boughtTogetherIds` pointing at live ids. Now `.claude/staff-dev/sync-public-data.cjs` copies both from live, matched by slug (`ONLY=bought-together` runs just that step in ~1 s; it also now times out live calls after 60 s and exits on errors instead of hanging; live get-all needs `filter: null`, not `{}`), and the guard.cjs exemption is undone. `local-api-only.html` keeps get-bought-together on live (matters only with LOCAL_PRODUCTS off). Live was never affected. Checked: রাহে বেলায়াত, হাদীসের নামে জালিয়াতি, দ্য বারাকাহ ইফেক্ট, কুরআন বোঝার মজা, প্রোডাক্টিভ মুসলিম give the same three books as live; রাহে বেলায়াত page shows ৳341 + ৳200 + ৳315 = ৳856, save ৳459.
- Found while there: public product reads return `costPrice` (purchase cost) to anyone — `get-bought-together` / `-by-product` select it, and public `POST /product/get-all` returns it when asked (the storefront itself asks in its related-books calls). Not changed yet (admin uses the same unguarded get-all).
- Owner: "remove this part" (the "11 হাজার পাঠক সংগ্রহ করেছেন যেসকল বই" grid under the footer on book pages): it came from an old inline script in the compiled `ui/dist/.../index.html` (`#__shudhui-section`, tag 69a3b7f2…, appended to `.product-details`/…/`app-root`, so it landed after the footer when the page was not ready; the earlier fix only hid it inside app-product-details). `main.ts` now strips that script (`legacyShudhuiSectionScriptPattern`) on both page paths, like the other legacy tags; one script (6.6 KB) removed, the rest untouched; also saves its tag + product requests per book page. Live needs the API deploy. Checked locally: no section, no tag call; check added.
- Owner: "আমার অর্ডার দেখুন" button — "put it in footer and if I'm logged in ... redirect me the customer dashboard": `guest-orders.html` no longer adds it to the header menu; it is the first item of the footer help links (`<a href="/account/orders">`, next to "কীভাবে ওয়েবসাইটে অর্ডার করবেন?"). Side menu, login page and thank-you page entries stay. Clicking any entry while logged in (localStorage `Amolbooks_USER_1_<n>`) routes to /account/orders (SPA popstate) instead of the phone/OTP popup; guests still get the popup. `header-redesign.html` pill styles for it now match nothing (left in place). Checked: logged in → /account/orders "আমার অর্ডার", no popup; guest (127.0.0.1, separate storage) → popup; header has no button.
- Owner: "replace all" (icons): new `gtm-snippets/storefront-icons.html`, generated by `scripts/build-storefront-icons.cjs` (edit the script, then run it; `--check` fails when stale) and injected on every page (main.ts list, after bracket-paths.html). 56 drawings covering every `fa-*` name in the loaded Angular chunks and our customer snippets (solid/outline variants for heart, star, bookmark; half star; brands Facebook/Instagram/X/Telegram/WhatsApp/Google): `::before` content emptied and the SVG used as a CSS mask on currentColor at 1em, so colour/size follow the element and Angular markup is untouched. The Font Awesome stylesheet still loads (after page load) for anything unlisted. Checked: home, book list, book page, cart, checkout, account pages, author/category lists — 0 visible icons left on the font; footer social, rating stars and a sheet of all 49 drawings look right. Not in scope: staff-only pages (customer-manager, staff-live) still use the font.
- Owner: sticky bar (#ab-sticky-commerce) "replace these two icons too": menu (`fa-bars`) and bag (`fa-shopping-bag`) are now inline SVGs in our template (`.ab-sticky-icon`, 1.4rem, currentColor); desktop cart chip fallback bag too. Checked: both draw, bag opens /cart, menu (click on the drawing) opens the category list. Still on the icon font (native Angular): header/side menu icons, footer social icons, product-page rating stars; our staff-only pages (customer-manager, staff-live) too.
- Owner: wishlist page trash "replace this icon as well": `customer-account-mobile.html` (head style, all pages) hides `.wishlist-area .delete > span > i.fa-trash` and draws a white inline-SVG trash on the native green circle; click unchanged. Checked on /account/wishlist (2 items); check in `check-review-requests.cjs`.
- Owner: card wishlist heart "takes long time to load" (Font Awesome glyph): `homepage-redesign.html` hides the `<i>` in `app-product-card-one .heart` and draws the heart as an inline SVG background (white outline off; solid #129245 on the existing white circle when `.active`). Click handling unchanged.
- Owner: product page buttons "not responsive for tablet": native layout stacks them only up to 550 px and our grid starts at 992 px, so 551–991 px squeezed Buy Now / Add to Cart into narrow wrapped boxes. New `@media (min-width: 551px) and (max-width: 991px)` grid in `storefront-product-sections-script.ts`: two equal buttons, WhatsApp full width below. Checked 796 and 990 px (2+1), 1200 px unchanged (one row of three).
- Owner: "in this section you can show other books from the same publication": the shelf already lists the same publisher's in-stock books (দারুল ফালাহ has 4, so 3 others). Made it obvious: line under the heading "প্রকাশক: <name> · সব বই দেখুন →" linking `/product-list?publisher=<slug>&publisherId=<id>`; shelf cards stretch to one height with price and Add to Cart aligned (the homepage star row had pushed one card's price/button down). Needs `npm run build` (api/dist) + restart; checks added to `check-product-detail-polish.cjs` and `check-homepage-redesign.cjs`. Playwright checks (bottom-navigation, checkout-delivery-stability, pagespeed-runtime) can't run here (no playwright module).
- Dashboard order lines showed the list price (seeded test order had only list prices and ৳0 totals). `customer-dashboard.js` now shows `unitPrice || salePrice` (what checkout saves after the book's discount) with the list price (`regularPrice`) struck through; test order fixed in the preview DB (৳310/৳315, total ৳685) and in scratch `seed-preview.cjs`; check added in `check-review-requests.cjs`.

## WhatsApp review request 14 days after delivery (2026-11-13, branch claude/staff-performance; committed and pushed 2026-11-13 as ed67e722; not deployed)

- Owner: ask for reviews instead of copying Rokomari/Wafilife reviews (declined: fake reviews); "send a followup message after 2 weeks the book is delivered" — 14 days, no timing test.
- `api/src/pages/review-request/` (ReviewRequestService + controller + module): every 10 min, between 19:00 and 21:00 Dhaka, each order delivered 14 days ago (+3 catch-up days; Delivered status date, else the courier "delivered" update) is looked at once and gets the WhatsApp template `review_request` ({{1}} name, {{2}} books without gifts, {{3}} `amolbooks.com/rate/<token>`) with quick replies ভালো লাগছে / এখনো পড়িনি / সমস্যা আছে. Not asked (recorded in `order.reviewRequest` with the reason): cancelled/refunded/returned/partial, number asked in the last 30 days, said "stop", open inbox request, staff numbers, no BD mobile, gifts only. Optional holdout group.
- Taps (WhatsappService `review_*` payloads, free answers): liked = link + coupon line + one book (same author → publisher → category best seller, published, in stock, never bought on that number; none if they already reordered); unread = link (60 days); problem = link + `customerRequest.kind = 'problem'` → "⚠ Has a problem" in the WhatsApp Inbox / Orders page until Mark done (inbox keeps problem requests open on delivered orders). "stop"/"বন্ধ" text → `followUpOptOut` on the chat.
- Review page inside the storefront (owner: "put the actual amolbooks header and footer"): `/rate/<16-char token>` → main.ts 302 to `/pages/order-review#t=<token>` (noindex); storefront snippet `gtm-snippets/order-review-loader.html` (in the snippet list) moves the token out of the address bar before Angular/analytics load (also works if nginx serves index.html for /rate/ itself) and loads `gtm-snippets/order-review.js` from `GET /api/order-review/page.js` (apisub in production). The page fills `app-extra-page-view` (Angular's empty "Coming Soon!" page) so the real header, menu, search, cart and footer are around it. The order's books, stars + text + optional photo (shrunk, `/api/upload/single-image`), name shown on the review. API `GET/POST /api/order-review/:token`: pending review (`status:false`, approve in admin Reviews), `order` + `verifiedPurchase:true`, one per book per order, editable until approved, link closes after 60 days; coupon (`REVIEW_REWARD_COUPON`) shown after the first review.
- Login on the review page (owner: "login with this phone number and mobile otp code ... address, name, phone no and the book he ordered is saved"): `POST /api/order-review/:token/login-code` sends an SMS code to the order's own number (GuestOrdersService codes: 1/min, 5/hour, 5 tries, 5 min), `POST .../login` checks it, finds the account whose username is that number or makes one (random password, registrationType phone), fills an empty name/phone/addressLine, adds the order's address to the address book (default if it is the first), links the number's orders that are in no account (`order.user`, updatedAt untouched; orders with `metaPurchaseStatus` sending/failed are skipped because the user id becomes the Meta external_id), and returns the storefront's own saved login (`localStorage['Amolbooks_USER_1_1']` = CryptoJS AES of {token, expiredDate, userId} with the bundle's storageSecret; key and secret read from ui/dist main bundle, `api/src/pages/review-request/storefront-login.ts`). The page saves it and reloads: header shows "আমার একাউন্ট", orders in /account/orders. Drafts survive the reload.
- Staff page `gtm-snippets/review-requests.html` (Analytics → Review Requests, `GET /api/order-review/admin/stats`): sent/read, taps, reviews, reorders in 30 days (+ suggested book bought, holdout comparison), problems, opt-outs, skip reasons, latest 50.
- Security fix found on the way: `POST /api/review/add-by-admin` had its guard commented out (anyone could post reviews under any name); now admin login, super_admin/admin, CREATE permission (the admin panel sends the `administrator` header on every request).
- Security fix 2 (found 2026-11-13): `POST /api/user/social-signup-and-login` gave a login token for ANY existing account from just the phone/email sent (Google details are decoded in the browser; the storefront's phone-only login sends only the number). Now it refuses existing accounts (they use password, "forgot password", or the review-page SMS code); it still makes new accounts (Google sign-in is hidden anyway). Not fixed: `signup-and-login-password` does not check the signup OTP on the server, so someone could register a number that has no account yet; orders made later on that number join that account (existing order code links by phoneNo).
- Off until the owner gets the template approved and sets `WHATSAPP_TEMPLATE_REVIEW_REQUEST` (text + settings in scripts/WHATSAPP_ORDERS.md). New order indexes: review_request_token (unique, partial), review_request_wa, review_request_at; review index review_order_product (unique, partial).
- Checked: `tsc --noEmit`, `nest build`, new scripts/check-review-requests.cjs (selection + reasons, template + buttons, taps, stop, suggestion, page API, holdout, stats, wiring) and check-whatsapp-orders / check-whatsapp-inbox / check-search-insights / check-staff-activity / check-review-reliability pass. Local preview (:3001, labelled test order, removed after): page at 375 px, 2-star review saved as pending.
- Checked again after the storefront page + login: `tsc --noEmit`, `nest build`, check-review-requests (now also: loader token handling, page.js served, CryptoJS-compatible saved login readable by crypto-js, key `Amolbooks_USER_1_1`, new account / existing account / closed account / old link / one code per minute / code works once, address not doubled, orders in another account untouched, social login refuses existing accounts) and check-guest-orders / check-password-reset-security / check-whatsapp-orders / check-whatsapp-inbox / check-review-reliability / check-seo-routing / check-storefront-seo / check-storefront-title-sync / check-admin-password-roles pass. Local preview at 375 px: real header/footer, SMS code (local fake gateway, nothing sent), login, header "আমার একাউন্ট", /account/orders lists the order; local API returns name, phone, address and both books.
- Slip during that test: the local storefront, reloaded with the test login, sent account reads (cart, wishlist, logged-in-user-data, notifications) to the live API with a local token for a local-only test account. No real account involved; login removed from the browser right away. Also deleted and then restored the local test customer `Test Customer Pair` (01700099901) in the preview DB (new _id).
- Round 3 (owner: polish the customer dashboard; review page with the name filled in and writing suggestions from the description; login AFTER the review with mobile number + OTP → profile with previous orders and the pending review; WhatsApp when the review is approved, then ask if they need more books):
  - Writing help: `review-hints.ts` reads the description's list items / features ("১. কুরআনের বার্তা: …", "✅ …"), drops selling lines, credits (সম্পাদনা, নিরীক্ষণ, …), headings and sentences; up to 4 + one from the category for plain descriptions + 5 general ones. On the top 40 preview books 39 got a book-specific hint. Chips under each review box put the opening words in the box.
  - Login step after the review (card after the books; scrolls there when all books are reviewed): customer types the number, `POST …/login-code {phone}` must be the order's number (masked hint in the error), then the code → logged in → `location.assign('/account/profile')` with a "review sent" banner. Login also links the order's reviews to the account (`review.user._id`, and `order.reviewRequest.user` so later ones too, updatedAt untouched).
  - Customer dashboard: storefront snippet `customer-dashboard-loader.html` loads `gtm-snippets/customer-dashboard.js` (served by `GET /api/storefront-page/:file`, whitelist order-review.js + customer-dashboard.js) on /account pages. Our own sidebar (desktop) / tab bar (mobile) and pages for সারসংক্ষেপ (/account/profile: greeting, 4 numbers, latest orders, reviews, addresses), আমার অর্ডার (filters, progress steps, books, review state per book, track/details), আমার রিভিউ (pending / published). Wishlist, notifications etc. stay Angular inside the layout; ঠিকানা / তথ্য বদলান / লগআউট click Angular's own hidden menu or dialogs. Data via the customer's token captured by customer-account-mobile.html. `GET /api/order-review/mine` (customer login) gives their open review links, so "রিভিউ দিন" opens /rate/<token>.
  - Review published: `ReviewService.updateReviewById` (false → true) calls `WhatsappService.reviewApproved` → `ReviewRequestService.notifyApproved`: once per order, template `review_approved` ({{1}} name, {{2}} book, {{3}} book page), buttons `review_more` / `review_nomore`; not for "stop" numbers; off until `WHATSAPP_TEMPLATE_REVIEW_APPROVED` is set (text in scripts/WHATSAPP_ORDERS.md; Meta will likely call it Marketing). "হ্যাঁ, বই লাগবে" → a book suggestion + `customerRequest.kind = 'books'` ("📚 Wants new books" in the inbox / Orders page; stays open on delivered orders like 'problem'; an open problem is not replaced); "এখন না" → thanks.
  - Responsive fix (owner: "I don't think the customer dashboard is fully responsive"): the storefront's own `.account-area[_ngcontent] .account-main[_ngcontent]` grid (270px + rest) beat our layout, so at 751–991 px (tablets) the page stayed two columns and the content was squeezed into 270 px. All layout rules are now !important: ≥1200 menu 260 px; 992–1199 menu 220 px; ≤991 one column with a scrolling tab bar (open tab kept in view); ≤640 two numbers per row, cards stacked, full-width buttons; ≤380 tighter. The storefront's own pages (wishlist, notifications) lose their inner frame (`.section-main`) and English headings get Bengali ones. Measured with no sideways scroll or cut-off element at 320, 360, 375, 414, 600, 768, 820, 900, 1024, 1180, 1280, 1440 px; check-review-requests guards the !important layout rules.
  - Icons (owner: "these takes a lot of time to load"): the dashboard's Font Awesome icons are now inline SVG outlines (`ICONS` in customer-dashboard.js), shown at once with no icon font.
  - Checkout prefill for logged-in customers (owner: "when a logged in customer orders a product these fields get prefill with his address and phone no"): with saved addresses the existing picker (customer-account-mobile.html) already fills name / phone / address and selects the default. New: with no saved address, `prefillFromAccount` fills only EMPTY fields from the account (name, phone or phone-like username, `addressLine`), else from the customer's last order (name, phone, shippingAddress), and picks Dhaka / outside delivery from that order's (or the account's) division. Checked locally: saved address; no address + account addressLine; no address + last order only (Chattogram → outside Dhaka). `scripts/check-customer-account-mobile.cjs` not run (needs Playwright, not installed).
  - "Shipping charge is 0 when logged in" (owner, local preview): not a live bug. Since local-api-only.html the local storefront reads settings from the preview DB, which had no `shippingcharges` (and no `shopinformations`) document, so every local checkout showed ৳0 and the footer had no phone/email. Copied the live PUBLIC documents (`GET /api/shipping-charge/get`: ৳60 / ৳75 + weight rules; `/api/shop-information/get`) into amolbooks_books_preview only. Live returns the real charges for guests and logged-in customers alike.
  - Blank author page (owner: "when I click on this author why the page goes blank?"; ALSO ON LIVE): the storefront's Angular router reads ( and ) in a path as route syntax (NG04002, then home / blank). 27 authors ("…-(রহ.)", "…-(সম্পাদক)") and 1 book ("… Rasul (SA)") have brackets in their slug; encodeURIComponent leaves them. Fixed: `routePart` (encodeURIComponent + %28/%29) in product-seo.utils.ts, used by catalogue-seo (sitemap/catalogue paths), product SEO links, sitemap.service, storefront-document related books; storefront-product-sections-script `routePart` for search/author/book links; special-package script, WhatsApp productLink and the review suggestion link. New first-run snippet `gtm-snippets/bracket-paths.html` rewrites old links with bare brackets on /author-list/author-details/ and /product-details/ before the router starts. Left as is: the product feed link in product.service.ts (Meta catalogue; the snippet covers visits). Checked locally: bare-bracket address, header search → author, the (SA) book; SEO / sitemap / WhatsApp / storefront checks pass.
  - "Why can't I see any reviews in this localhost server?": same cause as ৳0 shipping — since local-api-only.html the local site reads public data from the preview DB, which had 0 approved reviews (live 72) and no packages, carousels, banner, blog, tags or home SEO. New local-only tool `.claude/staff-dev/sync-public-data.cjs` (git-ignored) copies the live PUBLIC data (shipping, shop info, home SEO, tags, packages, carousels, banners, blog, approved reviews) into amolbooks_books_preview; run it from api/ after loading books-preview.env. Ran once: product pages show reviews again (e.g. প্রোডাক্টিভ মুসলিম 5.0 · 22), home shows packages and banner.
  - Cart and checkout on tablets (owner: "the ui looks bizarre in this ratio … the cart items are out of place"): in `api/src/storefront-product-sections-script.ts` the cart/checkout repairs lived in the phone block (max-width 767) and the desktop ones start at 1024, so 768–1023 px had none: checkout covers filled the width, cart text was squeezed into the 96 px image column. The phone block is split: header / sticky bars / product page stay ≤767; the cart + checkout repairs (the old lines 2098–2953, ending before a nested `min-width: 768px` group that must stay inactive) now apply ≤1023. New tablet-only block: checkout keeps its book list visible at 851–1023 px (the storefront hides its phone list above 850 and an existing rule hides the desktop list below 1024, so those widths showed NO books — an existing bug, also on live), and the cart summary is one line. Checked at 375, 600, 687, 768, 820, 900, 1000, 1024, 1280 px: no sideways scroll, books always listed, covers 77–92 px; desktop (≥1024) unchanged. check-review-requests guards the split. Existing check-search-authors and check-special-package-redesign fail the same way on HEAD (not from this change); three storefront checks need Playwright (not installed).
  - Local preview safety: `gtm-snippets/local-api-only.html` (first snippet; localhost/LAN/trycloudflare only) sends the storefront's apisub API calls to the local API, except the catalogue reads that already go to /storefront-catalog. A local login no longer reaches the live API (checked: account calls all local).
  - Checked: tsc, nest build, check-review-requests (adds hints, phone check, reviews to the account, review links, approval hook, published message + buttons + taps + inbox, local-api-only rewrite, dashboard loader) and check-whatsapp-orders / -inbox / guest-orders / review-reliability / password-reset-security / seo-routing / storefront-seo / storefront-title-sync / admin-password-roles / search-insights / staff-activity pass. Browser (local, nothing sent): review page at 375 px with hints, wrong number refused, code + login → /account/profile; dashboard overview / orders / reviews at 375 px and 1280 px, wishlist in the layout, address dialog opens. Test data removed after.
- Round 4 (2026-11-14, owner: "people will click in the button then it will take them to amolbooks and ask for review then they can login … and they can purchase more products along the way"; committed and pushed 2026-11-14):
  - Templates now have a **Visit website** button first (dynamic URL `https://amolbooks.com/rate/{{1}}`, the order's 16-char code; ASCII so no encoding trouble): `review_request` "রিভিউ দিন" + quick replies এখনো পড়িনি / সমস্যা আছে (ভালো লাগছে dropped; old taps still answered); `review_approved` "রিভিউ দেখুন" (same page: published review + link to the book + more books) + হ্যাঁ, বই লাগবে / এখন না. Bodies have 2 variables (name, books/book), no link. `WhatsappService.sendTemplate` takes buttons as payload strings or `{ url }`; `reviewButtons()`. Texts and the WhatsApp Manager button setup in scripts/WHATSAPP_ORDERS.md.
  - Buy more: `ReviewRequestService.suggestBooks` (up to 4; author → publisher → category best sellers, published, in stock, not bought on that number; `suggestBook` = first). Review page API returns `more` (also for expired links); `GET /api/order-review/mine/books` (customer login) from their latest order. Review page: "আপনার জন্য আরও বই" shelf under the reviews/login (cover, name, author, price with list price, "দেখুন ও কিনুন" → book page, "সব বই দেখুন"); published reviews link to the book page. Account overview: same shelf after recent orders; delivered books get "আবার কিনুন". Covers sit in their own box so the shop's "একটু পড়ে দেখুন" ribbon lands on the cover, not on the button.
  - Orders with several books (owner: "let's say that customer bought 3-4 books"): message {{2}} is now short — one name, "ক ও খ", or "ক, খ ও আরও Nটি বই" (`reviewBooksSummary`; the order message keeps the full list) — and the body says "কেমন লাগছে?" (not "বইটি") so it fits one or many. The page already had one card per book (reviewed one by one, jumps to the next, login card after the first with "বাকি Nটি", gifts out, same book once); new: a book the customer already reviewed from an earlier order on the same number shows "✓ এই বইয়ের রিভিউ আগের অর্ডারে দিয়েছেন" with that review instead of a form (no duplicate reviews; the account page already counted it). "Review published" stays one message per order, naming the first approved book; its button opens the page with all of them. "আবার কিনুন" forced red (the shop's link colour won). Local 4-book order: message text, 4 cards, two reviewed → "বাকি ২টি", two shown as reviewed earlier, account order lists all four with their state and "আবার কিনুন"; removed after.
  - Checked: tsc, build, check-review-requests (template body/buttons incl. url button, reviewButtons, shelf data, wiring) + whatsapp-orders / inbox / delivery-zone / guest-orders / staff-activity pass. Local browser at 375 px with a labelled delivered test order: /rate/<code> → review page in the shop, 5★ review saved (pending), login card, 4 same-author books; /account/profile → shelf after recent orders, "আবার কিনুন" on delivered books. Test order + review removed. Not tried: sending to Meta (templates not approved), the SMS login step (unchanged since 11-13).
- Round 5 (2026-11-14, owner: connect the feedback asking with Customer Manager, about 50 a day, see who responded, message when approved; committed and pushed 2026-11-14):
  - Templates submitted 2026-11-14 in WhatsApp Manager (account 1647000126524022): `review_approved` (Marketing, approved) and `review_request` (Utility; Meta moved it to Marketing: no order number + a persuasive line). Replaced by `order_feedback` (Utility, in review): names the order (#{{2}}), books {{3}}, button "মতামত দিন", no footer; `WhatsappService.templateParams('review_request')` now sends name, order number, books (3 values; the old 2-value `review_request` template no longer fits). `order_feedback` approved as Utility (2026-11-14). Owner then asked for the published message as Utility too: new `review_published` (Utility, in review): order #{{2}}, book {{3}}, link button "রিভিউ দেখুন" only — the "আরও কোনো বই লাগবে?" line and the হ্যাঁ, বই লাগবে / এখন না buttons are gone (cross-sell = Marketing); templateParams('review_approved') sends name, order number, book; reviewButtons gives the link only (old taps still handled). After approval: set `WHATSAPP_TEMPLATE_REVIEW_REQUEST=order_feedback` and `WHATSAPP_TEMPLATE_REVIEW_APPROVED=review_published` on the VPS, then deploy. Committed and pushed 2026-11-14.
  - Daily limit: `ReviewRequestService.dailyLimit()` = Customer Manager setting (collection `reviewrequestsettings`, key 'review-request', `review-request-setting.schema.ts`) else `REVIEW_REQUEST_DAILY_LIMIT` else 50 (0–1000); `tick` sends at most limit − today's sent (Dhaka day) and stops for the day; `sendDue(now, batch, maxSends)` returns `capped`; due orders newest first (was oldest). Routes `GET/PUT /api/order-review/admin/settings` (GET all admin roles; PUT super_admin/admin) → limit, today's count, on/off, published-message on/off.
  - Customer Manager API: index adds the latest sent/failed `reviewRequest` per phone (`$max` of {at,…}; WhatsApp status of the review_request / review_approved messages) + reviews per order (Review model, optional) → `feedback {state, reply, rating, reviewCount, approvedCount, …}`; states failed / problem / published / awaiting / replied / read / asked. List: `feedback` filter (asked, responded, awaiting, published, problem, none), `feedbackCounts` over every other filter, sort `feedback` (latest activity). Detail: `feedback` history (every request, newest first, with reviews).
  - Customer Manager page: "Feedback requests" strip (status, Today n / limit, Daily limit box for Super Admin/Admin, quick filter chips with counts), Feedback column, "Latest feedback first" sort, Feedback tab in the popup with "Approve & publish" for Super Admin (PUT /api/review/update like admin Reviews → `review_approved` WhatsApp; list refreshes).
  - Checked: tsc, build, check-review-requests (+ limit: default 50, values, capped, limit reached waits, room for one, setting wins), check-customer-manager-redesign (+ feedback states, counts, every filter, sort, asked-twice, popup; speed test still ~8–25 ms), whatsapp-orders / inbox. Browser (local, 3 labelled test customers): strip "Off until…", Today 3 / 50, counts 3 / 2 / 1 / 0 / 0, rows ★4 to approve / Replied "এখনো পড়িনি" / Asked · Delivered, Responded filter, popup Feedback tab, Approve & publish → popup + row "Review published · Published message: not sent" (templates off locally), limit saved 60 → 50. Test data removed, the book's rating counters restored. `check-customer-manager.cjs` not run (needs Mongo on 27029).
- Deploy: API build + `pm2 restart amolbooks-api` (the storefront snippet list is patched into index.html at start). Not done: "verified buyer" badge on the product page reviews (review-reliability snippet could show it); OTP login on the main /login page; the approval WhatsApp message not tried against Meta (needs the approved template).

## WhatsApp "অর্ডার কনফার্ম" no longer confirms the order (2026-11-13, branch claude/staff-performance; committed and pushed 2026-11-13, not deployed)

- Owner: when the customer confirms on WhatsApp, keep the order Processing (staff confirm themselves). `OrderService.handleWhatsappReply` now only records `customerConfirmation` (the "✓ Customer confirmed" badge) and answers on WhatsApp; it no longer calls `changeOrderStatus(..., CONFIRM)`. When staff later set Confirmed on such an order, the confirmation SMS is skipped (`customerConfirmation.status === 'confirmed'`): the customer already got the WhatsApp answer. Orders confirmed by WhatsApp before this stay Confirmed.
- `order.service.ts` also holds uncommitted EPS draft edits: commit only this hunk. Checked: `tsc --noEmit`, `nest build`, check-whatsapp-orders (updated: status stays 1, later staff confirm → 2 with no SMS) and check-whatsapp-inbox pass.
- Deploy: API build + `pm2 restart amolbooks-api`.

## SEAN Publication books (2026-11-12, branch claude/staff-performance; committed and pushed 2026-11-13, not imported on live yet)

- Owner shared SEAN's sheet (Google Sheets "সকল বইয়ের তথ্য - সিয়ান পাবলিকেশন", public xlsx export): ~100 products incl. 11 children's box sets; per book a Drive folder (front/back/full cover + sample PDF) and a seanpublication.com link.
- `data/new-books/sean-publication`: 79 books, 79 covers (Drive fronts; SEAN site / Wafilife flat covers for the আকিদা সিরিজ; PDF page 1 for the square Quran activity book), 76 sample PDFs (48 publisher Drive PDFs recompressed with links dropped — the two Qurans re-rendered 2-bit grey; 28 Wafilife look-insides with the Amolbooks logo), 22 new-author bios (Bengali, own words; facts from SEAN author pages and well-known public info). Publisher = existing shop "সিয়ান পাবলিকেশন". Prices: sheet price, "MRP" books 23% off (= Rokomari), "নির্ধারিত" 0%; paperback where SEAN sells both.
- Skipped (in shop): মহিমান্বিত কুরআন ১ খণ্ড / ৬ খণ্ড সেট, রউফুর রহীম ৩ খণ্ড, উমার ১-২, টাইম ম্যানেজমেন্ট, কুরআন বোঝার মূলনীতি. Held for owner: 11 children's box sets (ToonToon L1-4 বাংলা/English, সহানুভূতি সিরিজ, ঈমানের প্রথম পাঠ, Raft of Colors); left out: Raising A Muslim Child, Marriage (English), রংধনু, আব্বু/আম্মু তুমি কী করো? (no cover/description anywhere). No sample: তত্ত্ব ছেড়ে জীবনে, এটা কী?, ঘুড়ি.
- English editions named "Time Management (English)" / "Self Confidence (English)" — the importer matches English names and the shop's টাইম ম্যানেজমেন্ট is "Time Management". Existing writers linked by exact shop name (a substring lookup once linked আকিদা সিরিজ to the wrong আশকার — keys now must match one author).
- Checked: check-new-books (all sets except the old amol-books discount failure), import dry run + apply on the local books preview DB (79 books, 30 new authors, 0 skipped; writer links verified; product og pages OK).
- To go live: commit + push, safe-pull on VPS, `node scripts/import-books.cjs sean-publication` then `--apply`, review drafts, `node scripts/publish-books.cjs sean-publication --facebook-catalog [--apply]`.

## Cost price from publisher discount: Samakalin 60%, Sandipan 45% (2026-11-12, branch claude/staff-performance; committed and pushed 2026-11-12, not run on live yet)

- Owner (Samakalin invoice: 20 × 60৳ = 1200, 40% off = 720৳): "somokalin gives me 40% ... sondipon gives me 55%" = trade discount, so cost = 60% / 45% of the sale price (MRP). Rounded UP to whole Taka like the owner's existing Sandipan entries (392 → 177).
- Orders snapshot `orderedItems.costPriceAtOrder` from the product's cost at order time and the profit dashboard prefers that snapshot, so past orders of these books saved 0. `scripts/set-publisher-cost.cjs [--apply] [--products-only] [--rate "<publisher>=<pct>"]` sets product `costPrice` for publisher names সমকালীন / সন্দীপন প্রকাশন and fills old order lines whose cost is 0/null/missing (real non-zero snapshots kept); backup in api/backup/db/. Order update uses the plain driver (Mongoose adds `isGift` to arrayFilters and MongoDB rejects it).
- Live preview (public get-all, 2026-11-12): Samakalin 126 books (103 from 0, 23 had ~55% and go up to 60%), Sandipan 110 (89 from 0, 17 already right, 4 change). Thin margins after the change: গল্পগুলো অন্যরকম, সেইসব দিনরাত্রি, মেঘ কেটে যায় (selling price only ~15% above cost).
- Tested on a throwaway DB (set from 0, change, same, other publisher untouched, 0/null/missing lines fixed, real snapshot kept, second run no-op).

## Sample PDFs (+1 cover) for draft products that had none (2026-11-12, branch claude/staff-performance; committed and pushed 2026-11-12; applied on live — seen 2026-11-13: 45 of 52 drafts have cover + PDF, all 96 files load)

- Owner: drafts uploaded without cover or sample PDF; "download the pdf from wafilife ... replaced the logo with amolbooks logo, do the same for others". Wafilife only (owner stopped a Rokomari attempt).
- Live drafts (public `POST /api/product/get-all`, status draft): 52; 50 lacked something (all Samakalin except Aslaf মুনাজাতে মাকবুল and Sandipan প্রিয় নবিজির গল্প শুনি). Matched on Wafilife (`/api/search?keyword=`, look-inside `/api/products/product-look-inside?productId=`; images on wafilife-media.wafilife.com/lookinside/cache/, plain curl works; keys must keep Wafilife's precomposed য় U+09DF or the CDN answers 403).
- `data/book-media/2026-11-12-drafts/`: 35 sample PDFs (34 drafts + live তাজওইদ), cover for মুনাজাতে মাকবুল, `manifest.json` (product ids; rows with `missing` were not on Wafilife: 7 covers (new Samakalin titles + প্রিয় নবিজির গল্প শুনি) and 15 PDFs incl. the 6 "ইমাম … জীবন ও কর্ম"). Pages: Wafilife mark (always centred 52 px from right, 53 px from bottom) replaced by the Amolbooks logo; text pages 2-bit grey, colour pages JPEG; max 24 pages; 213 KB-1 MB each. Contact sheets checked: no other-book pages seen. Double Standard sample is the English edition (Wafilife's preview) — check it matches the product.
- `scripts/attach-book-media.cjs <set> [--apply]`: fills only empty `pdfFile` / `images` by product id, copies files to api/upload/files|images, backup in api/backup/db/, never changes status; lists drafts ready to publish. Tested on a throwaway local DB (fill, keep existing, backup).
- Owner then: "search properly" — deeper Wafilife search (Samakalin catalogue 147 books, Sandipan 134, author pages, bundles, rendered pages vs তাজওইদ control) found no previews for 16; owner chose Rokomari for those. Rokomari look-inside: `POST /book/<id>` server action (body `[id]`, header next-action) returns rokbucket LookInside URLs. Their faint centre logo (ring + grey র, tone ~170) removed by locating the ring (light tinted pixels unlike the paper) and whitening non-dark pixels in a 108 px circle; paper scaled to white; back covers/flaps (paper colour unlike the rest) dropped; all 175 page centres checked. 14 more PDFs (মুনাজাতে মাকবুল, 5 new Samakalin titles, 6 ইমাম books, জান্নাতের সৌন্দর্য, ভ্রান্তির সমাধি) → 49 PDFs. Left out: প্রিয় নবিজির গল্প শুনি (full-colour pages, logo can't be removed cleanly). Still no cover: 6 new Samakalin titles + প্রিয় নবিজির গল্প শুনি (Rokomari covers are stamped).
- To go live: commit + push, safe-pull on VPS, `node scripts/attach-book-media.cjs 2026-11-12-drafts` then `--apply`, then publish the ready drafts in admin.

## Stock page: "Buy first" order + Buy list by publisher (2026-11-12, branch claude/staff-performance; committed, not deployed)

- Owner (screenshot of Stock Management): put sold books first, because most books are bought from the publisher only after an order comes in, so the page must show what to buy next; suggestions welcome.
- API `product.service.ts`: new `getWaitingOrderMetrics` = orders still waiting for their books (status None/Pending/Confirm/Processing/Hold, not customer-cancelled, no courier consignment yet, created in the last 60 days) per product: waiting copies, orders, oldest order date, order ids. Copies to buy (`toBuyNow`) = every waiting copy for an untracked book (stock null); for a tracked book (stock already lowered by those orders) only the shortfall `min(waiting, max(0, −stock))`, so old drifted negative stock never asks for more than is waiting.
- `GET /api/product/stock-list` gains `sort`: `buy` (default: copies to buy, then the longest wait, waiting copies, 30-day sales, today, all-time), `sold30`, `total` (old order), `name`; buy/sold30 rank the whole filtered list before paging. Rows carry `waitingQty`, `waitingOrders`, `oldestWaitingAt`, `waitingOrderIds`, `toBuy`. New `GET /api/product/stock-to-buy` (admin login): books to buy grouped by publisher (copies, cost from costPrice, oldest order first), optional `publisherId`.
- `api/upload/static/custom-orders.html` (the live copy; `admin/dist/angular-ui/custom-orders.html` is an old 2025 version, untouched): sort menu next to the publisher filter, orange "Buy list" button with the copy count, a strip on each card ("N copies in M waiting orders · oldest X days ago · Buy N / Covered by stock · Orders: #…"), and a Buy list modal grouped by publisher with Copy per publisher (plain text to send the publisher), Copy all and Print.
- Checked: `npx tsc --noEmit`, `nest build`; new `scripts/check-stock-buy-first.cjs` (to-buy rule, waiting filter, sort, guard, page wiring); check-custom-order-editor and check-staff-activity pass. Local: 5 labelled test orders on the books preview DB (removed after): রাহে বেলায়াত buy 3 (2 orders), কুররাতু আইয়ুন buy 1, a booked and a cancelled order ignored, a book with stock 117 "covered"; page on the dev backend (:3000 test DB) shows the strips, Buy list grouped by publisher, no sideways scroll at 375 px. Amol Notebook (free gift, untracked) shows up under "No publisher" when orders include it.
- Deploy: API build + `pm2 restart amolbooks-api` and the page (safe-pull covers `api/upload/static/*.html`).

## Curated order for shop book lists: best sellers first (2026-11-12, branch claude/staff-performance; committed, not deployed)

- Owner: curate https://www.amolbooks.com/product-list like Rokomari's Islamic books (sorted by best seller): best sellers from Amolbooks + Rokomari on top, then the other books. The compiled storefront asks every book list (all books, category, publisher, author pages) for `sort: { createdAt: -1 }`; there is no sort menu and no Angular source.
- `api/src/storefront-list-sort.ts` (new) + `main.ts`: the `/storefront-catalog` proxy rewrites exactly that request (POST `/product/get-all`, sort `{createdAt:-1}`, `filter.status: 'publish'`, no `?q=`) to `{ priority: -1, createdAt: -1 }` (index already exists). Searches, the "Best selling books" tag view, other sorts and the admin (which calls `/api/product/get-all` directly) are unchanged.
- Owner (same day): "the books that I prioritize are the main priority, put the other books later on". Order is now: (1) the owner's own priorities from admin (any value 1 or more; today 16 books: all 8 Amol Books titles, অলসতা, মনের মতো সালাত, কুরআন বোঝার মজা, রিক্লেইম ইয়োর হার্ট, টাইম ম্যানেজমেন্ট, বিপদ যখন নিয়ামাত ১–২, জীবন ও চরিত্র গঠন বান্ডেল), untouched and in the owner's order; (2) the curated best sellers; (3) everything else newest first.
- `data/curation/all-books-order.json`: 179 books in order (owner-pinned books left out), by 0.5 × Amolbooks sales (`totalSold`, log scale, 25+ = full) + 0.5 × Rokomari "Islamic books" best-seller rank (category 81, `sort=SOLD_COUNT_DESC`, top 3,000 crawled 2026-11-12; matched by the Rokomari ids saved in the import sets, else by title, 4 same-title-different-book matches rejected by author). Out-of-stock books and Amol Notebook are left out.
- `scripts/curate-product-order.cjs` (dry run; `--apply`): writes priorities strictly between 0 and 1 for the listed books (so any owner priority of 1 or more always ranks higher), never changes a priority of 1 or more, and clears only its own earlier values (0–1) on books no longer listed; saves every old value to `api/backup/db/product-priority-<time>.json` first; `--restore <file>` puts them back. A rerun with no changes writes nothing. The homepage best-seller shelf sorts by `totalSold`, then `priority`, so only its ties change.
- Checked: `npx tsc --noEmit` and `nest build` pass; `scripts/check-storefront-list-sort.cjs` (rule cases, data, pins never touched); local books preview (:3001, dev guard mirrors the rule): restored the owner pins, applied: list = the 15 local pins in the owner's order with unchanged values, then সম্পদ গড়ার কৌশল, ইউ মাস্ট ডু বিজনেস, বিলিয়ন ডলার মুসলিম…; rerun = 0 changes; As-Sunnah publisher page starts রাহে বেলায়াত; search and the direct API keep their order.
- Deploy (owner): safe-pull, `cd api && npm run build && pm2 restart amolbooks-api`, then `node scripts/curate-product-order.cjs` (dry run) and `--apply`. Rerun the Rokomari match (session scratchpad tools) when the catalogue or sales change a lot.

## Search snippets + ISBNs for the Aslaf and As-Sunnah sets (2026-11-12, branch claude/staff-performance; before the live import)

- Owner asked whether SEO is done for the new books. Live product pages already get full SEO from `api/src/pages/product/product-seo.utils.ts` (title = name + English name + authors, canonical, Book JSON-LD, sitemap; checked on a live Somokalin book). Weak spot was the meta description: the importer used the first 300 characters of the publisher's blurb, so 86/96 snippets did not name the book, copied Rokomari/publisher text, and some broke (মিম্বারের আহ্বান ৩/৪ showed only the author name because `summary()` ends a sentence at "রাহ. "; হজ্জ, উমরা… started with Arabic).
- `scripts/import-books.cjs`: a book's `seoDescription` in books.json now wins over the start of the description, and `isbn` is saved (the product page and Book JSON-LD already show a valid ISBN). `scripts/check-new-books.cjs`: seoDescription must be plain text, 70–180 characters and name the book; ISBN must be 13 digits with a valid check digit.
- Both sets: 96 hand-written Bengali snippets (book name, author, topic); 44 ISBNs (37 As-Sunnah from the publisher's site/Rokomari, 7 Aslaf from Rokomari); numbers with a wrong check digit (publisher typos) or shared by two books were left out. As-Sunnah's মাওলানা আব্দুর রহমান got a short bio (secretary of As-Sunnah Trust, per the publisher's page).
- Checked: scoped check-new-books (284 books, as-sunnah + maktabatul-aslaf + somokalin + sondipon; the whole-repo run still stops on the older amol-books set's 50% discount, pre-existing). Re-imported both sets on the local books preview DB with the new importer (96 snippets, 44 ISBNs stored) and rendered `/api/product/og/<slug>` for মিম্বারের আহ্বান ৩, হজ্জ উমরা ও যিয়ারত and নবীজির ﷺ সংসার: titles, new snippets and ISBN in the Book JSON-LD correct. Books that are already live are not changed by this (the importer only adds books).

## As-Sunnah Publications books (2026-11-12, branch claude/staff-performance; pushed 2026-11-12, not imported on live yet)

- Owner asked to add আস-সুন্নাহ পাবলিকেশন্স (https://assunnahtrust.org/publication/, Rokomari publisher 672), with covers and shortened PDFs from the publisher's site. The shop had none of their books and no such publisher.
- New set `data/new-books/as-sunnah/`: **47 books** (44 on both Rokomari and the site, 3 site-only: মিম্বারের আহ্বান ৪, প্রবন্ধ সমগ্র ১, ইমাম আবূ হানীফা : জীবন ও মূল্যায়ন). Rokomari sells মিম্বারের আহ্বান ১–৩ under their subtitles (matched by cover). Left out: 3 site bundles + 5 Rokomari bundles/collections, A Woman From Desert (English), বুহুসুন ফি উলূমিল হাদীস (Arabic/English).
- Covers: the site's front images (clean, no watermark), ≤450 px WebP. Data from the site's public WooCommerce Store API (`/publication/wp-json/wc/store/v1/products?per_page=100`). Prices: Rokomari selling price 2026-11-12 (mostly 28–30%, some 38%); the 3 site-only books cover price −30%. The publisher's own site sells at 40% off.
- **Sample PDFs (33)**: the site embeds each free eBook in a 3D FlipBook; the PDF URL is in base64 `FB3D_CLIENT_DATA` on each product page (`tools` in the session scratchpad). Sample = first ~12% of pages (min 12, max 30, never over 40% of the book; 6–30 pages, 230–480 KB). Every eBook page has a footer "বইটি ক্রয় করতে ক্লিক করুন- এখানে" linking to the publisher's shop: the strip (≈25–38 pt, detected per book) is cropped off with Ghostscript (`PageOffset` + smaller fixed page) and all annotations/links dropped (`-dPreserveAnnots=false`); checked visually and no /URI, /JS, /OpenAction left. 14 books have no eBook on the site, so no sample.
- Descriptions: the site's text (excerpts from the books); 2 site pages carry another book's text (জঙ্গিবাদ, শবে বরাত) → their short text used; জিজ্ঞাসা ও জবাব ১–৪ get a series intro (site text was a single Q&A); কিয়ামুল লাইল and হাদীসে রাসূল got a short description written from the title/topic.
- Authors (all new): ড. খোন্দকার আব্দুল্লাহ জাহাঙ্গীর (রহ.) (bio + Rokomari photo), ইমাম আবু হানীফা (রহ.), আল্লামা রাহমাতুল্লাহ কীরানবি (রহ.) (ইযহারুল হক; Jahangir = translator), মুফতী সাইয়্যেদ মুহাম্মদ আমীমুল ইহসান (রহ.) (ফিকহুস সুনানি ওয়াল আসার; Jahangir = translator) — bios with sources; মাওলানা আব্দুর রহমান (যুগের মহান দাঈ) no bio (nothing reliable). Amimul Ehsan's Commons photo was not used (uncertain origin). The publisher's image of Jahangir on assunnahtrust.org is AI-generated — not used. Their main site (not /publication) has injected casino spam pages; samples are rebuilt by Ghostscript, so nothing from their PDFs is passed through as-is.
- New publisher profile in `data/publisher-profiles/publishers.json` (+ Rokomari logo `publisher-as-sunnah-publications-7b8c.webp`; the site's logo reads "AS-SUNNAH SHOP").
- Checked: `check-new-books.cjs` passes for as-sunnah + maktabatul-aslaf + somokalin + sondipon (284 books). Dry run on local books preview DB: 47 books, 5 authors, 1 publisher, 0 skipped; applied there only (published in that DB) and viewed on :3001 (রাহে বেলায়াত: cover, ৳550 → ৳341, author photo + bio, sample PDF served). Nothing written to production.
- Live steps (owner, VPS, after push/pull): `node scripts/import-books.cjs as-sunnah` (dry run) then `--apply`; review; `node scripts/publish-books.cjs as-sunnah --facebook-catalog` then `--apply`.

## Maktabatul Aslaf books (2026-11-12, branch claude/staff-performance; pushed 2026-11-12, not imported on live yet)

- Owner asked to add মাকতাবাতুল আসলাফ's books "the way you already did" (Rokomari publisher 8381 + the publisher's Google Drive folder https://drive.google.com/drive/folders/1SHjOYL9USJbAilKSuvYbxlkxpmZOZTnI), with bios and photos for new authors. The shop had no Aslaf books and no such publisher.
- New set `data/new-books/maktabatul-aslaf/`: **49 books** (books.json), 48 covers (images/, cropped from the publisher's Drive cover files, 450 px WebP), 34 sample PDFs (pdfs/, publisher's short PDFs, all < 1.4 MB), `authors.json` with **30 new authors** (23 bios, 6 photos in author-images/). New publisher profile in `data/publisher-profiles/publishers.json` (+ logo `publisher-maktabatul-aslaf-a0af.webp` from Drive, English name, description); `import-books.cjs` creates it.
- Rules kept: draft, 20 in stock, price = Rokomari selling price 2026-11-12 (`discountAmount` = cover price − Rokomari price; mostly 25%, a few 21–23%); descriptions = the publisher's own Drive text (details docx), back-cover/flap text for 10 books without a docx; English names/slugs written by hand. 15 existing authors are only linked by their exact shop name (e.g. Mohammed Faris = "মোহাম্মাদ ফারিস", Ali Hammuda = "উস্তাদ আলী হাম্মুদা", Adham Sharqawi = "ড. আদহাম আশ শারকাবি").
- Bios: original Bengali, written from sourced facts (sources in authors.json; publisher flaps for Diraniyyah, Thanvi, Musa Al Hafiz, Zainab al-Ghazi), no politics. No bio (not confirmable or nothing reliable): ড. মুহাম্মাদ ইবরাহিম আশ-শারিকি, আবদুল মুনঈম আল-হাশেমি, শাইখ ড. হাইসাম আল-হাদ্দাদ, শাইখ মাহমুদ আল-মিসরী, the three হিজামা doctors. Photos: Rokomari (Munajjid, Kandemir, Musa Al Hafiz, Sadiq Farhan), Wikimedia public domain (al-Aqqad, Bint al-Shati).
- Owner to decide: গুরাবা renamed "গুরাবা (ইমাম আজুররী রহ.)" because the shop already sells Sondipon's গুরাবা (Ahmad Musa Jibril; same name would be skipped). Three two-volume works are single products (হাদিসে আরবাইন, সংক্ষিপ্ত ইহইয়াউ, দুআ ও যিকির বিশ্বকোষ). প্রোডাক্টিভ রামাদান (Faris + Hammuda) sits next to Amol Books' own Faris titles. মুনাজাতে মাকবুল has no cover (not in Drive; Rokomari's is watermarked) and stays draft. Rokomari marks রূহের খোরাক and সালাফদের দৃষ্টিতে আহলে হাদীস unavailable, but they are in the publisher's Drive, so they are included. সেলফ ডিসিপ্লিন's docx names ইঙ্কস্প্রিং পাবলিকেশন as publisher (Aslaf = distributor); kept under Aslaf like Rokomari. যাইনাব হামদুল্লাহ আল-গাযী (তাজওইদ, দৈনন্দিন দুআ — one person per the publisher's list) is a new author; could be the shop's existing "যাইনাব আল-গাযি" (Somokalin) — unconfirmed, merge in admin if so.
- Left out: করজে হাসানা (Rokomari: out of print; not in Drive), মিলনতন্ত্র (publisher list only, no cover/details), the Drive folder "মুআসসাসা ইলমিয়্যাহ বাংলাদেশ" (another publisher's books). Wafilife is now behind a Cloudflare check; not used.
- Checked: `check-new-books.cjs` passes for maktabatul-aslaf + somokalin + sondipon (237 books; the whole-repo run fails on the older amol-books set's 50%-discount assertion, pre-existing). Dry run on the local books preview DB (127.0.0.1:27031 `amolbooks_books_preview`): 49 books, 30 authors, 1 publisher, 0 skipped. Applied there only (cover/PDF URLs → localhost:3001, 48 flipped to publish in that DB) and viewed on :3001: product page (cover, ৳267 → ৳200, publisher, "একটু পড়ে দেখুন"), author section (photo + bio), publisher list page (logo, English name, description). Nothing was written to production.
- Live steps (owner, VPS, after this is pushed and pulled): `node scripts/import-books.cjs maktabatul-aslaf` (dry run), then `--apply`; review drafts; `node scripts/publish-books.cjs maktabatul-aslaf --facebook-catalog` then `--apply`. Pipeline scripts are in the session scratchpad, not the repo.

## WhatsApp Inbox: quicker replies, ready answers, book list for "more books" (2026-11-12, branch claude/staff-performance; pushed 2026-11-12, not deployed)

- Owner: "a little clunky to respond" + "when someone asks for more books, give them a list of books from our website and ask them to visit, so we can add them later". Pasted their own WhatsApp price-list message (7 books, delivery 60/75, free delivery for 3+).
- Auto answer to the "একই ডেলিভারি চার্জে আরও বই নিবো" tap (inbox mode): popular books with today's website price (sale price less discount, as the storefront), books already in that order left out, "আরও বই দেখুন: https://amolbooks.com", "write the names or numbers here". `WhatsappService.offeredBooks/shopPrice/bookLines/moreBooksText/priceListText`; list = `DEFAULT_BOOK_LIST` slugs (live slugs looked up 2026-11-12: 500 shobder kuraner 75%, productive muslim, the-barakah-effect, islami-orthonity-o-uddokta-47, the-story-of-muhammad, secrets-of-wealth-and-provision); "পাওয়ার অব দুয়া" is not on the website, so not listed; live price of সম্পদ ও রিজিকের গোপন রহস্য is 467 (owner's text says 477). `WHATSAPP_BOOK_LIST` env replaces the list. Product model added to WhatsappModule (optional injection; no products = old short answer). Handover answers unchanged.
- Inbox page (`gtm-snippets/whatsapp-inbox.html`): answers appear at once (clock tick), box free for the next, sent in order one by one; refused ones stay with the reason + "Send again" / "Edit", later ones to the same customer held back; leaving the page while sending asks first. Drafts per chat in localStorage (`wa_inbox_drafts`, 3 days). Chat refresh 6 s -> 4 s. Ready answers: ⚡ button or "/" + filter, arrows/Enter/Tab/Esc, inserted into the box (never sent directly); `GET /api/whatsapp-inbox/chats/:wa/quick-replies` (more books for the open order, books added with the order's current total, price list, name & address, delivery charge, thanks). "Book list" button on the more-books banner. Banner no longer squeezes its text into a narrow column on smaller windows (buttons wrap under the text) — this ate most of the chat at ~1000px.
- Checked: check-whatsapp-inbox (new section 12: list order/prices/drafts skipped/exclude ordered book/env override/handover unchanged/quick replies incl. total after edit and booked order/route/page wiring), check-whatsapp-orders; locally with a fake WhatsApp server + throwaway DB on :3012: tap -> list (mind-map book in the order left out), ready answers via button and "/delivery", two quick sends in order, refused send -> Send again, drafts kept per chat and expired after 3 days, Book list button, 1000x720 and 375px.
- Phones (owner, same day: "super responsive for mobile"): 16px text in the reply/search/login boxes (iPhones zoomed the page in on tap); page sized to the visible area above the keyboard via visualViewport (`--vv-height/--vv-top`, viewport meta `interactive-widget=resizes-content, viewport-fit=cover`); while typing on a phone the order chips + banner step aside; keyboard stays up after Send / ⚡ (mousedown preventDefault); phone Back button: chat -> list, order panel -> chat (history.pushState + popstate; a ?wa= link opens the chat with the list behind it); finger-size chips/buttons (36-38px), short "24h left" pill, "Message" placeholder, safe area under the box, no page bounce. Banner on phones: title line + three equal buttons (help text only on bigger screens). Fixed for all sizes: opening a chat left the newest message under the reply box (banner drawn after the scroll) — header now first, plus a ResizeObserver keeps the newest message in view when the area changes size. Checked 375x812, 360x640, 768x1024, 1000x720, 1440x900 (sending, Back, order panel, ready answers, typing mode); real-keyboard behaviour on an actual phone not tested.
- Deploy: API build + restart (service + new route) and the page.

## Profit dashboard: book publication + publication filter (2026-11-11, branch claude/staff-performance; pushed 2026-11-11, not deployed)

- Owner asked to see each book's publication (প্রকাশনী) in Profit & Growth → Product performance, then to filter by it. `api/src/pages/dashboard/decision-dashboard.service.ts` now selects `publisher.name` with the product lookup and returns `publisher` on every product row (current catalogue publisher first, else the publisher saved on the order line, else `null`).
- `api/upload/static/profit-dashboard.html`: small grey line under the product name ("—" when none, e.g. Amol Notebook); header "Product / publication". New dropdown in the panel header: "All publications", each publication with its product count (Bengali sort), "No publication". Filters only this table, client-side; badge reads "N of M products · units"; the choice survives date-range changes (a publication with no sales in the new range stays selected with "(0)"). Full-width under the title on phones; badge kept on one line. Other columns unchanged.
- `scripts/check-profit-dashboard-publisher.cjs` (needs a built `api/dist`) checks the API rows, the select, escaping, the rendered table and the filter. tsc `--noEmit`, `nest build`, the check and a local look at 1440/820/375px (throwaway mongod + backend) passed.
- Deploy needs API build + `pm2 restart` (service change) as well as the static page.

## WhatsApp Inbox: read and answer customers' WhatsApp messages (2026-11-10/11, branch claude/staff-performance, inbox 48c3607d deployed 2026-11-11; nudge pushed 2026-11-11, not deployed)

- Owner: "I'm blind, I don't know what customers are saying in the chat" -> admin page **WhatsApp Inbox** (menu Sales, `gtm-snippets/whatsapp-inbox.html`, served by customer-manager-pages.ts with the shared sidebar). Chat list (newest first, unread, search by name/number incl. Bengali digits), conversation (customer messages, order messages, automatic answers, staff replies with name and ticks), the customer's orders as links (`custom-orders.html?q=` now pre-fills the search), reply box (Enter sends on desktop), photos/voice notes/video/files through the API, polling 15 s list / 6 s chat, phone layout. Orders page WhatsApp badge links to the chat.
- Storage `api/src/shared/whatsapp/whatsapp-chat.schema.ts`: `WhatsappChat` (wa, name from the webhook contacts, lastAt/lastText/lastDirection, lastCustomerAt, unread, readAt/readBy) and `WhatsappChatMessage` (direction, kind customer/order/auto/staff, type, text, media id, messageId unique, status, by, at = arrival time). `WhatsappService.recordChat` (never throws; duplicate messageId = Meta re-delivery, not handled twice), `sendChatText`, `incomingContent`, `previewText`, `fetchMedia`; order messages kept as "Order message #N: books · ৳total"; webhook ticks update chat messages too.
- Routes `api/src/shared/whatsapp/whatsapp-inbox.controller.ts` (`/api/whatsapp-inbox/...`, AdminJwtAuthGuard + AdminRolesGuard, all staff roles, reads skip throttling): chats, chats/:wa (marks read, latest 80 + ?before=), chats/:wa/reply (24 h window from lastCustomerAt, else 400; 503 when WhatsApp is off), media/:id (only ids stored in the inbox).
- Automatic answers: `WHATSAPP_AUTO_REPLY` inbox (default now) / handover / off. Inbox mode: "আপনার মেসেজ পেয়েছি ✅ … আমাদের টিম এখানেই উত্তর দেবে" once per 12 h per number, skipped when staff replied in the last 12 h, never for reactions; button answers say "এখানেই লিখুন" instead of the staff-number link.
- Checked: new `scripts/check-whatsapp-inbox.cjs` (fake WhatsApp server + throwaway DB), check-whatsapp-orders (pinned to handover answers), courier-schedule, staff-activity, custom-order-editor, guest-orders, customer-manager-redesign. Browser (local, fake WhatsApp server on 127.0.0.1, fake chats removed after): list, open chat, photo shown, voice note "no longer available", reply sent and shown "Reply by …", closed chat, failed reply with reason, `<script>` in a message shown as text, 375px phone list/chat/menu, Orders `?q=1025`.
- 2026-11-11, owner: "make it look like the WhatsApp interface" -> page restyled like WhatsApp Web (full-height chat list with grey avatars, Chats header, rounded search, All/Unread pills, green unread badges; beige chat area, bubbles with tails, time + ✓/✓✓ ticks inside, day pills, "N unread messages" line, rounded composer with round green send button; phone layout like the app). No WhatsApp logo or wallpaper image.
- 2026-11-11, owner: "can I see what order was made by the customer in this chat?" -> "Customer & orders" panel (third column on wide screens, overlay below 1250px, full screen on phones), opened from an order chip, the chat header or an "Order message" bubble: each order (latest 6 on that number) with status, date, books (cover, qty × price, gift), subtotal/delivery/discount/total, payment, address, courier + tracking, WhatsApp confirm / more-books / change flags, customer note, "Open in Orders". Data: `WhatsappInboxService.orderRow` (check covers it).
- 2026-11-11, owner: "how do we know who is talking to the customer?" -> (1) chat list names the sender of the last message ("Karim: …", "Auto reply: …") and, when the customer wrote since, a small "↩ Karim" tag for who answered last (`WhatsappChat.lastKind/lastBy/lastStaff`, set in recordChat); (2) who has a chat open now: in-memory presence in WhatsappInboxService (open chat polls every 6 s; gone after 20 s quiet or on `POST chats/:wa/leave`), `POST chats/:wa/typing` every 3 s while typing (shown 7 s); list shows "👁 name" or "name is typing…", chat header "· name is also in this chat / is typing…", and a yellow bar above the reply box ("… is writing a reply to this customer. Check with them before you answer."). Staff names cached 10 min. Checked in check-whatsapp-inbox and locally with a second staff token.
- 2026-11-11, owner (live test, order #14923): "create a nudge … wants more books, so that we immediately know what customer wants and act on it" -> chats with an open "একই ডেলিভারি চার্জে আরও বই নিবো" / "পরিবর্তন চাই" tap get an orange stripe + "➕ Wants more books" / "✎ Wants a change" pill in the list, a "Needs action N" filter chip, and an orange banner in the chat ("Wants more books · order #… Same delivery charge. Ask which books, add them to the order, then mark it done." with Open order / Mark done). `WhatsappChat.request {kind, orderId, order, at}` set on the tap (WhatsappService.handleMessage); `POST /api/whatsapp-inbox/chats/:wa/request-done` sets `order.customerRequest.doneAt/doneBy` (new schema fields, order.schema.ts) and clears it; the list drops requests whose order was booked/cancelled/done, opening a chat re-syncs from the orders. Orders page hides handled requests. check-whatsapp-inbox covers it; seen locally (mark done clears banner, pill and count).
- Deploy: API build + restart (new module routes, collections). Messages only kept from then on.

## WhatsApp first, SMS only if not delivered; "একই ডেলিভারি চার্জে আরও বই নিবো" button (2026-11-10, branch claude/staff-performance, committed and pushed 2026-11-10, not deployed)

- Live since 2026-11-10 afternoon (739fb904 deployed, .env set, webhook on apisub): order messages arrive and show delivered within ~8 s; the owner's test confirmed an order from WhatsApp.
- Owner: when the WhatsApp message reaches the customer, don't send the order SMS. Now: background step 5 asks `WhatsappService.holdOrderSms` (only when order messages are on, the number is BD and OrderService registered `onOrderSms`) -> `orderSmsDueAt` = now + 120 s (`WHATSAPP_SMS_WAIT_SECONDS`) and the email still goes at once (`sendOrderPlacedNotifications(order, { sms: false })`). `settleOrderSms` (every 15 s in WhatsappService.onModuleInit, single global instance; also right after a failed send) decides each held order once (claim on orderSmsDueAt): delivered/read -> `orderSmsSkippedAt`, no SMS; failed or wait over -> `OrderService.sendHeldOrderSms` (same SMS as before, `orderSmsSent`). Restart-safe (state on the order). Orders page tooltip: "order SMS not sent (WhatsApp delivered)".
- Owner: orders added by admin need no WhatsApp message. `OrderService.staffAddedOrder` (orderOrigin admin/incomplete or manualOrderSource set: Orders page Add Order, Customer Manager, Incomplete Orders, AI Assist) skips the order message and the SMS hold, so those get the SMS at once as before. Live had sent order_confirm to staff orders (e.g. 14872, already Confirmed) before this.
- Confirm on WhatsApp no longer sends the confirmation SMS (`changeOrderStatus(id, dto, admin, { skipConfirmSms: true })`); staff confirm unchanged.
- Owner's new order text -> template `order_confirm_v2` (submitted 2026-11-10, Utility, in review; owner's exact text; buttons "অর্ডার কনফার্ম" / "একই ডেলিভারি চার্জে আরও বই নিবো", Meta allows 40 chars per button), signature "— amolbooks.com". Second button payload follows the template (`WHATSAPP_CONFIRM_BUTTONS=true`: order_confirm -> change, others -> more; or `confirm,more` / `confirm,change`). "more"/"change" set `customerRequest {kind, at, via}` (not customerConfirmation, so a later confirm keeps it) and work until the order is booked (confirmed included). Orders page: "➕ Wants more books".
- Answers: all end "— amolbooks.com"; chat links to the staff number carry a short English text ("Order #14869 - add more books") instead of long encoded Bengali; the hand-over answer names the customer's latest order (`whatsappMessages.to` + createdAt index). Order 14869's "পরিবর্তন চাই" got the generic answer because the order had been deleted.
- Cost (owner asked): answers are free (customer-service window); only the template message is charged. The offer line may make Meta file v2 as Marketing.
- Checked: check-whatsapp-orders (hold/skip/fallback/failed/off, no confirm SMS, staff confirm SMS, v2 buttons, more/closed, answers), courier-schedule, staff-activity, guest-orders, custom-order-editor, book-gifts, book-pair-offer, checkout-phone, package-free-delivery, customer-manager-redesign. customer-manager (needs mongod 27029) and meta-match-data (needs playwright) not run here.
- To go live: deploy, then (after Meta approves v2) `.env` WHATSAPP_TEMPLATE_ORDER_PLACED=order_confirm_v2 + restart. Until then the old order_confirm keeps working with "পরিবর্তন চাই".

## Automatic WhatsApp order messages - built, live 2026-11-10 (2026-11-10, branch claude/staff-performance, committed and pushed 2026-11-10, deployed 2026-11-10)

- Owner asked for a WhatsApp message to customers when they order. Meta WhatsApp Cloud API (official), template messages; off until the owner finishes the Meta setup. Guide with the two template texts, .env keys and webhook steps: `scripts/WHATSAPP_ORDERS.md`.
- `api/src/shared/whatsapp/` (global WhatsappModule in app.module): `WhatsappService.notifyOrder(kind, order)` sends `order_placed` (name, order no, books, total) and `order_shipped` (name, order no, courier, tracking code, order id for /order-track) at most once per order and kind (atomic claim on `whatsappMessages`), records sent/failed with Meta's message id or error; BD numbers only (01…/+880…/Bengali digits -> 8801…); 10 s timeout. Env read at call time: WHATSAPP_ENABLED, WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_APP_SECRET, WHATSAPP_WEBHOOK_VERIFY_TOKEN, WHATSAPP_TEMPLATE_ORDER_PLACED / _SHIPPED (empty = that message off), WHATSAPP_TEMPLATE_LANGUAGE (bn), WHATSAPP_API_VERSION (v26.0), WHATSAPP_GRAPH_BASE (tests).
- Routes: `GET /api/whatsapp/webhook` (Meta's verify-token check), `POST /api/whatsapp/webhook` (X-Hub-Signature-256 over the raw body; main.ts json() keeps `req.rawBody` for that path; statuses sent/delivered/read/failed update the order, never backwards), `GET /api/whatsapp/public-status`.
- Hooks in order.service (`notifyWhatsapp`, fire-and-forget, @Optional injection): background step 6 for cash-on-delivery orders (same rule as the order SMS, so staff-added orders too; online payments not yet), and after each of the 6 courier booking paths (next to staff.courierSent), so manual, bulk and Future-delivery sends all message. Order SMS unchanged.
- Orders page: `whatsappMessages:1` in the list select; badge under the phone (grey ✓ sent, green ✓✓ delivered, blue ✓✓ read, red ✕ not delivered + reason on hover). Checkout: `gtm-snippets/checkout-whatsapp-note.html` (injected via main.ts) shows "অর্ডারের আপডেট এই নম্বরের WhatsApp-এ পাঠানো হবে।" under the phone field only while order messages are on.
- Checked: `scripts/check-whatsapp-orders.cjs` (fake WhatsApp server + throwaway DB: off by default, exact request, once per order incl. two at once, failure recorded, non-BD skipped, webhook verify/signature/no-downgrade/failed, COD hook, online skipped, courier hook); end-to-end webhook on the local server (verify 200, signed update applied, bad/altered signature 401); badge and checkout note screenshots (390/1280). courier-schedule, staff-activity, guest-orders, order-assist, custom-order-editor checks still pass.
- Confirm buttons (owner asked 2026-11-10): Meta template `order_confirm` (Utility, bn, quick replies "অর্ডার কনফার্ম" / "পরিবর্তন চাই", in review) on the API number 01302-771586; `order_received` and `order_shipped` are approved; owner wants only the order message (courier message off). With `WHATSAPP_CONFIRM_BUTTONS=true` the order message carries payloads `confirm:<id>` / `change:<id>`; the webhook now also reads `value.messages`: a tap goes to `OrderService.handleWhatsappReply` (registered in its constructor via `whatsappService.onCustomerReply`, no circular DI): only from the order's own number, confirm = `changeOrderStatus(id, 2)` (staff path: timeline + confirmation SMS) for open orders (status 0/1/3, not booked/cancelled), claimed once via `customerConfirmation.status`; change = `customerConfirmation.status='change'`. Replies are free-form texts (`sendText`) with wa.me links to the staff number (`WHATSAPP_HELP_NUMBER`, default 8801893058682); other messages get one hand-over per number per 12 h (in memory); Meta's duplicate deliveries skipped by message id. Orders page: "✓ Customer confirmed" / "✎ Wants change" label (`customerConfirmBadge`, `customerConfirmation:1` in the select). No automatic courier send.
- Meta account (checked 2026-11-10 in the owner's Chrome): business "Amol Books" 577758262089961; API WhatsApp account 1647000126524022, number +880 1302-771586, phone number id 1174637475724921, display name approved, quality High, limit 2,000/day, payment method added; app "CRM Amol" 1617748009285417 (its webhook still points at an old ngrok address; messages field subscribed); system user "Conversions API System User" can make the token. Business unverified (not needed at 2,000/day).
- Commit note: order.service.ts, order.schema.ts and main.ts also hold the EPS draft; stage with the scratchpad patch script applied to HEAD's copies (whatsapp/wa-patch.cjs), not `git add`.

## Order lookup popup keeps the code step (2026-11-09, branch claude/staff-performance, committed and pushed 2026-11-10, not deployed)

- Owner on live (phone): got the SMS code but the "আমার অর্ডার" popup was back on the phone-number step, and sending again said "কিছুক্ষণ পরে আবার কোড চাইতে পারবেন" (server: one code per 60 s, 5 per hour, code valid 5 min), so there was nowhere to type the code. The step lived only in page memory, so a reload (leaving for the SMS app) lost it.
- `gtm-snippets/guest-orders.html`: a sent code is remembered in sessionStorage (`amol-guest-order-pending-v1`, number + time) for its 5 minutes, so reopening the popup goes straight to the code box; a 429 on "send code" opens the code box with "এই নম্বরে কিছুক্ষণ আগে একটি কোড পাঠানো হয়েছে…"; verify, change number and logout clear it. Errors from the API now carry their HTTP status.
- Checked headless (390px, faked request-code replies, no SMS): code box after send, after reload, and after a 429. check-guest-orders asserts it.

## Author photo, picture retries, "আমার অর্ডার দেখুন" pinned (2026-11-09, branch claude/staff-performance, committed and pushed 2026-11-09, not deployed)

- Author photo: শাইখ ড. রাতিব আন-নাবুলুসি (6a2fbd88417f5dcb771dc7f2) had none. Added `data/author-profiles/images/author-ratib-an-nabulsi-e520.webp` (300×300 crop of the 2021 Wikimedia Commons portrait, CC BY-SA 4.0, photographer Ayman dhū alghiná; credit kept in authors.json `imageCredit`, source in `sources`). Goes live with `node scripts/import-author-profiles.cjs --apply` on the VPS (fills empty images only; the dry run should list just this one author). Applied to the local test DB only.
- Publisher logos: all publishers on the homepage strip already have logos on live (import done earlier). The owner saw letters in the local preview, where the logo request was refused in the page-load burst (404) and the empty answer was then cached for the session. `homepage-redesign.html` `fetchEntityImages` now retries (700 ms, 2 s) and a failed read is not cached.
- Header (`gtm-snippets/header-redesign.html`): below 1071px the menu scrolls sideways and "আমার অর্ডার দেখুন" was cut to "আমার অ…" (tablet) or off-screen at the end (phone). It is now pinned (sticky) at the right end of the strip with a white fade the tabs slide under; the strip's own right fade is off when the button is there; the "show the current tab" scroll keeps the tab clear of the button. Checked 1280/1000/768/390 (headless Chrome). Owner then chose a filled button: solid #175c36 with white text and a soft shadow, darker on hover, focus ring; same size as before.
- "আমার অর্ডার দেখুন" did nothing on a real click or tap (live too; a script .click() worked). Cause: storefront-product-sections handleMenuTap claims every app-header button on pointerup/touchend, replays it with button.click(), and its own click handler then swallows that replay as a duplicate (wasFastCartTap), so the button's handler never runs. Fix in gtm-snippets/guest-orders.html: window-capture pointerup/touchend stopImmediatePropagation for [data-ab-guest-orders] (like cart-page-navigation.html does for the catalogue), so the browser's own click arrives. Verified with real mouse clicks at 1280/768/390 and a touch tap; check-guest-orders asserts it. Same bug hits the header search icon (app-header button.search-icon): a real click does nothing (Enter still searches) - not fixed yet; root fix would be a replay flag in handleMenuTap (api/src, needs build).

## Homepage topic shelves show the right books, Amol Books first (2026-11-09, branch claude/staff-performance, committed and pushed 2026-11-09, not deployed)

- Owner: books on the homepage category shelves did not match the shelf titles; Amol Books titles that fit should come first. "জনপ্রিয়তার শীর্ষে" left as it was.
- Cause: shelves took the first 10 books by category tag, and the tags are loose (business shelf showed Productive Muslim and time-management books; Quran shelf showed dua books and বিপদ যখন নিয়ামাত; family shelf showed novels and a travelogue; "সেট" matched মুসলিম মাইন্ডসেট as a combo). The homepage also only loads the 180 best sellers, so most unsold books could never appear.
- `gtm-snippets/homepage-redesign.html`: every shelf except popular now has `picks` (slugs chosen from the live catalogue for the shelf title, in order). Order on screen: Amol Books titles first (publisher আমল বুকস), then picks, then other books from the shelf's `categories` only to fill gaps when picks sell out. An Amol Books title tagged with a shelf's categories joins it automatically (new books). Bundles stay in the combo shelf. Categories tightened (business = বিনিয়োগ ও অর্থনীতি; personal growth = প্রোডাক্টিভিটি; character = আদব, আখলাক; family drops ইসলামী সাহিত্য). Combo word "সেট" now needs a space before it.
- Picks outside the 180 best sellers (19 today) are fetched by slug after the page shows (`loadShelfPicks` with retries, then `upgradeShelves` swaps them into their shelves; session cache key now `ab-home-catalogue-v4`). The first screen never waits for it.
- Amol Books placement: combo (PM + Barakah set, জীবন পাল্টে দেওয়ার মত ৪ টি বই), personal growth (Productive Muslim, Barakah Effect), business (mindmap, সম্পদ ও রিজিকের গোপন রহস্য), Quran (৫০০ শব্দে), hadith & seerah + history (দ্য স্টোরি অব মুহাম্মাদ). Prayer shelf starts with আমল বিশ্বকোষ (Amol Books Team, publisher দারুল ফালাহ).
- Owner follow-up (same day): history shelf now shows up to 18 books (`size: 18` on the shelf; others stay at 10): শিকড়ের সন্ধানে (Samakalin) plus Sondipon's history titles (শিক্ষাব্যবস্থা, বিচারব্যবস্থা, অর্থব্যবস্থা, ফরায়েজী আন্দোলন, সুফি মুজাহিদ, লুটপাটের ইতিহাস x2, প্রাচ্যবাদের ইতিকথা, উম্মাহর কিংবদন্তিরা...). Left out as not really history: কষ্টিপাথর-২, প্রোপাগান্ডা, মুসলিমদের পরাজিত মানসিকতা.
- Owner follow-up: the special package সফল উদ্যোক্তা বান্ডেল (id 6abe2123b1f44997b7ca5950) is the first card of বেস্টসেলার বুক কম্বো (`packages` on the combo shelf; the shelf stays at 10 cards). Package card: the three book covers fanned out, "৩টি বইয়ের প্যাকেজ", ৳929 with ৳1,570 struck (41% ছাড়), links to /special-package-details/<id>; its "কার্টে যোগ করুন" adds the whole package through the shop-wide `window.__abCommerceBridge.addSpecialPackageToCart` (labels kept in Bengali; falls back to opening the package page). The package is read from the shop's own /api (amolbooks.com and localhost) next to the catalogue; the page waits at most 1.5s for it, and shows the shelf without it if it fails. Checked locally: card first on desktop and phone, guest add-to-cart put the package in the cart with the "added" popup (test cart restored after).
- Owner follow-up: every shelf now shows 12 cards (full rows at 6 across, 4 across and the 2-row phone strip; history 24), popular included (top 11 + the pin). Package card says "ফ্রি ডেলিভারি + ফ্রি নোটবুক" (yellow, only for 6abe2123…, the package package-free-delivery.html gives free delivery). The bundle is in the combo shelf only (owner removed it from অর্থ, ব্যবসা ও সম্পদ গঠন); that shelf gained টাইম ম্যানেজমেন্ট and বাংলা-ভারত-পাক লুটপাটের ইতিহাস (আফ্রিকা লুটপাট as spare). Combo gained ইসলাম : অ্যা কমপ্লিট কোর্স ফর বিগানারস (খণ্ড ১-৫). Other live packages (Nari Sahabi, Narir Islami Jibon, ইসলামী জীবনের প্রয়োজনীয় ৩টি বই) not added.
- Checked locally against the live catalogue (all 9 shelves, desktop + 375px); `scripts/check-homepage-redesign.cjs` covers picks order, Amol Books first, bundles, the "সেট" fix and the late fetch.
- To change a shelf later: edit its `picks` list (product slugs). Deploy: safe-pull + restart (snippets load at server start).

## Orders page search usable on phones (2026-11-08, branch claude/staff-performance, committed and pushed 2026-11-08, not deployed)

- Owner: the topbar search could not be used on a phone (squeezed to a 35px circle by the title and 5 buttons, which also ran off the right edge). custom-orders.html, phone rules only (max-width 768px): the topbar wraps; title + icon buttons (AI Assist label hidden too) on the first row, search full width below (40px tall, 16px text so iPhones do not zoom). Checked at 375px (typing 1022 lists #1022 first) and 1440px (unchanged: 62px topbar, 260px search). Deploy: safe-pull only (the page is read from disk per request).

## AI Assist reads WhatsApp orders much more reliably (2026-11-08, branch claude/staff-performance, committed and pushed 2026-11-08, not deployed)

- Owner: AI Assist often missed the name, address or book; shared ~30 real WhatsApp orders (kept only in the session scratchpad, not in the repo). The old reader was fixed in-page rules (name = first line before a comma, book only after "বই:").
- New server reader `api/src/pages/sales/order-assist/` (module in app.module; `POST /api/order-assist/parse {text}`, any staff login): `order-message-parser.ts` strips WhatsApp "[date, time] Sender:" headers (several pasted orders: first one read, others counted), finds BD mobiles anywhere (Bengali digits, +880, spaces; a second number goes to the note), labels (নাম/মোবাইল/ঠিকানা/জেলা/থানা/বিভাগ/বই, "জেলা+ থানা", two labels on one line), the payment/total line (or a bare "৩৫৪/-"), book lines matched against the published catalogue with the search folding/romanizing (typos like ৫৯৯ শব্দে, রিয়াদুস সালেহীন ২ খন্ড, English names; combo titles need most of the title), quantities (x2, ৩ কপি), name = first name-like line above the address, address = the other lines, unknown book lines listed separately, city from labels / 64 districts / Dhaka areas, delivery = quoted total minus books (else Dhaka 60 / outside 75), warnings (no phone/name/address, extra number, unknown books, price mismatch, several orders). Catalogue cached 2 minutes.
- Popup (`custom-orders.html`): "Reading..." then fills phone, name, address, city, payment, delivery, books with quantities, note (quoted total, other number); a "Please check" box and a green "N books found / customer was told X / delivery Y" line; unknown book lines as buttons that search the shop. Falls back to the old in-page rules if the server can't be reached. Product search + delivery row no longer spills out of the popup.
- Results on the owner's 30 messages (live catalogue): 25 read with no warnings; the rest flag real issues (no phone in the message, no name in the message, Pen and Protocol / Edventure / Argentina notebook / পড়ো সিরিজ not in the shop, 1100 quoted vs 1165). `scripts/check-order-assist.cjs` covers the same shapes with made-up data.
- Deploy: build + restart (new module) plus safe-pull for custom-orders.html.

## Orders table redesigned for desktop (2026-11-08, branch claude/staff-performance, committed and pushed 2026-11-08, not deployed)

- Owner: a sent order's Courier cell was squeezed into a narrow column word by word; asked to look at every column and row. `custom-orders.html`, desktop rules in one `@media (min-width: 769px)` block (phone rules untouched except the actions grid):
  - Actions column (header "Actions"): View (eye + item count badge), Edit, WhatsApp, Delete as one row of 30px icon buttons (labels in `.act-label`, hidden on desktop; tooltips/aria-labels kept). Incomplete view: same, "Add Order" keeps its label.
  - Courier, when booked: one line "Steadfast" chip + consignment ID (+ Track), "Sent by" under it, no wrapping (`.courier-cell.is-booked`, provider name without "Courier").
  - Name and Address: two-line clamp with full text on hover (`td.col-name/.col-address .cell-clamp`); customer note clamped too. Long headers ("Courier charge") wrap to two lines instead of widening short columns.
  - Checkbox + Order No pinned on the left while scrolling sideways (`th.col-sticky`, `td.col-check/.col-no`, background inherited from the row; a ::before covers the edge and the row's status stripe is redrawn as an inset shadow).
  - Rows: ~131px → ~63px (orders), ~158px → ~63px (incomplete). Phones: actions as a 2×2 grid of 32px buttons, rows 189px → 87px, no sideways spill.
- Checked at 1440, 1280 and 375px in the pane (no console errors); custom-order-editor, staff-activity and courier-schedule checks pass.

## Admin note cell made compact (2026-11-08, branch claude/staff-performance, committed and pushed 2026-11-08, not deployed)

- Owner: the Admin note column took too much space. `custom-orders.html`: only the latest note shows, clamped to two lines (full text on hover; click it or "+N older" to open all, "Show less" closes); "+N older" and "+ Add" share one line (empty cells keep the dashed "+ Add note"). `.an-notes` is `display: contents` so the add box still opens under the list and survives toggling. Cell ~74px tall instead of ~220px; column 190-230px.

## Future delivery: schedule an order to go to the courier on a date and time (2026-11-08, branch claude/staff-performance, committed and pushed 2026-11-08, not deployed)

- Owner: customers ask for delivery e.g. a week later; staff kept those orders in WhatsApp and entered them in Steadfast by hand. Wanted a Future delivery section on the Orders page that sends the order to the courier automatically at a chosen date and time.
- API `api/src/pages/sales/courier-schedule/` (new module, registered in app.module): `POST /api/courier-schedule/set {ids, at}` (any staff login; Pending/Confirmed/Processing, unbooked, not customer-cancelled, 1 minute to 90 days ahead; re-setting moves the time), `cancel {ids}` (Remove → back to its normal tab), `send-now {id}`. Every minute (setInterval, off with COURIER_SCHEDULE_DISABLED=1) it atomically claims due orders (oldest first, up to 50 per run) and calls the existing `OrderService.sendToCourier` with the scheduler as the actor, so courier booking, "Confirmed" status, Sent-by and staff points behave exactly like the Send button (points go to whoever scheduled; Send now credits whoever presses it).
- `order.courierSchedule { at, status: scheduled|sending|sent|failed, by, scheduledAt, startedAt, sentAt, failedAt, error }` + partial index `courier_schedule`. Failures are shown, never retried automatically (the existing booking marker `courierBookingStartedAt` stops double booking; staff check the courier panel). A send stuck in "sending" over 10 min (restart mid-booking) becomes failed "interrupted". Cancelled before the date → not booked. Sent by hand before the date → marked sent, no second booking.
- Orders page (`custom-orders.html`): "Future delivery" tab (soonest first) after Processing; Processing and Confirmed tabs/counts leave scheduled orders out; calendar button next to Send on Pending/Confirmed/Processing rows; bulk bar "Schedule courier"; popup with Tomorrow / 3 days / 1 week / 2 weeks, date + time (Bangladesh time, default a week ahead at 10:00), live preview; the Courier cell shows the time, who scheduled, Send now / Change / Remove, or "Not sent" + reason + Try again / Remove. Phone layout hides the Courier column (as before) — the tab still lists the orders.
- Checks: `scripts/check-courier-schedule.cjs` (stub courier, throwaway DB: rules, change date, one booking even with overlapping runs, credited to scheduler, failure reported not retried, cancelled skipped, sent by hand, send now, interrupted, oldest first, page wiring). Local end to end in the pane: popup, bulk, Future tab, the dev server's minute run sent a due order (the local guard fakes Steadfast: LOCAL700001), Change, Remove; staff-activity and custom-order-editor checks pass.
- Deploy: build + restart (new module, schema field and index) plus safe-pull for custom-orders.html. The commit left out the EPS hunks in order.schema.ts.

## Banglish search + new book pinned on the homepage (2026-11-08, branch claude/staff-performance, committed and pushed 2026-11-08, not deployed)

- Owner: "sompod ow rijiker rohosso" did not find সম্পদ ও রিজিকের গোপন রহস্য; then: show that book beside দ্য বারাকাহ ইফেক্ট in the homepage "জনপ্রিয়তার শীর্ষে" section on phones.
- `api/src/pages/product/product-search.util.ts`: `romanizeBengali` writes every Bengali field (name, author, publisher, translator, category, SEO keywords) in Latin letters as people type them (inherent "o", dropped before a consonant with its own vowel after the first syllable and at word end; য/ব after hasanta silent: সম্পদ→sompod, রিজিকের→rijiker, রহস্য→rohos, ফিতনা→fitna). `foldLatinWord` folds Banglish/English spellings on both sides (ph→f, q→k, x→ks, z→j, v→b, w→o, y→i, ee→i, h after a consonant dropped, a→o, doubled letters once, final o dropped after 3 letters). Strong matches: a Latin word must start a word (no inside-word hits); books with every word in the title now come before category/author/publisher-only matches (each group keeps the requested sort; also applies to Bengali searches).
- Dropdown (`storefront-product-sections-script.ts`): `searchKey` has the same Latin fold, `searchLatin`/`searchRoman` mirror the server, author suggestions also match the romanized Bengali name ("arif azad", "nabulsi"). `check-product-search.cjs` asserts the two stay identical; `check-search-authors.cjs` loads the new helpers.
- Compared live search vs new on 31 common queries over the live catalogue: same top results for Bengali/English queries; Banglish now works (sompod…, rijik, atmar oshudh, adhunik fitna, dua finds দুআ বিশ্বকোষ, namaz, sirat, hadis, nobi, nari).
- `gtm-snippets/homepage-redesign.html`: popular shelf has `pins` — `secrets-of-wealth-and-provision` two places after `the-barakah-effect` (the mobile grid is 2 rows filled column by column, so +2 = right beside it); still 10 books, so the 10th best seller drops out; desktop shows it at the end of the first row. Checked in the pane at 375px.
- Deploy: build + restart (search code and the dropdown script; homepage snippets are read at startup).

## New Amol Books title: সম্পদ ও রিজিকের গোপন রহস্য (2026-11-08, branch claude/staff-performance, committed and pushed 2026-11-08, live: owner imported + published it)

- Owner: add the book with their description; price ৳850 with discount → ৳477, production cost ৳120; add the author bio.
- New set `data/new-books/amol-books/` (books.json, cover `images/book-secrets-of-wealth-and-provision-6213.webp` from the owner, sample PDF `pdfs/secrets-of-wealth-and-provision-6213.pdf` = the owner's short PDF for "একটু পড়ে দেখুন"). Slug `secrets-of-wealth-and-provision`, English name "Secrets of Wealth and Provision (Rizq)", hardcover, translator এ. এম. মাহির ফয়সাল, 500 in stock (like recent own titles), categories আত্মশুদ্ধি ও অনুপ্রেরণা + বিনিয়োগ ও অর্থনীতি, description = owner's text as HTML. Pages, weight and edition left empty (not given).
- Author: linked to the existing record শাইখ ড. রাতিব আন-নাবুলুসি (Shaykh Dr. Ratib an-Nabulsi), which already has a bio (Damascus scholar, decades of khutbah/teaching, TV lectures, Asma ul-Husna and scientific-signs encyclopedias); no photo. No new author is created.
- `scripts/import-books.cjs` now saves `costPrice` from books.json (was always 0).
- Tested on a throwaway MongoDB: import → draft, re-run skips, `publish-books.cjs amol-books --facebook-catalog --apply` → published + Meta feed.
- Live (owner, on the VPS after safe-pull): `node scripts/import-books.cjs amol-books --apply` then `node scripts/publish-books.cjs amol-books --facebook-catalog --apply`. No build/restart needed for the book alone.

## Edit order: discount + special packages; trash button deletes an order (2026-11-08, branch claude/staff-performance, committed and pushed 2026-11-08, not deployed)

- Owner: in Edit order add a discount and special packages (like products); add a trash icon by View/Edit/WhatsApp that asks before deleting the order.
- Editor (`api/src/admin-incomplete-order-editor-script.ts`, served from main.ts, used by Orders and Incomplete Orders): new "Discount (৳)" box beside Delivery charge; totals show Products / Delivery / (Coupon) / Discount / Total live. On open it shows whatever the saved total already takes off the books and delivery (`items + delivery − coupon − grandTotal`), so a manual discount survives later edits (before, every save sent `discount: 0`, which silently dropped coupon/manual discounts). A checkout coupon stays on its own line (`couponDiscount` untouched). Discount larger than the total is refused. Save sends `discount` and `grandTotal = items + delivery − coupon − discount`.
- Search box is now "Add books or packages": packages (name match, up to 6, `POST /special-package/get-all?q=` with the text regex-escaped) listed first with a Package tag and the server-calculated price (`/special-package/get-products-by-ids` = sum of its books' prices, less the package discount); books below as before. A package line is saved like checkout saves one (package `_id`, name, slug, image, prices, qty); `normalizeOrderItem` drops the editor-only `isPackage`, so the tag only shows while adding. Package lines don't touch book stock (same as checkout).
- Delete: `DELETE /api/order/admin-delete/:id` (new; JWT + Super Admin/Admin only; the old unguarded `/delete/:id` is left alone). Restocks once (`restockProducts`, reason `cancel_restock`) when stock was taken and the parcel has not left for the courier (status not Shipping/Delivered/Courier and no consignment/tracking ID); logs who deleted it. Orders page: red trash button after WhatsApp, only for Super Admin/Admin (`canRunCourierBackfill`); popup "Delete order #… ?" with name · phone · total, Cancel focused, Esc/backdrop cancel, warning text depends on courier/cancel state; toast + list reload.
- Tested locally: delete rules (no login 401, salesman refused, pending order restocked +2, courier-booked and cancelled not restocked, second delete 404), editor in the pane (package ৳480 added, discount 50 → total ৳805 saved and reloaded, too-big discount blocked), salesman sees no trash button, owner popup + delete. Checks: custom-order-editor, staff-activity pass; special-package-actions not run (needs playwright).
- Deploy: API build + restart (editor script, route) plus safe-pull for custom-orders.html. The commit left out the EPS draft hunks in order.service.ts.

## Order admin notes keep every note with writer and time (2026-11-08, branch claude/staff-performance, committed and pushed 2026-11-08, not deployed)

- Owner: when staff add a note on an order, show the date and time, and when another staff member adds a note keep the old one too, so many notes with their dates show in the Admin note cell.
- Data: `adminNotes` list on Order and IncompleteOrder (`{ text, at, by: { _id, name, role } }`, oldest first, last 200 kept, unset on older records). `adminNote` still holds the latest text and `adminNoteBy` its writer, so the Angular admin and other screens keep working. `stripStaffStamps` drops `adminNotes` from request bodies.
- API: `POST /api/staff-activity/notes` `{ id, kind: 'order'|'incomplete', text }` (any staff login; 1000 chars max). One atomic push, so notes saved at the same moment all stay; the same words on a later call are a new note. A note written before the list existed (or text the system added, e.g. customer cancellation) joins the list once, with its old writer when known (`looseNote`, guarded by `updatedAt`). `adminNoteChanged` (note saved from the old edit routes / Angular) also adds to the list; clearing the note keeps the list. Converted Incomplete Orders records bring their list to the new order (`addOrder`).
- Page `api/upload/static/custom-orders.html`: Admin note cell shows notes newest first, each with short writer name + Bangladesh time ("Today, 3:24 pm", "Yesterday, …", "6 Nov, …"; full name/role/date on hover); latest 3 shown, "Show N older"; "+ Add note" opens a box under the list (Cmd/Ctrl+Enter saves, Esc cancels). Cell 200-240px wide. Phone layout already hid this column; unchanged. `gtm-snippets/staff-attribution.html` no longer adds "Note by" (each note names its writer).
- Checks: `scripts/check-staff-activity.cjs` section 4b (list, legacy note kept, repeats, other screens, forged list, same-moment saves, limits, system text, conversion carry, incomplete); local HTTP tests incl. 10 simultaneous saves; page checked in the pane at 1440px (show older, add note).
- Deploy: needs the API build + restart (new route, schema) plus safe-pull for the two HTML files. The commit left out the EPS draft hunks in order.service.ts / order.schema.ts.

## Orders page header made compact for desktop (2026-11-06, branch claude/staff-performance, committed and pushed 2026-11-08, not deployed)

- Owner: make the top of the Amolbooks Orders page "minimal and well designed for desktop" (visited all day). Same elements, ids and behaviour; only layout/CSS plus two label texts.
- `api/upload/static/custom-orders.html`: number cards get class `kpi-strip` → one white strip (1px dividers, small tinted icons, sentence-case labels, no gradients/hover lift); Incomplete view shows its 8 numbers as 2 rows of 4. At ≥769px the date filters are one 40px line ("Order date" / "Delivery date", fixed-width date inputs) with a flat Today button. CSS block "Compact header for the Orders / Incomplete views" at the end of the first `<style>`; mobile rules untouched. Stock/Insights views not changed.
- `gtm-snippets/staff-live.html`: hero + team board + "Calling now" merged into one card placed under the number strip (just above the status tabs): message left, team cells (short names, points, calls only when > 0, thin bar) right, calls line + "Live · time" in a footer. Short names everywhere (full name in the cell tooltip).
- Height of the header at 1440px: ~240px (was ~500px). Checked with headless Chrome at 1440/1280/1024 as owner, Ismam and Munna, Orders and Incomplete views; no page errors. Checks: staff-activity, custom-order-editor, seo-routing, customer-manager (temp mongod on 27029).
- Deploy: safe-pull only. Both files are read from disk on every page request (customer-manager-pages.ts), so no build/restart is needed.

## Spelling-tolerant book search (2026-11-06, branch claude/staff-performance, committed and pushed 2026-11-06, not deployed)

- Owner: "আত্মার ঔষুধ" and "আধুনিল ফিতনা" found nothing although আত্মার ওষুধ / আধুনিক ফিতনা are in the shop. Cause: `/product/get-all?q=` (header dropdown and `/product-list?searchQuery=` results page both use it) only matched the exact typed text as one substring.
- `api/src/pages/product/product-search.util.ts` (new, LF): `foldSearchText` folds letters people mix up (ঔ/ও, ৌ/ো, ী/ি, ূ/ু, ঈ/ই, ঊ/উ, ঐ/ই, ঋ/ৃ→রি, শ/ষ/স, ণ/ন, য/জ, য় precomposed/decomposed, ড়/ঢ়→র, ক্ষ→খ, জ্ঞ→গ, hasanta/chandrabindu/visarga/ZWJ removed, doubled letters once, Bengali digits) plus common spellings (কোরআন/কোরান/কুরান→কুরআন, দোয়া/দুয়া/দোআ→দুআ, koran/kuran→quran). `rankSearch`: strong matches = every folded word (any order) found in name/nameEn/author/publisher/translator/category/seoKeywords, or the text without spaces; they keep the requested sort. Only if none: close spellings (1 typo in 4-7 letters, 2 in longer, the last word also against word starts, 3+ words may miss one), best first.
- `product.service.ts` (CRLF kept): `getAllProducts` with a search text gets ordered ids from `rankedSearchIds` (candidates = the filter's products, searchable fields only, in the requested sort, cached 2 min per filter+sort, up to 6000; result cap 500), matches `_id $in` and sorts by `$indexOfArray` (`__searchRank`, not returned). Errors or a bigger catalogue fall back to the old exact regex search. Search Insights logging unchanged.
- Dropdown (`storefront-product-sections-script.ts`): `searchKey` folds exactly like the API (checked letter by letter); author/publisher suggestions also accept close spellings (`searchTypos`, `searchWordClose`), shown only when no name matches as typed.
- Checks: `scripts/check-product-search.cjs` (new; folding, ranking, owner examples, sort kept, drafts hidden, counts, fallback, client=server folding, author suggestions; `--live` copies the live public catalogue into a throwaway DB: owner examples pass), `check-search-authors.cjs` updated (new helpers), search-insights / catalogue-requests / product-cart-state / homepage-redesign / catalogue-seo / staff-activity pass. Browser pane (local dev kit): dropdown "আত্মার ঔষুধ" → আত্মার ওষুধ; results page "আধুনিল ফিতনা" → আধুনিক ফিতনা.
- Local dev kit only (git-ignored `guard.cjs`): searches on the local site are ranked with this branch's util against the live catalogue (read-only; `LOCAL_SEARCH=0` = old behaviour), since local catalogue reads go to live.
- Gotcha hit today: plain `npx tsc -p tsconfig.build.json` writes `api/dist` without Nest's path rewrite (`require("src/...")` breaks start). Use `--noEmit`; to recover delete `api/dist/tsconfig.build.tsbuildinfo` and `npx nest build`.
- Deploy: build + restart. Committed together with the staff board below; the EPS payment draft was left out (still uncommitted).

## Staff board on the order pages, "who is calling", Staff Performance charts (2026-11-06, branch claude/staff-performance, committed and pushed 2026-11-06, not deployed)

- Owner asked: visualise staff performance and show the top performer, never counting the Super Admin (the owner's own account); on the Amolbooks Orders page each employee sees their live standing today ("Ismam, you are the top performer", "Munna, your performance is quite poor") and everyone's; and show who is calling which customer, since several staff call from the same list.
- API (`api/src/pages/staff-activity`): `performance()` now marks `ranked` (never `super_admin`; `salesman`/`admin` always, other roles only once they score), `rank` (ties share), `status` (`top` = most points above 0; `poor` = under 40% of a leader with 10+ points; `idle`; `behind`; `owner`/`unranked`), `callsLogged`, `leaderPoints`, `rules`, `viewerId` and `daily` (points per Asia/Dhaka day and staff, for the chart). `GET /api/staff-activity/team-today` = today's board for every staff role (the performance page still shows sales staff only themselves).
- Calls: new `staffcalls` collection (`StaffCallSchema`: phoneKey = local 01XXXXXXXXX via `callPhoneKey`, also +880/0088/Bengali digits; admin, startedAt, expiresAt, endedAt, endedBy, purgeAt TTL 120 days). `POST /calls/start` (someone else on that number → `started:false` + `busy` unless `force`, which ends theirs as "Taken over by X"; starting a call ends your previous one; same person + number extends it), `POST /calls/end` (own call; managers any), `GET /calls` (last 24 h, newest first, `active` = not ended and under 15 min). These four routes and team-today have `@SkipThrottle()`: staff share the office IP and the global limit is 120/min per address (verified locally: 150 polls all 200 while `performance` got 429 after 120).
- `gtm-snippets/staff-live.html` (new), injected into custom-orders.html after staff-attribution.html by `customer-manager-pages.ts`, Orders + Incomplete views only: panel above the cards with the viewer's message (top / shared top / #n and points behind / quite poor / no points yet; owner sees "Top performer today: X" + "Needs a push: …"), today's team board (bars, points, calls; owner never shown), "Calling now" chips. Rows: "I'm calling" button and the phone link mark a call (busy number → confirm "X is already calling this customer… Call anyway?"); others see an orange "X calling · 2m" row, the caller a green "You're calling · Done", afterwards "Called by X · 20m ago". Polls calls every 10 s, team every 60 s (and soon after the table redraws). Greeting uses the last word of the name ("Golam Masum Munna" → "Munna"); change the admin's name if that is wrong.
- `gtm-snippets/staff-performance.html`: "Top performer" / "Needs a push" cards (employees only), "Points by staff" stacked bars and "Points per day" stacked columns (filter: all employees / one person / owner; months when the range is over 62 days; hover tooltips; "Show the numbers" table), leaderboard ranks employees only with "Top performer"/"Needs a push" pills, owner row last as "Owner · not ranked", new "Calls logged" column (no points). Colours validated with the dataviz palette checker.
- Checks: `scripts/check-staff-activity.cjs` extended (ranking/owner/poor/unranked, daily = period totals, team board for sales staff, phone keys, busy/force/take-over/one-call-each/manager end/expiry/trim/120-day TTL, calls logged, SkipThrottle metadata, HTTP guards, injection once after the labels) — passes. Browser (local dev kit :3000, demo activity seeded in the local test DB, staff renamed Ismam / Golam Masum Munna / Md Maruf Billah Naeem there): Ismam/Munna/owner views at 1440 and 390 px, Orders and Incomplete views, no page errors.
- Deploy: build + restart only (new collection is created on first call). The EPS payment draft was left out of this commit (still uncommitted).

## Checkout phone: autofilled +880 numbers were cut (2026-11-05, same branch, committed b46d4d62 and pushed 2026-11-06, not deployed)

- Owner saw incomplete orders with uncallable numbers like "8801750250". Cause: the compiled checkout phone box (`app-checkout input[formcontrolname="phoneNo"]`) has `maxlength="11"` and the checkout only requires 11+ characters; `mobile-browsing.html` sets `autocomplete="tel"`, so autofill inserts the saved number as "+8801750250123", the box keeps "+8801750250", and the checkout's own input handler strips the "+". The checkout then POSTs `add-incomplete-order-by-anonymous` with "8801750250" (orders could get it too: 11 characters passes minLength).
- New `gtm-snippets/checkout-phone.html` (registered in `api/src/main.ts` after `mobile-browsing.html`): raises the box's maxlength to 20 and, in a capture-phase `input` listener that runs before the checkout's own handler, turns the value into the local form: Bengali digits to ASCII, non-digits dropped, `0088`/`880` prefix removed as soon as the next digit is there ("8801..." can only be the country-code form), 10-digit `1XXXXXXXXX` gets its 0, capped at 11. `change`/`focusout` re-tidy and re-dispatch `input` for browsers that only report change. Typing an ordinary 01 number is unchanged (still stops at 11).
- Server safety net in `order.service.ts` (`checkoutLocalPhone`): `addOrder`, `addIncompleteOrder` (including its 30-minute merge lookup) and `updateIncompleteOrderById` store the local 01XXXXXXXXX form when the number is recognisable, otherwise keep it as received. CRLF/LF kept per region.
- Checks: `scripts/check-checkout-phone.cjs` (box + server rules, wiring). Headless Chrome on the local checkout at 375 and 1440px, every write request answered locally (nothing reached apisub): paste/insert "+8801750250123", "+880 1750-250123", "0088 01750 250123", "1750250123", Bengali digits, programmatic autofill, and typing "+880..." key by key all end as 01750250123; typing 12 digits stops at 11; the checkout's own incomplete-order request carried phoneNo=01750250123. Local API: "+880 1750-250123"/Bengali "০০৮৮..." stored as 01...; test records deleted. `check-product-cart-state`, `check-author-books-grid`, `check-review-reliability` still pass; API build 0 errors.
- Numbers already saved cut-off (e.g. 8801750250) cannot be repaired: the last digits never reached the server.
- Deploy: API build + restart (snippet + server). Commit `gtm-snippets/checkout-phone.html`, `scripts/check-checkout-phone.cjs`, `api/src/pages/sales/order/order.service.ts`, the `checkout-phone.html` line in `api/src/main.ts`.

## Homepage: author photos, publisher logos, standout book finder (2026-11-05, same branch, committed b46d4d62 and pushed 2026-11-06, not deployed)

- Owner asked for author images in "জনপ্রিয় লেখক", publisher logos in "জনপ্রিয় প্রকাশনী", and a more distinct book-finder quiz ("people aren't using it").
- `gtm-snippets/homepage-redesign.html`: name strips render cards with a picture slot (author = round photo, publisher = logo box) showing the name's first letter (titles like ড./শাইখ skipped) until the picture loads; `showEntityImages()` fetches `{slug, image}` for just the shown slugs via `POST <catalogue base>/author/get-all` and `/publisher/get-all` (filter `slug $in`; the list API's aggregate doesn't cast `_id`), caches per visit in sessionStorage `ab-home-entity-images-v1`, falls back to the letter on error. Live data: all 9 shown publishers have logos, 10 of the 18 top authors have photos. The own publisher card (slug `আমল-বুকস`) always shows the store logo (read from the header logo, fallback the uploaded logo PNG), because its saved publisher picture is a book cover (owner's choice). Duplicate author records with the same name (two "ড. খালিদ আবু শাদি") show once.
- `api/src/main.ts`: the same-origin `/storefront-catalog` proxy also allows `POST /author/get-all` (read-only; publishers were already allowed). Local dev kit `.claude/staff-dev/guard.cjs` allowlist got the same line.
- Book finder: now a deep-green rounded card with a gold "বুক ফাইন্ডার · ১ মিনিট" badge, numbered questions, white/gold answer chips and a gold "আমার জন্য বই খুঁজুন →" button; same questions and recommendation logic. New `ab_home_quiz_start` event (first answer change) next to the existing `ab_home_quiz_complete`, so starts vs finishes can be compared in GA4.
- Deploy: API build + restart.

## Header redesign, Option A (2026-11-05, same branch, committed b46d4d62 and pushed 2026-11-06, not deployed)

- Owner disliked the header; two designs were previewed on the local site (nothing applied), owner picked "Option A" after asking for a better phone version.
- New `gtm-snippets/header-redesign.html`, registered in `api/src/main.ts` right after `header-stability.html`. An inline script adds `html.ab-header-v2` before first paint; all rules are scoped to it. To go back: remove the file from the snippet list (API build + restart).
- Look: offer strip 30px with a gold "বিশেষ অফার" pill; rounded search box with a green round button (the red border/button are gone); help/cart/login icons recolored to brand green with `filter: hue-rotate(164deg) saturate(.7)` (white parts stay white; the bump animation and the desktop cart chip icon use the same filter); menu = plain tabs, green underline on the current page, "আমার অর্ডার দেখুন" an outlined pill (targeted by `[data-ab-guest-orders]`, not `:last-child`, because guest-orders.html adds it a moment later). Header aligned to the 1216px content column (max 1280 + 32px padding).
- Search button magnifier: was a Font Awesome glyph (font-display: swap), so the button stayed empty until the icon font downloaded (owner noticed). Now the glyph is hidden and the button's `::before` draws a white magnifier from an inline SVG mask (no network). Checked with the icon font blocked: visible within 0.9s on desktop and phone.
- Breakpoints follow the site's own: header icons only at 1071px+ (not forced on below); 768-1070px menu row scrolls sideways with a right-edge fade; phones (767px and narrower): 28px strip, 64px logo row, one 46px swipeable tab row with fade, header 140px instead of 178px; a small script scrolls the current page's tab into view (e.g. ব্লগ). Logo gets a fixed box (49x62 desktop, 35x44 phone; final logo is 325x415) so it doesn't shift when it loads.
- Checked with headless Chrome (CDP script in the session scratchpad, Playwright isn't installed): 1440/1024/820/375/360 px, product and blog pages, add-to-cart (green bag + count + popup), zero layout-shift entries from the header during load on desktop and phone. `check-author-books-grid`, `check-review-reliability`, `check-product-cart-state` pass; `check-header-stability` needs Playwright (its source assertions are on header-stability.html, unchanged).
- Local dev kit (git-ignored `.claude/staff-dev/guard.cjs`): new opt-in `HEADER_PREVIEW_URL` env var that injects a preview script into every page (off unless set; used for the design preview).
- Deploy: API build + restart. Commit `gtm-snippets/header-redesign.html`, `api/src/main.ts` (plus the cart-popup files below if releasing together).

## Desktop add-to-cart popup + cart icon animation (2026-11-05, same branch, committed b46d4d62 and pushed 2026-11-06, not deployed)

- Owner asked: on desktop, "কার্টে যোগ করুন" should show the same popup as the phone site instead of the green toast ("আপনার বই কার্টে যোগ হয়েছে… চেকআউট করুন →"), and the header cart icon should animate so people notice it.
- Root cause of the toast: the phone popup `#ab-added-cart-modal` (in `api/src/storefront-product-sections-script.ts`) is styled only inside `@media (max-width: 767px)`, and `showAddedCartModal` only ran on `/` and product pages. On desktop the modal was appended unstyled at the bottom of the page and the legacy toast (inline in `ui/dist/.../index.html`, not edited) showed instead. Also found: the desktop header badge (`app-header li.menu-cart .cart-quantity`) stayed stale after adds made by the injected scripts (only the phone bottom-bar count was updated).
- All changes in `storefront-product-sections-script.ts`, gated by `(min-width: 768px)`; phones (767px and narrower) keep exactly the old code path (same popup, same 140 ms timing, no new focus moves). New `@media (min-width: 768px)` block: hides `#amol-cart-toast`, styles the same popup for wide screens (31rem panel, fade/rise-in), header bag bump + badge pop, `#ab-desktop-cart-chip`, `.ab-cart-fly`; reduced-motion block turns all of it off.
- Desktop flow: the add button's book cover flies to the header bag (480 ms), the bag bumps and the count ticks up when it lands, then the popup opens. Header scrolled away -> a small "ক্রয় তালিকা + count" chip drops in top-right (above the dim backdrop, links to /cart, hides a few seconds after the popup closes or as soon as the header is back in view). Tablet widths that still show the phone bottom bar (seen at 768px): the cover flies to that bag (its existing bounce), no chip. On /cart and /checkout: no popup and no chip (the page itself updates). Popup now shows on every desktop page (home, lists, product page, buy-together "Add All", cart recently-viewed, special packages via `showAddedSpecialPackageModal`); the title falls back to the dataLayer add_to_cart item, then to "আপনার বই".
- Polish: Esc / backdrop / × / "আরও বই কিনুন" close it; focus goes to the primary button on open, Tab is trapped inside, focus returns to the add button on close; `aria-labelledby` on the dialog. One add that announces itself twice (script + tracking mirror) plays one animation. Buy Now and the "Add All" per-item adds stay quiet. Bengali labels are NFC-normalized (the site mixes precomposed and decomposed "য়"). Three-book offer popup still replaces ours (checked). No tracking/dataLayer pushes added or changed.
- `scripts/check-product-cart-state.cjs`: the old exact-text assertion for the home/product gate now matches the new desktop/phone gate; added desktop assertions; VM stub `desktopCartFeedback`. Passes, as do book-pair-offer, product-detail-polish, category-library, catalogue-requests, search-authors. `check-special-package-redesign.cjs` line 55 fails on HEAD too (stale since 364f3cf2 removed the package-page modal hiding); the rest of that check passes. Browser (Playwright) checks not run (no Playwright here); verified by hand in the local dev kit at 1440, 768 and 375 px.
- Local limits: the special-package popup can't render locally (local DB lacks the package -> `/api/special-package/:id` 500), so only its animation was seen. Home cards ignore Enter (some existing handler prevents its default); Space works. Author pages have no add-to-cart buttons (cards link to the product page).
- Deploy: API build + restart (the script is served from the API). Commit only `api/src/storefront-product-sections-script.ts`, `scripts/check-product-cart-state.cjs` and this file.

## Customer Searches: what shoppers type in the search box (2026-11-04, same branch, not deployed)

- Owner wants to see customers' searches in the admin so missing books can be brought in.
- Capture is server-side: the shop's search box and results page both call `POST /api/product/get-all?q=<words>` (the box only after typing pauses). `ProductController.getAllProducts` passes the term and the result count to `SearchInsightsService.record` without awaiting it; the response is unchanged. No compiled UI or snippet change.
- New module `api/src/pages/search-insights/` (collection `searchlogs`): term, key (lowercase letters/digits), visitor = daily sha256(IP + browser) slice (no IP/account stored), results, at; TTL 12 months. A visitor's follow-up within 60 s that extends or trims the same words (“sob” → “sobor”, the results page repeating it, backspacing) updates their last row. Skipped: requests with an `administrator` header (staff in the admin), bot/headless/curl user agents, no user agent, under 2 letters, over 80 characters, links.
- `GET /api/search-insights/report?days=7|30|90|365` (admin guard; Super Admin, Admin, Editor, Accountant; not Sales Man): rows grouped by key with searches, people, latest result count, last searched; totals.
- Page `gtm-snippets/search-insights.html` served at `/upload/static/search-insights.html` (registered in `customer-manager-pages.ts`), menu item "Customer Searches" under Analytics (hidden for Sales Man). Tabs "Found no books" (default) / "All searches", period, word filter, "Copy list" (word + count per line). Styles/sign-in copied from Staff Performance.
- Checks: new `scripts/check-search-insights.cjs` (throwaway DB on local mongod: merging, grouping, no IP stored, skips, periods, controller wiring with result counts, HTTP guard, page + menu); `check-staff-activity.cjs` menu section now includes the page; storefront SEO, catalogue SEO, book gifts and client-IP throttle checks pass. Local preview: searching "tafsir ibn kasir" (typed + Enter) recorded once with 0 books, "sobor" with 1; page shows both, phone width fine. The local kit's `/storefront-catalog` forwarder now passes the browser's User-Agent/IP locally (git-ignored `.claude/staff-dev/guard.cjs`); live calls the API directly.
- Deploy: build + restart. Searches start counting from then (nothing before is recoverable).

## Somokalin prices = Rokomari's (2026-11-05, same branch, not run on live)

- Owner (after importing and publishing on live): the books were cheaper than Rokomari (25% vs Rokomari's mostly 20%); set the same price as Rokomari.
- `books.json` now has an exact `discountAmount` per book = cover price minus Rokomari's selling price (Rokomari publisher 6854 list fetched 2026-11-05; matched by the saved Rokomari link, 4 by title: সূরা ইউসুফ, ওপারেতে সর্বসুখ, আরবি রস-দ্বিতীয় খণ্ড, মা মা মা এবং বাবা - দ্বিতীয় খণ্ড); `discountPercent` is its rounded percent. All 93 cover prices equal Rokomari's. 87 books get dearer (e.g. সবর ৳199 → ৳212), 4 cheaper (Rokomari 28–30% off), 1 unchanged.
- `import-books.cjs` uses `discountAmount` when present; `check-new-books.cjs` validates it.
- New `scripts/update-book-prices.cjs <set>` (dry run; `--apply`): sets discountType 2, discountAmount and afterDiscountPrice for the set's books in the shop; a book whose cover price was changed in admin is skipped. Tested on the local preview copy (92 changed, edited-cover book skipped, re-run changes nothing).
- Sondipon checked too (Rokomari 11068): 44 same, 30 a few Taka cheaper, 5 dearer, 16 not comparable — left as is (23%).
- VPS: safe pull, then `node scripts/update-book-prices.cjs somokalin` (dry run) and `--apply`. No build needed.

## Somokalin books not yet in the shop (2026-11-04, same branch, not imported)

- Owner asked to add all সমকালীন প্রকাশন books. somokalin.com (the publisher's WooCommerce shop) disallows ClaudeBot/anthropic-ai/Claude-Web in robots.txt, so it was not used (one homepage + one product-list request were made before reading it; discarded). Sources: Rokomari publisher 6854 (156 items) and Wafilife `somokalin-prokashon` (147), checked against all 200 live products (public `POST /api/product/get-all`) and 136 live authors (`POST /api/author/get-all`).
- `data/new-books/somokalin/books.json`: **93 books** for the shop's existing publisher "সমকালীন" (no new publisher). Draft, quantity 20, cover price minus **25%** flat (the 33 Somokalin books already in the shop are mostly 25%; Sondipon was 23%). Prices from Wafilife, all but one equal Rokomari (আরবি রস ২: Rokomari's match was volume 1).
- Left out (60): 33 already in the shop (incl. ফেরা/ফেরা ২ listed as "Fera"/"Fera 2"; the match key ignores brackets, so মা, মা, মা এবং বাবা – দ্বিতীয় খণ্ড and প্রত্যাবর্তন ২ were checked by hand and are added), 16 sets/series/bundles (incl. নির্বাচিত গদ্যগ্রন্থ, a bundle of the author's prose books), 5 duplicate listings, Muslim Daily Planner, and 5 for the owner: শামায়েলে তিরমিযি, আর রাহিকুল মাখতুম (shop has পথিক's editions), নবিয়ে রহমত, হিসনুল মুসলিম (shop has সন্দীপন's), সহজ নিয়মে কুরআনের ৮০ ভাগ অর্থ শিখি (competes with Amol Books' own ৫০০ শব্দে কুরআনের ৭৫%). Same-name editions would also be skipped by the importer unless renamed.
- Covers: 87 Wafilife originals → 450px webp (1.9 MB, max 72 KB), all flat fronts. 6 Rokomari-only books have no cover (Rokomari's are watermarked): কুরআনের সাথে হৃদয়ের কথা, জীবনের বাঁকে বাঁকে কুরআনের পাঠ ২, হৃদয় জাগার জন্য, নানান রঙের মানুষ, মেঘ কেটে যায়, সেইসব দিনরাত্রি. `publish-books.cjs` keeps those as drafts.
- Authors: 54 new, all with English names; spelling variants linked to existing authors (ওয়াহিদ আবদুস সালাম বালি, ইবনুল কায়্যিম, মুহাম্মাদ মুস্তাফা আল আযামী, রেহনুমা বিনত আনিস) or merged (কালিম সিদ্দিকী, হুসামুদ্দীন হামিদ, আব্দুল মালিক আল কাসিম, রৌদ্রময়ী টিম).
- Author profiles (`authors.json` + `author-images/`, applied when the importer creates the author): 23 bios, 5 photos (24 writers). Rokomari/Wafilife author pages were used only when the page lists that writer's Somokalin book (rejected: আব্দুল বারী, আব্দুল্লাহ মাহমুদ, সানজিদা's Rokomari match; Wafilife's আসিফ মাহমুদ bio is a same-name politician). 11 bios rewritten in Bengali from those verified pages (plus well-documented facts), 12 written for well-known scholars from documented facts only (no politics: detentions etc. left out). Skipped for lack of solid facts: আওয়াদ আল-খালফ, আস-সুহাইবানী, আব্দুল আযীয ইবনু নাসির, বাহাউদ্দীন উকাইল, নিযার রাইয়ান, and most Bangladeshi writers with no profile online. Photos: only 5 real ones (অপু, আরিফী, শাহাদাৎ হুসাইন খান ফয়সাল, মীযান হারুন, আব্দুল মালিক আল কাসিম; 145–219px squares); Rokomari shows placeholders for the rest. Checked on the local preview author page. Categories: Wafilife topics mapped to the shop's (parenting → বিয়ে ও সংসার, hadith → আল হাদিস, ibadah/hajj/halal-haram → ইসলামি আমল, stories → ইসলামী সাহিত্য). No sample PDFs.
- Sample pages: owner shared Somokalin's "Look Inside" Drive folder (https://drive.google.com/drive/folders/1P77BqXUy6Zsjw8Xj1azyoo_FE2M9jMek, 63 PDFs, no cover images; page 1 is a title/contents page, so no covers came from it). Already small (max 0.96 MB after ghostscript /ebook 110 dpi). 46 attached as `pdf` (`data/new-books/somokalin/pdfs/`, 12 MB); the importer copies them to `api/upload/files`. Of the rest, 13 belong to shop books that already have the same sample, 1 to তিনিই আমার রব – ৪র্থ খণ্ড (live has none; file given to the owner to upload in admin), 2 to the held নবিয়ে রহমত / আর রাহিকুল মাখতুম (kept in the session scratchpad), 1 duplicate download was not a PDF. "LOOK-INSIDE-MAA-BABA-1" is volume 2 (page header), "Nabiji" is নবীজি ﷺ—যেমন ছিলেন তিনি.
- Checked: `check-new-books.cjs` (188 books in both sets); dry run on the local copy adds 93 books + 54 authors, skips none; imported and published on the local preview (:3001, `amolbooks_books_preview`, cover URLs pointed at localhost there only): product page, price, author link, publisher page.
- Owner's rule (2026-11-04): publish the books that have sample pages, keep the rest as drafts. `publish-books.cjs --with-sample` publishes only drafts with a `pdfFile` (still skips coverless ones). Local preview: 45 published + in the Facebook catalogue, 48 drafts (47 without samples, কুরআনের সাথে হৃদয়ের কথা has a sample but no cover); re-run changes nothing.
- VPS (after commit + safe pull): `node scripts/import-books.cjs somokalin` (dry run), then `--apply`; then `node scripts/publish-books.cjs somokalin --with-sample --facebook-catalog` (dry run: 45 to publish), then add `--apply`.

## Publish the imported Sondipon books (2026-11-04, same branch, not run on live)

- Owner asked to publish the drafted books. Read-only check of the live API (`get-by-slug` also returns drafts): all 95 books from `data/new-books/sondipon` are on live as `draft`, names unchanged; one has no cover (প্রিয় নবিজির (সা.) গল্প শুনি — no cover in the data either).
- New `scripts/publish-books.cjs <set>` (dry run; `--apply` writes; `--env`, `--include-no-cover`), same DB rules as `import-books.cjs`: finds each book by slug (or the importer's `-2` suffix) plus same name (NFD), sets `status: 'publish'` only on drafts. Already published, other statuses and not-found books are reported and left; a book without a cover stays draft unless `--include-no-cover`. Shop lists are cached up to 5 minutes. `isFacebookCatalog` stays false (Meta catalogue is a separate owner step).
- Tested on a throwaway auth mongod: 91 published, coverless kept, published/hidden/missing skipped, unrelated draft untouched, dry run writes nothing, re-run publishes nothing, non-production env refused.
- VPS (after commit + safe pull): `node scripts/publish-books.cjs sondipon`, then `--apply`.
- Owner ran it on live the same day: 94 published, the coverless one still draft. They were not in the Meta feed (`/api/fb-feed.xml` = `status: 'publish'` + `isFacebookCatalog: true`; 103 items, none new; "Amol Notebook" is the only other published product with it off). Added `--facebook-catalog`: switches `isFacebookCatalog` on for the set's published books with a cover (including books published in the same run); coverless books are reported and never flagged; other products untouched. Tested on a throwaway auth mongod and end to end on the local books preview (:3001): 94 new items in its feed with price/sale price, stock, cover, publisher, description, category. VPS: `node scripts/publish-books.cjs sondipon --facebook-catalog`, then add `--apply`; Meta picks them up at its next scheduled fetch (or "Update now" in Commerce Manager).

## Note saves need a live login (2026-11-04, same branch, not deployed)

- Owner saw a live note ("hello") with no "Note by" label. The label code works; a note saved with an expired admin login (7 days) or before the attribution deploy has no author. `PUT /order/update/:id` is unguarded, so such saves went through without a name, and the page said "Note saved" even when a guarded route answered 401.
- `updateOrderById` now refuses a note change (text differs after trim, including clearing it) when the `administrator` token is missing, wrong or expired: 401 "Login expired. Please log in again to save the note." Nothing is saved. Updates that leave the note alone (fraud check, status, items) still work without a login, as before.
- `api/upload/static/custom-orders.html` note Save: on 401/403 it clears the token and shows the login box ("Session expired. Log in again, then press Save on the note."); the note box stays open with the text, so Save works after signing in. Other failures (non-2xx) show an error instead of "Note saved". Applies to the incomplete-orders view too (its guarded route already returned 401).
- Checks: `check-staff-activity.cjs` now expects refusals (no token, wrong secret, expired, clearing) with the note and author kept, plus an HTTP 401 case and a page assertion. Sandbox: expired login → login box, text kept; after login Save → "Note by Owner Hasan".

## Staff points: owner's values, Customer Manager orders, extra books (2026-11-02, same branch, not deployed)

- Owner set the points: parcel sent 1, incomplete order converted 10, Customer Manager order 5, and asked for points when a call adds books to an order. Chosen: 3 per extra book; conversions and extra books score when the parcel is sent to the courier; "Moved from Processing" no longer scores (still recorded, `processingMoved` no longer a point key). The "proposed values" notice is gone.
- New order field `staffCredit` (Mixed, server-owned, stripped from request bodies): `incomplete` (converter + incompleteOrderId) and `items.base/by` set in `addOrderAdmin` for Incomplete Orders Send/Add Order (base = the abandoned cart's book count); `crm` set for Customer Manager Create order (`addAiAssistOrderAdmin(..., 'crm')`). Staff item edits (`update-order-admin` and `PUT /order/update/:id` with a valid token) call `itemsChanged`: the count before the first staff edit becomes the base, and whoever raises the count above it is `items.by` (the last one gets all extra books).
- `courierSent` now also runs `creditOnSend`: records `incomplete_converted` (keyed by the incomplete order, so old rows dedupe), `crm_converted`, or `extra_items` with `quantity` = books in the parcel − base (free gifts excluded, a package counts once; none for Customer Manager orders). Points per row use `$ifNull(quantity, 1)`. Conversions are no longer scored at conversion time (the incomplete row's "by <name>" label still appears at once).
- Page: five cards (parcels, incomplete, Customer Manager, extra books, total), leaderboard columns to match, four point inputs, rules text updated; phone layout checked at 375px and desktop at 1440px in the sandbox (`check-staff-activity.cjs --serve`).
- Checks: `check-staff-activity.cjs` extended (scored at send, extra books via conversion and edits, gift excluded, added-then-removed, restored customer books, forged credit, no token, last adder, Customer Manager order, leaderboard 27/22/6/1/0); customer-manager (throwaway mongod :27029), customer-manager-redesign, custom-order-editor, guest-orders, book-gifts and admin-signup checks pass.
- Deploy: build + restart only. If points were ever saved on live, the saved doc has no `crmConverted`/`extraItems`, so those use the defaults (5/3) until saved.

## SEO for author, publisher and category pages (2026-11-02, same branch, not deployed)

- Owner asked whether the new books and authors are in SEO: books were (head + sitemap); author pages had the generic title, publisher/category book lists had title "ইসলামিক বইয়ের সংগ্রহ" with canonical `/product-list`, and none were in the sitemap.
- `api/src/pages/sitemap/catalogue-seo.utils.ts` renders the head and no-JS body: title "<name> এর বই (<English name>)" (category: "<name> বিষয়ের বই"), description = bio/description (inline tags removed) or "<name> এর ৬টি বই: …", canonical `/author-list/author-details/<slug>`, `/product-list?publisher=<slug>`, `/product-list?categories=<slug>`, og/twitter, JSON-LD CollectionPage (about Person/Organization/Thing, ItemList of up to 50 books) + BreadcrumbList. No published books (or a hidden category) → `noindex, follow`.
- `catalogue-seo.service.ts` (Author/Publisher/Category/Product models in `sitemap.module.ts`): lookup by slug (as given + NFC/NFD) or 24-hex `publisherId`, up to 100 published books by sales; `sitemapEntries()` lists authors, publishers and published categories that have published books (lastmod = latest of profile and books).
- `StorefrontDocumentService.send(path, res, query, notFound)`: `author-list/author-details/<slug>`; `product-list` with `publisher`/`publisherId` or `categories` (any other query, or an unknown publisher/category, keeps the general list page). The controller passes `req.query`. nginx already forwards the query string, so no nginx change.
- Author pages have no nginx route: `main.ts` page handler sends `/author-list/author-details/<slug>` through the document service (baked index.html shell, same as live product pages); an unknown author falls back to the plain storefront as before (API route answers 404 noindex).
- Client navigation script keys on pathname + publisher/publisherId/categories for `/product-list` and fetches `/api/storefront-document/author-list/author-details/…` too.
- `scripts/check-catalogue-seo.cjs` (new); `check-storefront-seo.cjs` / `check-storefront-seo-http.cjs` updated for the new constructor argument and the query/author routes. Preview :3001: সাজিদ-হাসান, আতফাল and শিশু-কিশোর pages correct on full load and after in-app navigation; sitemap 199 books + 127 authors + 9 publishers + 18 categories.
- Deploy: build + restart only. Then check `curl -s https://www.amolbooks.com/sitemap.xml | grep -c author-details` and one author page's `<title>`.

## Cart page "জনপ্রিয় কিছু বই দেখুন" shows best sellers not in the cart (2026-11-02, same branch, not deployed)

- The compiled section (app-related-products) asked for every product newest first (so the new Sondipon books filled it) and shows the first random N of the list (N from 1 to the list length; the slice is in the compiled template). `gtm-snippets/cart-best-sellers.html` (after publisher-banner.html, loads before Angular), on /cart only: rewrites that request (recognised by filter null, pagination null, sort createdAt -1, select with costPrice) to published, in-stock books sorted by totalSold then priority (120, with discount fields), and filters books already in the cart out of the answer (guest cart keys + `__amolTracking.cartItems()` for signed-in carts) via instance getters on responseText/response. A book added while on the page leaves the row (hidden with !important — the tablet CSS forces slides to flex — and swiper.update()).
- The row is hidden on desktop (≥1024px) by the existing cart CSS; shown on phones and tablets. `scripts/check-cart-best-sellers.cjs` (jsdom). Browser 390/820px: first books ৫০০ শব্দে কুরআনের ৭৫%, প্রোডাক্টিভ মুসলিম, প্রোডাক্টিভ মুসলিম + দ্য বারাকাহ ইফেক্ট…; cart books absent; an added book leaves the row; no page errors.

## Full check after the day's changes; three fixes (2026-11-02, same branch, not deployed)

- Owner asked whether everything (tracking etc.) still works. Ran every `scripts/check-*.cjs` (Playwright installed temporarily in the session scratchpad, using the installed Chrome; the customer-manager check on a throwaway mongod :27029), a baseline at the last commit (temporary detached worktree, removed) and real-page runs on 127.0.0.1:3001 / :3000. Tracking stays off locally (only Google Fonts load; gtag/fbq stubbed), so nothing reached GTM/Meta/PostHog.
- Fixed (regression from today's cart fix): `storedGuestCartItems`/`cartStorageKey` read localStorage outside `try`; where storage is blocked (private modes, some in-app browsers) the whole storefront script stopped (bottom-bar icons, search, cart). Guarded; `check-product-cart-state.cjs` covers blocked storage. check-bottom-navigation / check-pagespeed-runtime pass again.
- Fixed (older): the tracking script learnt prices from every product list, and the header search preloads all books with `salePrice` only, so view_cart / add_to_cart / begin_checkout could carry list prices (view_cart showed ৳850 for a ৳662 cart). `storefront-view-cart-tracking.ts` `patchTrackingListPrices` (runtime patch like the view_cart one; the committed index.html carries its own tracker copy, so the main.ts template is not used): a list-price-only record can no longer replace a known price. `check-view-cart-prices.cjs` covers it; real cart page: view_cart ৳1,247 = page total; begin_checkout ৳739 = 77×2 + 585.
- Fixed (older, since 06be9295): on phones one tap on a cart row's remove button removed two books (the click after the handled tap landed on the next row's button). `handleCartOperationTap` ignores a click within 700 ms of a handled tap.
- Still failing, not from today's work (also fail at the last commit or test an older design): check-checkout-delivery-stability, check-pagespeed-fixes, check-special-package-redesign, check-special-package-actions (package page now shows only "অর্ডার করুন"), check-cart-navigation (expects 4 rows; the free notebook gift row makes 5), check-cart-package-rows (needs Playwright's own Chromium).
- Dev note: don't run `npm run build` while the :3000 `nest start --watch` is running — both rewrite api/dist and the result can be missing files; stop, build once, restart.

## Search finds publishers, Rokomari-style (2026-11-02, same branch, not deployed)

- Owner asked for publisher search like Rokomari ("sondipon" shows Sondipon Prokashon). The search dropdown (`storefront-product-sections-script.ts`) now loads publishers once (`POST /publisher/get-all`, name/nameEn/slug/image, via `CATALOG_API_BASE`; `/publisher/get-all` added to the local `/storefront-catalog` allowlist in main.ts and the dev guard), matches them like authors (`matchSearchNames`: Bengali name, `nameEn` or an English slug such as `sottayon-prokashon`; max 2), shows a row (logo or book icon, name, "প্রকাশনী") linking to `/product-list?publisher=<slug>&publisherId=<id>` (same as the storefront's publisher cards), and puts that publisher's books first.
- Publisher profiles, like Rokomari's publisher pages (owner asked the same day): `data/publisher-profiles/publishers.json` + `images/` — English name (spellings from Rokomari, e.g. Sondipon Prokashon, Sean Publication, Sattayon Prokashon), logo (Rokomari's publisher logos, 145px → webp; Amol Books reuses the live header logo URL) and a Bengali description written from the publishers' own mission text on Rokomari (Sondipon, Somokalin, Sattayon, Ihdah, Guardian) or, where they have none (Sean, Pothik, Darul Falah), from the books the shop sells; Amol Books' own text needs the owner's review. `description` added to the publisher schema/interface. `scripts/import-publisher-profiles.cjs` fills empty nameEn/image/description only (dry run unless `--apply`). Until it runs on live, English publisher search finds nothing there and there is no banner.
- `gtm-snippets/publisher-banner.html` (after author-books-grid.html): on `/product-list?publisher=…&publisherId=…` a banner above the books — round logo, name, English name, description clamped to 4 lines with "আরও পড়ুন"/"কম দেখুন". The description is rebuilt from text with p/br/b/i/lists only (publisher update routes are unguarded on live, so never raw HTML); logo only from an http(s) URL. `scripts/check-publisher-banner.cjs`.
- `check-search-authors.cjs` covers publisher matching, link, books-first and the allowlist. Browser on 127.0.0.1:3001: "sondipon" (phone) and "pothik" (1280px) show the publisher row with its logo, the row opens the publisher's book list; banner checked on phone (expand/collapse) and 1280px.

## Cart: last book could not be removed; search "+ যোগ" did nothing (2026-11-02, same branch, not deployed)

- On localhost/LAN preview only (`isLocalPreviewHost`), `storefront-product-sections-script.ts` also keeps the guest cart in each tab's `window.name` (`abCartItems`) to survive wiped storage. Another open tab still had the book in its own copy, saw the emptied cart and wrote the book back, so the last book kept returning. Now `cartStorageKey`/`storedGuestCartItems` restore from the tab copy only when the cart key is missing (storage wiped); a saved `[]` is a real removal and also clears the tab copy. Live (amolbooks.com) never used this path.
- `scripts/check-product-cart-state.cjs`: two-tab case (other tab must not resurrect) and wiped-storage case (tab copy still restores). Browser on :3000 with two tabs: removed in one, cart stays empty in both.
- Removing the last book also left the notebook offer box ("আর মাত্র ৳… টাকার বই") on screen until reload; both empty-cart paths now call `clearCartOffer()` (an empty cart shows no box, as on a fresh load). Runs on live too.
- Search "+ যোগ" (header dropdown) did nothing on a real tap: `handleMenuTap` claimed it as an `app-header button` on pointerup and swallowed the click. `.ab-search-add` is now excluded; `check-search-authors.cjs` runs `handleMenuTap` on it (fails on the old code). Affects live too (desktop/tablet header search).
- A stale :3001 page (`localhost:3001/product-details/500 shobder…`, pre-fix script, not in the browser pane's tab list) kept writing the book back into localhost:3001's storage; checked on `127.0.0.1:3001` (separate storage) instead.
- Books preview: second backend on :3001 (dev kit `books-preview.env`, DB `amolbooks_books_preview` = dev DB + live catalogue + imported Sondipon set shown as published there only); guard `LOCAL_PRODUCTS=1` sends the product page's `/api/product/` reads to the local DB.

## Sondipon books not yet in the shop (2026-11-02, same branch, not imported)

- Update (later 2026-11-02, after owner review): owner shared the publisher's Google Drive (119 book folders: cover, short PDF, intro, price sheet) and asked for webp covers, compressed short PDFs, readable descriptions and author photos/bios.
  - Now **95 books**: 10 more Sondipon books that were in neither the shop nor the first list (ঈসা ইবনু মারইয়াম, ইসতিগফার, কুড়ানো মানিক, জিলহজ্জের প্রথম দশক, মুসলিম মাইন্ডসেট, গুরাবা, হযরত আবু বকর/উমর/উসমান/আলি রাযি.), data from sondipon.com + Drive.
  - Descriptions: escaped `&lt;br&gt;` and info lines (অনুবাদ:, পৃষ্ঠা:, কভার:) removed, paragraphs/lists rebuilt; Drive intro used where it is the same blurb and longer; long paragraphs split at sentence ends.
  - Covers: 79 from Drive (flat front only; dust-jacket spreads and mockups skipped), 450px webp, 3.3 MB total; প্রিয় নবিজির (সা.) গল্প শুনি still has no cover.
  - Sample PDFs (`pdfFile`, "একটু পড়ে দেখুন"): 89 books, `data/new-books/sondipon/pdfs/` (38 MB), ghostscript /ebook at 110 dpi; outlined-text PDFs still over 1.2 MB re-rendered as 130 dpi JPEG pages (max ~1.9 MB). The importer copies them to `api/upload/files` (`--files-dir`, `--file-base`).
  - New authors (51): `authors.json` + `author-images/` give 17 photos and 32 bios (written in Bengali from Rokomari/Wafilife/sondipon.com facts or well-documented facts; 19 left empty, incl. ড. শাইখ উমার আব্দুর রাহমান — owner to decide). Applied only when the importer creates the author. Duplicate live author names (শাইখ আহমাদ মুসা জিবরিল, one with slug `--10`) link the record with a real slug.
  - Prices unchanged: they match sondipon.com; Drive price sheets are older and include wholesale prices (not used).
  - Imprint: 7 books are আতফাল (ATFAAL by Sondipon, the children's imprint): the 4 হযরত আবু বকর/উমর/উসমান/আলি রাযি. (Rokomari lists them under আতফাল; sondipon.com under Sondipon — owner went with Rokomari), ছোটদের বাংলা শিক্ষা (নার্সারি), ছোটদের দ্বীন শিক্ষা - নার্সারি and ফুল পাখিদের মিছিল (ATFAAL logo on the cover). Books can name their own `publisher`; `import-books.cjs` creates a publisher missing from the shop from its `data/publisher-profiles` entry (আতফাল: Rokomari logo + own description, `id: null`), and `import-publisher-profiles.cjs` finds such an entry by name.
  - Categories: every book has one or two of the shop's categories. Owner approved a new **শিশু-কিশোর** category (Kids and Teens): `data/categories.json` lists categories the importer may create (any other missing category still stops the import); 9 books use it — the 7 আতফাল books, প্রিয় নবিজির (সা.) গল্প শুনি (Rokomari: বয়স যখন ৮-১২) and স্বপ্ন রঙিন দিন (sondipon.com: শিশু-কিশোর), most with a second category kept. It appears in the shop's category menu once imported. Preview: category page shows the 9 books.
  - Preview: :3001 rebuilt (`amolbooks_books_preview`), 95 shown as published there; sample PDF opens, author pages show photo/bio.

- Owner asked to add every সন্দীপন প্রকাশন book Amol Books doesn't have. Owner's choices: all books (also ones Rokomari shows out of stock), no sets/packages, no ষোলো magazine issues; added as **draft**; cover price minus ~23% as a flat Taka discount (`discountType` 2, like the current Sondipon books); quantity 20.
- Lists from Rokomari (publisher 11068, 134 items) and Wafilife (publisher page, 135) merged and checked by hand against all 105 Amol Books products: 85 books to add. Left out: 25 already in the shop (some under other titles, e.g. মানসাঙ্ক = কষ্টিপাথর-২, মুসলিমের সুরক্ষা paperback = হিসনুল মুসলিম), sets, stickers/dua cards, duplicates, and **মুমিনের জীবনে বারাকাহ** (Sondipon's translation of The Barakah Effect, competing with Amol Books' own দ্য বারাকাহ ইফেক্ট; owner not asked yet).
- Data: `data/new-books/sondipon/books.json` + 81 covers (Wafilife originals, 450px webp). Rokomari covers carry a rokomari.com watermark; 3 were replaced from Wafilife (Atfaal = Sondipon's children's imprint), 4 books have no cover yet (যুবকদের প্রতি দরদমাখা আহ্বান, হাইয়্যা আলাল আরাবিয়্যাহ, নাস্তিকতার ইতিকথা, প্রিয় নবিজির (সা.) গল্প শুনি). Descriptions are the publisher's blurbs (2 have none). Categories mapped from Wafilife topics (their names match ours); weight estimated from pages/binding; up to 3 writers per book; 50 new authors with English names.
- `scripts/import-books.cjs sondipon` (dry run; `--apply` writes): uses the API's compiled mongoose schemas (`api/dist`, so after `npm run build`), skips any book whose name/English name is already in the shop, links existing authors by name (Unicode-normalised: য় can be one or two code points), creates missing authors, never edits existing records. `isFacebookCatalog` false so drafts don't reach the Meta catalogue. `scripts/check-new-books.cjs` validates the data. Tested on a throwaway local DB (live publishers/categories/authors/products): 85 drafts + 50 authors, re-run adds nothing.
- Rokomari's details API needs their private key — not used. Wafilife product records include their purchase prices — ignored.

## Search shows authors, Rokomari-style (2026-11-02, same branch, not deployed)

- Owner wanted search like Rokomari: typing an author's name lists the author (photo, name, "লেখক", links to the author page) above the books, and books show old/new price with an add button.
- `api/src/storefront-product-sections-script.ts` (the injected search dropdown for the header `#searchInput` and the mobile sticky search): `searchAuthorList` loads all authors once (`POST /author/get-all`, select name/nameEn/slug/image; via `RECOMMENDATION_API_BASE`, so local DB on localhost), `matchSearchAuthors` matches every typed word to the start of a word of the Bengali `name` or English `nameEn` (NFC-normalised, max 3, same-name duplicates once). Each matched author's books are fetched (`filter['author._id']`, one request per author: the API converts a single id only) and listed before the normal `?q=` results, max 8. Book rows: cover, title, author, struck list price + final price, "+ যোগ" (`.ab-search-add`, `handleSearchAddTap` → `addProductToCart`; add_to_cart pushed via the new shared `pushAddToCartTracking` when not on a product page, where `addProductToCart` already sends it) or "স্টক শেষ" when quantity is 0.
- English names: `data/author-profiles/authors.json` now has `nameEn` for all 85 authors (standard spellings, e.g. Arif Azad, Imam Muhammad ibn Ismail al-Bukhari); the importer fills `nameEn` only where empty, editable in admin. Book search on the server already matched Bengali `author.name`; English needs these names.
- Checks: new `scripts/check-search-authors.cjs`; `check-product-cart-state.cjs` updated for the split tracking function. Browser on localhost: "arif" → আরিফ আজাদ + his 8 books; "nawawi", "bukhari", "সাল্লাবি", "ইমাম" work; add puts the book in the guest cart, one add_to_cart at the final price, dropdown stays open; phone (375px, sticky search) and desktop (1280px).

## Author page: all books in a grid (2026-11-02, same branch, not deployed)

- Owner asked for every book by the author instead of the "এই লেখকের প্রকাশিত বই" slider. The compiled page (chunk 365, `getProductsByAuthor`) asks `product/get-all` for 10 books (`pagination.pageSize: 10`, `filter["author._id"]`) and shows them in a Swiper.
- `gtm-snippets/author-books-grid.html` (in `storefrontSnippetFiles` after `product-detail-polish.html`): on `/author-list/author-details/*` only, raises that request's pageSize to 500; CSS (scoped to `app-author-details .kids-book-main.carousel`) turns the swiper into a grid: 3 per row on phones (2 under 360px), 4 from 768px, 5 from 1024px; stops autoplay/drag; hides loop copies, arrows and "আরও দেখুন" (it opened the all-books list, not the author's). The special-packages slider on the same page is untouched.
- Checked: `scripts/check-author-books-grid.cjs` (request change only for that query on author pages; CSS scoped); browser on localhost: Arif Azad 8 books in 3 rows (491px) and 2 rows (1280px), no sideways scroll, card opens the book, grid survives Back.

## Author photos and bios (2026-11-01, same branch, not applied to live)

- Owner asked for an image and description for every author, from Rokomari or Wafilife. Live had 85 authors; 79 had neither.
- Found by name on Rokomari (author pages: photo + bio) and Wafilife (`/api/search` writer hits, then the author page payload). Plain curl gets 403 from Wafilife; Node's fetch works. Most hits there have placeholder photos (Rokomari `author.png`, Wafilife `writer_placeholder.png`) or letter tiles; those were dropped.
- Result in `data/author-profiles/`: `authors.json` (58 authors: 22 photos, 58 bios) + `images/` (20 webp, native size ≤400px). 8 of the bios come from a second, web-wide search (owner asked 2026-11-02: "find the rest on Google, translate to Bangla"): আহমেদ আল আশকার, আহমাদ মামুর আল উসাইরি, মাওলানা ইসহাক মুলতানি, ড. হাফেজ মুহাম্মাদ শাহবাজ হাসান, খুরাম মালিক, উমার সুল (Oumar Soule), উস্তাদা শাওয়ানা এ. আযীয, সমকালীন সংকলন টিম; each was tied to its Amol Books title before writing, sources kept in `authors.json`. Bios are new Bengali text written from the sources' facts (not copied; shop text is their copyright and duplicate text hurts SEO). 17 bios of well-known scholars that neither site has (Tirmidhi, Ibn Qayyim, Ibn al-Jazari, al-Azami, Rabey Nadwi, Yasmin Mogahed, …) are written from well-documented facts. Duplicate records of one person share one entry (Nawawi ×3, Qahtani ×2, Ahmad Musa Jibril ×2; ইয়াসির মুস্তাফিয copies ইয়াসির মুস্তাফিজ). 21 authors stay empty: nothing reliable anywhere beyond their book credit (মহিমান্বিত কুরআন translators/editor, Ihda Urdu-translation authors with common names, Fera writers, বিলিয়ন ডলার মুসলিম editors), 4 with no linked book (can't tell which person), দারুল ফালাহ (publisher), and সিফাতুল আলম (owner — needs their own text).
- Apply: `node scripts/import-author-profiles.cjs` (dry run) then `--apply`, on the VPS from /home/amolbooks (reads `api/.env`, needs PRODUCTION_BUILD=true). Writes only empty `image`/`description` fields, copies images into `api/upload/images` without overwriting, safe to re-run. `scripts/check-author-profiles.cjs` validates the data. Tested on the local test DB: 52 updated, re-run changes nothing.
- Found, not fixed: many admin write routes have their guards commented out (author/publisher/blog/banner/carousel/… `add`, `update/:id`, `delete/:id`, and `order/delete/:id`, `order/update/:id`); only the IP throttler applies, so anyone can call them on live. Needs its own change (check the admin panel sends the token first).

## view_cart sent list prices from checkout (2026-11-01, same branch, not deployed)

- Found while checking tracking after the three-book offer: on /checkout, `view_cart` and `view_cart_stape` carried list prices (product.salePrice) and a list-price value, e.g. ৳1570 for a cart that costs ৳929, while `add_to_cart` / `begin_checkout` used final prices. Live has the same compiled files and tracking script, so live was sending this too.
- Cause: the compiled checkout (`ui/dist/.../583.*.js`, `getCartsItems` / `getCarsItemFromLocal`) pushes `view_cart` with `price: product.salePrice` and no value; the tracking script in `index.html` mirrors it to `view_cart_stape` as is (`applyTrackingPrices` only ran for add_to_cart/begin_checkout). The cart page's own `view_cart` (product-sections script) already used final prices.
- Fix: `api/src/storefront-view-cart-tracking.ts` (`patchViewCartPrices`, applied in `main.ts` after the other tracking patches) adds `fixViewCartPrices` to the tracking script and calls it at the start of both dataLayer wrappers, so before GTM or the `_stape` mirror reads the event, view_cart items get the cached final prices (filled from product/cart responses on readystatechange, before the app's load callback) and `value`/`currency` are set. Unknown products keep their price; no other event changes; `_stape`-marked events are left alone.
- Checks: new `scripts/check-view-cart-prices.cjs` (real patched tracking script in jsdom: compiled-checkout push → dataLayer, a GTM that reads before passing on, and view_cart_stape all ৳929 with 315/294/320; fails with 500/470/600 without the fix). Local checkout and cart page in the browser: view_cart/view_cart_stape ৳929. Playwright-based tracking checks (commerce-events, meta-match-data) could not run here.
- After deploy: GA4/Meta ViewCart values drop to real cart values (expected, not a loss).

## Three-book free-delivery set with popup (2026-11-01, same branch, not deployed)

- Owner rule (restated 2026-11-01, replaces the first "starter book + Barakah" version): প্রোডাক্টিভ মুসলিম (`6a04d8a16272179445d5efb9`), ইসলামি অর্থনীতি ও সফল উদ্যোক্তার মাইন্ডম্যাপ (`69d4d786f87b62b239b68d48`) and দ্য বারাকাহ ইফেক্ট (`6ac36c234a5f9c4fe4453004`) form a set. Any two in the cart → popup offering the third, saying delivery becomes free. While the cart still has exactly two, every later add (any book or package) shows the popup again, even after "না, ধন্যবাদ". Delivery is free only with all three. The combined product "প্রোডাক্টিভ মুসলিম + দ্য বারাকাহ ইফেক্ট" (`6ac5e3af402790fd8103a157`) does not count (owner not asked yet).
- Rule (server is authoritative): all three, whole copies, make the whole website order's delivery 0 (`api/src/shared/utils/package-free-delivery.util.ts` `FREE_DELIVERY_BOOK_SET_IDS` / `hasFreeDeliveryBookSet` / `hasFreeDelivery`, used by `newOrderMake`; the existing package rule now also needs whole quantities). Checkout shows the same via `gtm-snippets/package-free-delivery.html` (`freeDeliveryOffer` → 'set': delivery choice waived, "বিশেষ অফার · ফ্রি ডেলিভারি — তিনটি বই একসাথে থাকায় পুরো অর্ডারের ডেলিভারি ফ্রি।").
- Popup: `gtm-snippets/book-pair-offer.html`, injected right after package-free-delivery.html (both hook the app's webpack chunk loading). ~0.5 s after any add (product page/cards via `amol-cart-added` from the product-sections script, or the app's own CartService incl. packages) it reads the cart; exactly two of the set → loads the missing book's live record by slug (fallback: name/cover, no price) and replaces the site's "added to cart" modal. Shows "“X” কার্টে যুক্ত হয়েছে" (or "বইটি" when only the id is known), "আপনার কার্টে “A” ও “B” আছে…", cover, author, pages, publisher, edition, language, price after discount, plain-text description, "তিনটি বই একসাথে অর্ডার করলে ডেলিভারি চার্জ Tk 0". The add button adds the missing book the app's way (guest localStorage / signed-in cart API) and refreshes the app's cart in place. Buy Now goes to checkout, where it is offered once per tab visit. Not shown for 0–1 or all 3 of the set, or when the missing book is unpublished/out of stock. Phone: bottom sheet. Signed-in: the just-added id counts even if the app's cart list has not refreshed yet.
- Checks: `scripts/check-book-pair-offer.cjs` (server/checkout rule parity, order totals incl. two-of-three charged, signed-in saved cart, fractional quantity; popup in jsdom: one book none, two books → offer third, each of the three offered, every add after decline/Esc/outside click/package, sold-out none, unreadable record, signed-in lagging cart list, Buy Now → checkout once, site modal, XSS-safe description) and `check-package-free-delivery.cjs` pass; book gifts, guest orders, product cart state, homepage checks pass. Playwright-based checks could not run here. Driven in the browser on the local-dev backend as a guest: PM → no popup; mind map → Barakah offered; "না, ধন্যবাদ"; another book → offered again; add → checkout shipping ৳0, total ৳1,239 with the note; PM + mind map only at checkout → shipping ৳60, popup once.
- Local storefront caution: on localhost the compiled Angular app still calls the live API for login, cart, checkout settings and orders. The dev kit's `guard.cjs` now answers `/storefront-catalog/*` from the live public catalogue (read-only), so local pages show every real book. Signed-in flows were not driven in the browser.

## Admin password change failed for Sales Man accounts (2026-11-01, same branch, not deployed)

- Owner: after creating admins with different roles, the password could not be changed. The compiled admin edit form (Users → edit) sends the whole form, including `role`, to `PUT /api/admin/update-admin/:id`. `UpdateAdminDto.role` only allowed super_admin/admin/editor/Collector, so every edit of a **Sales Man** (the form's "Sales Man" option) was rejected with 400 "role must be one of…"; the compiled form only logs errors, so nothing appeared to happen. Super Admin, Creator (editor), Collector and Admin accounts were fine (re-tested: their new passwords log in).
- Fix (`api/src/dto/admin.dto.ts`): the update role list now includes every role (adds Sales Man and the legacy Accountant); the admin-list role filter accepts every role too. Route protection is unchanged: only a Super Admin with the Edit permission can edit other accounts, unknown roles and passwords shorter than 5 characters are still rejected, and staff editing their own profile still cannot change their role.
- Checked: reproduced on the local-dev backend (Sales Man 400 before, 200 after, new password logs in). New `scripts/check-admin-password-roles.cjs` (real controller/guards/validation/service, throwaway local DB) changes the password for every role with the form's exact request, keeps the password when left empty, and rejects bad roles, short passwords and non-Super-Admin callers. `check-admin-signup-security.cjs` still passes.
- Note: the admin login is rate limited, so several quick login attempts return 429 for a minute.

## Customer Manager redesign (2026-10-31, same branch, not deployed)

- Owner: make Customer Manager look like the Amolbooks Orders dashboard, add the customer order ratio, list only customers with a delivered order, open customers in a popup instead of the right-hand column, fix the filters, make it faster and more intuitive, add "Not interested", and set the next follow-up automatically from the outcome.
- Speed (cause: every request re-normalised every order's phone, grouped all orders and looked up contacts per customer). `customer-manager.service.ts` now builds one cached customer index (one row per phone with a delivered order); filters, tabs, sorting and paging run in memory. The index rebuilds immediately when the order count changes (new/deleted orders), refreshes in the background once it is a minute old, is warmed 5 s after startup, and the page's Refresh button forces a rebuild. Measured with 15,000 orders / 10,000 customers: first build 282 ms, every filtered/paged request 9–24 ms.
- Data: delivered = Completed or courier "delivered" (not cancelled/refunded/returned/partial). Order ratio = delivered ÷ all orders from the phone, with cancelled/returned counted (✗). Courier ratio = the latest saved courier check (`fraudChecker.overall`), shown like the orders page's pill. Category filter falls back to the catalog for old order snapshots.
- Filters (all in the address bar, so reload/links keep them): name/phone search (Bengali digits too), last delivered purchase date range + quick ranges, book/package (suggestions from delivered books), category, total spent range + single-order value, one-time/repeat, order ratio band, sort (latest, spending, orders, ratio, next follow-up), page size. Summary cards and tab counts follow the filters. Invalid input returns a clear 400. Export (CSV of all matching) is Super Admin/Admin only, also enforced by the API.
- Outcomes: Interested, Not interested (new), No answer, Follow up later, Ordered, Don't contact. Suggested follow-up: No answer +1 day, Interested +2, Follow up later +7, Ordered +30, Not interested +90, Don't contact none (`FOLLOW_UP_DAYS`; the API sends them to the page and applies them when a client omits the date). Staff can change the date; an empty date means no follow-up.
- Page (`gtm-snippets/customer-manager.html`, rewritten): orders-page topbar/search, date box, four gradient cards (customers, delivered sales, due, never contacted), status tabs with counts, filter pills, purple table with order + courier ratio pills, status, next follow-up (overdue in red) and Call/WhatsApp/Log. Clicking a row opens a popup: stats, all orders with status, contact history, the contact form (outcome chips, channel, note, auto follow-up), WhatsApp templates, Create order, previous/next and "Save & next customer". Phone: full-screen popup, no sideways scroll.
- Checks: new `scripts/check-customer-manager-redesign.cjs` (throwaway local DB) covers delivered-only, ratios, every filter, tabs, outcomes/auto dates, export permission, freshness and the speed benchmark; the existing `check-customer-manager.cjs` still passes unchanged. Driven in the browser against the local-dev backend: filters, popup, save & next, create order, 375px.

## One sidebar menu on every custom admin page (2026-10-31, same branch, not deployed)

- Owner: the sidebar showed different menus on different pages. Each page had its own hand-copied menu (orders, Customer Manager, Staff Performance, Profit Dashboard, Import WooCommerce; Book Gift Offers had none) with different items, labels and icons.
- `api/src/pages/customer-manager/admin-sidebar.ts` now holds the only menu list (Sales: Orders (Angular), Amolbooks Orders, Incomplete Order, Import WooCommerce, Customer Manager, Staff Performance; Inventory: Stock Management, Book Gift Offers; Analytics: Customer & Bundle Insights, Profit Dashboard; Navigation: Back to Admin). Add or move menu items there only.
- `customer-manager-pages.ts` serves all six pages: custom-orders.html keeps its own sidebar shell (snapshot widget, view highlighting) with the shared items; the other five get the same sidebar (orders-page look, Font Awesome icons, Inter) in place of their own, with the current page highlighted. Profit Dashboard and Import WooCommerce are now served through this middleware too (their files in `api/upload/static` are unchanged). Admin-only items stay hidden for Sales Man on every page. Phones: the page's own menu button opens it; pages without one get a small floating menu button; tapping the backdrop or Esc closes it.
- Book Gift Offers moved from the bottom of the orders menu to Inventory; Customer Manager's icon is now an address book (Insights keeps the people icon).
- Checked: `check-staff-activity.cjs` now asserts the identical menu (items, order, icons, Sales Man flags), one sidebar and the right highlight on every page; measured in the browser at 1280px (same width, font, item positions on all pages), Sales Man view, and 375px open/close on each page. Customer Manager, book gifts, guest orders and order editor checks pass.

## Staff performance tracking (2026-10-31, not deployed, points not yet confirmed)

- Owner request: show who sent each parcel to Steadfast and who wrote each admin note, plus role-based performance points for parcels sent, orders moved on from Processing and Incomplete Orders converted.
- Branch `claude/staff-performance` (from `codex/rollback-sunday-20260927` @ a684658b), worktree `.claude/worktrees/staff-performance`. Built outside the rollback-sunday worktree because its `nest start --watch` dev server (port 3001, `PRODUCTION_BUILD=false` → Atlas) would have hot-restarted with the new schema/indexes against that database.
- API: new `api/src/pages/staff-activity` module (imported by OrderModule). Identity comes only from the verified admin JWT; the display name is read from the admin record. `staffactivities` holds one row per (action, order): `courier_sent`, `processing_moved`, `incomplete_converted` (unique index, so re-sends, double clicks and status toggling never add points twice). Orders get `courierSentBy` / `adminNoteBy`, incomplete orders `convertedBy` / `adminNoteBy` (`{_id, name, role, at}`); existing documents need no migration. Request bodies cannot set these fields (stripped on add/update routes).
- Hooks in `order.service.ts`: successful courier bookings (single + bulk, all providers) stamp the sender; `send-to-courier`, `change-status`, `update`, `update-multiple` and `update-order-admin` record the first move out of the Processing tab (statuses 0/1/3/4/8 → anything else, as in custom-orders.html); note edits stamp or clear the author; Incomplete Orders Send/Add Order (`/order/add` with `incompleteOrderId`) records the converter once, and a carried-over note keeps its author. `PUT /order/update/:id` is still unguarded: only a valid `administrator` token is used for attribution; a note change without one is refused (401, since 2026-11-04). Attribution never blocks or fails the order action.
- Endpoints (admin JWT): `POST /api/staff-activity/attribution` (row labels), `GET /api/staff-activity/performance?from&to` (Asia/Dhaka days; Super Admin/Admin see everyone, other roles only themselves), `PUT /api/staff-activity/points` (Super Admin/Admin).
- Admin UI (no compiled files edited): `gtm-snippets/staff-attribution.html` is injected into custom-orders.html at response time and adds "Sent by <name>" under the courier cell, "Note by <name>" under admin notes and "by <name>" under Converted badges (hover shows time and role). `gtm-snippets/staff-performance.html` is served at `/upload/static/staff-performance.html` with a "Staff Performance" sidebar link: period/role filters, totals, leaderboard and the points form.
- Proposed default points (configurable on the page, awaiting owner confirmation): parcel sent 1, moved from Processing 2, incomplete converted 10. A send from Processing also counts as a move (1 + 2).
- Checks: `node scripts/check-staff-activity.cjs` (throwaway DB on local mongod, stubbed courier/SMS/Meta) passes: Steadfast sender incl. retry/failure, status moves once per order, notes with valid/invalid/expired/missing tokens, forged fields, bulk paths, incomplete conversion + repeat, carried notes, date ranges, role scopes, points validation, HTTP guards and page injection. `--serve` runs a sandbox on localhost:3000; the real custom-orders page was driven in the browser (note save, Send, Incomplete view, performance page at desktop and 375px). Existing guest-orders, custom-order-editor, customer-manager, book-gifts and admin-signup checks pass; API build and `git diff --check` pass. check-meta-match-data needs Playwright (not installed); lint still blocked by the existing all-files-ignored config.
- Not done: no deploy, not committed. Counts start from deployment; past orders have no staff record. The compiled Angular order-details page does not show the labels (only the custom-orders workspace). Deploy: safe pull, `npm run build`, `pm2 restart amolbooks-api`.
- API build passed. Lint is still blocked by existing ESLint ignores-all-files configuration. Patch authored in the verified rollback-sunday checkout; release artifact `f2de01ea896a54dfb56ae497596ff38efdef844c` on `codex/eps-checkout-redirect-20261119` applies only this fix/test/docs onto EPS ref `6d61da1d`, preserving the newer deployed source and all unrelated local changes.

- Production activation succeeded using `AMOL_DEPLOY_BRANCH=codex/eps-checkout-redirect-20261119 bash scripts/vps-safe-pull.sh`, after an unsupported `--ref` argument was safely rejected before source changes. The initial attempt restored its backup and reloaded the API; the corrected release passed its health gates. Server Nest build, module imports and regression check passed before activation. Only the compiled API entry and map were replaced; only `amolbooks-api` was reloaded. Public checkout contains the COD-only guard; EPS configuration, homepage and product checks passed; `api/.env` checksum was unchanged.
- Recovery backup: `/root/amol-eps-redirect-backup-f2de01ea-v2`; upload snapshot: `/home/amolbooks/upload-snapshots/20261119-014133`. No uploads, order totals, payment credentials or courier logic were changed.
- Reused the owner's existing online/unpaid order 15658 through the EPS retry endpoint; it rechecked the earlier attempt and opened a new EPS session for the same BDT 108 order. Verified the live EPS merchant page and visible amount/options, and left that page open for the owner. No duplicate application order, wallet/card submission or charge was made. A completed real payment and paid thank-you return remain untested. Screenshot outside Git: task visualization folder `eps-order-15658.jpg`.

## EPS online payments enabled on production (2026-11-19)

- Live EPS is enabled: `https://apisub.amolbooks.com/api/payment/eps/config` returns `data.enabled: true`. Verified the live checkout shows and selects EPS alongside Cash on Delivery. Live EPS authentication and a standalone uncharged BDT 5 session verified the Amol Books merchant page. No production application test order or real charge was created; completing a wallet/card payment and checking the resulting paid order remains an owner-assisted end-to-end check.
- Production was actually running staff revision `dfed9a26`. The focused EPS release was based on that exact revision, preserving the deployed work, on `codex/eps-live-20261119` in the isolated `eps-live-release` worktree. Source commit `16970d3c`; deployed ref `6d61da1d` includes preflight documentation. Do not redeploy this older rollback checkout over that release.
- Includes server-side amount/identity verification, recorded attempts, idempotent callbacks, unresolved-attempt reconciliation, same-order retries, duplicate-payment review, paid-order notifications and the Bengali EPS checkout snippet. Public order editing cannot forge payment state; admin update requires the existing admin JWT guard. Credentials are private in the VPS `api/.env`, never committed.
- Deployment used `scripts/vps-safe-pull.sh`, an upload snapshot, a prebuilt Linux Nest build and reload of only `amolbooks-api`. Initial activation used a raw TypeScript build that missed Nest path rewrites, briefly returned 502 and automatically rolled back. Corrected by rebuilding with the Nest CLI and checking full module imports before the successful activation. Subsequent public configuration, homepage, product, checkout and branding checks passed.
- Recovery backup: `/root/amol-eps-backup-20261119-v2` (previous env, deployed ref, application archive and original dist). Upload snapshot: `/home/amolbooks/upload-snapshots/20261119-011108`. Uploads and database contents were preserved; unrelated PM2 applications were not restarted. Temporary credential-transfer files were removed after installation.
- Checks before release: API build, EPS payment regression script with disposable MongoDB/fake gateway, checkout states at mobile/desktop sizes, checkout-phone, guest-orders, WhatsApp-orders, custom-order-editor, staff-activity and diff whitespace checks passed. Lint remains blocked by the repository's existing configuration ignoring all target files. Final live mobile checkout proof saved outside Git as `eps-live-checkout.jpg` in the task visualization folder.
- This entry was added in the designated rollback-sunday checkout after rechecking its path/branch and preserving all existing uncommitted work. The deployed implementation remains on the EPS release branch described above.

## Tag Assistant "purchase not fired" after the a684658b deploy (2026-10-31)

- Owner's Tag Assistant summary (preview of GTM-NNZV54QJ): product → cart → checkout pages recorded; the newest event is #85 Window Loaded on the checkout page, and add_shipping_info_stape, add_payment_info_stape and purchase_stape never appear. add_shipping_info_stape fires on field blur, before any order, so Tag Assistant stopped receiving after the checkout page loaded (or the order was placed in another tab/window). GA4 and the server dashboard still showed the purchase (browser GA4 hit and/or the API → tagging-server copy).
- Live replay of the deployed code (real Chrome, real GTM, order and analytics answered in the test browser), typed details, autofill-style details, and with `?gtm_debug=`: begin_checkout → add_shipping_info (on blur) → add_payment_info (confirm) → in-app move to the thank-you page → GA4 purchase, every time; `__amolGtmReady` true, no pending purchase left. No site change made.
- Follow-up when the owner said it "used to fire": the only new dataLayer message in their session is #83, the clearing push after `begin_checkout_stape` (returning customer, `undefined` values). Replay in real GTM debug mode (`?gtm_debug=` + Tag Assistant referrer: GTM loaded `tagioo-loader/debug/bootstrap` and the badge) with a saved customer: the clearing push happened and add_shipping_info, add_payment_info, the history change and purchase were all processed and sent. The owner's session also lacks `gtm.historyChange-v2`, which GTM records on any in-app page change, so Tag Assistant itself stopped receiving after the checkout page loaded. No site script removes or hides GTM's debug elements.
- Watched live in the owner's Chrome (Tag Assistant session tab inside the Claude tab group, read-only plus harmless probe pushes; owner placed a real order): the page pushed add_shipping_info_stape, add_payment_info_stape, gtm.formSubmit, purchase_stape and gtm.historyChange-v2, and GTM's data model took every later push (`google_tag_manager['GTM-NNZV54QJ'].dataLayer.get('event')` followed probes). But Tag Assistant received nothing after each page's initial batch (Window Loaded), and GA4 sent only page_view/begin_checkout from that page, so in Preview the reporting instance stops. Intermittent: three direct page loads kept working (probes after load and the +10 s AW `gtag('config')` "Container Loaded"/"Config" arrived); one direct load and every in-site navigation (location.href, link with/without referrer) broke. A click during load is not the cause (the served bootstrap starts GTM only at window load; it has no first-interaction start, unlike `storefrontGtmBootstrapCode`'s template, because the marker check keeps the older served code). Not found as causes: dl-normalize blocks (no "[amol-dl] Blocked" warnings), wrapping push after init (probe still arrived), referrer, prerender (none), `__TAG_ASSISTANT` cookie (absent on working and broken pages). In Preview each page loads the container twice (`tagioo-loader/gtm.js` with preview auth at ~2.7 s and again ~3.8 s right after `gtag/js?id=G-5VZPVFL0X9`) plus the Google tag in live and preview form; a race between the two copies is the likeliest cause. Normal mode (no Preview) is unaffected: replays with and without early clicks fire add_to_cart/search/checkout/purchase.
- Owner then checked Meta Test Events: all events and their data arrive (2026-10-31). Tag Assistant is not a reliable check on this site; use Meta Test Events.
- Next experiment (not done): in Tag Assistant sessions only (`<html data-tag-assistant-present>` / `window.__TAG_ASSISTANT_API`, set by the extension), load GTM from www.googletagmanager.com instead of the tagging-server loader, to see whether the second container copy and the drop go away.
- To test in Tag Assistant: do the whole order in the window Tag Assistant opens (badge "Tag Assistant Connected"), preferably a clean Chrome profile without extensions; the checkout events and purchase_stape appear under the same page entry because the thank-you page opens inside the app.

## Server Purchase click ID, IP and user agent fixed (2026-10-31, not deployed yet)

- Owner: Purchase match quality fell from 8.5 to 7.8. Meta's diagnostics: "fbc is received through Meta pixel, but your server is sending an empty fbc parameter" (fbc 39%), "Update to IPv6 for Purchase events"; coverage table shows phone/fn/external_id/country 100%, so it is the server (CAPI) side.
- Cause: the API sends Purchase to the tagging server (`server.amolbooks.com/data`, Stape Data Client, `dtdc`) with fbc/fbp/IP/agent only inside `user_data`. Stape's Meta tag reads the click ID from cookies, top-level `fbc`/`_fbc`/`common_cookie`, or `fbclid` in page_location; IP from top-level `ip_override`; agent from `user_agent` (stape-io/facebook-tag `getClickAndBrowserId`, `addUserData`). When `ip_override`/`user_agent` are missing the Data Client fills them from the request itself, i.e. the API server's IPv4 and HTTP library agent (stape-io/data-client `addCommonParametersToEventModel`). Unless the server container maps them separately, every server Purchase carried the VPS IP and no click ID unless the landing URL had fbclid.
- Fix: `order.service.ts` website and manual Purchases add top-level `ip_override`, `user_agent`, `_fbc`, `_fbp` (shopper values from the order's attribution; keys omitted when empty). The installed server Meta tag (older `facebook-tag` version in GTM-PZPN8VW3) reads the click/browser IDs only from `_fbc`/`_fbp`/`common_cookie`, not `fbc`, and with "generate fbp" on it invented a random `_fbp` for every API Purchase. `utils.service.ts` `getClientIp` prefers `cf-connecting-ipv6` (where Cloudflare puts the real IPv6 when Pseudo IPv4 overwrites the other headers).
- Checked: compiled services with mocked models and tagging-server call (nothing sent): both Purchases carry shopper IP/agent/click ID; no `_fbc` key without an ad click; IPv6 header wins. `scripts/check-meta-match-data.cjs` now asserts this and passes.
- Proof against the owner's exported containers (GTM-PZPN8VW3 workspace31, GTM-NNZV54QJ workspace23; exports hold the Meta CAPI token, so they stay out of the repo): running the installed server Meta tag code on the API Purchase payload, before the fix Meta got the API host IP, `axios` agent, no fbc and a random fbp; after it the shopper's IP/agent/fbc/fbp. phone/fn/ln/country/external_id were already mapped (top-level `ed - *` variables).
- GTM review (2026-10-31): web triggers match every event the site pushes (`*_stape`); nothing misnamed. Tags that always show "Not fired": `[Stape] DT - purchase` and "AB — Meta purchase beacon" (paused on purpose), server `GADS - AddToCart`/`GADS - BeginCheckout` (paused, conversion labels still `PUT_YOUR_VALUE_HERE`); GA4-only events (view_cart, add_shipping_info, remove_from_cart) have no Meta/DT tag by design. The web Meta pixel template re-runs `init` with customer data each event, but the pixel ignores a second init on the same page, so the browser Purchase only has what was known at page load.
- Checkout customer data (done, not deployed): `meta-match-data.html` adds `window.__amolPushWithCustomer(message)`, which puts the saved hashes (phone_number, email_address, first_name, last_name, country, customer_id) on the event's `user_data` and then pushes a second message clearing them (GA4's purchase tag sends `user_data` as raw user-provided data, so hashes must not linger). `commerce-events.html` sends `add_payment_info_stape` through it after `__amolRememberMetaCustomer` resolves; `main.ts` patches index.html's `begin_checkout_stape` push to use it (marker `/* amol-checkout-customer */`; returning customers only). `gtm-snippets/GTM-NNZV54QJ_checkout-customer-data.json` adds `phone_number` and `country` to `[Stape] DT - begin_checkout` / `DT - add_payment_info` (owner imports: Merge, overwrite the two tags, preview, publish; see gtm-snippets/README.md).
- Checked: live pages served with this branch's HTML in a test browser, real GTM, every order/analytics request answered locally. New visitor: begin_checkout has no customer data, add_payment_info carries hashed phone/name/country, cleared after; the add_payment_info Data Tag sends hashed first/last name (phone/country start after the import); purchase_stape and the GTM model after purchase hold only the raw purchase values. Returning visitor: begin_checkout carries the saved hashes and its Data Tag sends them. Installed server Meta tag run on a post-import Data Tag event: ph/fn/ln/country hashed once, external_id hashed as always, fbc kept. check-commerce-events and check-meta-match-data (new helper assertions) pass.
- Browser pixel: `fbq('set','userData')` and a second `init` do not add customer details once it has started (tested, requests intercepted), so the browser Purchase keeps only external_id; EMQ coverage is the server side.
- City 7.8% / region not sent: checkout rarely fills city/area/division, so there is little to send; not changed.
- After deploy, Meta recalculates over a few days; expect fbc coverage up and the IPv6 hint gone (3 Nov check).

## Purchase last name for one-word names fixed (2026-10-31, not deployed yet)

- The old purchase handler in index.html set `user_data.last_name` to the first name when the customer typed one word, so the browser pixel sent ln = fn (live, confirmed: `rahim`/`rahim`). `api/src/main.ts` now patches it to set last_name only for two or more words, as the server Purchase and `meta-match-data` already do. Verified on localhost and live with the patch in the test browser: one word → first_name only; two words → `rahim`/`uddin`; purchase still pushed with `order_<id>`.
- Meta match quality (web, 2026-10-31): Purchase 7.8 (phone, fn, external_id, country 100%, ln 81%, email 46%, fbc 39%); other events 6.1–6.7 with external_id 49–79% and fbc ~95%. The window still includes days before the 30 Oct release; the 3 Nov scheduled check compares again.
- Found, not changed: the browser pixel takes customer details only when it starts (page load), so after an in-app checkout its Purchase carries external_id only. The server Purchase with the same event ID carries phone/name/IP/agent, and Purchase scores 7.8, so no pixel change.
- Outside this repo, still open: tagging server (Stape) header/template/4.5.0 updates; Cloudflare Pseudo IPv4 check.

## Thank-you page layout fixed (2026-10-31, not deployed yet)

- Owner report (order #13753, live): thank-you page "messed up". Causes, all on phone and desktop:
  - The old thank-you script in index.html anchors its WhatsApp button beside the first button/link containing "দেখুন" on the page. Since guest orders (064aade1) that is the header's "আমার অর্ডার দেখুন" nav item, so the button sat inside the header nav, that item grew to 412×128 px and the category menu dropped below the header's 60 px clip; the card had no WhatsApp button.
  - guest-orders put its thank-you "আমার অর্ডার দেখুন" link as the first child of `app-order-success` (left edge, outside the card).
  - After the in-app move from checkout, `body.ab-checkout-enhanced` (green page background) and the checkout step bar stayed, because the bar is inserted beside `app-checkout` and nothing removed either.
  - The same index.html script finds the confirmation text as the smallest element anywhere containing a hint word such as ডেলিভারি, which matched the header ticker ("ঢাকায় ডেলিভারি ৳৬০"), so the ticker showed the whole thank-you text (live too) as well as the card.
- Fixes: `api/src/main.ts` patches the index.html script so its heading, text, order-number and button lookups search only inside `app-order-success` (buttons: `.action-buttons button`); `gtm-snippets/guest-orders.html` puts the link inside `.order-success-card` under the buttons, centred; `repairCheckoutJourney` removes the class and the bar off checkout. The live heading "অর্ডার সম্পন্ন!" and its short copy are not in this repo (live GTM sets them; localhost loads no GTM, so it shows the index script's longer copy).
- Verified: localhost:3001 and live pages patched in the test browser only (order POSTs and analytics answered locally), direct load and checkout → thank-you inside the app, phone and desktop: WhatsApp button and guest link inside the card, menu items one row and not clipped, no checkout background/bar, header ticker keeps its offer text, no sideways scroll, `purchase_stape` still pushed with `order_<id>` on live. Scripts: check-commerce-events, check-guest-orders, check-header-stability pass; check-checkout-delivery-stability fails only its baseline step (it compares against HEAD, which already holds that fix); check-special-package-redesign fails its old popup assertion as before.
- Deploy: usual safe pull, `npm run build`, `pm2 restart amolbooks-api` (the restart re-patches index.html and reloads snippets).
- Meta Purchase on 2026-10-31 01:00–12:00 BDT: browser 44, server 97, every hour.

## Rollback cancelled: release 1dc94569 stays on production (2026-10-30)

- Owner decided to keep the new version live and fix issues on top of it. A reapply commit restores the 1dc94569 code on `codex/rollback-sunday-20260927` (code identical to 1dc94569), so a later safe pull keeps the new version. The VPS rollback steps below were not needed if they had not been run; if they were, redeploy (safe pull, `npm run build`, `pm2 restart amolbooks-api`).

## Production rolled back to 064aade1 (2026-10-30)

- Owner asked to roll back the 1dc94569 release ("more correction before deploying"). A revert commit on `codex/rollback-sunday-20260927` restores every code file (api/src, gtm-snippets, scripts) to `064aade1`; this notes file keeps its history. The 1dc94569 changes are restored in the local worktree as uncommitted edits so corrections continue on localhost:3001; re-apply them later by committing again.
- VPS: safe pull with `AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927`, then restore the committed storefront page (`git checkout origin/codex/rollback-sunday-20260927 -- ui/dist/angular-ui/browser/index.html`; the newer API had patched it in place at startup, and the older API does not undo those patches), then `cd api && npm run build` and, only if it succeeds, `pm2 restart amolbooks-api`.
- After rollback live returns to the old behaviour: COEP `require-corp` header back (Clarity and GTM data tags blocked again), no Meta match-data fixes, API limit 120/min shared, package-cart and promo-hide changes gone.

## Tag Assistant report after release: purchase "not fired", Meta tags "Failed" (2026-10-30)

- Owner's Tag Assistant session (their Chrome) showed `[Stape] GA4 - purchase` / `Meta - Purchase` / `add_shipping_info` / `add_payment_info` not fired and every `Meta - *` tag "Failed".
- Live replay in a clean browser (Playwright, phone and desktop Chrome UA; order and incomplete-order POSTs answered locally so no order was created; all analytics beacons answered locally): checkout fires begin_checkout, add_shipping_info, add_payment_info (GA4 + DT + Meta AddPaymentInfo); the thank-you page pushes `purchase_stape` (event_id `order_<orderId>`, value, phone/name/fbp/external_id), GA4 `purchase` is sent and the Meta pixel sends `Purchase` (POST) with the same event_id. Product page: GA4/DT view_item, Meta ViewContent (pixel + server). Meta dataset stats show Purchase arriving from both SERVER and BROWSER every hour. Headless UA makes fbevents send nothing; use a real UA when testing Meta.
- Owner's Chrome: `fetch` (no-cors) to `connect.facebook.net/en_US/fbevents.js` and `facebook.com/tr` both fail, fbq stays a stub with its queue unprocessed, while curl from the same Mac gets 200. A blocker in that Chrome (extension/setting) stops Meta, so Tag Assistant marks Meta tags Failed; shoppers are not affected.
- `[Stape] DT - purchase` and "AB — Meta purchase beacon" are paused in GTM on purpose (the DT copy diluted Meta Purchase coverage; the API sends the authoritative Purchase).
- Why the owner's own order showed no purchase in that session is not proven; the same code fires in every replay. Recheck in a clean Chrome profile (no extensions) and look at the "Thank you Page - Amolbooks" page entry in Tag Assistant.
- Follow-up the same evening: the Facebook block in the owner's Chrome was temporary. About 30 minutes later every tracker (Facebook, GA, GTM, Clarity, Ads, tagging server) was reachable there; fbevents loaded (115 KB) and the pixel fired PageView with hashed ph/fn/ln/country/external_id. Owner browses as a guest; `ab_meta_customer` holds ph+fn only.
- Meta dataset stats confirm live tracking after the 17:44 deploy (hour 18:00–19:00 BDT): browser Purchase 6, server Purchase 13 (before: 1 and 4); new AddPaymentInfo (6 browser / 13 server) and Search events now arrive.
- Small existing data issue (not from this release): the old purchase handler in index.html sets `last_name` = first name for one-word names, and the pixel then sends ln = fn. `meta-match-data` already omits ln in that case. Fix later via a main.ts patch if wanted.

## Release 1dc94569 deployed and verified on live (2026-10-30)

- Commit `1dc94569` (32 source files: api/src, gtm-snippets, scripts, CURRENT_WORK.md; no dist/node_modules/tmp) pushed to `codex/rollback-sunday-20260927`; owner deployed it. Live served script `storefront-product-sections.js?v=ff0026a7ae26` matches local.
- Live check (Playwright, analytics beacons answered in the test browser so nothing reached GA4/Meta/Clarity; no order placed): no COEP header on home/product; all new snippets served; book API `x-ratelimit-limit: 300`, counted per visitor; homepage + package shelf; 5 books × 2 loads all rendered; Meta server events carry the stable `amol_analytics_anonymous_id`, the click's fbc, and no stand-in data; Meta pixel, GA4 `g/collect`, GTM `/data` and Clarity collect all fire; nothing blocked by COEP (Clarity tag and the tagging server's service-worker iframe were blocked before); cart and checkout show book + package; promo box and cart hint hidden; `begin_checkout_stape` pushed. Pages, sitemap, robots, product SEO title/canonical, order-offer and package APIs return 200.
- Not issues from this release: Meta's own `connect.facebook.net/log/error` (capig_pixel/openbridge3) report seen once, response blocked by Chrome ORB, not reproducible; `api/upload/images/banner-cf2f.webp` (hidden homepage hero banner) and `img-8056-481e.jpeg` are missing on the server (404).
- Next: Meta match quality recalculates over ~2–7 days (baseline ViewContent/AddToCart/InitiateCheckout ~6.1); Clarity product-page recordings should reappear within a day.

## Promo/voucher entry hidden (2026-10-30)

- Owner asked to hide the promo option for now. `gtm-snippets/cart-page-navigation.html` (all pages, head CSS, so no flash) hides both checkout promo boxes (`.summery-mbl` phone and `.summery-pc` desktop `.promo-code-area`) and the cart page's "প্রোমো কোড বা ভাউচার কোড পরের পেজে প্রয়োগ করুন।" line (`.cart-area-bottom > p`), which would otherwise point to a box that is gone. CSS only: the elements stay in the DOM, so the checkout gift placement that looks for the promo block still works; coupon handling on the server is unchanged. Selector specificity beats `body.ab-checkout-enhanced app-checkout .promo-code-area { display: grid !important }`. To show it again, delete that one rule and restart the API.
- Verified on localhost:3001 after restart: phone checkout summary ends at Total, then payment method; desktop both boxes `display: none`; cart shows total, "আরও কিনুন" and the checkout button with no hint. Checkout-delivery, commerce-events, mobile-browsing, product-cart, cart-package-rows and Meta match-data checks pass. Not deployed.

## Special package missing from the cart page (2026-10-29)

- Reproduced on localhost:3001: cart held 2 books + package `6abe2123b1f44997b7ca5950`, but `/cart` listed only the books (total ৳900, count 3). The package details request (`/api/special-package/<id>`, proxied to apisub) got the live **nginx 404 page** (burst limit) on some of its parallel calls during the cart page load. `fetchJson` turns that into `null`, `fetchCartProducts` dropped the package, and the cart refresh then cached that incomplete list for the same cart signature, so it never came back. Checkout and the gift total used the same lookup.
- Fix (`storefront-product-sections-script.ts`, `fetchCartPackage`, local and live): one shared request per package; retried (0.7/2/5s, existing `fetchJsonWithRetry`) when no copy is saved; on failure the saved copy in `ab-cart-product-cache-v1` is used (books already fall back this way); successful loads are saved there.
- Verified: new `scripts/check-cart-package-rows.cjs` (Playwright, package API forced to 404): cart and checkout show the package from the saved copy (always 404) and after a retry (404 once, no saved copy); normal load unchanged; book-only cart unchanged (no package requests, ৳900). Real click flow for 2 packages (book Add to Cart → package page Add to Cart → `/cart`) lists book + package with correct totals (৳1,011, ৳1,523). The user's cart now shows all 3 items, ৳1,829. Product-cart, commerce-events, checkout-delivery, package-shelves, Meta match-data and pagespeed-runtime checks pass. `check-special-package-redesign.cjs` assertion updated for the moved fetch (plus retry/fallback); it still fails later on its older `#ab-added-cart-modal` assertion (recorded before). Not deployed; the served script updates on API restart.

## Product page shows no book ("Tk 0", placeholder image) after a few reloads (2026-10-28)

- Reproduced on localhost:3001: 1 in 10 quick reloads rendered the empty template (no title, placeholder cover, "Tk 0", Out of Stock). In the failing loads the app's `GET https://apisub.amolbooks.com/api/product/get-by-slug/<slug>` (both of its calls) returned **429 Too Many Requests** from the API's throttler (`x-ratelimit-remaining` had fallen to 2). Angular has no retry, so it renders an empty product.
- Cause: the API throttles 120 requests/min per route per tracker, and one product view reads its book ~5 times (the app twice, page sections, the gift notebook). On live the tracker is the proxy address, so **all visitors share that allowance** (samples showed ~30 other reads/min). About 24 product views a minute site-wide, then empty pages for everyone. My heavy test traffic on 2026-10-28 also used it up (same IP as the user's browser).
- Fix (server, `api/src/pages/product/product.controller.ts`, CRLF kept): `@Throttle(300, 60)` on `get-by-slug`, the same headroom as `POST /product/get-all`. Together with the per-visitor `ClientIpThrottlerGuard` already in this branch (`cf-connecting-ip`), each visitor gets 300 book reads/min. Responses are unchanged. `scripts/check-client-ip-throttle.cjs` now also runs the real `ProductController`: 300 reads → 200, the 301st → 429, another visitor 200, body unchanged.
- **Takes effect on live only after this branch is deployed.** Until then localhost (whose app calls the live API) can still hit the shared live limit. Remaining risks: many shoppers behind one carrier IP (CGNAT) share 300/min; the live nginx burst-404 rule (VPS config, not in the repo) can still fail requests. Not done (would change behaviour on failure only, needs sign-off): a client-side retry for the book request.

## PageSpeed work reverted (2026-10-28)

- At the user's request, everything from the PageSpeed Insights work of 2026-10-28 is undone; the code is as it was before it. The user reported product pages showing no product, a layout shift on the homepage and a slower feel. Rule from the user: performance changes must keep functionality and behaviour exactly the same.
- Reverted: the first-paint copy (`api/src/storefront-shell.ts`, deleted) and the deferred Angular start; the preload hints, Google Fonts stylesheet copy (`storefront-styles.<sha>.css`, deleted) and font rewrite in `storefront-performance.ts`; per-route hints and the shell/image hints in `storefront-document.service.ts` (back to HEAD); local routing of documents through `StorefrontDocumentService` in `main.ts`; logo/side-menu changes in `pagespeed-runtime.html` (back to HEAD); package banner `srcset` in `special-package-shelves.html`; the "রিভিউ ও রেটিং" heading change in `storefront-product-sections-script.ts`; the matching check changes (`check-storefront-shell.cjs` deleted). `ui/dist/angular-ui/browser/index.html` restored from HEAD and re-patched at startup (verified: no hints, original stylesheet link and font, super-deal prefetch back). Earlier work in the same files (header stability, COEP, Meta/Clarity tracking, retries) kept. Copies of the reverted files: session scratchpad `psi-attempt-backup/`.
- Verified after the revert on localhost:3001: homepage and 7 product pages render at 412px and 1350px with no copy/shell; 16 storefront checks pass. One product page came up empty once and rendered on 3 retries: the live API's request limit (heavy test traffic), the known nginx burst 404 issue, not this code.
- Likely causes of what the user saw: local product pages were served through the document service, which reads the local dev DB, so books missing there showed "Not found"; the copy used system fonts, so its hand-over to the real page changed text visibly; Angular started only after the cover painted and the copy stayed up until the app settled.
- Re-applied on its own (user sign-off, same day): the "রিভিউ ও রেটিং" heading fix in `storefront-product-sections-script.ts` (`activateReviewSection` now writes the heading only when it differs). Before, every DOM change re-ran the mount, which rewrote the heading, which was itself a DOM change: an endless loop on every product page. Verified on localhost:3001, 5 live-catalogue books at 412px and 1350px after scrolling the whole page: all 10 page snapshots identical before/after (every element's position, size and text inside `app-product-details`; heading text; review section present; bought-together still moved below the recommendations, 12/12 reloads). DOM changes in a 3s idle window dropped from 720–1,360 to 49–158. Checks pass: product-detail-polish, review-reliability, category-library, product-cart-state, pagespeed-runtime, bottom-navigation, product-review-video, storefront-seo. Not deployed.
- Findings that were correct but are not applied (each would need its own change and sign-off): side-menu logo `/assets/images/logo/download%20(2).png` 404s on every page; the 242KB Hind Siliguri TTF downloads next to the 87KB WOFF2; the global stylesheet `@import`s four Google Fonts sheets (three families unused); live still sends COEP `require-corp`, which blocks Clarity and the sGTM page_view beacon (fixed in this branch, needs deploy). Tracking tags stay as they are (user decision).

## Header menu flash on reload (2026-10-28)

- Follow-up to the header-jump fix below. Frame-by-frame recording showed the rest of the header painting at ~0.52s while the menu row stayed empty (the hide-until-swapped guard) until the index.html "Custom Nav Rewrite" filled it at ~0.73s, then "আমার অর্ডার দেখুন" one frame later: the menu popped in.
- New `gtm-snippets/header-stability.html` (injected second, all pages; the guard moved here from `pagespeed-runtime.html`, which is back to HEAD):
  - draws the store menu (হোমপেজ, অফার, সকল বই, কোরআন, সিরাত, হাদিস, ব্লগ; fixed links, current page marked active, Angular's style scope copied) in a MutationObserver callback, i.e. in the same task Angular creates the menu row, before any paint, and marks it `data-amol-nav` so the index.html rewrite skips it. The labels no longer depend on Angular's late translations. `guest-orders.html` adds its button in the same frame; `blog-reading.html` sees `/blogs` and adds nothing;
  - the old hide-until-swapped CSS stays as a fallback (3s reveal);
  - reserves space for other late header parts: desktop cart/login labels (shown via `:empty::before` with the same words until Angular fills them), header icons sized before they load (bag 112:150, support 143:150 at 33px), bottom-bar icons given the 1.55rem box of the later SVG icons, bottom-bar labels shown/kept while empty, tablet logo fixed to the app's final 90x115 box.
- `homepage-redesign.html`: desktop logo (≥67rem) now a fixed 4rem x 5rem box. Angular swaps the bundled 56x69 logo for the uploaded 325x415 one after load, and `width: auto` grew the header 8px.
- Result (Playwright layout-shift sources inside `app-header`): 0 at 412px (home, product, list), 800px and 1000px (offers, home) and 1280/1440px (home, product, list). The menu is complete on its first painted frame. Checks pass: new `check-header-stability.cjs`, `check-homepage-redesign.cjs` (logo-box assertion updated), `check-pagespeed-runtime.cjs`, `check-mobile-browsing.cjs`, `check-bottom-navigation.cjs`. Not deployed.
- If the menu items change, update both `header-stability.html` and the index.html rewrite's MENU.

## Header jumps while the page loads (2026-10-28)

- Measured with Playwright layout-shift sources and per-frame header snapshots at 444px. Three causes:
  1. **Late global stylesheet.** Angular's critical-CSS build loads `styles.<hash>.css` as `media="print" onload="this.media='all'"` (lowest priority). When Angular renders before it arrives, the header and page paint without `.container { padding: 0 16px }` and header sizes, then everything jumps sideways (logo x 0→16, search box 247→348px; CLS 0.09 from this alone). Timing-dependent, so it happens only on some loads. `api/src/storefront-performance.ts` (`optimizeStorefrontHtml`, applied to index.html at startup) now loads it as a normal stylesheet (134 KB, 17 KB gzip). Slow-4G A/B: first paint unchanged (~4.3s both); header shift 0 in every run versus 0.115 in a deferred run.
  2. **Menu swap.** Angular draws its own menu (মূলপাতা | সকল বই | লেখক | পাবলিকেশন্স …), and the inline "Custom Nav Rewrite" in index.html replaces it at DOMContentLoaded + 400ms with the store menu (হোমপেজ | অফার | সকল বই | কোরআন …). It must wait because Angular's labels come from the async translate pipe. `gtm-snippets/pagespeed-runtime.html` now keeps the row's space but hides `.nav-list` until it has `data-amol-nav`, with a 3s CSS reveal if the swap never happens.
  3. **30px jump under the header on the homepage.** The app's `.super-deal-section { margin-top: 30px }` (meant for the hidden hero banner) collapsed into a gap under the header and vanished when the redesign replaced the app's home. `homepage-redesign.html` sets it to 0.
- Result at 444px: no header layout shift on home, product and product-list pages; homepage desktop CLS 0, product page 0.03. `check-pagespeed-runtime.cjs` asserts the stylesheet rewrite. Not deployed.
- Homepage flash of the app's own home (follow-up, same day): `homepage-redesign.html` adds `html.ab-home-pending` while the head parses (and in its MutationObserver callback, the same task Angular adds `app-home` on in-app navigation). While pending, `app-home` is `visibility: hidden` with its space kept and `.page-render` at least one screen tall, so the footer does not jump. Pending clears when the redesign mounts, on leaving `/` or `?home=legacy`, and on failure (`cleanup()`); a CSS animation reveals the app's home after 6s if nothing happens. The catalogue request now retries after 0.7s and 2s before falling back. Playwright at 412px: normal loads, app's home never visible, redesign at ~0.65s, CLS 0 (was 0.13–0.31); first two catalogue calls 404, redesign still mounts (3.5s); catalogue down, app's home shown at 3.2s; catalogue never answers, app's home shown at 6.6s; in-app navigation to `/` (logo), 0 frames of the app's home, cached or not. `check-homepage-redesign.cjs` asserts the guard, cleanup and retries.
- `check-pagespeed-fixes.cjs` fails on its `responsiveImage` srcset assertion because of the earlier local-only `localHost ||` homepage-image change, not this work.

## Product page: squeezed "সর্বশেষ দেখা বই" and missing publisher shelf (2026-10-28)

- Recently-viewed shelf sits on its own soft green panel (accent 9% on white, rounded) with white cards, so the visitor's history stands apart from the catalogue shelves; green rather than cream so it does not merge with the footer. Panel padding 24/12px on phones, 32px from 48rem.
- Squeezed recently-viewed shelf: the compiled app's `app-recent-view` carousel uses Swiper breakpoints `0: 4 per view`, `450: 3`, so phones under 450px got four 92px covers per row with broken price/rating rows. It is now replaced (like the other two native shelves) by a "সর্বশেষ দেখা বই" shelf at the end of `#ab-category-library`, built with the same library cards: 2 per row on phones (4 shown), 4 on tablets, 6 in one row on desktop. Data comes from the app's own `recentViewedProducts` (newest first, current book excluded, deduped), with current library prices where the book is in the catalogue; it falls back to our `ab-recently-viewed-products` IDs. No extra request. The native carousel is hidden only when the new shelf has books.
- "এই প্রকাশনীর অন্যান্য বই" sometimes missing: it came from its own `POST /product/get-all`, and a failure (the live nginx burst 404, see below) left an empty list with no retry. The shelf is now taken from the library response, which already holds the whole in-stock catalogue (104 books, `count` = length) in the same sort order; the direct request is used only if the catalogue outgrows the library (`count` > length). The library request (and that fallback) now retries after 0.7s, 2s and 5s (`fetchJsonWithRetry`).
- Verified on localhost:3001: phone shelf 2 × 200px cards, desktop one row of 6, Add to Cart works from a recent card, native carousel hidden. Playwright, fresh visitors: with the first two library requests forced to 404 both shelves still appear (3rd call); 5/5 normal fresh loads show both shelves although every load had 3–6 burst 404s from the live API (library included). `check-category-library.cjs` gains retry, publisher-from-library and recently-viewed tests. `check-product-detail-polish.cjs` harness repaired (it already failed before this change: stale `isLocalPreviewHost`/`fetchJson` stubs). `check-special-package-redesign.cjs` still fails on its older package-feedback assertion. Not deployed.

## Empty strip under the footer on phones (2026-10-28)

- Symptom: on phones a 60px empty strip sat between the green "© 2026 আমল বুকস" bar and the bottom menu.
- Cause: two rules reserved room for the 61px bottom menu. The compiled app gives `.footer-bottom-copyright` `margin-bottom: 60px` at ≤500px, and `gtm-snippets/mobile-browsing.html` gives `body` `padding-bottom: 61px` at ≤767px. The menu covered one; the other showed as the strip.
- Fix (`mobile-browsing.html`, ≤767px): footer margin set to 0, so the body padding alone clears the bottom bar. The cart page's checkout bar is 69px (taller than the menu it covers), so the cart page now pads by that bar's height (`calc(59px + max(10px, safe-area))`), matching the existing product buy-bar rule.
- Verified on localhost:3001 after a dev-server restart: the copyright bar ends exactly where the bottom bar starts on the homepage (444px and 600px wide), on a product page (buy bar) and on the cart (checkout bar); desktop (1280px) unchanged with no padding. `check-mobile-browsing.cjs` asserts both rules. Not deployed.

## Homepage special-package shelf missing on localhost (2026-10-28)

- Symptom: the "স্পেশাল প্যাকেজ" shelf showed on production but not on localhost:3001. On 4 of 5 fresh headless loads, the shelf's single `POST /special-package/get-all` failed with 404, and the snippet then waited 30s and retried only on a later DOM change, so it never appeared.
- Cause: localhost proxies that call to `apisub.amolbooks.com`, and the **live nginx (nginx/1.18.0 Ubuntu) answers bursts with an nginx 404 page**. 25 parallel POSTs → 4×404; a mixed burst of 24 → 23×404. Sequential requests (curl/Node, 48 total) always returned 201. The same burst limit can hit production visitors: a page load fires many `apisub` calls at once, so sections that load from it can fail intermittently. This is very likely the "intermittent 404" seen earlier on product pages. No rate-limit rule exists in the repo's nginx examples; VPS access was unavailable, so the live config was not inspected.
- Fix (`gtm-snippets/special-package-shelves.html`): a failed load retries after 0.7s, 2s, 5s and 10s, re-running the mount each time; no duplicate requests while a retry is pending; the 30-second blackout is removed. `check-package-shelves.cjs` gains a behavioural retry test.
- Verified: after a dev-server restart (the homepage is served from the startup-patched index), 5/5 fresh loads show the shelf; 4 of them recovered from a first 404. Pane screenshot shows 4 banners, matching production. Package/homepage/free-delivery/hydration/action and Meta checks pass. Not deployed.
- Follow-up on the VPS: find the nginx `limit_req`/`limit_conn` (or similar) rule returning 404 for `apisub` and raise its burst or return 429. Other one-shot loaders on the site may be affected by the same limit.

## Meta Event Match Quality: real customer data on server events (2026-10-28)

- Baseline (Events Manager, pixel 1294682478263474, read only): ViewContent 6.1, AddToCart 6.1, InitiateCheckout 6.2, Purchase 8.5. Non-purchase events had IP/UA/fbp 100%, but phone ≤4%, email ≤2.6%, external ID ≤2.8%, country ≤4%. Meta flagged "server sends empty fbc" (est. +0.7) and "update to IPv6".
- Root cause found: the compiled storefront's `getUserData()` fills unknown visitors with stand-ins before calling `/api/gtag/track-theme-*`: phone 8801700000000, noemail@gmail.com, city "global", "Mr Unknown", gender m, state bd, zip 1200, dob 19970216. It also sends `external_id` = hash of `Date.now()`, which changes every event, so the inline index.html enrichment never added the real ID. Real names are hashed without lowercasing. The click ID is read from `_fbc`, which Meta's pixel writes only after it loads.
- Browser (`gtm-snippets/meta-match-data.html`, injected first):
  - writes `_fbc` (`fb.1.<ms>.<fbclid>`, `.amolbooks.com`, 90 days) while the head parses;
  - enriches only track-theme request bodies: removes the stand-ins (gender only for stand-in visitors); sets `external_id` to `amol_analytics_anonymous_id`, the ID the server's Purchase event already uses; adds `fbc` (cookie, else saved first-click `fbclid`) and `fbp`; adds the saved customer hashes; adds country bd;
  - `window.__amolRememberMetaCustomer` stores only SHA-256 phone (server `8801…` normalisation, Bengali digits accepted), email, first name, remaining name; `commerce-events.html` calls it when checkout details are complete and on confirm;
  - pushes `user_data.customer_id` (same ID) for the GTM pixel/Data Tags.
- Server (CRLF kept): `gtm.service.ts` strips the same stand-ins and empty `fbc`/`fbp`/`external_id` before the Meta call (protects older cached pages; also stops PostHog grouping every visitor under the stand-in hash). `utils.service.ts` `getClientIp` prefers `CF-Connecting-IP` (real IPv6) over the client-supplied first `X-Forwarded-For`.
- Local preview guard now also blocks `apisub.amolbooks.com/api/gtag|gtm/`. Localhost:3001 had been sending real ViewContent events to Meta via the live API.
- Verified:
  - new `scripts/check-meta-match-data.cjs` (compiled server handler + Playwright fixtures, nothing sent): cookie timing/domain, stand-in removal, stable external ID, fbc fallback, hashes equal Node SHA-256 of the server's normalisation, only hashes stored, real logged-in values kept, other requests untouched;
  - live-page capture on localhost:3001: ViewContent carries only country, the stable external ID and the click's fbc, and is redirected to `data:` locally;
  - after typing checkout details, the next ViewContent carries matching phone/first/last-name hashes.
  - API build and 11 checks pass.
- Not deployed. Expected effect is gradual (Meta recalculates over ~2–7 days). The Cloudflare "Pseudo IPv4" setting (Network tab) should be Off or "Add header" for real IPv6 to reach the API. Email capture is limited to the optional checkout email.

## Empty product pages from shared API rate limit (2026-10-27)

- Symptom: book pages intermittently showed no product. The browser console showed `429 Too Many Requests` from `apisub.amolbooks.com/api/product/get-by-slug/...` (65 such errors in this session's preview).
- Cause: the global `ThrottlerGuard` (`@nestjs/throttler` 2.0.1: 120 requests/60s per route, `get-all` 300) tracks callers by `req.ip`. The app never sets `trust proxy`, and production sits behind Cloudflare and nginx, so `req.ip` is the local proxy address. Every visitor shared one bucket per route. A few busy minutes (or one heavy client) made the API return 429 to everyone, and Angular renders an empty product page when its product request fails. Live sampling showed the bucket draining from traffic other than the probe.
- Fix: new `api/src/guards/client-ip-throttler.guard.ts` extends `ThrottlerGuard` and tracks `CF-Connecting-IP`, then the first `X-Forwarded-For` entry, then `req.ip`. It replaces `ThrottlerGuard` as `APP_GUARD` in `app.module.ts` (CRLF preserved, 3-line diff). Limits and per-route `@Throttle` overrides are unchanged. A request that bypasses Cloudflare could choose its own tracker; that is still stricter than the previous shared bucket.
- Verified: new `scripts/check-client-ip-throttle.cjs` boots an isolated Nest app at limit 2. The old guard gives `[200,200,429,429,429,429]` for visitor A ×3, B, forwarded-only, direct; the new guard gives `[200,200,429,200,200,200]`. The running dev API reports separate `X-RateLimit-Remaining` per `cf-connecting-ip`. The book that returned 429 renders on localhost:3001. API build plus throttle, SEO HTTP/routing, admin-signup, product-cart and commerce-events checks pass.
- Takes effect for visitors only after deployment: safe pull, API rebuild, `pm2 restart amolbooks-api`. Localhost product pages still call the live API directly until then. Not deployed.

## Local preview checkout item removal (2026-10-27)

- Cause on localhost:3001: Angular's drawer delete/stepper (proxied by the checkout trash and +/− buttons) writes only `Amolbooks_USER_CART_1`. Local preview treats `Amolbooks_LOCAL_USER_CART_1` and the tab's `window.name` copy as the source of truth, and `cartStorageKey()` plus `syncCheckoutCartStorage()` immediately wrote the stale copy back. The item reappeared or the checkout reloaded.
- Fix (local preview only, `storefront-product-sections-script.ts`): record taps inside `.ab-corow`, `.cart-slide-area` or the checkout item rows, and for 4s afterwards `cartStorageKey()` adopts a changed native cart into the local and tab copies instead of overwriting it. The tap listener is registered only when `isLocalPreviewHost()`, and the adoption sits inside that branch, so production is unchanged. Without a recent tap the local copy still restores carts the compiled app resets on page load.
- Verified on localhost:3001 at 1280px:
  - Trash on the combo book removes it from all three copies, stays removed past the window, subtotal ৳315, and `remove_from_cart_stape` fires.
  - Checkout + and − change quantity 1→2→1 and stick.
  - Deleting the last item leaves every copy empty after reload.
  - A cart added on one product page survives two page loads into checkout.
- `check-product-cart-state.cjs` gains a behavioural harness: adoption after a tap, restore without/after a stale tap, no resurrection of an emptied cart. API build plus product-cart, checkout-delivery, commerce-events, mobile, category, homepage, free-delivery, account and SEO HTTP checks pass.
- `check-cart-navigation.cjs` (hard-coded to port 3000; run against 3001 via a temporary copy) fails at its first count: it expects 4 cart-page rows, but the free-notebook gift row makes 5 while the cart holds exactly the 4 added lines. This predates this change. Not deployed.

## Wire the never-firing GTM ecommerce tags (2026-10-27)

- Fed the existing GTM-NNZV54QJ triggers; no GTM changes. Payloads match the tags' variables (`ecommerce.currency/value/items`, `ecommerce.search_term`, `ecommerce.collection_id`) and carry `event_id` and `__stape` like the existing events.
  - `view_collection_stape`: `homepage-redesign.html` pushes it beside each homepage `view_item_list`, with `collection_id`/`item_list_name` = shelf id.
  - New `gtm-snippets/commerce-events.html` (injected on all pages):
    - `search_submitted_stape`: on `/product-list?searchQuery=` (native and custom header search both land there); once per results URL, not on reload.
    - `remove_from_cart_stape`: cart quantity decreases (guest localStorage; signed-in `get-carts-by-user` responses) within 8s of a tap on a cart/checkout control, never on order-success. This keeps order placement, login merges and other tabs out.
    - `add_shipping_info_stape`: once per checkout visit when name, valid BD phone (Bengali digits accepted), address and delivery area are complete; includes `shipping_tier`.
    - `add_payment_info_stape`: once on the "অর্ডার কনফার্ম করুন" tap with complete details; `payment_type` from the payment radio.
  - `api/src/main.ts` exposes read-only `window.__amolTracking` (cart items, prices) from the injected tracking script so values match the existing events.
- Verified on localhost:3001 (orders blocked during the test): homepage 10 list events with collection ids; header search "barakah" one event, none on reload; cart − gives 1 × ৳315 removal, + gives none; checkout shipping once after address completion (৳315, "ঢাকা সিটির ভেতর ৬০ টাকা"); two confirm taps → one Cash on Delivery payment event. New `scripts/check-commerce-events.cjs` covers these plus signed-in removal, untapped decreases, order-success and invalid phones. API build and 10 focused checks pass. Not deployed.
- The served storefront `index.html` is re-patched only at API startup, so the new snippet appears after a restart (normal deploy restarts it).
- Checkout trash button (follow-up): on the live site it works. On desktop checkout with a guest cart, a real tap and a scripted click each removed the item (book removed, then bundle) and updated the subtotal (৳1,249 → ৳934 → empty). At phone width the checkout item list deliberately shows no item controls. On localhost:3001 it appears broken: the panel hides but the cart is unchanged, or the page reloads. This happens because local preview mode (`isLocalPreviewHost` in `storefront-product-sections-script.ts`) mirrors the cart into `Amolbooks_LOCAL_USER_CART_1` and the tab's `window.name` and re-syncs or reloads checkout. The inline stepper in `ui/dist/.../index.html` (commit 3df026ff) was not edited; the localhost behaviour is fixed separately (see "Local preview checkout item removal").

## Tracking tag audit after leaving Stape hosting (2026-10-27)

- Live setup: web container GTM-NNZV54QJ ("Amolbook Web Stape") loads first-party from `server.amolbooks.com/tagioo-loader`; its `const - server_container_url` is `https://server.amolbooks.com`, served by server container GTM-PZPN8VW3 (GA4 client + Data Client; GA4 base, Google Ads conversions/remarketing/linker, Meta Conversions API tags). Tagging server reports v4.3.0 (latest 4.5.0). The "Stape" names are only template/folder names; nothing depends on Stape hosting. Probe: `/healthy` ok; Data Client returns `200 image/gif` with CORS but no CORP header.
- Firing (GTM preview + clean browser): GA4 config/page_view/view_item/add_to_cart/view_cart/begin_checkout fire and reach `server.amolbooks.com/g/collect` (CORS fetch, unaffected by COEP). The browser Meta pixel works for normal visitors (fbevents and facebook.com/tr send CORP); its "Failed" status in the owner's Chrome comes from that browser's tracker blocking.
- Broken on live until the COEP fix deploys: every `[Stape] DT - *` Data Tag (pixel to `server.amolbooks.com/data`) and Microsoft Clarity. Confirmed: Data Client pixel errors on amolbooks.com (COEP require-corp) and loads on a page without COEP. Meta Events Manager shows InitiateCheckout server events steady at ~75% of browser volume before/after Oct 17, because the API's own Conversions API calls (`/api/gtag/track-theme-*`, and server-to-server purchase) are unaffected.
- Tags that never fire because nothing pushes their trigger event: GA4 view_item_list (Angular pushes `view_item_list`, trigger waits for `view_collection_stape`), GA4/Meta/DT search (`search_submitted_stape`), GA4 remove_from_cart, add_shipping_info, and GA4/Meta/DT add_payment_info. Either wire them or remove them.
- Follow-ups outside this repo: add `Cross-Origin-Resource-Policy: cross-origin` on the self-hosted tagging server responses; apply the GTM template updates (3 web, 1 server) and upgrade the tagging server image. No GTM or Meta settings were changed; GTM preview mode was opened in the owner's Chrome only.

## begin_checkout verification and Clarity checkout event (2026-10-27)

- Live check in a clean browser (guest carts, no order placed): `begin_checkout_stape` fires on /checkout for a single book (৳315) and a package-only cart (৳934), via Buy Now and via the cart page button. GTM then sends it first-party to the Stape server: `server.amolbooks.com/g/collect` (GA4, en=begin_checkout) and `server.amolbooks.com/data` (event=begin_checkout). Server container `/healthy` returns ok. Logged-in carts return packages inside `product`, so they are included too. No tracking-path change was needed.
- Clarity's "Begin checkout" smart event (1 session in 30 days) is Clarity's own click-based guess, not the dataLayer event, and Clarity cannot go through the Stape server. `api/src/main.ts` now patches the served tracking script to call `clarity('event','begin_checkout')` right after the existing push, using Clarity's queue stub so the call survives firing before the GTM-loaded tag. Idempotent marker; compiled UI files were not hand-edited.
- Verified on localhost:3001: patch served once on SPA and SEO documents; guest checkout pushes `begin_checkout_stape` (৳315) and queues `event,begin_checkout`; no console errors. API build, `check-storefront-seo-http`, `check-seo-routing`, `check-pagespeed-runtime` and diff check pass. Not deployed. After deploy, build a Clarity funnel or smart event from the `begin_checkout` custom event.

## Restore Microsoft Clarity recording (2026-10-27)

- Clarity (project u5f0mm81ub, loaded through GTM) stopped recording the homepage and every product page between 2026-10-16 and 10-18; the last 7/10 days show only checkout/cart/account pages, while 30-day data has thousands of product-page visits. Recorded sessions fell from 17,952 (30 days) to 888 (7 days); real traffic did not drop.
- Cause: Helmet 6 defaults send `Cross-Origin-Embedder-Policy: require-corp`. Once storefront documents were served through Nest (SEO routing work), every storefront page carried it. COEP blocks cross-origin no-CORS loads without a CORP header: the Clarity tag (www.clarity.ms) and pixel (c.clarity.ms) failed, so clarity.js never started. Facebook Pixel and the Stape GTM loader send CORP and kept working. Confirmed in a clean browser: Clarity tag/pixel fail on amolbooks.com but load on a page without COEP.
- Fix: `crossOriginEmbedderPolicy: false` in the existing helmet config in `api/src/main.ts`. CORP, COOP, referrer policy and the disabled CSP are unchanged. The storefront does not use cross-origin isolation.
- Verified on localhost:3001 after the watch rebuild: no COEP header; Clarity tag script and pixel load (probe pre-marked so no localhost session was recorded); rokomari icon URLs load. The native cash-on-delivery/return icons already render from local `/assets/images/logo/` copies, so they were not visibly broken. `npm run build`, `check-storefront-seo-http` and `check-seo-routing` pass. Not deployed: needs safe pull, API rebuild and `pm2 restart amolbooks-api`; afterwards confirm the live header is gone and product pages reappear in Clarity's heatmap list within a day.
- Other Clarity findings not changed here: CLS 0.38/LCP 4.3s (30-day score 61), product-cover dead taps (users expect zoom), small header drawer close icon, 356 promo Apply taps vs 9 applied-coupon events, high landing-page exits, and no Clarity funnel configured.

## Guest checkout address-type cleanup (2026-10-27)

- Hide the native home/saved-address type selector for unauthenticated checkout through the existing account snippet and authentication helper. Logged-in checkout retains its selector; the native control/default remains intact for order submission. No API calls or API_BASE changes. Browser verified the guest selector is hidden. Lint remains blocked by the existing ignored-glob configuration.

## Checkout delivery selection stability (2026-10-27)

- Fixed the reported delivery-area glitch on the Sunday rollback worktree: repeated checkout mounts moved native delivery heading/radio nodes even when already placed, continuously generating mutations. Mobile/desktop placement is now idempotent and preserves the existing selected controls/listeners.
- Included the selected delivery option in the local checkout cart-mirror signature so changing area refreshes the displayed total instead of keeping the previous shipping-inclusive total. No order submission or delivery-rate configuration changed; production Angular calculation remains authoritative.
- New `scripts/check-checkout-delivery-stability.cjs` reproduces baseline DOM churn and confirms zero settled moves on mobile/desktop, responsive restoration and retained selection. Existing product/cart checks pass. API build passes; lint remains blocked by the existing ignored-glob configuration. No API_BASE changes or compiled storefront edits.
- Browser verified the user's two-book checkout: ৳249 subtotal plus ৳75 outside = ৳324; switching back to inside selects ৳60 and total ৳309. Both selections remain checked after page updates. Dev server remains on localhost:3001; not deployed.

## Package hero savings removal (2026-10-27)

- Removed the highlighted large package-savings amount and caption from the special-package hero. Book count, list/offer prices, gift and purchase actions are preserved. Updated the existing savings assertion; no compiled storefront files were hand-edited. Browser verified the callout is absent and the ৳1,570 list / ৳934 offer prices and actions remain. Package hydration regression checks and API build pass; lint remains blocked by the existing ignored-glob configuration.

## Local homepage cover recovery (2026-10-27)

- Local homepage responsive covers requested `/api/storefront-images` from this worktree, which lacks production uploads: resized cover requests returned 404 while original API-host covers returned 200. Error recovery subsequently left placeholder covers.
- `homepage-redesign.html` now uses original published cover URLs on local hosts, preserving responsive derivatives in production. No runtime uploads or compiled storefront files were hand-edited; API_BASE remains same-origin catalogue locally and the published API otherwise.
- Local/production rendering assertions pass, API build and watch compilation pass. Browser verified the first four real covers load at localhost:3001 with nonzero natural widths. Lint remains blocked by the existing ignored-glob configuration; full diff check reports generated index.html whitespace, while the edited snippet passes. Dev server remains running on 3001.

## Sunday release preparation (2026-10-27)

- Prepared the verified guest-order access/cancellation flow and reviewed storefront fixes for the Sunday rollback branch. All focused guest-order, category-library, mobile, package hydration, product/cart, free-delivery, homepage and package-shelf checks pass. API build passes; lint remains blocked by the existing ignored-files configuration. Generated builds, local preview files and unrelated ISBN work are excluded from the release commit.
- Deployment requires safe pull, API rebuild and `pm2 restart amolbooks-api`. No dependency install or nginx change is needed. Live SMS still needs a real-phone delivery check after deployment; duplicate-checkout prevention and the diagnosed local multi-tab empty-cart issue are not part of this batch.

## Editorial blog-card refresh (2026-10-27)

- Restyled the existing `app-blog-card-one` in `gtm-snippets/blog-reading.html`: light paper, thin border, restrained corner radius, clear Bengali serif title, simpler metadata and a plain green reading link. Removed the decorative bookmark badge, glowing gradients/shadows and image zoom. Preserved the existing cover, author/view data, article title, Angular ownership and detail route.
- Scoped component tokens and hover/focus/pressed styles to the card; kept the reading link at a 44px minimum tap height with no wrapping. It uses a text arrow so it does not depend on a late icon font. Article reading styles and site navigation remain unchanged.
- Browser checked 320/375/414/768px with no horizontal overflow; also inspected desktop at 1280px. Confirmed the link opens the original article and the full description/title loads. Snippet syntax and API build pass; lint remains blocked by the existing ignored-files configuration. Local preview refreshed; not pushed or deployed.

## Remove below-footer order button and excess clearance (2026-10-27)

- Removed the guest-order entry appended after the footer copyright and its 80px bottom margin. Order access remains in the existing menu, login and order-success locations.
- Mobile document clearance now matches the existing bottom navigation (61px) or active purchase bar (53px), plus the device safe area. This removes the extra white strip without placing the footer under fixed controls. No order, cart or API behavior changes.
- Browser verified at 501px: no footer order entry; at the bottom, the footer ends at y=980.95 and the purchase bar starts at y=981, with no extra gap or covered copyright. Snippet syntax/mobile checks and API build pass. Lint remains blocked by its existing ignored-files configuration. Local preview updated; not deployed.

## Subject-library loading recovery (2026-10-27)

- Product subject shelves now use the existing same-origin `/storefront-catalog/library` endpoint on localhost and the public storefront, matching the homepage catalogue path. The former direct catalogue POST returned 404 during some full product-page loads despite returning 104 records in isolated requests. Other hosts retain their existing direct-API path.
- Loading failure is no longer presented as an empty catalogue. The shelf offers a retry button; native recommendations remain visible until real replacement cards are ready, including on repeated mounts. Publisher shelves remain independent of subject-catalogue success. No fabricated recommendations or catalogue writes.
- Added `scripts/check-category-library.cjs` for host routing, failed-response messaging, retry success and native fallback preservation. Category, product cart and homepage checks pass. API build passes; lint remains blocked by the existing all-files-ignored configuration.
- Browser verified subject shelves for `sompodgorarkoushol` (37 books/seven subjects), `Jibon` (41 books) and `the-barakah-effect` (41 books). Local dev preview updated; not pushed or deployed. The upstream cause of the direct POST's intermittent 404 is not established; this uses the existing working catalogue path and handles future failures explicitly.

## Product bottom-bar ownership and loading stability (2026-10-27)

- Mobile navigation is now hidden (including keyboard/accessibility focus) while the product purchase bar is active, and returns when that bar closes. Uses the existing active-bar class, with no purchase-handler changes. Product cover containers reserve square space and the product route opts out of browser scroll anchoring that could jump to asynchronously moved recommendation cards.
- Product runtime installs its layout CSS immediately, before the first debounced mount. Local preview now injects storefront snippets into the head, matching the existing production injection order instead of applying layout styles after body content. No compiled storefront edits or artificial loading delay/blank-page overlay.
- Browser verification on `/product-details/Jibon` at 501px: purchase bar active/navigation hidden at scrollY 413.5, scroll remains 413.5 after async content settles, navigation visible again at scrollY 0, no horizontal overflow. Mobile, product cart, homepage and package hydration checks pass. API build passes; lint remains blocked by the existing all-files-ignored configuration.
- Dev server restarted on localhost:3000; changes remain local. Phone hardware/network throttling and production rollout have not been checked.

## Cached special-package pricing correction (2026-10-27)

- Fixed the package detail hydration cache path: cached full-book data previously overwrote the package copy quantity with warehouse inventory. Repeat/cross-package hydration could therefore inflate list price, offer price and savings. Both fresh and cached hydration now use the same merge with package quantity and variation taking precedence, preserving catalogue descriptions/previews.
- Added `scripts/check-package-hydration.cjs`: first load, repeated cache hits, different bundle copy counts, selected variations and retained book details. Focused hydration and free-delivery checks pass; API build passes. Local browser shows the successful entrepreneur bundle at ৳1,570 list / ৳934 offer / ৳636 saving. Lint is blocked by the existing ignored-files configuration. The older package-redesign check also fails on unchanged HEAD at its unrelated silent-cart-feedback assertion.
- Dev preview serves the corrected source. No package records or checkout prices changed; not pushed or deployed.

## Mobile browsing comfort (2026-10-26)

- Added `gtm-snippets/mobile-browsing.html` through the existing storefront injection. Below 768px, the header has a compact logo/search layout and a stable Bengali search prompt, clearer section headings, larger cart titles and 44px quantity/remove targets. Cart actions use the existing Amol green with a distinct secondary continue-shopping button; existing cart handlers/prices remain authoritative.
- Added persistent Bengali labels above checkout name/phone/address/note fields plus appropriate autofill and phone keyboard hints. Mobile text fields use 16px text to avoid focus zoom. Bottom navigation includes active-page cues and safe-area spacing; fixed controls hide when a focused text field and a reduced visual viewport indicate an open software keyboard. Reduced-motion preferences stop the targeted ticker/transitions. No API calls, dependency additions or compiled UI edits.
- Browser review at 393px verified no horizontal overflow, 18px cart titles, 44px cart tap areas, search-result navigation, cart-to-checkout navigation and labelled checkout fields. Software-keyboard visibility logic is covered by `scripts/check-mobile-browsing.cjs`; physical iOS/Android keyboard behavior still needs a device check. Homepage and package regressions pass. API build passes; lint remains blocked by the existing all-files-ignored ESLint configuration.
- Dev server remains at localhost:3000. Prepared locally on the Sunday rollback branch; not pushed or deployed. This is a mobile presentation change, not duplicate-order prevention or a redesigned success screen.

## Verified guest order history and cancellation (2026-10-26)

- Added purpose-scoped SMS verification and a 30-minute guest-order session. Customers can enter their checkout number from the menu, mobile drawer, login screen, footer or success page, verify it, view paginated history and confirm cancellation without creating an account. Existing login/password-reset OTPs remain separate. New endpoints enforce verified phone ownership and return a limited order projection with no addresses or internal notes.
- OTPs expire in five minutes, allow five guesses, are single-use, and are limited by normalized phone/hour and IP. Only hashes are stored; SMS acknowledgement is awaited and failures do not return success. The local review sandbox uses disposable test orders and an explicitly labelled code, with no production bypass or real SMS.
- Customer cancellation is an atomic status transition before courier booking, with time/verified-phone/reason audit and retained history. Booking and inventory processing gates prevent races; cancelled orders cannot be reopened by stale staff updates. Staff may still record the existing refund status without reopening fulfillment; refund messaging never claims an automatic transfer. Per-product opaque retry keys make restoration idempotent and a minute job recovers interrupted restocks; raw order IDs are not exposed through catalogue markers.
- Local database/Nest checks cover ownership, OTP replay/expiry/rate limits, HTTP validation, pagination, logout, simultaneous cancellation/booking, stock restoration and crash recovery. Related homepage/package/free-delivery regressions and customer-manager backend regressions pass. Mobile browser review exercised the labelled sandbox OTP, history, confirmation and cancellation/refund state. No real order, courier or SMS was changed.
- API build and focused regression checks pass. Lint remains blocked by the existing all-files-ignored ESLint configuration.
- Dev preview remains at localhost:3000 with a separate local sandbox on 3012. Live SMS delivery still requires deployment and an owner-approved phone test with the existing gateway configuration. Operational notes and local commands: `scripts/GUEST_ORDERS.md`. No compiled UI/admin edits or dependency additions.

## Larger homepage package banners on mobile (2026-10-26)

- Increased the package page width to 150% below 600px, keeping the two-row layout while making each banner about 50% wider. A partial next column signals horizontal swiping; mobile arrow navigation advances by a column. Disabled page snapping at this breakpoint so the wider page does not snap back before readers can view the right column. Desktop stays 2×2. Compact free-delivery/notebook badge and all package links remain.
- Uses only the existing special-package shelf snippet; no API_BASE change or compiled UI edits. Dev preview remains running at localhost:3000.
- API build and package regression check pass; lint remains blocked by the existing ignored-files configuration. Browser at 393px confirms 262px-wide covers, no page overflow and working next/previous scrolling that stays at the chosen column. Prepared for the Sunday rollback branch; not deployed.

## Bundle free delivery (2026-10-26)

- User chose permanent free delivery for সফল উদ্যোক্তা বান্ডেল (`6abe2123b1f44997b7ca5950`), including other books in the same order. No expiry, countdown or limited-time claim.
- Website order creation now applies a server-owned eligibility rule to resolved package records and sets deliveryCharge to zero before calculating grandTotal. Existing discounts, gift pricing and courier cost bookkeeping remain intact. Other bundles and ordinary carts retain their prior delivery behavior; admin/manual overrides are unchanged.
- Added a storefront snippet with notices below this homepage/Offers banner, on the bundle detail page and at checkout. It patches the compiled lazy checkout calculator through its exported module metadata, with the existing component-context path as a fallback. This is required because production Angular hosts can hold numeric context IDs. No compiled UI edits, catalogue writes, or API_BASE required.
- API build and free-delivery, package shelf and homepage checks pass. Regression checks cover guest/saved mixed carts, zero/negative quantities, forged client flags, coupon totals, removal, address-wrapper replacement and Webpack bootstrap. Browser preview confirms mixed cart delivery changed from 60 to 0 and total from 1304 to 1244; removing the test bundle restores delivery 60 and total 370 for the original book. Test cart restored; no order submitted.
- Follow-up to browser comments: highlighted the homepage offer in gold, added an explicit double-offer label for free delivery plus the existing free notebook, and blurred/inerted only the delivery-charge radio group while eligibility is active. Preserved the selected delivery area and restore prior inert/ARIA state when eligibility ends. Browser checkout still shows zero shipping; focused regression covers state restoration and repeated updates.
- Further review: shortened the homepage/Offers badge to exactly “ফ্রি ডেলিভারি + ফ্রি নোটবুক” with compact padding and responsive type, retaining its gold highlight. Detailed bundle/checkout messaging is unchanged.
- Dev server remains running at localhost:3000. Lint remains blocked by the existing ignored-files configuration. Prepared on the Sunday rollback branch; production requires safe pull, API rebuild and restart before it can advertise or honor the offer.

## Homepage special packages and sales ordering (2026-10-26)

- Added a focused storefront snippet above the existing bestselling combo shelf. Four package banners appear in a 2×2 page, with horizontal touch/keyboard scrolling and previous/next controls for additional groups. Uses the same package IDs, artwork and detail routes as Offers; the Offers list uses the same sorted records. No compiled UI edits or package/catalogue writes.
- Added opt-in `totalSold` sorting to special-package get-all. It sums delivered order quantities by the retained package ID, excludes gift lines, defaults unsold packages to zero and uses deterministic date/ID ties. Counts are cached for one minute with concurrent query reuse; existing callers keep their prior behavior. Component-book sales are not used as package sales.
- Added `scripts/dev-storefront.cjs`: serves current snippets and compiled storefront at localhost:3000 with read-only remote catalogue proxying, without a database connection or scheduled jobs. Dev server left running for the user's review.
- API build and homepage/package regression checks pass. Lint remains blocked by the existing ignored-files configuration. Browser checks cover homepage placement, four-banner 2×2 phone/desktop layout, Offers rendering, loaded artwork and no page overflow. Live sales ordering cannot be verified against production until this API change is deployed; the current public API has no package totals. No deployment performed.

## Blog reading layout (2026-10-26)

- Updated the published top-ten article through the blog API: Noto Serif Bengali, 18/19px text, generous paragraph/heading spacing, 760px reading width, a responsive comparison table, and ten real catalogue covers linking to their books. Kept the full article and FAQ text. Backed up the original record in the local SEO research folder before the update; verified the live article at phone and desktop widths with no page overflow.
- Added `gtm-snippets/blog-reading.html` through the existing startup injection for future article styling and an idempotent desktop Blog menu link. Existing mobile-drawer/footer links remain; the header observer restores Blog after the current navigation script redraws it. Scoped article styles hide the unrelated product purchase bar. No compiled UI files edited, no API_BASE or catalogue writes.
- API build passes. Lint remains blocked by the existing all-files-ignored ESLint configuration. Live article content is updated; shared styling and the desktop menu require safe pull, API rebuild and restart on the VPS.

## SEO nginx fallback alignment (2026-10-26)

- Reviewed the user's actual www nginx configuration: core/product pages use the existing document renderer, but private/unknown routes use static index.html and bypass the prepared noindex/404 middleware.
- Updated the existing nginx template/installer to send the generic document fallback through a named Nest proxy, add query-preserving homepage alias redirects, and remove the server-wide Angular 404 replacement. Preserve existing document routes, SSL, gzip, assets/cache, catalogue and feed behavior. The installer already backs up config, validates before reload and restores originals on validation/reload failure. Private/API host configs keep their existing policy; server.amolbooks.com is untouched.
- Python regression checks pass for the legacy fixture and the complete user-supplied active storefront config, including repeat installation, named fallback uniqueness, preserved unrelated routes and real missing-asset 404 configuration. Local routing checks and API build pass; lint remains blocked by the existing ignored-files configuration. A local nginx executable is unavailable; actual nginx syntax validation is performed by the installer on the VPS before reload.
- Prepared as a focused follow-up on the Sunday branch. Deployment sequence is safe pull, API build, nginx installer, then API restart. Production is not changed by this local work; verify live private-page headers, aliases, unknown 404s, products, assets and checkout afterward.

## SEO audit repair on Sunday rollback (2026-10-26)

- Continued the SEO repair in this authoritative checkout on `codex/rollback-sunday-20260927`. The initial edits in the separate prod-release checkout are not a release source; its unrelated work and previous draft remain untouched.
- Adapted the fix to the existing Sunday `StorefrontDocumentService` and pure product SEO renderer instead of copying the older branch's crawler/bootstrap changes. Preserve all current metadata, approved-review, related-book, title-sync and performance work.
- Added host-scoped routing before the local storefront fallback: redirect API-host storefront documents to canonical www, consolidate `/home/` and `/index.html`, return real unknown-route 404/noindex responses, mark private frontend documents noindex, and correct canonical response HTML. Preserve API/assets/uploads/admin hosts and POST requests. Allow private frontend crawling in robots.txt so Google can see noindex.
- Product JSON-LD now prefers the saved book-specific SEO description over a potentially copied catalogue summary, strips Markdown emphasis, and retains the full stored summary in the visible fallback for separate factual catalogue review. Added a focused Barakah Effect regression to the existing metadata checks.
- API build, focused routing/metadata checks and existing renderer/HTTP checks pass. Lint remains blocked by the existing all-files-ignored configuration. No compiled storefront/admin files were hand-edited; pre-existing user changes are preserved.
- Prepared for a focused commit/push on the Sunday branch; production remains undeployed. SSH to root and amolbooks users at the supplied VPS host rejected the available key. Production nginx/API-host redirects, fallback handling, rate limiting and individual GSC error examples still need live inspection/verification; current prepared Express routing only applies to traffic that reaches Nest. No production data or Search Console settings changed. Deploy a focused Sunday release via `scripts/vps-safe-pull.sh` after access is restored.

## Mobile bottom bar and Core Web Vitals follow-up (2026-10-18)

- Reproduced the reported missing navigation icons: the earlier accessibility patch made the bar white while native CSS/SVG icons stayed white. Restored a dark green background with explicitly white labels/icons/links, retaining the existing SVG replacements, click selectors, layout and mobile sizing. This was a color regression; icons were already present.
- Added focused regression proof at 375, 390 and 430px with external font requests blocked. It reproduces white-on-white icons before the fix and verifies all four SVGs, contrasting background/labels and Angular redraws afterward.
- Report p3vpeiqndv shows historical field LCP 5s and CLS 0.3 over the previous 28 days, versus lab CLS 0.039 and still-slow lab LCP 8.8s. The Core Web Vitals field assessment is not fixed or passed merely by deploying code; it needs good real-user measurements. Original Angular bootstrap/vendor cost remains material, and the user's no-change instruction for server.amolbooks.com remains in force.
- Reduced the icon-font path in that report from about 254KiB to 6176 bytes of local WOFF2 subsets covering storefront classes/common social icons. Unicode ranges retain the vendor face for unlisted characters, with a CDN URL fallback if local fonts fail. Preserve font license metadata and include the upstream Font Awesome 6.2.0 license. No runtime dependency; regeneration uses temporary FontTools/Brotli tooling and official upstream TTF/CSS files.
- Runtime browser checks verify small-font use despite the late vendor stylesheet and actual fallback loading for an unlisted character. API build and focused checks pass; lint remains blocked by existing ignored-file config. Source changes are limited to snippets, font assets and checks; compiled UI/admin bundles are not hand-edited or staged.

## PageSpeed live verification (2026-10-18)

- First-paint follow-up c0f8f255 is deployed. Live font returns 200 with 87,976 bytes; homepage emits two responsive preload hints matching the actual first covers. Product/cart/home endpoints remain healthy and storefront screenshot confirms correct Bengali shaping and artwork.
- Final fresh mobile audit: https://pagespeed.web.dev/analysis/https-amolbooks-com/78hpo5tbwr?form_factor=mobile — performance 55, accessibility 97, best practices 96, SEO 100; FCP 5.0s, LCP 7.1s, TBT 300ms, Speed Index 5.7s, CLS 0.04. Original supplied report was 43 / 78 / 88 / 85 with FCP 7.0s, LCP 10.9s and Speed Index 17.4s. PSI resolved the new run to canonical www; lab variability and redirect handling mean this is not a controlled attribution experiment. Rolling 28-day field data will not update immediately.
- The new audit exposed a hydration race in the accessibility patch: an initially empty footer destination stayed aria-hidden after Angular populated href. Valid destinations now clear aria-hidden, and href changes trigger repair. Chrome regression covers the delayed empty-to-YouTube transition. This focused follow-up does not claim a new accessibility score before rerunning the audit.
- User explicitly requested leaving server.amolbooks.com unchanged. Its Tagioo loader transferred about 475,715 bytes without Content-Encoding in a GET probe and is not configured on this VPS. Further vendor/Angular bundle work and unused CSS are unresolved; original compiled storefront/admin bundles remain untouched. No claim that every PageSpeed warning is fixed.
- Deployment uses safe pull and saved code/upload snapshots. Nginx validation passes with existing duplicate-host warnings; only the Amol Books API process was restarted. Lint is still blocked by existing config, while API build and focused checks pass.

## PageSpeed first-paint follow-up (2026-10-18)

- Deployed bbbb358e through safe pull, rebuilt and restarted only amolbooks-api. Nginx now proxies /storefront-catalog/ to Nest and caches WebP/AVIF. Live catalogue returns 104 products as JSON; sampled cover shrank from 34,974 to 9,880 bytes. Code/nginx rollback snapshot: /home/amolbooks/source-snapshots/pagespeed-20261018-213247. Uploads have a separate safe-pull snapshot.
- Fresh mobile audit 37jv2ahujg: performance 37, accessibility 97, best practices 92, SEO 100. Main-thread work fell from 9.8s to 5.7s and product injection CPU from 1686ms to 92ms, but TBT increased and first render remains slow. Image opportunity fell from 563KiB to 68KiB; font-display and non-composited animation warnings disappeared. This is not an improved performance score.
- Follow-up: losslessly converted the existing 247,356-byte Bengali TTF to an 87,976-byte WOFF2, retaining all 427 codepoints. A hashed public asset replaces the font through the injected stylesheet. FontTools/Brotli were used in a temporary virtualenv only; no runtime dependency or compiled UI edits.
- Added dynamic responsive preloads for the two current best-selling published/in-stock homepage covers through the existing cached product reader. Hints match homepage srcset/sizes and fail open; they avoid waiting for Angular before requesting LCP artwork. Existing no-JS fallback/product metadata remain intact.
- API build, real-Nest document HTTP checks, SEO/navigation and runtime/browser checks pass. Lint remains blocked by the existing ignored-files config. Deployment and a second fresh audit will verify this follow-up.

## Production PageSpeed fixes (2026-10-18)

- Continued the PageSpeed work in the authoritative Sunday checkout, preserving the existing commerce bridge and unpublished review-video fix. The original chat checkout differs substantially from production and must not be deployed wholesale.
- Added responsive 320/640px homepage covers and 160/320px header logos through a fixed-size, local-file-only WebP endpoint. Four conversion workers queue normal shelf bursts; input pixels, pending jobs and cached bytes/entries are bounded. Original images recover on derivative failures; uploads are never rewritten. First shelf covers load eagerly.
- Enabled the existing allowlisted catalogue proxy for the production storefront and remapped Angular/homepage catalogue reads. Production nginx currently sends /storefront-catalog/ to the SPA fallback; deploy requires a prefix proxy to Nest. API_BASE is same-origin /storefront-catalog on production/local storefronts; other hosts retain https://apisub.amolbooks.com/api.
- Fixed repeated body scans and unchanged cart-badge writes. Focused Chrome fixture reproduces nine whole-body scans in 1.2s before the patch and one after; new content still receives brand replacement while scripts/data/textarea content stays untouched. Homepage mutation updates are batched and route polling avoids rescanning unchanged pages.
- Added icon font swap, compositor-only transitions, reduced-motion support, accessibility repairs and a main landmark. Document processing removes a known broken banner preload and prevents a duplicate standalone Ads library load after GTM is ready, preserving configuration/conversion commands and the fallback.
- Verified API build, focused image/browser/runtime checks and existing homepage, catalogue, product/cart and detail checks. Lint remains blocked by the pre-existing all-files-ignored ESLint config. No compiled UI/admin files are hand-edited or staged.
- VPS inspection confirms the canonical redirect is already an nginx return, measured at about 30ms internally and 86ms through Cloudflare; the old report's 7.1s delay was not reproduced. All resources in its cache-lifetime warning are third-party owned. Original Angular tree-shaking, vendor cache headers and active GTM configuration cannot be fixed by changing nginx asset TTLs. See scripts/PAGESPEED.md for remaining constraints.

## Product review YouTube embeds (2026-10-18)

- Confirmed the Dua Bishwokosh record stores a youtu.be share URL and the compiled Angular safeUrl pipe passes it straight into an iframe. It redirects to the watch page, which returns X-Frame-Options SAMEORIGIN. YouTube oEmbed confirms the video exists and supports embedding.
- Added `gtm-snippets/product-review-video.html` through the existing storefront injection. On product routes, recognized YouTube share/watch/shorts/live links become canonical embed URLs; existing embed parameters and unrelated hosts/frames remain untouched. Dynamic iframe/src changes are handled and the iframe sends an origin referrer for YouTube compatibility. No API_BASE is used. No compiled UI/admin edits or catalogue writes.
- Verification: desktop/mobile browser regression checks pass for the reported URL, supported forms, existing embeds, invalid IDs/lookalike hosts, delayed iframe changes and SPA route changes. API build passes. Lint remains blocked by existing ignored-files configuration. Not deployed; local changes are on the Sunday rollback worktree.

## Verified ISBN updates and deployment status (2026-10-18)

- Saved 29 researched ISBNs through the signed-in production admin; checked ISBN-13 checksums and read back each live record. See `docs/isbn-updates-2026-10-18.json` for product IDs, prior/new values and verification results. Read-back also found that the compiled admin normalized one embedded author snapshot on “মনের মতো সালাত”, dropping its embedded image/description while preserving author ID/name/slug. This requires a narrow restoration; the original snapshot remains in `/tmp/amol-isbn-live-records.json`. Remaining 68 lookups are deferred at the user's request; no guessed identifiers or component ISBNs assigned to bundles. No application source or compiled files changed for these data updates.
- Production sampling still returns the earlier Product/Book schema without the enhanced publisher, bookEdition, inLanguage and numberOfPages fields. Metadata enhancement commit `a9a4b748` is pushed on the Sunday branch but not confirmed deployed; safe pull, API rebuild and restart are still required. Newly saved ISBNs already appear in live schema. No Google ranking or catalogue-wide indexing claim.

## Product metadata improvements and catalogue audit (2026-10-18)

- Completed a read-only audit of all 104 current sitemap product records. Saved the records and a review summary under `docs/seo-catalogue-audit-2026-10-18.*`; missing fields are flags, not automatic corrections. Preserved the store's edition facts, including its Amol Books Productive Muslim edition. Flagged 97 absent ISBNs and four ambiguous comma-separated ISBN lists for factual review; no catalogue writes or competitor metadata copies.
- Titles: useful custom SEO titles remain intact; name-only/default titles gain available English-name/author context. Remove an existing trailing Amolbooks suffix before adding one final suffix. Title synchronization and GA4 encoding remain unchanged.
- Descriptions/content: keep concise custom descriptions, shorten long values on sentence/word boundaries, and retain the complete stored book summary in initial HTML and JSON-LD. HTML/JSON output escapes untrusted content.
- Book schema: emit stored publisher, bookEdition, language codes and positive integer page counts; validate single ISBN checksums and omit uncertain/invalid values. Ratings are derived from this product's approved 1–5 reviews instead of stale cached averages; add a supporting review lookup index and show the same aggregate in initial HTML.
- Crawlable links: author detail routes and existing publisher/category filter URLs, catalogue navigation, and up to four published books matching stored authors/categories, sorted by recorded sales. Existing canonical URL, stock and discounted-price rules are retained. Extracted the renderer to a small pure utility so these rules have focused checks; no compiled storefront/admin files were hand-edited.
- Validation: API build, focused metadata tests, actual disposable-MongoDB approval/related-product filtering tests, existing SEO renderer/HTTP tests and title/GA4 encoding regressions pass. Desktop/mobile Chrome previews using the real Productive Muslim catalogue record show the stored 2026/256-page edition, author-rich stable title, no fallback flash/overflow or JavaScript errors, and one matching GA4 page view. Lint remains blocked by the existing ignored-glob configuration.
- Prepared for the authoritative Sunday rollback branch. Production is not changed until safe pull, API rebuild and restart. Missing ISBN/edition/author corrections remain dependent on verified book facts; the notebook's absent book identifiers are not errors.

## GA4 title space-encoding correction (2026-10-18)

- Reproduced the reported literal-plus titles in a production homepage page-view request. The previous title bridge used URLSearchParams setters/serialization, turning spaces into form-encoded `+`; inspecting requests with URLSearchParams hid that defect by translating plus back into spaces during verification.
- Replaced only the raw `dt` query/body field using encodeURIComponent so spaces are `%20`, literal plus signs remain `%2B`, percent signs remain `%25`, and unrelated parameters retain their original bytes. The title authority, metadata waits and exactly-once forwarding behavior are unchanged.
- Added a failing-before/fixed-after raw percent-decoding regression assertion plus body/query checks for Bengali text, literal plus/percent characters and preservation of other fields. API build, title-sync, SEO renderer/SPA and HTTP tests pass; lint remains blocked by the existing ignored-glob configuration. Chrome response-patch previews for the live homepage and product each show exactly one intercepted GA4 page view with `%20` spaces, no literal `+`, and a percent-decoded title matching document.title. No production analytics settings were modified.
- Corrective patch is on the authoritative Sunday rollback branch; requires safe pull, API rebuild and restart. Already-recorded incorrect Analytics titles cannot be rewritten by the patch.

## Stable SEO and analytics page titles (2026-10-18)

- Continued on the authoritative Sunday rollback branch. Production investigation confirmed server-rendered descriptive titles were overwritten by Angular's shorter titles, while existing GA4 page views sometimes collected the earlier format and sometimes the later format.
- Made the current server SEO title authoritative for the rendered document and managed history routes. Angular title assignments and direct title-node changes cannot replace it once known; unsupported routes such as cart/checkout retain Angular ownership. Navigation revision checks still reject stale metadata responses.
- Existing GA4 fetch/sendBeacon page-view requests receive the authoritative title for their own URL. While route metadata is pending, those requests wait at most 1.5 seconds and then fail open; no new page-view events or retries are introduced. Purchase/unrelated requests and batched payloads are untouched. Background/page-exit beacons are not held. Encoded spaces and literal-percent book slugs match correctly.
- Validation: API build, focused title-sync checks, existing SEO renderer/SPA-race checks and real Nest HTTP checks pass. Tests cover title writes, history changes, fetch/beacon requests, exactly-once forwarding, literal-percent URLs, body/query title fields, failed/late metadata and cart title ownership. A Chrome preview patched only the browser response with the new script: homepage and product each retained one descriptive title and emitted one GA4 page view with that title; history navigation and Back retained correct titles, with no JavaScript errors. Analytics collection was intercepted during this preview. Lint remains blocked by the existing ignored-glob configuration.
- No compiled storefront/admin files were hand-edited and no production settings were changed. Deployment requires the Sunday branch safe pull, API rebuild and restart. Historical Analytics title rows remain unchanged; metadata failure/timeouts preserve existing delivery rather than dropping page views.

## SEO fallback visibility refinement (2026-10-17)

- Continued in the authoritative `codex/rollback-sunday-20260927` worktree. Current production product sampling confirms the previously deployed snippet hides the article, but that rule relies on `ng-version` timing and only matches article-shaped product content; core and package fallback shapes were uncovered.
- Moved suppression to `StorefrontDocumentService`, which wraps the exact initial server content in `#amol-seo-fallback` and includes its JavaScript-conditional hiding rule in the same response. The wrapper stays hidden regardless of early Angular attributes and disappears when Angular replaces its host contents. Without JavaScript the initial content remains readable. Metadata, canonical URLs, JSON-LD and catalogue links remain in the response.
- Removed the redundant startup GTM snippet and its registration. No API_BASE or compiled storefront/admin source changes. This supersedes the earlier product-only startup snippet.
- Validation: API build, desktop/mobile Chrome visibility tests (including early ng-version, delayed render, core/package shapes and JavaScript disabled), renderer/slug/SEO metadata/SPA tests, real Nest HTTP routing checks and diff whitespace checks pass. Lint remains blocked by the existing all-files-ignored configuration.
- Production was inspected read-only. Deploy this refinement through `AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh`, rebuild API and restart `amolbooks-api`.

## SEO release completion checks (2026-10-17)

- Added private-host HTML exclusion to the reviewed nginx installer for both apisub and adminsub. Uses a content-type map so product images remain indexable, preserves server security-header inheritance, and repeats the directive only in locations already defining their own headers. Private robots responses permit recrawling and stop advertising the old API sitemap. All three virtual hosts are prepared and backed up before modification; failed validation/reload restores all originals.
- Preserved ordinary trailing-slash product/package URLs while retaining exact database slugs containing a slash. Added a real isolated Nest HTTP check proving prefix/version-neutral routing, the root document endpoint, encoded percent/slash decoding and real missing-book 404 responses, without a database.
- Expanded live verification with `--private` for API/admin HTML, robots directives and a representative public book cover. Updated deployment instructions for the complete installer.
- Release verification: API build passes; API lint remains blocked by the existing ignored glob. Renderer/SPA metadata, real Nest HTTP, nginx inheritance/idempotence/rollback preparation checks pass. Both supplied production private-host configurations pass the installer checks. Read-only release preview using the live catalogue and metadata endpoints passes 113 checks covering sitemap/core HTML and all 103 books/four packages. The first preview run encountered intermittent upstream 404s; a complete repeat passed without a code change. This preview does not confirm production deployment or Google's indexing decision. All unrelated compiled/source changes remain uncommitted.

## Search Console canonical/indexing repair (2026-10-17)

- Worked in the authoritative Sunday rollback checkout on `codex/rollback-sunday-20260927`. Read the signed-in Search Console property: the homepage is excluded as an alternate declaring `https://apisub.amolbooks.com/`; the last stored crawl of `tinii-amar-rob-2-98` was August 31 with a homepage canonical and Google selecting `poro-3-85` as canonical. This is evidence of duplicate-page signals, not proof of a penalty. Google's live book test now reports available/indexable with valid Product/Merchant/Breadcrumb items; its indexing request was accepted into the priority crawl queue.
- Audited all 115 live sitemap URLs: 103 products, four packages and eight core pages. Two product links fail (a literal percent and a slash embedded in stored slugs); core and package URLs still inherit the homepage canonical. Encoded both product path components correctly in the sitemap, preserving the exact database slug rather than renaming products.
- Added a server-rendered document endpoint that reuses existing product/package renderers and the existing Angular shell, replaces conflicting metadata, and inserts real initial content inside app-root. Visitors and crawlers receive the same document; Angular boots normally. Homepage and book listing provide crawlable links to every published book. Metadata refreshes on Angular history navigation, clears stale Product data on unrelated routes, and ignores stale fetch responses. Missing product/package responses preserve real HTTP errors/noindex. No compiled storefront/admin files were manually edited.
- Replaced the crawler-only nginx example with same-document routes and a backed-up installer tested against the supplied active virtual host. Retains existing SSL, uploads, feed and generic fallback; includes IPv6 listeners to stop the legacy uisub host winning IPv6 routing. Validates before reload and restores the original on failure. Node 18+ live check now detects malformed sitemap escaping, visitor canonical/content errors, and optionally all detail URLs (`--all`).
- Verification: API build passes (existing TypeScript deprecation warnings); document/slug/404/escaping/SPA metadata race checks and nginx merge/idempotence/ambiguity checks pass. Browser preview boots the native book page with image, price, stock, Buy Now and Add to Cart. Lint remains blocked by the repository's ignored-glob configuration. Initial bot-only repair is live; this broader repair still needs API rebuild/restart plus the reviewed nginx installer and Cloudflare HTML cache purge. Direct SSH authentication is unavailable and the computer-use tool refuses Terminal access.

## Public SEO routing diagnosis (2026-10-17)

- Confirmed the live API already returns canonical storefront sitemap URLs and product-specific HTML for `tinii-amar-rob-2-98`, including Bengali/English title and BDT Product structured data. The public `www` host still serves the 2024 API-host sitemap and homepage metadata/canonical to Googlebot. The production nginx routing is the remaining blocker; no catalogue/database edits are needed.
- Added `scripts/check-live-seo.cjs`, a read-only check for public robots, canonical sitemap/book inclusion, crawler title/heading/canonical and Product offers. All three checks pass against the live API routes; all three fail against the public storefront, reproducing the incident.
- Added User-Agent cache variation to the existing nginx example and an operational runbook in `scripts/SEO_DEPLOY.md`. No compiled storefront/admin files were edited. Production SSH host/user requested because no SSH alias is configured; nginx changes remain pending access. Search Console is already configured and the sitemap submitted (43 discovered pages); reprocessing and book URL inspection remain pending the live fix.
- Validation: API build passes; focused diff whitespace checks pass. Lint remains blocked by the existing all-files-ignored configuration.

## Matching compact purchase bar (2026-10-08)

- Mobile sticky Buy Now/Add to Cart bar uses the same 52px base height as bottom navigation, with 44px buttons and device safe-area padding. API_BASE unchanged.

## Shorter mobile bottom navigation (2026-10-08)

- Reduced bottom navigation padding, SVG icons and label size below 768px. Retains 44px minimum tap targets and device bottom safe-area padding. Verified at 465px: bar height reduced from about 66px to 52px. Product snippet checks pass. API_BASE unchanged.

## Three-line author preview (2026-10-08)

- Collapsed author biography now clamps to three lines on desktop and mobile. Existing see-more/less control reveals the full biography; book summary behavior and API_BASE unchanged.

## Compact mobile reviews and embedded stars (2026-10-08)

- Shared desktop card styling with mobile: inline name/verification, tighter body spacing, 12px card gap and reduced mobile padding. Review ratings and verification stars now use inline SVG instead of the Font Awesome font; five-star scores retain filled/outline states. API_BASE unchanged. Verified at 492px: first two cards are 240px/128px tall with 12px gaps and five embedded SVG stars each. Focused checks and API build pass; lint remains blocked by the existing ignored-files configuration.

## Compact desktop product cards (2026-10-08)

- Desktop delivery estimate now uses a 460px maximum width, smaller truck icon and tighter padding/type; still shrinks within its parent.
- Desktop reviews use a centered 920px reading width, tighter card spacing, inline name/verification, smaller stars and thumbnails, and a subtle green-tinted surface. Verified at 1456px and 492px: desktop delivery width is 460px and first review height is 226px; mobile retains its existing spacing. Snippet checks/API build pass; lint remains blocked by existing ignored-files configuration. Mobile styles are unchanged. API_BASE remains https://apisub.amolbooks.com/api.

# CURRENT_WORK

## Security fixes on authoritative Sunday branch (2026-10-17)

- Applied only the admin signup, password recovery and startup-flash changes from the mistakenly pushed release-branch commit. No release-branch merge or unrelated changes. All further work must use this Sunday rollback worktree and `codex/rollback-sunday-20260927` as required by AGENTS.md. Deploy using `AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh`, then rebuild in `api/` and restart `amolbooks-api`.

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




## Converted review image URL repair (2026-10-08)

- Confirmed the reported review stores a JPEG URL returning 404 while its corresponding WebP returns 200 image/webp. Converted v2 uploads now return the actual WebP filename alongside their URL.
- Review upload bridge maps legacy filenames to the returned URL before submission; preview/review images retry the converted WebP when an old JPEG/PNG path fails. Gallery links follow the recovered image. No review content or uploaded files are deleted; production API remains https://apisub.amolbooks.com/api.

- Verification: local converted upload returns a matching WebP filename and serves image/webp; browser confirms the existing review thumbnail and enlarged photo load (300px). Focused snippet checks and API build pass. API lint remains blocked by the existing all-files-ignored ESLint configuration. No test review was published.

## Show more reviews (2026-10-08)

- Replaced numbered review pages with Show more reviews. Starts with five, reveals five more beneath the existing reviews per click, and hides the button when all reviews are visible. New product routes reset to five; profile photos remain hidden and review attachments/replies stay available. API_BASE unchanged. Local browser verifies 5 → 10 → 15 → 18 visible reviews and the button disappearing at the end; focused checks pass. Lint remains blocked by the existing ignored-glob configuration.

## Product delivery date estimate (2026-10-08)

- Desktop/tablet uses slightly larger text, icon and padding; the card follows its product column width with wrapping text.
- Reduced the estimate card padding, truck icon and text spacing for a compact layout.
- Added a bordered সম্ভাব্য ডেলিভারি card immediately below the product price with an inline truck icon and Bengali date/weekday lines matching the supplied reference. Uses 2 calendar days inside Dhaka and 4 outside, based on Bangladesh time, refreshing as the date changes. Out-of-stock products omit the estimate. Browser verification confirms expected October 10/12 dates and no mobile overflow; date tests cover Dhaka midnight/year rollover and API build passes. Lint remains blocked by the existing ignored-glob configuration. No holiday/cutoff rules or API changes; existing production API_BASE remains https://apisub.amolbooks.com/api.

## Reset-password placeholder (2026-10-08)

- Set the reset-password mobile field placeholder to আপনার মোবাইল নম্বর দিন through the existing auth snippet. Input handling and API routing remain unchanged.

## Google sign-in temporarily hidden (2026-10-08)

- Hide the Google/Gmail sign-in option and adjacent অথবা divider on customer login and registration through the existing google-auth GTM snippet. Password login and registration remain available; the existing identity loader remains compatible with compiled auth components. No API_BASE changes. Local browser confirms Google and divider hidden with password login visible; API build passes. Lint remains blocked by the existing ignored-glob configuration.

## Immediate product rating stars (2026-10-08)

- Replaced product-heading rating star glyphs with embedded SVG backgrounds in the existing GTM snippet, removing their dependency on the Font Awesome download. Full, half and empty stars retain their original state; score and review counts remain unchanged. API_BASE routing is unchanged. Local browser confirms all five stars use embedded SVG and suppress font glyphs; focused checks pass. Lint remains blocked by the existing ignored-glob configuration.

## Collapsible author biography (2026-10-08)

- The author toggle spans the card grid and keeps its label on one line.
- Reused the summary expand/collapse control for long author biographies in the product-detail GTM snippet. Descriptions start at a 14rem preview with আরও দেখুন / কম দেখুন and accessible expanded state; short biographies remain fully visible. Local browser expand/collapse, product-detail checks and API build pass; lint remains blocked by the existing ignored-glob configuration. API routing stays unchanged (production https://apisub.amolbooks.com/api).

## Review pagination rendering correction (2026-10-08)

- Live browser inspection revealed Angular hardcodes `allReviews.slice(0,5)`, so fetching all reviews alone left five DOM cards and an empty pager. The snippet now builds the complete list from approved API records using the native card template, hides the truncated native list, and paginates the injected cards. Review text/names/replies use safe text insertion; review attachments remain supported.
- Browser fixture reproducing five native cards plus 18 API records confirms four numbered buttons, five reviews on page 1, and reviews 16–18 after clicking page 4. Focused checks and API build pass; lint remains blocked by the existing ignored-glob configuration. Production deployment remains pending.

## Review pagination (2026-10-08)

- Load all approved product reviews and show five native cards per page with numbered controls; hide reviewer profile photos while preserving review attachments and replies. Homepage queries remain unchanged.
- Production review API remains https://apisub.amolbooks.com/api. Focused reliability and 18-review pagination checks pass; rebuild the API on the VPS before restarting to avoid stale compiled Customer Manager dependencies.

## Customer delivery ratio and purchased-book search (2026-10-06)

- Added each customer's delivered/total recorded order ratio and percentage to the customer table and details panel. Total includes pending, cancelled, refunded, returned and partial orders; spending, purchased-book filters, dates, addresses and delivered-history eligibility remain based on delivered orders. Order creation refreshes the ratio after success.
- Added a protected purchased-title search endpoint and suggestions as staff type in the Purchased book/package filter. Suggestions are deduplicated from delivered-order snapshots, including titles no longer in the catalog; selecting/typing a title and applying filters narrows the customer list. Sales Man access is retained.
- Verification: API build and isolated MongoDB/HTTP/browser checks pass, including normalized phone grouping with 3 delivered out of 8 recorded orders, unchanged delivered-only totals, saved order creation, title suggestions, filter/reset behavior and responsive layouts. Lint remains blocked by the existing all-files-ignored configuration. Production API base remains `https://apisub.amolbooks.com`.

## Customer Manager seven-day filter (2026-10-06)

- Added “Over 7 days ago” to Last purchase, using the existing server-side days filter. Production API base remains `https://apisub.amolbooks.com`. API build, served-page verification and whitespace checks pass; lint remains blocked by the existing all-files-ignored configuration.

## Customer Manager repeat orders and follow-up totals (2026-10-06)

- Added customer address/city to the customer list and details drawer, taken from the latest delivered order, plus a Create Order dialog prefilled with name, normalized phone, email, address, city, payment type and previous delivery charge. Staff can review/edit delivery details, search the real catalog, add products and quantities, and create the order without re-entering customer information.
- Added protected Sales Man/Admin/Super Admin catalog-search and order-creation endpoints. The new flow reuses the existing catalog-priced manual-order service and normal Order collection, so created orders appear as unpaid/Pending in Amolbooks Orders with the existing stock, invoice and background processing. Phone/WhatsApp source is preserved; the existing AI flow keeps its WhatsApp default.
- Server-side validation rejects missing addresses, empty/invalid items, quantities and delivery charges; client prices/status/customer phone cannot override the server values. Each draft has an idempotent request ID and locked submission controls to prevent duplicate orders on retries.
- Added a clickable Customers followed up summary and Already followed up filter. Counts unique delivered customers with at least one saved contact log, including no-answer attempts and opted-out customers; repeated contact logs count once. Order creation does not automatically log a follow-up. Contact history remains explicit.
- Verification: API build and isolated MongoDB/HTTP/browser checks pass, including Sales Man creation and denied roles, saved-address prefill, current catalog discounts, order persistence in the real schema, pending/unpaid status, stock and sales-counter changes only once on retry, follow-up counts, and dialog layouts at 320/390/768/1440px. Lint is still blocked by the existing all-files-ignored configuration. No real customer orders or external messages were created during testing.
- Local dev server now runs from the authoritative Sunday rollback worktree on port 3000. Production API base remains `https://apisub.amolbooks.com`; localhost uses its own origin. Deployment requires a safe pull, API build and process restart.

## Customer Manager (2026-10-06)

- Added the purple Customer Manager design as a tracked custom page at `gtm-snippets/customer-manager.html`, served at `/upload/static/customer-manager.html`; the existing order sidebar receives its link at response time. Runtime uploads and compiled admin/storefront files are not edited.
- Added a focused NestJS module with protected, paginated customer summaries, delivered order history and persistent contact logs. Super Admin, Admin and Sales Man can read and save; unauthenticated users and unrelated roles are denied. Staff identity comes from the verified JWT.
- Groups Bangladesh phone variants (including Bengali digits and international prefixes) into one customer; excludes invalid phones, pending/cancelled/refunded/returned/partial deliveries. Filters include books/packages, category snapshots with current-catalog fallback, total spending, individual order value, purchase age, frequency and contact status.
- Provides Call/WhatsApp actions, editable Bengali templates, outcome/channel/notes and optional follow-up dates in Asia/Dhaka. Opening WhatsApp does not send or log automatically. Don't-contact customers are excluded from outreach lists and their contact actions are disabled.
- Page uses existing `co_admin_token` login and production API base `https://apisub.amolbooks.com`; localhost uses its own origin. No external messages were sent.
- Validation: API build and isolated MongoDB/HTTP checks pass for grouping, delivered-only totals, filters, pagination, contact persistence, input validation, opt-out, authenticated staff attribution and allowed/denied roles. Browser checks cover Sales Man visibility, safe text rendering, contact save/history, filter/reset interactions, and 320/390/768/1024/1440px layouts without document overflow. Lint remains blocked by the existing all-files-ignored ESLint configuration.
- Deployment pending: use `scripts/vps-safe-pull.sh`, rebuild the API and restart its process. The page source stays outside `api/upload`, so the safe pull includes it. No new dependency or data migration is required.

## FraudSpy key rotation (2026-10-06)

- Replaced the FraudSpy fallback API key in backend configuration and its tracked compiled output; preserved the existing FRAUDSPY_API_KEY environment override. No key is included in this log.
- Verification: API build and diff whitespace check pass. Lint remains blocked by the existing all-files-ignored ESLint configuration.

## Cart quantity display and gift stability (2026-10-05)

- Synchronize native quantity inputs from saved guest/authenticated cart quantities; keep decrement disabled at one.
- Preserve the gift row during local paid-row rebuilds and avoid resetting its image source on every repair. Use complete cart product data for gift eligibility instead of transient Angular totals.
- Verification: quantity increase/decrease and minimum-one regression checks, gift repair assertions, API build, and diff whitespace check pass. Lint remains blocked by the existing all-files-ignored configuration. The available browser cart is empty, so the populated production flow remains unverified.

## Reliable one-tap cart removal (2026-10-05)

- Push verification: cart-state regression check, API build, and diff whitespace check passed; lint remains blocked by the existing all-files-ignored ESLint configuration. Package loading and popup delay were investigated only; no performance fix is included.

- Attached native Angular cart rows, including special-package rows, to the same product-ID-based cart operation handler used by injected rows. The complete 44px trash control now owns the action instead of relying on a click landing on the icon glyph.
- Kept the row locked with immediate visual feedback until the guest or authenticated cart update and UI synchronization finish, preventing missed taps and duplicate requests on slower production connections.
- Prevented the legacy cart migration key from being merged more than once per page; it can no longer restore the final removed product before the page unloads.
- Invalidated in-flight cart hydration and repair requests whenever cart storage changes, preventing an older product fetch from redrawing the final item milliseconds after it was removed.
- Added focused regression checks for native remove ownership, awaited authenticated updates, and confirmed single-tap row removal in the local mobile cart.

## Production cart controls and gift threshold (2026-10-05)

- Applied the horizontal quantity selector and inline SVG remove icon directly to every native cart row, without waiting for a catalogue-name match. The mobile native row now reserves the selector's full three-column width so the minus control cannot be clipped by Angular's flex layout.
- Fixed free-notebook eligibility to parse the isolated cart-summary value. A ৳310 total followed by a title beginning with `500` can no longer be misread as ৳310,500; the notebook is shown only when the subtotal reaches the configured ৳799 threshold.
- Added focused regression checks for native control enhancement and isolated subtotal parsing.

## Special-package cart confirmation restored (2026-10-05)

- Restored the shared product-style cart confirmation dialog after a customer selects `Add to Cart` on a special-package detail page.
- Kept the obsolete legacy cart toast suppressed; the visible dialog now offers both “আরও বই কিনুন” and “অর্ডার সম্পন্ন করতে কার্টে যান”, with the latter opening the cart containing the package.
- Updated the tracked generated storefront asset and its cache-busting hash so the fix is included in the next deployment.
- Verification: the focused special-package browser check confirms the full-width mobile action, visible confirmation dialog, cart navigation, package cart row and total, and Buy Now checkout flow.

## Production cart quantity selector parity (2026-10-05)

- Kept the current localhost cart selector unchanged and applied its compact horizontal `− / quantity / +` presentation to the published Angular cart control on mobile.
- Preserved Angular's native increment/decrement handlers in production; the patch only marks and styles the existing control, including the disabled minimum-quantity state.
- Replaced the production control's Font Awesome plus/minus glyph dependency with immediate CSS text glyphs, preventing the old vertical selector and slow-loading icons from reappearing.
- Updated both the source injection and tracked generated storefront asset. The content-hashed script URL changed from `f19b504a42d8` to `b782a7699539`, so the next safe deployment fetches the new selector instead of using the year-long cached production asset.
- Verification: API build and focused product/cart state checks pass. Local mobile browser verification confirms the existing selector remains a 136px horizontal three-column control with 44px targets and the order `−`, quantity, `+`; `/cart` responds with HTTP 200.

## Special-package SEO repair (2026-10-04)

- Added crawler-rendered HTML for every `/special-package-details/:id` page with a package-specific title, description, canonical URL, Open Graph/Twitter image, real image dimensions, offer price, and semantic package contents instead of inheriting the homepage metadata.
- Added Product/Offer and BreadcrumbList JSON-LD using the package's live price, image, and included books; invalid or missing package IDs return a real `404` with `noindex`.
- Added the offers index and package detail URLs (including offer artwork) to the dynamic sitemap.
- Extended the nginx crawler-routing example so search/social crawlers reach the package metadata endpoint while normal customers continue to receive the Angular page.
- Kept the localhost published-catalogue proxy intact while allowing the new local SEO endpoint to reach Nest directly.
- Verification: `npm run build` passes; focused response assertions confirm the exact package canonical/`og:url`, 1170×658 image metadata, BDT offer price, and Product/Offer/Breadcrumb structured data. Local Atlas does not contain the referenced production package, so a live local request correctly returns `404 noindex`; the renderer was verified with the same production package fields. The repository's existing lint command remains blocked because its configured glob ignores every matching file.

## Special-package conversion redesign (2026-10-01)

- Reworked the deployed rollback branch's offer detail page around the real package saving, offer price, included-book artwork, and immediate purchase actions while preserving the native package cart and checkout handlers.
- Added an API-backed related-offers shelf that excludes the current package and uses real package/product artwork and pricing.
- Added a localhost-only, read-only special-package catalogue proxy so the rollback preview uses published package data without cross-origin failures.
- Replaced the `/offers` carousel below 768px with a full-width stacked offer list while preserving the desktop carousel and every offer link.
- Replaced the package page's inert native-click simulation with the same shared cart storage/API, badge refresh, and checkout pipeline used by product-page actions; both hero and lower controls now read `Add to Cart` and `Buy Now`.
- Fixed cart hydration for package-only and mixed carts: package entries now load their published name, artwork, offer price, quantity, and line total instead of being discarded by the product-only renderer. Guest and authenticated quantity/remove matching now recognizes package IDs too.
- Kept compiled Angular source untouched: all changes remain in the API-served storefront injections.
- Verification: API build, focused redesign check, product cart-state check, and isolated browser purchase check pass. The browser check clicks `Add to Cart`, confirms a valid package cart entry, clicks `Buy Now`, and reaches checkout with the package preserved. Responsive checks confirm vertically stacked offers at 320/375/414px and the carousel retained at 768px. The existing lint command remains blocked because the repository ESLint configuration ignores every file matched by its configured glob.

## Authoritative deployed baseline (2026-10-01)

- All new work must use this Sunday rollback worktree on `codex/rollback-sunday-20260927`.
- Do not continue development from `codex/prod-release-20260926`; that branch is considered corrupted.
- The previous checkout's uncommitted offer-page work remains preserved there but is not part of this deployed baseline and must not be copied automatically.

## Customer and bundle insights (2026-09-30)

- Added a protected `GET /api/order/customer-bundle-insights` report using existing order data only.
- Added an admin sidebar section listing repeat customers, complete multi-item basket patterns, and the top repeated 3–4 book combinations from the last 90 days as advertising bundle suggestions.
- Customer phone numbers are normalized before grouping; cancelled, refunded, returned, and held/trash orders are excluded.
- Added a manual bundle calculator using current product sale/cost prices, proposed bundle price, ad cost, fulfilment cost, and a configurable target margin. Missing cost prices block the viability result instead of being treated as zero.
- The calculator can save its selected books, quantities, name, and selling price as an inactive Special Package draft. The protected endpoint recalculates prices server-side and rejects duplicate/missing books or a price above the current discounted total; publishing remains a separate admin action.
- Bundle calculations use the storefront's effective discounted price (including stored final prices) and display the original price only as a comparison.
- Insights remain read-only until an admin explicitly uses the calculator's Save bundle as draft action; saving does not change orders or product records.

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
- Special-package Add to Cart now reuses the standard product confirmation modal and its cart-page CTA; the lower mobile Add to Cart and Buy Now controls are full width. Verified the lower button opens the modal, the modal navigates to `/cart`, and the package renders there at ৳1,208. `cd api && npm run build`, `git diff --check`, and the focused test-script syntax check pass; lint remains blocked by the existing all-files-ignored ESLint configuration.
- Cart action deduplication: the temporary fallback footer now removes itself after Angular's native footer mounts, leaving one “আরও কিনুন” and one in-card checkout control. Cart remove controls now use an immediate inline SVG instead of the delayed Font Awesome glyph. Verified live with one footer, two rendered remove buttons, and two inline trash SVGs; `cd api && npm run build` passed.
- Cart remove icon refinement: replaced the solid bin with a larger rounded outline matching the supplied reference while retaining the dependency-free inline SVG. Verified the rendered path in the live mobile cart; `cd api && npm run build` passed.
- Desktop cart remove icon: moved the shared remove-control styles out of the phone-only breakpoint, fixing the desktop SVG collapse from 0×0 to 23px inside a 44px accessible button. Verified live at 1024px; `cd api && npm run build` passed.
- Product utility icons: replaced the delayed Font Awesome stock, gift-list, and share glyphs with dependency-free inline SVGs while preserving the native parent controls and stock-green treatment. Live verification found all three rendered SVGs and zero remaining target font icons.
- Mobile bottom navigation icons: embedded dependency-free SVGs inside the existing Home, Catalogue, Cart, and Login Font Awesome elements, preserving the class-based navigation and cart-badge hooks. Live verification found four 25px SVGs with all native labels intact; `cd api && npm run build` passed.
- Special-package PDF reader: added a delegated close-button handler so the visible × remains functional when the dialog DOM is recreated. Verified on `/special-package-details/6ac0b248b1f44997b7cd9a0b` that the dialog opens, the × removes `is-open`, and body scrolling is restored; the focused redesign check and `cd api && npm run build` pass. Lint remains blocked by the existing all-files-ignored ESLint configuration.
- Special-package cart/typography refinement: suppressed both the native cart toast and injected cart modal on package-detail routes while preserving the cart mutation, button feedback, and badge update. Switched book descriptions to the storefront's mapped light Bengali face. Browser verification confirmed Add to Cart changed the badge from 4 to 5 with neither overlay visible and the selected description computed at weight 500; focused checks and the API build pass.
- Cart popular-books add repair: recommendation buttons now upgrade to the same product-ID-backed cart action used by the other injected product shelves after their product data loads. The cart renderer also creates a complete row when the native cart has no existing row to clone, so adding from an empty cart appears immediately without a reload.

## Do NOT touch / be careful

- `ui/dist`, `admin/dist` — compiled artifacts, no source. Don't hand-edit.
- `api/upload/*`, `api/backup/db/*` — runtime data, gitignored. Never track or wipe.
- `api/node_modules/` — never re-track (Linux/Mac native-binary crash history).
- On VPS: never `git clean` / `reset --hard` / `stash -u`; use `scripts/vps-safe-pull.sh`.
- Every `npm install` needs `--legacy-peer-deps`.

## Customer Manager performance — 6 October 2026

- Filters update automatically (400 ms typing debounce); order-product search responds as you type (300 ms). Existing Apply/Search buttons remain. Requests cancel previous work and ignore obsolete results; refresh errors retain loaded rows. Customer selection toggles row highlighting without repainting the table; full histories render only when opened. No external UI libraries added.
- Default list aggregation skips purchase-item arrays and catalog joins when those filters are absent. Detail narrows phone candidates before normalization, scans orders once for counts/history, and loads contacts in parallel. Contact logging validates customer existence without fetching full history. Purchased-book search prefilters matching item names. Phone normalization and delivered-only rules retained.
- API build and isolated Mongo/HTTP/Chrome checks pass, including automatic filtering, sales-role access, mobile layout and repeat-order persistence/stock/idempotency. Optional 10,000-order fixture benchmark: median detail 45→8 ms, list 221→217 ms, category 225→288 ms (local measurements, not production guarantees). Lint still fails because all matching source files are ignored by existing ESLint configuration.

## Book-specific notebook gifts — 11 October 2026 (Sunday rollback)

- Added Productive Muslim → one free Amol Notebook rule, configurable through `/upload/static/book-gift-offers.html` (Admin/SuperAdmin only). Shared gift product and existing spending/two-copy rules are retained; saving an empty book-rule list disables book-specific offers.
- New GTM gift card appears directly below the existing “সম্ভাব্য ডেলিভারি” estimate for qualifying books. SPA navigation removes it elsewhere; notebook metadata refresh avoids stale images. Local API_BASE uses the current host `/api`; published pages use `https://apisub.amolbooks.com/api`.
- Backend order pricing and cart eligibility honor book rules without duplicate notebook gifts. Storefront now honors the saved spending threshold rather than overriding it with 799.
- Initialized nonproduction development offer settings, preserving published legacy offer values. Added missing Productive Muslim and Amol Notebook development catalogue fixtures from public read-only catalogue responses. Previous offer document backed up in ignored `tmp/`. No production settings changed or deployment performed.
- API build passes. Gift eligibility/validation/HTTP role checks, responsive card/admin checks, existing cart-state and product-detail checks pass. Actual localhost Productive Muslim page verified at 320/375/414/768/1440px: card follows delivery estimate, image loads, unrelated book excluded. Lint remains blocked by existing all-files-ignored ESLint configuration.
- Dev server runs from `codex/rollback-sunday-20260927` checkout on port 3001. Existing unrelated working-tree changes preserved.

- Gift card copy updated to “এই বইটি আজকে অর্ডার করলে সাথে পাবেন আকর্ষণীয় ৭২ পৃষ্ঠার এই নোটবুকটি”; notebook link and quantity-specific wording retained.

- Gift card responsiveness now matches the delivery estimate: 14px heading, 13px body, matching padding/breakpoints/460px desktop cap, and compact notebook thumbnail. Existing offer text retained.

- Gift card visibility improved with a warm cream/green background, green edge, compact “ফ্রি উপহার” badge, stronger notebook link and subtle shadow. Responsive layout and small body text preserved; no animation added.

- Enlarged gift notebook thumbnail from 40×52 to 72×92px with less internal padding, preserving small copy and responsive card layout.

- Fixed blank cart gift offer: Sunday cart eligibility referenced an undefined package helper; now checks the existing specialPackage field directly. Included eligibility in the render key so equal-value cart changes refresh the offer correctly.
- Gift row now clones any ordinary cart row, including locally generated rows, rather than requiring an Angular-native row.

## Dua and Rukaiyah production release — 13 December 2026

- Published the reviewed optional Rukaiyah offer and four curated Darul Falah/Sondipon books through `dua-rukaiyah-offer.html`, loaded after the existing Dua landing snippet. The blue inline checkout reuses the real form and existing server-priced COD/EPS order flow, including payment recovery and Purchase deduplication.
- Applied all six review edits: shelf title “আরও কিছু জনপ্রিয় বই”, online payment option, distinct checkout, lightweight Noto Bengali heading subset, blue Arabic text, and removal of the discussion-video section from view. Existing short reels retain their bandwidth/motion guards; publisher metadata and covers load near the shelf.
- Extended only the Dua checkout allowlist for the exact reviewed titles; current server price/stock/delivery validation, idempotency and multiple-copy free delivery remain. Mixed selections on this landing page do not trigger an unadvertised notebook gift. Production API_BASE is `https://apisub.amolbooks.com/api`; localhost/private hosts use the current origin `/api`.
- Validation passed: API build; disposable-Mongo Dua server/browser suite with six-book COD/EPS, lost-response retry, stock failures, paid-return tracking and 320–1440px layouts; shared collection checkout and package/free-delivery regressions; script syntax and focused whitespace checks. No live orders, payments or messages. Lint remains blocked by the existing all-source-files-ignored ESLint configuration.
- Deployment instructions: `gtm-snippets/DUA_RUKAIYAH.md`. Compiled artifacts were restored from a pre-build backup; unrelated local prototype, quick-checkout and campaign work are preserved and excluded from the release. User requested push to `codex/rollback-sunday-20260927`; VPS deployment remains a separate safe-pull/build/restart.

## Rukaiyah add-on: free Amol Notebook — 13 December 2026

- Added the requested notebook offer directly beside the optional Rukaiyah selection: current catalogue value (70 taka), 72 pages, a small lazy image, and one free notebook per order. A confirmed server quote displays “আমল নোটবুক — ফ্রি ✓” in the offer/checkout; removing Rukaiyah removes the gift. Catalogue failure has a retry; unavailable notebooks suspend the offer and disable new additions. API_BASE remains current-origin `/api` locally and `https://apisub.amolbooks.com/api` in production; local catalogue requests use `/storefront-catalog`.
- Dua collection orders containing Rukaiyah now receive exactly one real Amol Notebook gift line with zero regular/unit/sale price, quantity 1, gift flags, image and a cost snapshot. The rule is scoped to this collection, independent of global notebook settings. It validates current notebook publication/stock at quote and checkout and adds no delivery surcharge. Normal gift rules, main-book multiple-copy delivery and existing saved-order retry behavior remain. No production catalogue/settings were changed.
- Validation passed: API build; isolated MongoDB and real-storefront browser checks for pair/all-six selections, notebook quantity across main-book copy counts, no gift without Rukaiyah, gift removal, unchanged totals/delivery, notebook unavailable/unpublished rejection (including no saved order), gift with global offers off, COD/online, lost-response retries, Purchase deduplication and thank-you gift display; responsive 320–1440px layouts; shared free-delivery regression; snippet syntax and whitespace. No live order/payment/message was sent. Lint still fails before analysis because existing ESLint configuration ignores all source files. Restored/hash-verified all 1,942 pre-existing generated files; unrelated local work is preserved.

## Make the notebook upsell visible — 13 December 2026

- Owner reported the notebook message was missing. Inspected the actual live page and the existing port-3012 browser tab: live still served the older landing without the production Rukaiyah overlay, and the local tab still used the previous draft. Earlier branch pushes had not changed those two served surfaces.
- Promoted the gift offer into the main upsell heading (“রুকইয়াহ যোগ করলেই 70 টাকার নোটবুক ফ্রি!”) and included “ফ্রি নোটবুক পাব” directly in the selection label. The hero Order action now scrolls to the optional offer before the checkout form; the offer’s Continue action still opens the form. Catalogue value remains dynamic, and missing/out-of-stock gifts remove the active promise. API hosts and order/payment rules are unchanged.
- Refreshed the existing local preview to use the production base/offer source instead of the stale prototype. Its temporary local server only reads public catalogue/shipping data and calculates preview quotes; all order/payment writes remain rejected, submit is intercepted, external script/connect transports are blocked, and a visible preview notice remains. Browser verified the exact heading, explicit checkbox copy, actual notebook thumbnail, and gift add/remove in the summary. The preview stays open on port 3012. No live orders, payments or deployment were made.
- API build, full isolated Dua server/browser/checkout regression (including new heading/checkbox/hero navigation assertions), syntax and whitespace checks pass; responsive coverage remains 320–1440px. Lint retains the existing all-files-ignored failure. Restored/hash-verified 1,942 pre-existing generated files and preserved unrelated work. Live requires the Sunday safe-pull/build/restart before these changes appear there.

## Amol Bishwokosh headline and SEO title

- Owner requested an exact match between the main headline and SEO title. Set the Amol landing browser/title, server-rendered H1, Open Graph title and Twitter title to “আমল বিশ্বকোষ। ৩৬৫ দিনের আমল একসাথে”, without the old generic collection title or brand suffix. Added an Amol-specific server document branch reusing the product renderer so the landing has its own canonical URL while retaining live product/price/stock/schema facts. Normal catalogue and product-detail titles are unchanged.
- Extended the existing landing metadata protection to Amol so Angular’s generic list tags cannot replace its metadata. Amol snippet API_BASE remains current-origin `/api` locally and `https://apisub.amolbooks.com/api` in production; no product records, checkout or payment logic changed.
- Validation passed: API build; isolated Nest HTTP checks for exact headline/title/social equality, canonical/schema price and navigation out/back with metadata restoration; Amol landing lifecycle checks; shared title/analytics synchronization checks; existing Dua SEO regression; syntax and focused whitespace checks. Lint retains the existing all-source-files-ignored failure. Restored/hash-verified all 1,942 pre-existing generated files and preserved unrelated local work. Live changes require Sunday safe pull, API build and restart; no VPS deployment performed.

## Moner Moto Salat upsell on Amol Bishwokosh — 14 December 2026

- Added an optional, initially unchecked “মনের মতো সালাত” card directly above the Amol landing checkout fields, so the existing Order buttons bring it into view. Copy connects the daily worship routine to concentration in prayer. It displays the current public catalogue price (212 taka), a small lazy cover and working PDF sample. Failed metadata has a retry; unavailable stock disables new selection. Existing Dua Bishwokosh companion remains available.
- Selection adds one Salat book to the same server-priced quote/order, updates item count/total, preserves entered customer details and persists across reloads. Incomplete-order snapshots and COD/online retry requests retain the selected book. Added only this exact slug to the Amol collection allowlist; main Amol stays required, its quantity rules/free delivery remain unchanged, and optional books stay quantity 1. Global gift/checkout/payment behavior is retained; no extra bundle discount or gift is advertised. API_BASE remains current-origin `/api` locally and `https://apisub.amolbooks.com/api` in production; local catalogue uses `/storefront-catalog`.
- Validation passed: API build; disposable MongoDB real-service checks for one/two/three-copy totals, both zones, all three titles, persisted COD/online orders, stock rejection and retries; real Angular/Chrome checks for optional add/remove, preserved fields/reload, existing companion combination, catalog failure/retry, COD, EPS gateway retry, lost-response idempotency, existing cart preservation and 320–1440px fit; existing Amol landing and shared free-delivery checks; syntax/whitespace. Lint retains the existing all-source-files-ignored failure. Restored/hash-verified 1,945 pre-existing generated files and preserved unrelated local work.
- Refreshed the read-only local preview at `http://localhost:3012/product-list?collection=amol-bissokosh#am-checkout`. Browser confirmed real cover/sample, optional selection/removal and current 690+212 book prices. Preview quotes use public reads/local calculations; order/payment writes remain blocked and visibly marked. No live orders, payments, settings changes or VPS deployment were made. Production requires the Sunday safe-pull/build/restart.

## Salat upsell card background — 14 December 2026

- Changed only the Moner Moto Salat card to a warm cream background (#fff3d6) with a gold border and dark text, making it distinct from the cyan checkout. The checkbox row is off-white and selected state pale green. Fixed the sample button’s inherited white text to dark green for readable contrast. Price, copy, selection and checkout behavior are unchanged. API_BASE remains current-origin `/api` locally and `https://apisub.amolbooks.com/api` in production.
- Refreshed the existing browser preview and visually verified the cream card, readable sample link, and working add/remove selection. API build, existing Amol landing checks and whitespace pass; lint retains its existing all-source-files-ignored failure. Restored/hash-verified 1,945 generated files and preserved unrelated work. No new tests, live orders/payments or VPS deployment.
