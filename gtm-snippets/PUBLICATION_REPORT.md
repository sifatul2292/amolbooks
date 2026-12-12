# Publication supplier order report

In the custom orders panel, choose **In Review** and a publication. The report
defaults to **All In Review — all dates**, including every pending order for that
publication across every page, even when orders span several days. Select
**Single day** and a **Report date** to restrict it to one creation date in Dhaka
time. The native order list's date, search, payment and delivery filters do not
limit this separate supplier report. The list's existing 60-second refresh also
refreshes the report when the page is visible and no checkboxes are selected;
Refresh report updates it immediately.

The report has two separate rows, each with its own counts, message, Copy text,
Download PDF, Open WhatsApp and order table:

1. **Publication-only orders** — every book belongs to the selected publication.
2. **Mixed orders** — other publications’ books or unidentified order lines /
   bundle components are also present. The admin table shows the selected
   publication’s books and other books separately; mobile details reveal both.

Both supplier messages list only the selected publication’s books. Mixed
messages carry a combined-packing notice. Identical book sets and Steadfast IDs
are grouped within their own row, never across the two rows. Counts and money
amounts cover only this publication’s books. Missing IDs or quantities disable
sharing only for the affected row.

- **Copy text** separates full six-book bundles from individual-book orders,
  with Bengali headings and explicit Steadfast ID labels for each shipment.
- **Download PDF** downloads an actual Bengali PDF directly. Open that file to
  print or share it. Each download contains only its selected row. Creating the
  PDF needs no popup or browser print dialog.
- **Open WhatsApp** prepares the same message for As Sunnah Publications at
  `+880 1730-747001`. The user presses Send in WhatsApp. No API account is needed;
  this does not send messages automatically.
- Supplier text and PDFs contain the publisher, report date, book names,
  quantities and Steadfast IDs. The per-order profit table remains in the admin.
- Orders missing Steadfast IDs or valid quantities are shown with warnings;
  sharing is disabled only for the affected row until they are corrected. Missing prices make profit
  unavailable while still allowing a complete supplier book list to be shared.

As Sunnah's report uses the requested **52% discount off the product's Sale Price
field**, before customer discount. A product with Sale Price ৳550 costs
৳550 × 48% = **৳264**. If the customer pays ৳336, gross profit is **৳72** before
expenses. This rule applies to every matching book, including bundle components.
Costs use the current catalogue Sale Price, never the order's regularPrice,
customer-discounted selling amount or saved cost. Missing/deleted catalogue
prices make cost and profit unavailable. This is a procurement estimate and does
not change saved product costs, order costs, orders or stock.
The report displays each book's Sale Price and the combined Sale Price total
alongside sales, supplier cost and profit. The six-book set totals ৳3,020, so its
52% supplier discount gives ৳1,449.60 cost and ৳640.40 gross profit when sold for
৳2,090. Paying a whole-taka rounded amount of ৳1,450 leaves ৳640; the report
retains the exact two-decimal estimate.

Other publications use their saved Publication Costs wholesale percentage.

Book sales use the actual order total less customer delivery charge. Coupons and
other order-level adjustments are allocated proportionally across the ordered
books, including mixed publications. Bundles are expanded into their component
books with quantities multiplied; bundle revenue is allocated by current
component selling prices. A missing component price makes affected revenue
unavailable. Gross profit excludes shipping, packaging, payment fees, ads and
returns. In Review orders are pending, so this is not realized net profit.

## Source and deployment

The existing custom-page middleware injects `order-publication-report.html`
alongside `order-publication-filter.html` and emits the current filter state.
The report endpoints are `POST /api/order/publication-report` (JSON) and
`POST /api/order/publication-report/pdf` (PDF attachment), with
`{ "publisherId": "<publication-id>" }` for all dates, or
`{ "publisherId": "<publication-id>", "date": "YYYY-MM-DD" }` for a single day and the existing
`administrator` JWT header. Only admin and super_admin roles can access financial
reports. The API builds the report without accepting client-supplied names,
totals or MongoDB filters. It makes no database writes. The JSON includes
`sections` with independent `rows`, `text`, `supplierSections`, counts and
`shareable` states. PDF requests accept `section: "publication"` or
`section: "mixed"`; omitting it retains a combined PDF with separate headings.
Unknown section values are rejected. Names, quantities and IDs are recomputed
from the current database on every PDF request.

Ship the report controller/service, OrderModule registration, custom-page
middleware, both order-publication snippets and the existing publication-cost
helper and publication-filter prerequisites together. Include
`gtm-snippets/assets/fonts/NotoSansBengali.ttf` and its OFL license; the existing
PDFKit dependency embeds this font so Bengali works without system fonts.
API_BASE is
the current local origin plus `/api` on localhost/127.0.0.1 and
`https://apisub.amolbooks.com/api` in production. Do not edit compiled admin or
runtime upload files. Deploy with `scripts/vps-safe-pull.sh`, rebuild the API and
restart it. This workspace change does not deploy itself.

## Verification

After `cd api && npm run build`, run from the repository root:

```sh
NODE_PATH=/Users/sifatulalamshohan/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules node scripts/check-publication-report.cjs
```

The check uses a disposable MongoDB on port 27044, guarded HTTP routes and Chrome.
It never opens a real supplier chat or sends a message. Browser/PDF fixtures are
written under `tmp/publication-report/`.
