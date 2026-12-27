# Putting the new storefront live

Base branch: `codex/rollback-sunday-20260927`. Not `main`, not the other `codex/*` branches.

The old shop stays installed and running the whole time. nginx decides which of the two a
visitor gets, so going back is one nginx reload and touches no orders, database or uploads.

1. **Look first** (read only): Node 20.9 or newer, memory, port 3010 free, and files changed on the
   server that are in no branch: `git --no-pager diff --stat refs/amolbooks/deployed -- api/src gtm-snippets`.
   Live has been ahead of git before (Dua and Amol offers, 2026-12-21). Save such changes first:
   the safe pull overwrites them without a copy when the release touches the same file.
2. **Back up** to `/root/before-redesign`: `api/dist`, the source, the nginx file.
3. **API**: `AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh`, then
   `npm run build` in `api/` (it deletes `dist` first: put the copy back if it fails, and do not
   restart), then `pm2 restart amolbooks-api`. Check that the old shop still sells.
4. **New shop, seen by nobody yet**: in `storefront/`, `npm ci --legacy-peer-deps --include=dev`,
   `npm run build` (the API must be up), then
   `pm2 start node_modules/next/dist/bin/next --name amolbooks-storefront -- start -H 127.0.0.1 -p 3010`.
   No `.env.local` on the server: it would win over `.env.production`. Shobaz runs on the same two
   processors, so build with `nice -n 15`.
5. **Owner's preview on the real address**: `python3 scripts/storefront-switch.py preview` prints a
   private link. (A separate subdomain would not work: the API accepts the shop's own address only.)
   Place one real COD order, watch it in Meta Test Events, cancel it.
6. **Everybody**: `python3 scripts/storefront-switch.py new`.
7. **Watch for an hour**: orders, unfinished orders, purchase events, `pm2 logs`, memory.

**Back out**: `python3 scripts/storefront-switch.py old`. Seconds; no order, stock or upload is touched.

A later release must not run `npm run build` over the `.next` folder of the running shop.

Do it at a quiet hour. Signed-in customers have to sign in once more.
