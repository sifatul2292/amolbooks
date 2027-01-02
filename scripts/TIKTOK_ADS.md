# TikTok ad cost in Profit & Growth

The server reads the cost of the Amolbooks TikTok ads account every hour. It only reads; it cannot change ads or spend money.

Until this is connected, the panel says so and shows "—" for the cost. Nothing else changes.

## Steps for the owner

You need: a company email such as `name@amolbooks.com` (TikTok refuses Gmail), and the TikTok login that runs the **Amolbooks** ads. Never use the Shobaz account.

1. **Become a developer.** Open <https://business-api.tiktok.com>, log in and press **Become a Developer**. Fill in the company name, `https://www.amolbooks.com` and the company email. TikTok answers in about 3 working days.
2. **Make an app.** Open **My Apps** and press **Create an App**.
   - Name: `Amolbooks cost report`
   - Description: `Intended use: reads the daily cost of our own ad account for our internal profit report. It needs ad account information and reporting only. It does not create or change ads. Access: internal use by Amolbooks only, not shared with anyone.`
   - Advertiser redirect URL: `https://apisub.amolbooks.com/tiktok-connected` (the form refuses `https://localhost/`)
   - Permissions: press the small arrow to open a group and tick only **Read Ad Account Information** (in Ad account management) and **Consolidated Report** (in Reporting). Leave everything else empty, also Ads management.

   TikTok answers in 2 to 3 working days.
3. **Say yes to your own app.** Open the app in **My Apps**, copy its **Advertiser authorization URL** and open it in the browser. Choose the Amolbooks ads account and press **Confirm**. The next page says it was not found (পাতাটি পাওয়া যায়নি). That is right. Copy the whole address from the address bar.
4. **Connect, within one hour.** On the server, in the project folder:

   ```bash
   node scripts/connect-tiktok-ads.cjs
   ```

   It asks for the App ID, the Secret (it stays hidden), the address from step 3 and which account is Amolbooks. It must end with `TIKTOK CONNECTED`. With `NOT CONNECTED` nothing was changed: read the reason and do step 3 again, because an address works only once.
5. **Restart the API:**

   ```bash
   pm2 restart amolbooks-api
   ```

6. **Enter the rate.** After one minute open Profit & Growth → **Ad accounts** → TikTok **Settings**. If the account is in dollars, enter how many taka you pay for one dollar and save. Without a rate the cost is not counted, and the page says so.

Never send the Secret, the address from step 3 or the token to anybody, also not in a chat. The token is only in `api/.env`.

Optional: to see orders beside each campaign, put `campaign_id=__CAMPAIGN_ID__` at the end of the ad links in TikTok Ads Manager.

## One book on Meta, Google and TikTok

Profit & Growth → **Ads** → **Campaigns & product ROAS** → **Customize campaigns**. Press the platform's logo, choose a campaign, search for the book, add it and press **Save campaign**. Do the same for its campaign on the other platforms. The book then has one line with the cost of all three, the cost on each, and its sales counted once. A campaign is in the list when it had cost in the period on screen.

## Good to know

- First it reads 90 days, then the last 30 days every hour, because TikTok corrects its numbers afterwards. TikTok itself is about 30 minutes behind. For older dates choose the period and press **Read this period again**.
- Deleted campaigns and videos boosted from the phone are included. **GMV Max is not:** TikTok leaves it out of this report.
- Cost is TikTok's `spend`. Free ad credit may therefore also appear as cost. Tax or bank charges on top are not in it; put those in the rate.
- **Do not also type TikTok cost by hand.** The hand-typed box is for Meta. If a day has both, the panel warns.
- A day is a day of the ads account. If the account is not on Dhaka time, the panel says so.
- The token has no end date, but it stops when the access is taken away at TikTok. The panel then says so. Do steps 3 to 5 again.
- To disconnect: remove the two `TIKTOK_ADS_` lines from `api/.env` and restart. Cost that was already read stays in the report, and the days after it show as missing.

## For developers

- Code: `api/src/pages/tiktok-ads/`; collections `tiktokaddays` (one row a day for each account) and `tiktokadsettings`.
- Check: `NODE_PATH=<folder with playwright> node scripts/check-tiktok-ads.cjs`. `scripts/tiktok-ads-stand-in.cjs` answers as the documentation shows.
- Sample copy: `node scripts/preview-profit-dashboard.cjs`, with `PREVIEW_TIKTOK=off` or `broken` for the other states.
- Documentation, read on 2 January 2027 (all under `https://business-api.tiktok.com/portal/docs/`): `register-as-a-developer`, `create-a-developer-app`, `marketing-api-authorization`, `obtain-a-long-term-access-token`, `run-a-synchronous-report`, `get-ad-account-details`, `return-codes-appendix`, `rate-limits`, `data-latency-for-reports` (each `/v1.3`).
