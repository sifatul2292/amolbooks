# Dua collection with optional Rukaiyah and publisher books

`dua-rukaiyah-offer.html` loads after `dua-book-landing.html` through the API storefront snippet loader. It applies to `/product-list?collection=dua-bishwokosh`; the local draft and preview query parameter are not required in production.

The presentation moves the existing checkout form into the reviewed blue section. It uses the existing server quote, collection checkout, payment status, EPS recovery and analytics code. Rukaiyah is optional and unchecked initially. Four curated publisher books can be added to the same order. Prices, availability, delivery and order totals remain server validated. Adding Rukaiyah to a Dua order automatically includes exactly one free Amol Notebook, independent of global gift settings. Other selections on this landing page do not trigger a notebook. The gift has zero price, no delivery surcharge, and a saved cost snapshot; its current publication/stock is checked during quote and checkout. Existing multiple-copy free delivery rules are unchanged.

The offer includes a small lazy notebook image and current catalogue value/page count. A confirmed quote marks the notebook “ফ্রি ✓” in the order summary; deselecting Rukaiyah removes it. If the notebook is unavailable, the offer is suspended and new Rukaiyah additions are disabled. The shelf metadata and covers load near the shelf. The changed Bengali heading uses a self-hosted 18,420-byte Noto Sans Bengali subset. The discussion video is hidden; the short book reels remain.

`API_BASE` uses the current origin plus `/api` on localhost/private hosts and `https://apisub.amolbooks.com/api` on production. Online payment follows the existing EPS enabled setting; a disabled gateway leaves COD available.

## Deploy the Sunday branch

```bash
cd /home/amolbooks &&
AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh &&
cd api &&
npm run build &&
pm2 restart amolbooks-api
```

## Verification

Build the API, then run `scripts/check-dua-landing.cjs` with Playwright available on `NODE_PATH`. It uses a disposable localhost MongoDB database and simulated payment responses. The suite covers server totals, stock, all six selected titles, COD, EPS retries, lost-response idempotency, paid-return Purchase deduplication, and responsive layouts. It makes no live orders or payments. The original local-only prototype is not part of the deployed snippet list.
