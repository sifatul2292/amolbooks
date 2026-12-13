# Abdullah Jahangir landing update

Page: `/product-list?collection=abdullah-jahangir`

The collection-only snippet keeps displayed numbers in English, adds the requested
delivery-charge wording and a calculated discount percentage, and places three
silent 4-second loops below the hero. Media and posters load only when visible;
reduced-motion users see posters. The existing collection, checkout, book covers
and discussion video remain owned by their current production widgets.

All three clips total 168,043 bytes; posters add 37,244 bytes. Under simulated
400 kbps / 400 ms latency they started within 3.5 seconds of reaching the row.
The legacy page's cold-load measurement was 25.8 seconds to the offer price;
this release does not remove the existing Angular startup bottleneck.

## Deploy on the VPS

Run from the existing checkout. The helper copies only this collection's snippet,
media and installer. The installer backs up and adds the media route and snippet
entry to the VPS's current `api/src/main.ts`, preserving newer production source.
It refuses an unknown source layout before copying any release files. It leaves
uploads, database files, compiled storefront and full-release marker untouched.

```bash
cd /home/amolbooks &&
git fetch origin codex/jahangir-landing-videos &&
git show origin/codex/jahangir-landing-videos:scripts/vps-safe-pull.sh > /tmp/amolbooks-jahangir-safe-pull.sh &&
AMOL_REPO_ROOT=/home/amolbooks \
AMOL_DEPLOY_BRANCH=codex/jahangir-landing-videos \
AMOL_DEPLOY_SCOPE=jahangir-landing \
bash /tmp/amolbooks-jahangir-safe-pull.sh &&
cd api && npm run build && pm2 restart amolbooks-api
```

Add `--dry-run` to the helper invocation to preview without changing files or
creating snapshots. The actual invocation snapshots uploads and backs up the
original main source under `/home/amolbooks/code-snapshots/`.

After deployment, verify the public page: three loops below the hero, English
digits and the new delivery banner, correct totals after deselecting/reselecting
a book, and no gallery MP4 requests before scrolling. The media URL
`https://apisub.amolbooks.com/api/storefront-assets/abdullah-jahangir/inside-pages.v2.mp4`
should return `video/mp4` and support `Range` requests. The storefront's existing
response-time snippet loader must be active; this release does not edit nginx,
GTM settings or compiled storefront files.

## Checks

`node scripts/check-jahangir-safe-pull.cjs` verifies scoped deployment in an
isolated repository, including production source preservation, backup, dry run,
repeat deployment, missing-media repair and incompatible-source refusal.
API build and snippet syntax pass; the repository's lint command remains blocked
by its pre-existing all-files-ignored configuration.
