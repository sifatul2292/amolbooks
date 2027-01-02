// Reads cost from the TikTok API for Business, v1.3. It only reads.
// Documentation (read on 2 January 2027): business-api.tiktok.com/portal/docs/run-a-synchronous-report/v1.3,
// /get-ad-account-details/v1.3, /promote-campaign/v1.3, /return-codes-appendix/v1.3, /rate-limits/v1.3

const PAGE_SIZE = 1000;
const MAX_PAGES = 50;
const TIMEOUT_MS = 30000;
/** A report by day covers at most 30 days. */
export const REPORT_DAYS = 30;

export interface TiktokAccess { base: string; token: string; account: string }
export interface TiktokAccount { name: string; currency: string; timeZone: string }
export interface TiktokRow { date: string; id: string; name: string; cost: number; views: number; clicks: number; sales: number; salesValue: number }

/** An error with words the owner can act on. */
export class TiktokError extends Error {}

const text = (value: unknown, length: number) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, length);
/** TikTok sends numbers as text, and "-" where it has none. */
const count = (value: unknown) => (Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0);

function explain(code: unknown, message: string): string {
  if ([40101, 40102, 40104, 40105, 40106, 40113].includes(Number(code))) return 'TikTok does not accept the access token any more. Make a new one and put it on the server.';
  if (Number(code) === 40001) return 'The access token may not read this ads account. Connect again and allow “Ad Account Information” and “Reporting”.';
  if ([40016, 40100, 40133].includes(Number(code))) return 'TikTok asked us to wait because of too many requests. It is tried again within the hour.';
  return 'TikTok answered with an error (' + text(code, 10) + '): ' + (text(message, 200) || 'no reason given');
}

async function read(access: TiktokAccess, path: string, query: Record<string, unknown>): Promise<any> {
  const params = new URLSearchParams(Object.entries(query).map(([key, value]): [string, string] => [key, typeof value === 'string' ? value : JSON.stringify(value)]));
  let response: Response, answer: any;
  try {
    response = await fetch(access.base + '/open_api/v1.3/' + path + '?' + params, { headers: { 'Access-Token': access.token }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    answer = await response.json();
  } catch (error) {
    throw new TiktokError(response ? 'TikTok gave an answer that cannot be read (HTTP ' + response.status + ').' : 'TikTok could not be reached.');
  }
  // Their own code decides, not the HTTP status: an error also comes with HTTP 200. 20001 is "partially successful".
  if (answer?.code !== 0) throw new TiktokError(explain(answer?.code ?? 'HTTP ' + response.status, text(answer?.message, 400).split(access.token).join('…')));
  return answer.data;
}

export async function readAccount(access: TiktokAccess): Promise<TiktokAccount> {
  const data = await read(access, 'advertiser/info/', { advertiser_ids: [access.account], fields: ['advertiser_id', 'name', 'currency', 'timezone', 'display_timezone'] });
  const found = (Array.isArray(data?.list) ? data.list : []).find((one: any) => String(one?.advertiser_id) === access.account);
  const currency = text(found?.currency, 3).toUpperCase(), timeZone = text(found?.display_timezone || found?.timezone, 60);
  if (!/^[A-Z]{3}$/.test(currency) || !timeZone) throw new TiktokError('TikTok did not give the details of ads account ' + access.account + '. Check the advertiser ID on the server.');
  return { name: text(found.name, 120), currency, timeZone };
}

/** Cost of every campaign on every day, both days included; at most REPORT_DAYS days. A day without rows cost nothing. */
export async function readCost(access: TiktokAccess, from: string, to: string): Promise<TiktokRow[]> {
  const rows = new Map<string, TiktokRow>();
  // Left alone, TikTok leaves out deleted campaigns and those boosted from the phone app ("Promote").
  // The documentation only shows one origin at a time, so there are two questions.
  for (const origin of ['TT_ADS_PLATFORM', 'PROMOTE']) {
    const sales = origin === 'PROMOTE' ? [] : ['complete_payment', 'total_complete_payment_rate']; // website purchases and, in spite of its name, their value
    for (let page = 1, pages = 1; page <= pages; page++) {
      const data = await read(access, 'report/integrated/get/', {
        advertiser_id: access.account, service_type: 'AUCTION', report_type: 'BASIC', data_level: 'AUCTION_CAMPAIGN',
        dimensions: ['campaign_id', 'stat_time_day'], metrics: ['campaign_name', 'spend', 'impressions', 'clicks', ...sales],
        filtering: [
          { field_name: 'campaign_status', filter_type: 'IN', filter_value: '["STATUS_ALL"]' },
          { field_name: 'campaign_system_origins', filter_type: 'IN', filter_value: JSON.stringify([origin]) },
        ],
        start_date: from, end_date: to, page, page_size: PAGE_SIZE,
      });
      pages = Number(data?.page_info?.total_page);
      // Half a report would look like a cheap day, so anything unclear stops here and nothing is saved.
      if (!Array.isArray(data?.list) || !Number.isInteger(pages) || pages > MAX_PAGES) throw new TiktokError('TikTok gave a cost report that is not complete.');
      for (const row of data.list) {
        const id = String(row?.dimensions?.campaign_id ?? ''), date = String(row?.dimensions?.stat_time_day ?? '').slice(0, 10), metrics = row?.metrics || {};
        const cost = typeof metrics.spend === 'string' && metrics.spend.trim() ? Number(metrics.spend) : NaN;
        if (!/^\d{1,40}$/.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < from || date > to || !(cost >= 0 && cost < 1e9)) throw new TiktokError('TikTok gave a cost report with a row that is not right.');
        // One campaign on one day counts once, whatever question it came with.
        if (!rows.has(date + id)) rows.set(date + id, {
          date, id, name: text(metrics.campaign_name, 200) || id, cost, views: count(metrics.impressions), clicks: count(metrics.clicks),
          sales: count(metrics.complete_payment), salesValue: count(metrics.total_complete_payment_rate),
        });
      }
    }
  }
  return Array.from(rows.values());
}
