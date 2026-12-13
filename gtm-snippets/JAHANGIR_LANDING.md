# Abdullah Jahangir collection polish on Sunday

Page: `/product-list?collection=abdullah-jahangir`

`collection-jahangir-polish.html` displays English digits, highlights the existing
price comparison and calculated discount percentage, and shows the requested
“আজকে অর্ডার করলেই 155 টাকা ডেলিভারি চার্জ সম্পূর্ণ ফ্রি” copy with the six-book
condition. It preserves the existing quote, order, payment and shipping logic.

Three silent 4-second loops appear directly after the hero and before the
discussion video. The six hero covers remain intact. Source cuts, encoding and
provenance are in `assets/abdullah-jahangir/selection.json`. Videos total 168,043
bytes; posters add 37,244 bytes. Both wait until visible; videos pause offscreen
and in background tabs, and reduced-motion users receive posters only.

Sunday's existing `/api/storefront-assets/` route serves these files from
`gtm-snippets/assets/abdullah-jahangir/`. No separate installer, new static route,
deployment scope or compiled storefront edit is needed.

## Deploy

```bash
cd /home/amolbooks &&
AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh &&
cd api && npm run build && pm2 restart amolbooks-api
```

Verify English digits, the full-set delivery banner, three videos below the hero,
and correct totals after deselecting/reselecting a book. Before scrolling, the
gallery must request no MP4s or posters. Media must support byte ranges at
`/api/storefront-assets/abdullah-jahangir/inside-pages.v2.mp4`.

Previously measured on simulated 400 kbps / 400 ms latency: all clips started
within 3.5 seconds of reaching the row. The old native page's cold load still took
25.8 seconds to the offer; these gallery changes do not remove the Angular startup
bottleneck. This is not a production PageSpeed score.
