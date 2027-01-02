// A stand-in for the TikTok API for Business on this computer, for the preview and the checks.
// It answers as the documentation of v1.3 says (read on 2 January 2027): numbers as text, errors with
// HTTP 200 and their own code, deleted and "Promote" campaigns only when asked for, at most 30 days,
// ten rows a page unless asked for more.
//   https://business-api.tiktok.com/portal/docs/run-a-synchronous-report/v1.3
//   https://business-api.tiktok.com/portal/docs/get-ad-account-details/v1.3
//   https://business-api.tiktok.com/portal/docs/obtain-a-long-term-access-token/v1.3
//   https://business-api.tiktok.com/portal/docs/promote-campaign/v1.3
//   https://business-api.tiktok.com/portal/docs/return-codes-appendix/v1.3
const http = require('node:http');

/**
 * world: { token, app: { id, secret, code }, accounts: { [id]: { name, currency, timezone, display_timezone } },
 *   rows: [{ account, date, id, name, spend, impressions, clicks, purchases, value, origin?, deleted? }],
 *   broken?: (path, query) => undefined | [HTTP status, body] }
 */
module.exports = async function tiktokStandIn(world) {
  const asked = [];
  const good = (data) => [200, { code: 0, message: 'OK', request_id: '2027010212000001023125104093250', data }];
  const bad = (code, message) => [200, { code, message, request_id: '2027010212000001023125104093250', data: {} }];
  const list = (value) => { try { const found = JSON.parse(value); return Array.isArray(found) ? found : null; } catch { return null; } };
  const days = (from, to) => (Date.parse(to) - Date.parse(from)) / 864e5 + 1;

  const answer = (method, path, query, token, body) => {
    const special = world.broken && world.broken(path, query);
    if (special) return special;
    if (path === '/open_api/v1.3/oauth2/access_token/') {
      if (method !== 'POST') return [404, '404 page not found'];
      if (body.app_id !== world.app.id || body.secret !== world.app.secret) return bad(40101, 'Secret and app ID do not match.');
      if (body.auth_code !== world.app.code) return bad(40110, 'The auth_code is canceled. Please re-authorize and try again with a new auth_code.');
      world.app.code = null; // can be used once
      return good({ access_token: world.token, scope: [1, 4], advertiser_ids: Object.keys(world.accounts) });
    }
    if (method !== 'GET') return [404, '404 page not found'];
    if (!token) return bad(40104, 'Access token is empty. Please enter a valid access token.');
    if (token !== world.token) return bad(40105, 'Access token is incorrect or has been revoked.');
    if (path === '/open_api/v1.3/advertiser/info/') {
      const ids = list(query.advertiser_ids), fields = query.fields ? list(query.fields) : null;
      if (!ids) return bad(40002, 'advertiser_ids: Missing data for required field.');
      const other = ids.find((id) => !world.accounts[id]);
      if (other) return bad(40001, "You don't have permission to operate this advertiser: " + other + '.');
      return good({ list: ids.map((id) => {
        const full = { company: 'Sample', status: 'STATUS_ENABLE', role: 'ROLE_ADVERTISER', balance: 0, country: 'BD', ...world.accounts[id], advertiser_id: id };
        return fields ? Object.fromEntries(fields.map((field) => [field, full[field]])) : full;
      }) });
    }
    if (path !== '/open_api/v1.3/report/integrated/get/') return [404, '404 page not found'];

    const dimensions = list(query.dimensions), metrics = query.metrics ? list(query.metrics) : ['spend', 'impressions'], filters = query.filtering ? list(query.filtering) : [];
    if (!world.accounts[query.advertiser_id]) return bad(40001, "You don't have permission to operate this advertiser: " + query.advertiser_id + '.');
    if (query.report_type !== 'BASIC' || query.data_level !== 'AUCTION_CAMPAIGN' || !dimensions || !metrics || !filters) return bad(40002, 'The stand-in only knows basic reports by campaign.');
    if (String(dimensions) !== 'campaign_id,stat_time_day') return bad(40002, 'dimensions: not in the stand-in.');
    if (!/^\d{4}-\d\d-\d\d$/.test(query.start_date) || !/^\d{4}-\d\d-\d\d$/.test(query.end_date) || query.start_date > query.end_date) return bad(40002, 'start_date: Time format should be %Y-%m-%d. Please try again.');
    if (days(query.start_date, query.end_date) > 30) return bad(40002, 'max time span is 30 days when use stat_time_day');
    const size = Number(query.page_size || 10), page = Number(query.page || 1);
    if (!(size >= 1 && size <= 1000)) return bad(40002, 'page_size: Must be between 1 and 1000.');
    // Both are on by themselves when nobody asks for anything else.
    let status = ['STATUS_NOT_DELETE'], origins = ['TT_ADS_PLATFORM'];
    for (const filter of filters) {
      const values = list(filter.filter_value);
      if (filter.filter_type !== 'IN' || typeof filter.filter_value !== 'string' || !values) return bad(40002, 'filtering: filter_value must be a valid JSON array character string.');
      if (filter.field_name === 'campaign_status') status = values;
      else if (filter.field_name === 'campaign_system_origins') origins = values;
      else return bad(40002, 'Invalid value for filter field: ' + filter.field_name + ' is not supported');
    }
    const found = world.rows.filter((row) => row.account === query.advertiser_id && row.date >= query.start_date && row.date <= query.end_date
      && origins.includes(row.origin || 'TT_ADS_PLATFORM') && (!row.deleted || status.includes('STATUS_ALL')));
    const value = (row) => ({
      campaign_name: row.name, spend: Number(row.spend).toFixed(2), impressions: String(row.impressions || 0), clicks: String(row.clicks || 0),
      complete_payment: String(row.purchases || 0), total_complete_payment_rate: Number(row.value || 0).toFixed(2), currency: world.accounts[row.account].currency,
    });
    return good({
      page_info: { total_number: found.length, page, page_size: size, total_page: Math.ceil(found.length / size) },
      list: found.slice((page - 1) * size, page * size).map((row) => ({
        dimensions: { stat_time_day: row.date + ' 00:00:00', campaign_id: row.id },
        metrics: Object.fromEntries(metrics.map((name) => [name, value(row)[name]])),
      })),
    });
  };

  const server = http.createServer((req, res) => {
    let text = '';
    req.on('data', (chunk) => (text += chunk));
    req.on('end', () => {
      const url = new URL(req.url, 'http://stand-in'), query = Object.fromEntries(url.searchParams);
      asked.push({ path: url.pathname, query });
      const [status, body] = answer(req.method, url.pathname, query, req.headers['access-token'], text ? JSON.parse(text) : {});
      res.writeHead(status, { 'Content-Type': typeof body === 'string' ? 'text/plain' : 'application/json' });
      res.end(typeof body === 'string' ? body : JSON.stringify(body));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  server.unref();
  return { base: 'http://127.0.0.1:' + server.address().port, asked, world, close: () => server.close() };
};
