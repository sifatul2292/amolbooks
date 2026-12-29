/** What the owner pastes into Google Ads (Tools > Bulk actions > Scripts). It only reads. */
export const googleAdsScript = (address: string, key: string): string => `// Amolbooks: sends the cost of Google Ads to the panel. Run it every hour.
// It only reads. It cannot change ads, budgets or payments.
// The key below lets anybody send costs to your panel: do not share this script.
const ADDRESS = '${address}';
const KEY = '${key}';
const DAYS = 90; // Google still corrects older days

function main() {
  const account = AdsApp.currentAccount();
  const zone = account.getTimeZone();
  const day = (back) => Utilities.formatDate(new Date(Date.now() - back * 86400000), zone, 'yyyy-MM-dd');
  const from = day(DAYS - 1), to = day(0);
  const found = AdsApp.search(
    'SELECT segments.date, campaign.id, campaign.name, metrics.cost_micros, metrics.impressions, ' +
    'metrics.clicks, metrics.conversions, metrics.conversions_value ' +
    "FROM campaign WHERE segments.date BETWEEN '" + from + "' AND '" + to + "'");
  const rows = [];
  while (found.hasNext()) {
    const row = found.next(), m = row.metrics || {};
    rows.push([row.segments.date, String(row.campaign.id), row.campaign.name, Number(m.costMicros || 0) / 1e6,
      Number(m.impressions || 0), Number(m.clicks || 0), Number(m.conversions || 0), Number(m.conversionsValue || 0)]);
  }
  const answer = UrlFetchApp.fetch(ADDRESS, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'X-Amolbooks-Key': KEY },
    payload: JSON.stringify({
      account: account.getCustomerId(), name: account.getName(), currency: account.getCurrencyCode(), timeZone: zone, from, to, rows,
    }),
    muteHttpExceptions: true,
  });
  const code = answer.getResponseCode();
  if (code !== 200 && code !== 201) throw new Error('The panel answered ' + code + ': ' + answer.getContentText().slice(0, 200));
  Logger.log('Sent ' + rows.length + ' rows, ' + from + ' to ' + to + '.');
}
`;
