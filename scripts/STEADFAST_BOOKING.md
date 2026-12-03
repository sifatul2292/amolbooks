# Steadfast booking failures

The eight reported titles generate a 256-character `item_description`. The courier
copy is now capped at 255 Unicode code points, with `...` indicating shortening.
Full order lines and the Amolbooks invoice/label remain intact. Description length
is the likely first rejection; the original live provider response has not been recovered.

The reported error, `Order cancelled, already booked, or processing. Check its current status.`,
comes from the local atomic booking guard. A previous request leaves
`courierBookingStartedAt` behind even if Steadfast rejects it. Previously the caller
also reported success without a consignment. Single and bulk sends now await the
result, require a consignment ID, and display the provider's validation details.

An explicit HTTP/API 400 or 422 with only known field-validation errors allows the
same attempt's lock to be released. Invoice conflicts, malformed responses, server
errors and timeouts remain locked because the parcel may already exist. No automatic
retry occurs, and a saved consignment/cancelled order cannot be unlocked by that path.

## Recover the existing order #17125

Deploy the focused fix from `codex/rollback-sunday-20260927` using
`scripts/vps-safe-pull.sh`, build the API, and restart the API through the normal
deployment procedure. Do not deploy the unrelated older Ihdah checkout.

From `/home/amolbooks` on the VPS, check the affected invoice without changing it:

```bash
node scripts/recover-steadfast-booking.cjs 17125
```

Only if this prints `readyToUnlock: true`, apply the same verified check:

```bash
node scripts/recover-steadfast-booking.cjs 17125 --apply
```

The script reads production configuration from `api/.env`, calls Steadfast's
status-by-invoice endpoint, and requires an explicit missing-invoice response.
It refuses booked/cancelled orders, active inventory work, attempts newer than ten
minutes, API failures, or any order changed during the lookup. It unsets only the
matched old booking marker; it does not send the order or change stock, amounts,
payment or order status. Refresh the admin and press Send to Courier after recovery.

If the script refuses, check #17125 in the Steadfast panel. A found parcel needs
its existing consignment reconciled; do not clear the marker or create another order.
Unexpected missing-invoice response formats deliberately require review.

If the previous script printed `Steadfast lookup failed or timed out`, the old
lock was retained and Send to Courier will continue to refuse it. The updated
script inspects Axios HTTP error responses as well as successful HTTP responses.
It accepts HTTP 200 or 404 only with the explicit JSON missing-invoice result;
HTML/route 404, authentication/server errors and network failures remain blocked.
Failures show the HTTP/API status and a credential-redacted message, or a network
error code such as `ECONNABORTED`. Return that output if recovery still refuses.
This script-only follow-up needs a safe pull, without an API rebuild or restart.

## Local verification

```bash
cd api && npm run build
cd ..
node scripts/check-steadfast-booking.cjs
node scripts/check-courier-schedule.cjs
node scripts/check-guest-orders.cjs
```

Checks use disposable local MongoDB databases and mocked courier HTTP. They do not
inspect or modify live #17125 and do not create parcels or send messages.
