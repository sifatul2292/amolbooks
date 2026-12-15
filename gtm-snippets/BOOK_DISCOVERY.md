# Islamic book discovery

Four original Bengali editorial pages, with a short English business summary on the hub:

- `/islamic-books`
- `/guides/islamic-books-for-beginners`
- `/guides/dua-and-dhikr-books`
- `/guides/seerah-books`

`assets/book-discovery.v1.json` is the editorial source. Update its `updatedAt` only when the content changes. Business facts come from the public shop settings and existing About/Delivery pages, checked 15 December 2026. The guides disclose that their selections come from Amolbooks' own catalogue. Do not invent reviews, sales rankings, endorsements, ISBNs or religious expertise. These are shopping/reading guides, not religious rulings.

The Nest `BookGuidesService` renders the template in `book-guide-page.html` with published products only, public fields, actual discounted prices and stock. HTML is the same for all user agents and works without JavaScript. A five-minute cache bounds catalogue staleness. Unknown guide paths return a real noindex 404; database failures return 503. The routes run before the storefront whitelist and redirect alternate hosts, query variants and trailing slashes to one canonical URL. Existing purchase routes retain the original application.

The `book-guides-discovery.html` snippet adds four homepage cards and handles Angular navigation/remounts. It makes no API calls and has no API_BASE. The guide template's font, logo and product artwork use the current production host `https://apisub.amolbooks.com/api`. Do not edit Angular dist by hand.

The guarded installer adds sitemap entries, a crawlable storefront navigation link, Organization structured data and the homepage snippet entry to the CURRENT deployed source. It does not replace the newer VPS application with this older checkout. Organization, Article/CollectionPage, BreadcrumbList and ItemList describe visible content; no recommendation or ranking is promised. Existing product SEO and images are preserved.

## Verification and scoped deployment

Run `node scripts/check-book-discovery.cjs`, `cd api && npm run lint`, and `npm run build`. The existing ESLint configuration ignores its entire glob; report that failure rather than pretending lint passes. Check production GET/HEAD, 301/404 behavior, all four sitemap URLs, selected book links/images, browser mobile layout and homepage cards after deployment.

Push the focused branch, then on the VPS extract and run its `scripts/vps-safe-pull.sh` with `AMOL_DEPLOY_SCOPE=ai-discovery`, `AMOL_DEPLOY_BRANCH=codex/ai-book-discovery`, and `AMOL_REPO_ROOT=/home/amolbooks`. Run `--dry-run` first. It backs up uploaded files and every affected source/template before making guarded changes, preserving HEAD and the full deployed marker. Back up API dist separately before `npm run build`; restart `amolbooks-api` only after a successful build. Roll back from the exact snapshot if verification fails. Never clean/reset/stash uploads.

`python3 scripts/report-ai-discovery.py /var/log/nginx/access.log` reports aggregate public-document requests attributed by exact ChatGPT/Claude referrer domains or UTM sources. Run manually against the desired log files, including `.gz` files if necessary. It outputs no IPs, product slugs, private routes or query strings. These counts are not unique visitors, sales, verified crawlers or proof of recommendations. Referrers can be missing or spoofed. No new visitor tracking or scheduled task is installed.

## IndexNow notifications

`AMOL_INDEXNOW_KEY` is a random 32-character lowercase hex value kept only in the VPS gitignored `api/.env`. Never print, commit or embed it in the public editorial JSON. GET/HEAD of its exact root text-file path serves the ownership proof; other keys do not get that response. The file is noindex and grants no application/account permissions. The value is only disclosed where required for IndexNow ownership verification.

After deploying and restarting, run `python3 scripts/notify-indexnow.py --env api/.env` for a dry-run, then add `--submit` for one notification batch. The script verifies the public key file, reads the canonical sitemap and includes the homepage, published product URLs and four guides only. It rejects foreign hosts, query variants and private routes. It does not print the key. HTTP 200 means received, 202 means ownership validation is pending; neither proves indexing or recommendation. No background schedule is installed. Only notify for newly added, changed or removed pages; the first release changed public business schema on every product page.

[IndexNow protocol and response meanings](https://www.indexnow.org/documentation)

## Search eligibility

Existing production robots allows both providers' search crawlers. Preserve the independent training-crawler preference; do not equate training consent with search visibility. A request using a crawler User-Agent alone does not prove the provider visited. Real crawler verification requires matching its published IP ranges. There is no special instruction file or schema that guarantees inclusion.

- [OpenAI crawler documentation](https://developers.openai.com/api/docs/bots)
- [ChatGPT search and ranking](https://help.openai.com/en/articles/9237897-searching-the-web-with-chatgpt)
- [Anthropic crawler controls](https://privacy.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler)

Further progress depends on indexing, useful maintained content and authentic independent references. Do not manufacture third-party mentions or send outreach without the owner's explicit instruction.
