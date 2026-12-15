# Offers landing-page directory

`offers-landing-pages.html` adds six cards to `/offers` above the existing package banners: Amol Bissokosh, Dua Bishwokosh, Abdullah Jahangir, Poro, Sahabi and Seerat/Sunnah. Sahabi uses its canonical `/sahabi-series` route. Other cards retain their existing collection URLs. Artwork comes from the current public production catalogue/landing assets. Cards deliberately omit prices and discount claims, which remain owned by each landing page.

The snippet mounts only inside `app-offers`, survives delayed Angular rendering and SPA route recreation, prevents duplicates, and removes itself on route exit. CSS is scoped to its own section. Package controls, checkout, cart, tracking and landing-page implementation are unchanged. `API_BASE` is `https://apisub.amolbooks.com/api`; it is used for the existing production artwork, with no new API requests for prices or orders.

## Scoped VPS deployment

The new `offer-landings` scope in `scripts/vps-safe-pull.sh` reads just this snippet and the guarded installer from the selected Git ref. It snapshots uploads, backs up any previous snippet and current main.ts, copies the snippet, and adds one loader entry to the **current VPS main.ts**. It does not replace newer deployed application source, switch HEAD or advance the full-release marker.

```bash
cd /home/amolbooks
git fetch origin codex/offers-landing-pages
git show origin/codex/offers-landing-pages:scripts/vps-safe-pull.sh > /tmp/amol-offers-safe-pull.sh
AMOL_REPO_ROOT=/home/amolbooks AMOL_DEPLOY_BRANCH=codex/offers-landing-pages AMOL_DEPLOY_SCOPE=offer-landings bash /tmp/amol-offers-safe-pull.sh --dry-run
AMOL_REPO_ROOT=/home/amolbooks AMOL_DEPLOY_BRANCH=codex/offers-landing-pages AMOL_DEPLOY_SCOPE=offer-landings bash /tmp/amol-offers-safe-pull.sh
```

Save the existing `api/dist` before building. Run `npm run lint` and `npm run build` in `api`; the repo's existing lint configuration ignores the source glob. Restart `amolbooks-api` only after a successful build. Verify six cards, artwork, all destinations and original package banners at desktop and mobile sizes. Restore the installer-reported main.ts/snippet backup and prior API build if rollback is necessary, then restart the same process. Never clean/reset the VPS checkout.

## Checks

Run `node scripts/check-offer-landings.cjs` for route scoping, six destinations, preserved packages, duplicate prevention, SPA cleanup/remount and guarded integration. The read-only local preview uses the current production document with the new snippet inserted; production records are not changed by previewing.
