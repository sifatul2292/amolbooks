# Putting the new storefront live

Base branch: `codex/rollback-sunday-20260927`. Not `main`, not the other `codex/*` branches.

The old shop stays installed and running the whole time. nginx decides which of the two a
visitor gets, so going back is one nginx reload and touches no orders, database or uploads.

1. **Look first.** On the server, read only: Node (20.9 or newer), memory, disk, port 3010 free,
   the active www nginx block, and `git diff` of the live files against the release. Live has been
   ahead of git before (Dua and Amol offers, 2026-12-21): merge anything new before pulling.
2. **Back up**: `scripts/backup-now.sh`, a copy of `api/dist`, a copy of the nginx file.
3. **API**: `AMOL_DEPLOY_BRANCH=... bash scripts/vps-safe-pull.sh --dry-run`, read the list, run it
   without `--dry-run`, then `npm run build` in `api/` and `pm2 restart amolbooks-api`.
   Check the old shop still sells before going on. The API change alone also repairs the
   "The Power of Dua = free delivery" offer.
4. **Storefront**: in `storefront/`, `npm ci --legacy-peer-deps`, `npm run build`,
   `pm2 start npm --name amolbooks-storefront -- run start:live`, `pm2 save`.
   The API must be up during the build. There must be no `.env.local` on the server.
5. **Owner's preview on the real address**: nginx sends only browsers holding a preview cookie to
   port 3010. (A separate subdomain would not work: the API accepts the shop's own address only.)
   Place one real COD order, watch it in Meta Test Events, cancel it.
6. **Switch everybody**: make port 3010 the default and reload nginx (`nginx -t` first).
   Stay on the old servers for `/api/`, `/upload`, `/storefront-catalog/`, TikTok feed and images,
   and the old hashed `.js`/`.css` files and `/assets/` (tabs that are still open need them).
   Keep the redirects of `/home` and `/index.html`.
7. **Watch for an hour**: orders, unfinished orders, purchase events, `pm2 logs`, memory.

**Back out**: make port 3000 the default again, `nginx -t`, reload.

Do it at a quiet hour. Signed-in customers have to sign in once more.
