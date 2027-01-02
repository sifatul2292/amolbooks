// TikTok ad cost: reading it (a stand-in answers as TikTok's documentation shows), the rate, profit,
// what the panel says when TikTok is not connected or fails, the connect script and the page.
//   NODE_PATH=<folder with playwright> node scripts/check-tiktok-ads.cjs [folder for screenshots]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..'), deps = root + '/api/node_modules';
const { MongoClient } = require(deps + '/mongodb');
const tiktokStandIn = require('./tiktok-ads-stand-in.cjs');
const { chromium } = require('playwright');

const port = 3083, mongoPort = 27083, base = 'http://localhost:' + port, shots = process.argv[2];
const AMOL = '7111111111111111111', OTHER = '7222222222222222222', TOKEN = 'check-token-0123456789abcdef';
const near = (a, b, label) => assert.ok(Math.abs(a - b) < 0.01, `${label}: ${a} is not ${b}`);
const day = (back) => new Date(Date.now() + 6 * 36e5 - back * 864e5).toISOString().slice(0, 10); // Dhaka
let preview, browser;
process.on('exit', () => preview && preview.exitCode === null && preview.kill('SIGTERM'));
setTimeout(() => { console.error('Stopped: the checks took longer than 80 seconds'); process.exit(1); }, 80000).unref();

const world = {
  token: TOKEN, app: { id: '7333', secret: 'check-secret', code: 'code-1' },
  accounts: { [OTHER]: { name: 'Another shop', currency: 'USD', timezone: 'Etc/GMT-6', display_timezone: 'Asia/Dhaka' }, [AMOL]: { name: 'Amol <b>Books</b>', currency: 'USD', timezone: 'Etc/GMT-6', display_timezone: 'Asia/Dhaka' } },
  rows: [
    { account: AMOL, date: day(0), id: '1801', name: 'Dua reel <img src=x onerror=alert(1)>', spend: 1.5, impressions: 900, clicks: 40 },
    { account: AMOL, date: day(1), id: '1801', name: 'Dua reel', spend: 3, impressions: 2000, clicks: 90, purchases: 2, value: 6 },
    { account: AMOL, date: day(1), id: '1802', name: 'Deleted campaign', spend: 0.5, impressions: 100, clicks: 4, deleted: true },
    { account: AMOL, date: day(2), id: '1803', name: 'Boosted on the phone', spend: 2, impressions: 800, clicks: 12, origin: 'PROMOTE' },
    { account: AMOL, date: day(60), id: '1804', name: 'Old campaign', spend: 5, impressions: 100, clicks: 10 },
    { account: AMOL, date: day(120), id: '1804', name: 'Old campaign', spend: 4, impressions: 100, clicks: 10 },
    { account: OTHER, date: day(1), id: '1901', name: 'Not ours', spend: 999, impressions: 1, clicks: 1 },
  ],
};

/** The script the owner runs on the server, with its questions answered. */
const connect = (base_, file, answers) => new Promise((resolve) => {
  const child = spawn(process.execPath, [root + '/scripts/connect-tiktok-ads.cjs', file], { env: { ...process.env, TIKTOK_ADS_API_BASE: base_ } });
  let text = '';
  child.stdout.on('data', (chunk) => (text += chunk)); child.stderr.on('data', (chunk) => (text += chunk));
  child.on('exit', (code) => resolve({ code, text }));
  child.stdin.end(answers.join('\n') + '\n');
});

(async () => {
  const tiktok = await tiktokStandIn(world);

  /* ---------- Connecting on the server ---------- */
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tiktok-check-')), env = folder + '/.env', first = 'DB_NAME=x\nTIKTOK_ADS_ACCESS_TOKEN=old\nKEY="a=b $c"';
  fs.writeFileSync(env, first, { mode: 0o640 });
  const came = (code) => 'https://apisub.amolbooks.com/tiktok-connected?state=x&code=zzz&auth_code=' + code + '&id=1';
  for (const answers of [['7333', 'wrong', came('code-1')], ['7333', 'check-secret', came('used')], ['7333', 'check-secret', 'https://localhost/'], ['7333', 'check-secret', came('code-1'), '9'], ['7333']]) {
    const tried = await connect(tiktok.base, env, answers);
    assert.deepEqual([tried.code, tried.text.includes('NOT CONNECTED'), fs.readFileSync(env, 'utf8')], [1, true, first], answers.join());
  }
  world.app.code = 'code-2';
  const joined = await connect(tiktok.base, env, ['7333', 'check-secret', came('code-2'), '2']);
  assert.equal(joined.code, 0, joined.text);
  assert.ok(joined.text.includes('Another shop (' + OTHER) && joined.text.includes('TIKTOK CONNECTED: Amol'));
  assert.ok(!joined.text.includes(TOKEN) && !joined.text.includes('check-secret'), 'neither the token nor the secret is shown');
  assert.equal(fs.readFileSync(env, 'utf8'), 'DB_NAME=x\nKEY="a=b $c"\nTIKTOK_ADS_ACCESS_TOKEN=' + TOKEN + '\nTIKTOK_ADS_ADVERTISER_ID=' + AMOL + '\n');
  assert.deepEqual([fs.statSync(env).mode & 0o777, fs.readdirSync(folder)], [0o640, ['.env']]);
  fs.rmSync(folder, { recursive: true });
  tiktok.asked.length = 0;

  /* ---------- The server: an unusable answer at first ---------- */
  world.token = 'not-yet';
  preview = spawn(process.execPath, [root + '/scripts/preview-profit-dashboard.cjs'], {
    env: { ...process.env, PORT: port, PREVIEW_MONGO_PORT: mongoPort, PREVIEW_ORDER_S: 0, PREVIEW_PEOPLE: 0, PREVIEW_NO_GOOGLE: 1, PREVIEW_TIKTOK: 'own', TIKTOK_ADS_API_BASE: tiktok.base, TIKTOK_ADS_ACCESS_TOKEN: TOKEN, TIKTOK_ADS_ADVERTISER_ID: AMOL }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  preview.stderr.on('data', (chunk) => (log += chunk));
  await new Promise((resolve, reject) => {
    preview.stdout.on('data', (text) => { log += text; if (String(text).includes('Open http')) resolve(); });
    preview.once('exit', (code) => reject(new Error('Preview stopped: ' + code + log)));
  });
  const client = await new MongoClient('mongodb://127.0.0.1:' + mongoPort + '/profit_preview').connect(), db = client.db();
  const days = db.collection('tiktokaddays'), settings = db.collection('tiktokadsettings');
  const signIn = async (role) => (await (await fetch(base + '/preview' + (role ? '?role=' + role : ''))).text()).match(/token","([^"]+)"/)[1];
  const owner = await signIn(), sales = await signIn('salesman');
  const call = async (url, { token = owner, body } = {}) => {
    const response = await fetch(base + '/api/' + url, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { administrator: token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { code: response.status, ...(await response.json()) };
  };
  const status = async () => (await call('tiktok-ads/status')).data;
  const sync = (from = day(29), to = day(0)) => call('tiktok-ads/sync', { body: { startDate: from, endDate: to } });
  const report = async (from = day(29), to = day(0)) => (await call(`v2/dashboard/decision-analytics?startDate=${from}&endDate=${to}`)).data;
  const channel = (data) => data.adChannels.find((row) => row.key === 'tiktok');
  const says = (data, words) => data.dataQuality.tiktokWarnings.some((text) => words.test(text)) && data.dataQuality.warnings.some((text) => words.test(text));

  for (const token of ['', sales]) for (const [url, body] of [['tiktok-ads/status'], ['tiktok-ads/sync', {}], ['tiktok-ads/rate', {}]]) assert.equal((await call(url, { token, body })).code, 401, url);
  const before = await report();
  assert.deepEqual([channel(before).spend, channel(before).orders > 0, says(before, /not connected/)], [null, true, true], 'orders from TikTok ads, and a cost that is not known: never a zero');
  assert.equal(before.summary.adSpend.basis, 'estimated');
  const refused = await sync();
  assert.deepEqual([refused.code, /does not accept the access token/.test(refused.message)], [502, true]);
  let now = await status();
  assert.deepEqual([now.ready, now.connected, /access token/.test(now.error), await days.countDocuments()], [true, false, true, 0]);
  const without = await report();
  assert.deepEqual([channel(without).spend, without.summary.expectedContribution.amount], [null, before.summary.expectedContribution.amount], 'everything else still shows');
  assert.equal((await call('tiktok-ads/rate', { body: { rate: 122 } })).code, 400);

  /* ---------- It works by itself: nobody presses anything ---------- */
  world.token = TOKEN;
  tiktok.asked.length = 0;
  const until = async (ready, label) => { for (let left = 300; left; left--) { if (await ready()) return; await new Promise((resolve) => setTimeout(resolve, 100)); } assert.fail(label); };
  await until(() => days.countDocuments().then((many) => many === 90), 'the server reads 90 days shortly after it starts');
  await until(async () => (await status()).lastAt, 'the time is kept');
  const reports = tiktok.asked.filter((one) => one.path.includes('/report/'));
  assert.equal(reports.length, 6, 'three parts of 30 days, for ads and for boosted videos');
  assert.ok(reports.every((one) => one.query.advertiser_id === AMOL && one.query.page_size === '1000'));
  now = await status();
  assert.deepEqual([now.connected, now.error, now.late, now.account, now.currency, now.sameDays, now.needsRate, now.firstUnpriced], [true, null, false, AMOL, 'USD', true, true, day(60)]);
  const unpriced = await report();
  assert.deepEqual([channel(unpriced).spend, channel(unpriced).clicks, says(unpriced, /enter the dollar rate/)], [null, 146, true], 'dollars without a rate are not zero taka');
  near(unpriced.summary.adSpend.amount, before.summary.adSpend.amount, 'nothing counted yet');

  /* ---------- The rate and the profit ---------- */
  for (const body of [{}, { rate: 0 }, { rate: 'x' }, { rate: 5000 }, { rate: true }, { rate: 122, from: { $gt: '' } }, { rate: 122, from: '2027-02-31' }]) assert.equal((await call('tiktok-ads/rate', { body })).code, 400, JSON.stringify(body));
  assert.equal((await call('tiktok-ads/rate', { body: { rate: 122, from: day(0) } })).code, 200);
  const after = await report(), cost = 7 * 122; // 1.5 + 3 + 0.5 deleted + 2 boosted
  near(after.summary.adSpend.amount - before.summary.adSpend.amount, cost, 'ad spend');
  near(before.summary.expectedContribution.amount - after.summary.expectedContribution.amount, cost, 'profit');
  near(after.profitBridge.expected.adSpend.amount, after.summary.adSpend.amount, 'the bridge');
  const trend = (data, date) => data.trend.find((row) => row.date === date);
  near(trend(after, day(1)).adSpend - trend(before, day(1)).adSpend, 3.5 * 122, 'one day');
  near(trend(before, day(1)).expectedContribution - trend(after, day(1)).expectedContribution, 3.5 * 122, 'profit of one day');
  const mine = channel(after), meta = (data) => data.adChannels.find((row) => row.key === 'meta');
  assert.deepEqual([Math.round(mine.spend), mine.views, mine.clicks, mine.reported, mine.missingDays], [cost, 3800, 146, 2, 0]);
  near(meta(after).spend, meta(before).spend, 'Meta stays');
  assert.deepEqual(after.dataQuality.tiktokWarnings, []);
  const line = after.orderQuality.campaigns.find((row) => row.campaignId === '1801');
  assert.deepEqual([line.channel, line.spend, line.reportedPurchaseValue], ['tiktok', 4.5 * 122, 6 * 122]);
  near(channel(await report(day(60), day(60))).spend, 610, 'the first rate also counts for the days before it');
  await sync(); await sync();
  near(channel(await report()).spend, cost, 'read again, counted once');
  await call('tiktok-ads/rate', { body: { rate: 130, from: day(1) } });
  await sync();
  near(channel(await report()).spend, 5 * 130 + 2 * 122, 'a new rate counts from its day, and reading again keeps it');
  await call('tiktok-ads/rate', { body: { rate: 122, from: day(200) } });
  world.rows[1].spend = 3.25;
  await sync();
  near(channel(await report()).spend, 7.25 * 122, 'a correction by TikTok replaces the day');
  world.rows[1].spend = 3;

  /* ---------- Older than what is known ---------- */
  let old = await report(day(125), day(100));
  assert.deepEqual([channel(old).spend, channel(old).missingDays, says(old, /missing for 26 days/)], [null, 26, true]);
  tiktok.asked.length = 0;
  assert.deepEqual([(await sync(day(125), day(85))).days, (await sync('2020-01-01', day(0))).code, (await sync(day(0), day(1))).code, (await sync({ $gt: '' }, day(1))).code], [41, 400, 400, 400]);
  old = await report(day(125), day(100));
  assert.deepEqual([Math.round(channel(old).spend), channel(old).missingDays], [488, 0]);

  /* ---------- Meta typed in by hand ---------- */
  await db.collection('metaadspends').updateOne({ date: day(1) }, { $set: { source: 'manual' } });
  assert.ok(says(await report(), /On 1 day the Meta cost was typed in by hand/));
  await db.collection('metaadspends').updateOne({ date: day(1) }, { $set: { source: 'api' } });
  await db.collection('metaadspends').updateOne({ date: day(3) }, { $set: { source: 'manual' } });
  assert.deepEqual((await report()).dataQuality.tiktokWarnings, [], 'no TikTok cost on that day');

  /* ---------- Answers that must not be saved ---------- */
  const kept = async () => JSON.stringify(await days.find().sort({ date: 1 }).project({ receivedAt: 0 }).toArray()), was = await kept();
  const page = (list, info) => [200, { code: 0, message: 'OK', data: { list, page_info: { page: 1, page_size: 1000, total_number: list.length, total_page: 1, ...info } } }];
  const row = (metrics, dimensions) => ({ dimensions: { campaign_id: '1801', stat_time_day: day(1) + ' 00:00:00', ...dimensions }, metrics: { campaign_name: 'x', spend: '1.00', ...metrics } });
  for (const [answer, words] of [
    [[200, { code: 40100, message: 'Requests made too frequently.', data: {} }], /asked us to wait/], [[200, { code: 40001, message: 'No permission', data: {} }], /may not read/],
    [[200, { code: 51000, message: 'Broken for ' + TOKEN, data: {} }], /51000.*Broken for …/], [[200, { code: 20001, message: 'Partially successful', data: {} }], /20001/], [[502, 'Bad gateway'], /cannot be read \(HTTP 502\)/],
    [page([row({ spend: '-' })]), /not right/], [page([row({ spend: undefined })]), /not right/], [page([row({}, { stat_time_day: '2020-01-01 00:00:00' })]), /not right/], [page([row({}, { campaign_id: '-' })]), /not right/],
    [page([row()], { total_page: undefined }), /not complete/], [page([row()], { total_page: 900 }), /not complete/], [[200, { code: 0, message: 'OK', data: {} }], /not complete/],
  ]) {
    world.broken = (where) => where.includes('/report/') && answer;
    const tried = await sync();
    assert.deepEqual([tried.code, words.test(tried.message)], [502, true], tried.message);
    assert.ok(words.test((await status()).error));
  }
  // The second of two questions fails: the first is not saved alone.
  world.broken = (where, query) => String(query.filtering).includes('PROMOTE') && [200, { code: 50000, message: 'System error', data: {} }];
  world.rows[1].spend = 8;
  assert.equal((await sync()).code, 502);
  world.rows[1].spend = 3; world.broken = undefined;
  assert.equal(await kept(), was, 'a failed try changes no day');
  assert.ok(!log.includes(TOKEN), 'the token is never in the log');
  await sync();
  assert.equal((await status()).error, null, 'a good try clears the message');

  // More than one page.
  const many = Array.from({ length: 2300 }, (_, index) => ({ account: AMOL, date: day(5), id: String(5000 + index), name: 'c' + index, spend: 0.01, impressions: 1, clicks: 0 }));
  world.rows.push(...many);
  await sync(day(5), day(5));
  near(channel(await report(day(5), day(5))).spend, 23 * 122, 'all pages are read');
  world.rows.splice(-many.length);
  await sync(day(5), day(5));
  assert.equal(channel(await report(day(5), day(5))).spend, 0, 'TikTok itself said zero');

  /* ---------- It stopped ---------- */
  await settings.updateOne({}, { $set: { lastAt: new Date(Date.now() - 30 * 36e5) } });
  await days.deleteMany({ date: day(0) });
  const stopped = await report(), today = await report(day(0), day(0));
  assert.deepEqual([(await status()).late, says(stopped, /missing for 1 day,/), says(stopped, /last came in on/), stopped.summary.adSpend.basis], [true, true, true, 'estimated']);
  assert.deepEqual([channel(today).spend, says(today, /missing for 1 day,/), today.summary.expectedContribution.amount !== null], [null, true, true]);
  assert.deepEqual((await report(day(20), day(10))).dataQuality.tiktokWarnings, [], 'a period before it stopped is complete');
  await sync();
  assert.deepEqual((await report()).dataQuality.tiktokWarnings, []);

  /* ---------- Accounts in other money and time ---------- */
  Object.assign(world.accounts[AMOL], { currency: 'EUR', timezone: 'Etc/GMT+8', display_timezone: 'America/Los_Angeles' });
  await days.deleteMany({});
  await sync();
  now = await status();
  assert.deepEqual([now.needsRate, now.rate, now.sameDays, channel(await report()).spend], [true, null, false, null], 'the dollar rate is not used for euros');
  Object.assign(world.accounts[AMOL], { currency: 'BDT', timezone: 'Etc/GMT-6', display_timezone: 'Asia/Dhaka' });
  await days.deleteMany({});
  await sync();
  near(channel(await report()).spend, 7, 'taka needs no rate');

  /* ---------- The page ---------- */
  Object.assign(world.accounts[AMOL], { currency: 'USD' });
  await Promise.all([days.deleteMany({}), settings.deleteMany({})]);
  await db.collection('googleadsettings').updateOne({ _id: 'google' }, { $set: { rate: 121, rateFor: 'USD' } }, { upsert: true });
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await context.addInitScript((value) => { if (location.protocol === 'about:') return; localStorage.setItem('profit_admin_token', value); localStorage.setItem('co_admin_token', value); }, owner);
  const tab = await context.newPage(), problems = [];
  tab.setDefaultTimeout(8000);
  tab.on('pageerror', (error) => problems.push(error.message));
  tab.on('dialog', (dialog) => { problems.push('dialog ' + dialog.message()); dialog.accept(); });
  const idle = () => tab.waitForFunction(() => !document.querySelector('.is-busy, .is-stale') && !document.querySelector('#report').hidden);
  const load = async (pane) => { await tab.goto('about:blank'); await tab.goto(base + '/upload/static/profit-dashboard.html#' + pane); await tab.locator('[data-range="30d"]').evaluate((button) => button.click()); await idle(); };
  await load('overview');
  await tab.locator('#tiktokGap', { hasText: 'their cost is not connected' }).getByRole('button', { name: 'Open TikTok ads' }).click();
  await tab.locator('#dataDrawer', { hasText: 'TikTok ads' }).waitFor();
  assert.equal(await tab.locator('#tiktokRatePart').isVisible(), false);
  await tab.keyboard.press('Escape');
  await tab.locator('#tab-ads').click();
  assert.ok((await tab.locator('#channelNote').innerText()).includes('TikTok cost is not in these numbers'));
  assert.ok((await tab.locator('[data-channel="tiktok"] [data-label="Cost"]').innerText()).includes('—'));
  world.token = 'changed';
  await tab.locator('#metaBtn').click(); await tab.locator('#tiktokSync').click();
  await tab.locator('#errorText', { hasText: 'does not accept the access token' }).waitFor();
  await tab.locator('.ad-alert', { hasText: 'TikTok cost could not be read' }).waitFor();
  world.token = TOKEN;
  await tab.locator('#metaBtn').click(); await tab.locator('#tiktokSync').click();
  await tab.locator('.ad-alert', { hasText: 'the rate for USD is missing' }).getByRole('button').click();
  assert.equal(await tab.locator('#tiktokRate').inputValue(), '121', 'the Google rate is offered, not used by itself');
  await tab.waitForTimeout(300);
  if (shots) await tab.screenshot({ path: path.join(shots, 'tiktok-rate.png') });
  await tab.locator('#tiktokRate').fill('122'); await tab.locator('#tiktokSave').click();
  await tab.locator('#tiktokStatus', { hasText: 'Rate saved' }).waitFor();
  await tab.keyboard.press('Escape');
  await tab.waitForFunction(() => document.querySelector('[data-channel="tiktok"]').textContent.includes('854'));
  assert.equal(await tab.locator('.ad-alert', { hasText: 'TikTok' }).count(), 0);
  assert.ok((await tab.locator('#campaignTable tr', { hasText: 'Dua reel' }).getByRole('img').getAttribute('aria-label')) === 'TikTok');
  assert.equal(await tab.locator('main img:not(.book-cover), .drawer img').count(), 0, 'a campaign name is never page code');
  if (shots) await tab.screenshot({ path: path.join(shots, 'tiktok-ads.png'), fullPage: true });
  await tab.locator('#tab-overview').click();
  assert.equal(await tab.locator('#tiktokGap').innerText(), '');
  assert.ok((await tab.locator('#bookNote').innerText()).includes('ad spend is not paired with a book'));
  await tab.setViewportSize({ width: 390, height: 844 });
  await settings.updateOne({}, { $set: { lastAt: new Date(Date.now() - 30 * 36e5) } });
  await load('overview');
  await tab.locator('#tiktokGap', { hasText: 'last came in on' }).waitFor();
  assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (shots) await tab.screenshot({ path: path.join(shots, 'tiktok-390.png') });
  await tab.locator('#metaBtn').click();
  await tab.waitForTimeout(300);
  const pop = await tab.locator('#metaPop').boundingBox();
  assert.ok(pop.x >= 0 && pop.x + pop.width <= 390.5, 'the menu fits the phone');
  assert.ok(await tab.locator('#metaPop .button:visible').evaluateAll((all) => all.length > 3 && all.every((one) => one.scrollWidth <= one.clientWidth + 1)), 'the words fit in the buttons');
  if (shots) await tab.screenshot({ path: path.join(shots, 'tiktok-menu-390.png') });
  assert.deepEqual(problems, []);
  console.log('TikTok ads checks passed: connecting, reading by itself, rate, profit, gaps, wrong answers, other money, the page.');
  await browser.close();
  process.exit(0);
})().catch((error) => { console.error(error); process.exit(1); });
