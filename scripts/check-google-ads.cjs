// Google Ads cost: the script for Google Ads (run here with a stand-in for Google), its key, the
// dollar rate, profit after both costs, order labels, warnings and the page.
//   NODE_PATH=<folder with playwright> node scripts/check-google-ads.cjs [folder for screenshots]
const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..'), deps = root + '/api/node_modules';
const { MongoClient, ObjectId } = require(deps + '/mongodb');
require(deps + '/ts-node').register({ transpileOnly: true, project: root + '/api/tsconfig.json' });
const { chromium } = require('playwright');

const port = 3079, mongoPort = 27079, base = 'http://localhost:' + port, shots = process.argv[2];
const preview = spawn(process.execPath, [root + '/scripts/preview-profit-dashboard.cjs'], {
  env: { ...process.env, PORT: port, PREVIEW_MONGO_PORT: mongoPort, PREVIEW_ORDER_S: 0, PREVIEW_PEOPLE: 0, PREVIEW_NO_GOOGLE: 1 }, stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
process.on('exit', () => preview.exitCode === null && preview.kill('SIGTERM'));
setTimeout(() => { console.error('Stopped: the checks took longer than 80 seconds'); process.exit(1); }, 80000).unref();
const near = (a, b, label) => assert.ok(Math.abs(a - b) < 0.01, `${label}: ${a} is not ${b}`);
const day = (back) => new Date(Date.now() + 6 * 36e5 - back * 864e5).toISOString().slice(0, 10); // Dhaka

(async () => {
  /* ---------- Where an order came from ---------- */
  process.env.NODE_PATH = [root + '/api', deps, process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
  require('node:module')._initPaths();
  const { DecisionDashboardService } = require(root + '/api/src/pages/dashboard/decision-dashboard.service');
  const label = (lastTouch, more = {}) => DecisionDashboardService.prototype.orderSourceLabel.call(Object.create(DecisionDashboardService.prototype), { orderFrom: 'Website', attribution: lastTouch && { lastTouch }, ...more });
  const fbc = 'fb.1.1.x';
  for (const [touch, expected] of [
    [{ source: 'google', gclid: 'x', fbc }, 'Google'], [{ gclid: 'x', fbc }, 'Google'], [{ source: 'google.com', medium: 'referral', fbc }, 'Google'], [{ source: 'www.google.com.bd' }, 'Google'],
    [{ source: 'tiktok', medium: 'cpc', fbc }, 'TikTok'], [{ source: 'ig', fbclid: 'x', fbc }, 'Instagram'], [{ source: 'fb', fbclid: 'x' }, 'Facebook'], [{ source: 'lm.facebook.com' }, 'Facebook'],
    [{ source: 'direct', fbc }, 'Facebook'], [{ fbclid: 'x' }, 'Facebook'], [{ source: 'direct' }, 'Direct'], [{ source: '(none)' }, 'Direct'], [{ source: 'SomeBlog.com', fbc }, 'SomeBlog.com'], [{}, 'Website'], [undefined, 'Website'],
  ]) assert.equal(label(touch), expected, JSON.stringify(touch));
  assert.equal(label({ source: 'google' }, { orderOrigin: 'admin' }), 'Admin');
  assert.equal(label({ source: 'google' }, { orderOrigin: 'incomplete' }), 'Incomplete Order');
  const { missingGoogleDays } = require(root + '/api/src/pages/google-ads/google-ads.util');
  assert.deepEqual(missingGoogleDays(['2026-12-02', '2026-12-04'], '2026-12-02', '2026-11-01', '2026-12-31', '2026-12-06'), ['2026-12-03', '2026-12-05'], 'today may still come');
  assert.deepEqual(missingGoogleDays([], null, '2026-11-01', '2026-12-31', '2026-12-06'), []);

  await new Promise((resolve, reject) => {
    preview.stdout.on('data', (text) => String(text).includes('Open http') && resolve());
    preview.once('exit', (code) => reject(new Error('Preview stopped: ' + code)));
  });
  const client = await new MongoClient('mongodb://127.0.0.1:' + mongoPort + '/profit_preview').connect(), db = client.db();
  const signIn = async (role) => (await (await fetch(base + '/preview' + (role ? '?role=' + role : ''))).text()).match(/token","([^"]+)"/)[1];
  const owner = await signIn(), sales = await signIn('salesman');
  const call = async (url, { token = owner, body, headers } = {}) => {
    const response = await fetch(base + '/api/' + url, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { administrator: token } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { code: response.status, ...(await response.json()) };
  };
  const status = async () => (await call('google-ads/status')).data;
  const report = async (from = day(29), to = day(0)) => (await call(`v2/dashboard/decision-analytics?startDate=${from}&endDate=${to}`)).data;
  const channel = (data, key) => data.adChannels.find((row) => row.key === key);

  /* ---------- Before Google: nothing changes ---------- */
  for (const token of ['', sales]) for (const [url, body] of [['google-ads/status'], ['google-ads/script', {}], ['google-ads/rate', {}]]) assert.equal((await call(url, { token, body })).code, 401);
  const before = await report();
  assert.equal(channel(before, 'google').spend, null);
  assert.equal(before.dataQuality.warnings.some((text) => /Google/.test(text)), false);
  assert.deepEqual([(await status()).ready, (await call('google-ads/cost', { token: '', body: {} })).code], [false, 401]);

  /* ---------- Making the script ---------- */
  const address = base + '/api/google-ads/cost';
  for (const body of [{ address }, { address, rate: 0 }, { address, rate: 'x' }, { address, rate: 5000 }, { address: "http://x/';alert(1)//", rate: 122 }]) assert.equal((await call('google-ads/script', { body })).code, 400, JSON.stringify(body));
  const first = (await call('google-ads/script', { body: { address, rate: '122' } })).data.script;
  const script = (await call('google-ads/script', { body: { address } })).data.script; // keeps the rate
  assert.notEqual(first, script);
  assert.ok(!JSON.stringify(await db.collection('googleadsettings').findOne()).includes(script.match(/KEY = '(\w+)'/)[1]), 'the key itself is not saved');

  /** Google's side: runs the text the owner pastes. */
  const google = async (text, rows, { currency = 'USD', zone = 'Asia/Dhaka', customer = '111-222-3333', twist = (x) => x } = {}) => {
    const sent = {}, logs = [];
    const world = {
      Logger: { log: (line) => logs.push(line) },
      Utilities: { formatDate: (date, tz, form) => { assert.equal(form, 'yyyy-MM-dd'); return date.toLocaleDateString('en-CA', { timeZone: tz }); } },
      AdsApp: {
        currentAccount: () => ({ getTimeZone: () => zone, getCustomerId: () => customer, getName: () => 'Amol <b>Books</b>', getCurrencyCode: () => currency }),
        search: (query) => {
          const [from, to] = query.match(/BETWEEN '([\d-]{10})' AND '([\d-]{10})'/).slice(1), list = rows.filter((row) => row[0] >= from && row[0] <= to);
          return { hasNext: () => list.length > 0, next: () => { const [date, id, name, cost, views, clicks, sold, value] = list.shift(); return { segments: { date }, campaign: { id, name }, metrics: { costMicros: String(Math.round(cost * 1e6)), impressions: String(views), clicks: String(clicks), conversions: sold, conversionsValue: value } }; } };
        },
      },
      UrlFetchApp: { fetch: (url, options) => { sent.url = url; sent.options = options; return { getResponseCode: () => 200, getContentText: () => '' }; } },
    };
    vm.runInNewContext(text + '\nmain();', world);
    const { url, options } = sent;
    return call(url.replace(base + '/api/', ''), { token: '', headers: options.headers, body: twist(JSON.parse(options.payload)) });
  };

  /* ---------- One campaign, some orders ---------- */
  const SHOP = '24684285964';
  const rows = [
    [day(0), SHOP, 'Shopping <img src=x onerror=alert(1)>', 1.5, 900, 40, 0, 0], [day(1), SHOP, 'Shopping - 8 Best Sellers', 3, 2000, 90, 1.5, 4.5], [day(2), SHOP, 'Shopping - 8 Best Sellers', 2.5, 1500, 70, 1, 2],
    [day(60), '77', 'Old campaign', 5, 100, 10, 0, 0],
  ];
  assert.equal((await google(first, rows)).code, 401, 'the script made before stops');
  assert.deepEqual([(await google(script, rows)).code, (await google(script, rows)).days], [200, 90]);
  const days = db.collection('googleaddays');
  assert.equal(await days.countDocuments(), 90, 'sent twice, kept once; quiet days are zero');
  const after = await report(), cost = 7 * 122;
  near(after.summary.adSpend.amount - before.summary.adSpend.amount, cost, 'ad spend');
  near(before.summary.expectedContribution.amount - after.summary.expectedContribution.amount, cost, 'profit');
  near(after.profitBridge.expected.adSpend.amount, after.summary.adSpend.amount, 'the bridge');
  const trend = (data, date) => data.trend.find((row) => row.date === date).adSpend;
  near(trend(after, day(1)) - trend(before, day(1)), 366, 'one day');
  const mine = channel(after, 'google');
  assert.deepEqual([mine.views, mine.clicks, mine.reported, Math.round(mine.spend)], [4400, 200, 2.5, cost]);
  near(channel(after, 'meta').spend, channel(before, 'meta').spend, 'Meta stays');
  const line = after.orderQuality.campaigns.find((row) => row.campaignId === SHOP);
  assert.deepEqual([line.channel, line.spend, line.reportedPurchaseValue], ['google', cost, 6.5 * 122]);
  assert.equal(after.dataQuality.warnings.some((text) => /Google/.test(text)), false);
  near((await report(day(60), day(60))).adChannels.find((row) => row.key === 'google').spend, 610, 'older days');

  // Customer Journeys knows the campaign by its name.
  await fetch(base + '/api/live-visitors/here', { method: 'POST', headers: { 'Content-Type': 'text/plain', 'User-Agent': 'Mozilla/5.0 Chrome/140.0 Safari/537.36', 'X-Forwarded-For': '10.4.0.1' }, body: JSON.stringify({ v: 'google-visit-1', p: 'google-person-1', u: '/', s: { source: 'google', campaign: SHOP, click: 1 }, j: 1, c: [], a: 0 }) });
  const [visit] = (await call('live-visitors/journeys')).data.visits;
  assert.deepEqual([visit.source, visit.paid, visit.campaign.startsWith('Shopping')], ['Google', true, true]);

  /* ---------- Stop rules ---------- */
  await db.collection('orders').deleteMany({ 'attribution.lastTouch.gclid': { $exists: true } }); // the sample's own Google orders
  let now = await status();
  assert.deepEqual([now.connected, now.account, now.campaigns.length, now.campaigns[0].cost, now.campaigns[0].alert], [true, '111-222-3333', 1, 7, null], 'only the campaign that is on');
  rows[1][3] = 6;
  await google(script, rows);
  assert.equal((await status()).campaigns[0].alert, 'no-sale');
  const [book] = await db.collection('products').find().toArray();
  const order = (touch, extra) => ({ _id: new ObjectId(), orderId: 'G' + Math.random(), createdAt: new Date(), orderStatus: 1, orderFrom: 'Website', orderOrigin: 'website', grandTotal: 410, deliveryCharge: 60, orderedItems: [{ _id: book._id, name: book.name, quantity: 1, salePrice: 350, costPriceAtOrder: 140 }], attribution: { lastTouch: { source: 'google', fbc, ...touch } }, ...extra });
  await db.collection('orders').insertMany([order({ gclid: 'a', campaignId: SHOP }), order({ gbraid: 'b' }), order({ gclid: 'c' }, { orderStatus: 6 }), order({}), order({ gclid: 'd' }, { courierStatus: { status: 'Cancelled' } })]);
  now = await status();
  assert.deepEqual([now.campaigns[0].orders, now.campaigns[0].perSale, now.campaigns[0].alert, now.ordersWithoutCampaign], [2, 610, 'too-dear', 1], 'cancelled orders and plain Google searches do not count');
  const base30 = channel(await report(), 'google');
  assert.deepEqual([base30.orders, base30.costPerOrder, base30.profitAfterAds < 0], [2, 610, true]);
  for (let n = 0; n < 5; n++) await db.collection('orders').insertOne(order({ gclid: 'm' + n, campaignId: SHOP }));
  assert.equal((await status()).campaigns[0].alert, null, 'under 200 taka is fine');

  /* ---------- The rate ---------- */
  assert.equal((await call('google-ads/rate', { body: { rate: 125, from: { $gt: '' } } })).code, 400);
  await call('google-ads/rate', { body: { rate: 130, from: day(1) } });
  near(channel(await report(), 'google').spend, 7.5 * 130 + 2.5 * 122, 'a new rate counts from its day');
  await google(script, rows);
  near(channel(await report(), 'google').spend, 7.5 * 130 + 2.5 * 122, 'sending again keeps the rate of each day');
  await call('google-ads/rate', { body: { rate: 122, from: day(100) } });

  /* ---------- Wrong messages change nothing ---------- */
  const kept = JSON.stringify(await days.find().sort({ date: 1 }).project({ receivedAt: 0 }).toArray());
  for (const [twist, code] of [
    [(m) => ({ ...m, rows: [[day(0), 'x', 'n', 1, 1, 1, 1, 1]] }), 400], [(m) => ({ ...m, rows: [[day(0), '1', 'n', -1, 1, 1, 1, 1]] }), 400], [(m) => ({ ...m, rows: [[day(0), '1', 'n', '5', 1, 1, 1, 1]] }), 400],
    [(m) => ({ ...m, rows: [['2020-01-01', '1', 'n', 1, 1, 1, 1, 1]] }), 400], [(m) => ({ ...m, rows: [null] }), 400], [(m) => ({ ...m, rows: 'x' }), 400], [(m) => ({ ...m, from: '2020-01-01' }), 400], [(m) => ({ ...m, from: { $gt: '' } }), 400],
    [(m) => ({ ...m, to: '2027-13-40' }), 400], [() => ({}), 400], [(m) => ({ ...m, account: '999-999-9999' }), 409],
  ]) assert.equal((await google(script, rows, { twist })).code, code, twist.toString());
  assert.equal((await call('google-ads/cost', { token: owner, body: {} })).code, 401, 'a panel sign-in is not the key');
  assert.equal(JSON.stringify(await days.find().sort({ date: 1 }).project({ receivedAt: 0 }).toArray()), kept);

  /* ---------- Days not received, a script that stopped, Meta not known ---------- */
  await days.deleteMany({ date: { $in: [day(4), day(5)] } });
  let gap = await report();
  assert.ok(gap.dataQuality.warnings.some((text) => text.includes('missing for 2 days')));
  assert.deepEqual([gap.summary.adSpend.basis, gap.summary.expectedContribution.amount !== null], ['estimated', true], 'profit stays, marked as an estimate');
  await db.collection('googleadsettings').updateOne({}, { $set: { lastAt: new Date(Date.now() - 7 * 36e5) } });
  assert.equal((await status()).late, true);
  await google(script, rows);
  assert.equal((await status()).late, false);
  const meta = await db.collection('metaadspends').findOneAndDelete({ date: day(3) }), saved = meta.value || meta;
  gap = await report(day(3), day(3));
  assert.deepEqual([gap.summary.adSpend.amount, gap.dataQuality.adSpendCoverage, channel(gap, 'meta').spend], [null, 0, null], 'Google alone does not make the ad cost complete');
  await db.collection('metaadspends').insertOne(saved);

  /* ---------- Accounts in other money ---------- */
  const other = (await call('google-ads/script', { body: { address } })).data.script;
  await google(other, rows, { currency: 'EUR', customer: '5' });
  now = await status();
  assert.deepEqual([now.currency, now.account], ['EUR', '5']);
  await days.deleteMany({});
  await google(other, rows, { currency: 'EUR', customer: '5', zone: 'America/New_York' });
  now = await status();
  assert.deepEqual([now.needsRate, now.sameDays, channel(await report(), 'google').spend], [true, false, 0], 'dollar rate is not used for euros');
  assert.ok((await report()).dataQuality.warnings.some((text) => text.includes('not counted yet')));
  await days.deleteMany({});
  await google(other, rows, { currency: 'BDT', customer: '5' });
  near(channel(await report(), 'google').spend, 10, 'taka needs no rate');
  assert.equal((await status()).campaigns[0].alert, null, 'the 10 dollar rule is for dollars');
  await Promise.all([days.deleteMany({}), db.collection('googleadsettings').deleteMany({})]);

  /* ---------- The page: from nothing to connected ---------- */
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  await context.addInitScript((value) => { if (location.protocol === 'about:') return; localStorage.setItem('profit_admin_token', value); localStorage.setItem('co_admin_token', value); }, owner);
  const page = await context.newPage(), problems = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('dialog', (dialog) => { if (dialog.type() !== 'confirm') problems.push('dialog ' + dialog.message()); dialog.accept(); });
  const load = async () => { await page.goto('about:blank'); await page.goto(base + '/upload/static/profit-dashboard.html#ads'); await page.locator('[data-range="30d"]').evaluate((button) => button.click()); await page.waitForFunction(() => !document.body.classList.contains('is-busy') && !document.querySelector('.is-busy, .is-stale')); await page.locator('[data-channel="meta"]').waitFor(); };
  await load();
  assert.ok((await page.locator('#channelNote').innerText()).includes('Google cost is not in these numbers'));
  await page.locator('#metaBtn').click();
  await page.locator('#googleState', { hasText: 'Not set up' }).waitFor();
  await page.locator('#googleOpen').click();
  await page.locator('#googleRate').fill('122');
  assert.equal(await page.locator('#googleFrom').isVisible(), false);
  await page.locator('#googleSave').click();
  await page.locator('#googleScript').waitFor();
  await page.getByRole('button', { name: 'Copy script' }).click();
  const pasted = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(await page.locator('#googleLocal').isVisible(), true, 'a local copy says that its script cannot work');
  assert.ok(pasted.includes('/api/google-ads/cost') && pasted.includes('function main()'));
  if (shots) await page.screenshot({ path: path.join(shots, 'google-setup.png') });
  await google(pasted, rows);
  await load();
  assert.equal(await page.locator('main img:not(.book-cover), .drawer img').count(), 0, 'a campaign name is never page code');
  assert.ok((await page.locator('[data-channel="google"]').innerText()).includes('1,220'));
  assert.ok((await page.locator('#campaignTable tr', { hasText: 'Shopping' }).getByRole('img').getAttribute('aria-label')) === 'Google');
  await db.collection('orders').deleteMany({ 'attribution.lastTouch.source': 'google' });
  await page.locator('#refreshBtn').click();
  await page.locator('.ad-alert.stop', { hasText: 'has spent $10.00 without one order' }).waitFor();
  await page.locator('#metaBtn').click();
  await page.locator('#googleState', { hasText: 'Last received: just now' }).waitFor();
  await page.locator('#googleOpen', { hasText: 'Settings' }).click();
  await page.locator('#googleRate').fill('100'); await page.locator('#googleFrom').fill(day(20)); await page.locator('#googleSave').click();
  await page.locator('#googleStatus', { hasText: 'Rate saved' }).waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('[data-channel="google"]').textContent.includes('1,000'));
  await page.locator('#metaBtn').click(); await page.locator('#googleOpen').click();
  await page.getByRole('button', { name: 'Make a new script' }).click();
  await page.waitForFunction((old) => { const now = document.querySelector('#googleScript').value; return now && now !== old; }, pasted);
  assert.equal((await google(pasted, rows)).code, 401);
  await page.keyboard.press('Escape');
  await page.locator('#tab-overview').click();
  assert.ok((await page.locator('#bookNote').innerText()).includes('ad spend is not paired with a book'));
  if (shots) { await page.locator('#tab-ads').click(); await page.waitForTimeout(300); await page.screenshot({ path: path.join(shots, 'google-ads.png'), fullPage: true }); }
  // Phone.
  await page.setViewportSize({ width: 390, height: 844 });
  await load();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok(await page.locator('.channel-table').evaluate((table) => table.getBoundingClientRect().right <= innerWidth), 'the table fits the phone');
  if (shots) await page.screenshot({ path: path.join(shots, 'google-ads-390.png') });
  await page.locator('#metaBtn').click(); await page.locator('#googleOpen').click();
  await page.locator('#googleSave').waitFor(); await page.waitForTimeout(350);
  const drawer = await page.locator('#dataDrawer').boundingBox();
  assert.ok(drawer.x >= 0 && drawer.x + drawer.width <= 390.5);
  assert.deepEqual(problems, []);
  console.log('Google Ads checks passed: labels, script, key, rate, profit, stop rules, wrong messages, gaps, other money, the page.');
  await browser.close();
  process.exit(0);
})().catch((error) => { console.error(error); process.exit(1); });
