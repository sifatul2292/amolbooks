# A Woman From Desert

Owner-requested listing, prepared 3 December 2026 from the supplied
[Rokomari listing](https://www.rokomari.com/book/223035/a-woman-from-desert),
cross-checked with the [publisher](https://assunnahtrust.org/publication/product/a-woman-from-desert/).

| Field | Value |
| --- | --- |
| Product URL after import | https://www.amolbooks.com/product-details/a-woman-from-desert |
| List / customer price | ৳40 / ৳28, matching Rokomari as confirmed by the owner |
| Supplier cost | ৳19.20, list price × 48% under the owner's As Sunnah rule |
| Quantity | 20, following the existing import default |
| Author | ড. খোন্দকার আব্দুল্লাহ জাহাঙ্গীর (রহ.) |
| Publisher | আস-সুন্নাহ পাবলিকেশন্স |
| Category | ইসলামে নারী |
| Language / binding | English / paperback |
| Pages / edition | 32 / 1st Published, 2021 |
| ISBN | 9789849328278 |

The existing author, publisher and category are linked. The public catalogue
contained 515 published books at preparation time; neither its titles nor an
all-status title/English-title/ISBN query contained this book. The importer
rechecks the target database and skips duplicates without changing them.

The complete cover is from the publisher, converted to 721 × 1041 WebP
(63,824 bytes), without cropping or enlargement. Source URLs and the cover
checksum are in `manifest.json`. The Bengali description and search metadata
are original. No sample PDF, retailer reviews or ratings are included.

## Import on VPS

```bash
cd /home/amolbooks &&
AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh &&
node scripts/import-books.cjs a-woman-from-desert --publish &&
node scripts/import-books.cjs a-woman-from-desert --publish --apply
```

The first importer invocation is a dry run. The second adds one published
product and copies its cover into runtime uploads. Existing records/uploads
are preserved, and rerunning skips the existing book. A conflicting cover
filename stops before writes. This import needs no API restart.

The importer now accepts `book.language`, defaulting to Bangla for existing
packages. This book explicitly sets English.

## Verification

`node scripts/check-a-woman-import.cjs` exercises the real CLI/schemas in its
own loopback MongoDB with temporary uploads: published dry run, exact
40/28/19.20 prices, quantity 20, English, paperback, 32 pages, ISBN, existing
author/publisher linkage, cover integrity, canonical/Book offer metadata,
duplicate-safe rerun and preservation of unrelated records. The existing
87-book Sattayon import checks and API build also pass. Lint retains the
repository's existing all-files-ignored failure.

Live publication requires the authenticated production import above; local
fixture checks do not add the live product.
