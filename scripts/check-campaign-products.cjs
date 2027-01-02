// Disposable MongoDB, real guarded HTTP and Chrome; no production data or Meta requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..'), deps = root + '/api/node_modules';
require(deps + '/reflect-metadata');
const mongoose = require(deps + '/mongoose');
const { Module, VersioningType } = require(deps + '/@nestjs/common');
const { NestFactory } = require(deps + '/@nestjs/core');
const { PassportModule } = require(deps + '/@nestjs/passport');
const { MongooseModule } = require(deps + '/@nestjs/mongoose');
const { ConfigModule } = require(deps + '/@nestjs/config');
const jwt = require(deps + '/jsonwebtoken');
const { chromium } = require('playwright');
const { CampaignProductService } = require('../api/dist/pages/meta-ads/campaign-product.service');
const { CampaignProductSchema } = require('../api/dist/pages/meta-ads/schema/campaign-product.schema');
const { MetaAdSpendSchema } = require('../api/dist/pages/meta-ads/schema/meta-ad-spend.schema');
const { SpecialPackageSchema } = require('../api/dist/schema/special-package.schema');
const { MetaAdsModule } = require('../api/dist/pages/meta-ads/meta-ads.module');
const { DecisionDashboardService } = require('../api/dist/pages/dashboard/decision-dashboard.service');
const { JwtAdminStrategy } = require('../api/dist/pages/admin/jwt-admin.strategy');
const { TiktokAdsService } = require('../api/dist/pages/tiktok-ads/tiktok-ads.service');
const { TiktokAdDaySchema, TiktokAdSettingSchema } = require('../api/dist/pages/tiktok-ads/tiktok-ads.schema');
const { GoogleAdDaySchema, GoogleAdSettingSchema } = require('../api/dist/pages/google-ads/google-ads.schema');
const { customerManagerPages } = require('../api/dist/pages/customer-manager/customer-manager-pages');
const dbPath = fs.mkdtempSync(path.join(os.tmpdir(), 'campaign-products-'));
const mongo = spawn('mongod', ['--dbpath', dbPath, '--port', '27046', '--bind_ip', '127.0.0.1'], { stdio: ['ignore', 'pipe', 'pipe'] });
let connection, app, browser;
(async () => {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Fixture MongoDB timed out')), 15000);
    mongo.once('error', reject); mongo.once('exit', (code) => { clearTimeout(timeout); reject(new Error('Fixture MongoDB exited: ' + code)); });
    mongo.stdout.on('data', (data) => { if (String(data).includes('Waiting for connections')) { clearTimeout(timeout); resolve(); } });
  });
  connection = await mongoose.createConnection('mongodb://127.0.0.1:27046/campaign_products_fixture').asPromise();
  const plain = (name) => connection.model(name, new mongoose.Schema({}, { strict: false }));
  const Products = plain('Product'), Orders = plain('Order');
  const Packages = connection.model('SpecialPackage', SpecialPackageSchema);
  const Mappings = connection.model('CampaignProduct', CampaignProductSchema), Spend = connection.model('MetaAdSpend', MetaAdSpendSchema);
  const GoogleDays = connection.model('GoogleAdDay', GoogleAdDaySchema), TiktokDays = connection.model('TiktokAdDay', TiktokAdDaySchema), TiktokSettings = connection.model('TiktokAdSetting', TiktokAdSettingSchema);
  const tiktokAds = new TiktokAdsService(TiktokDays, TiktokSettings, connection.model('GoogleAdSetting', GoogleAdSettingSchema));
  await Mappings.init();
  const id = () => new mongoose.Types.ObjectId(), a = id(), b = id(), pack = id(), missing = id();
  const date = '2026-12-08';
  await Products.create([{ _id: a, name: 'নামাজ হৃদয়ের প্রশান্তি' }, { _id: b, name: '<img src=x onerror=alert(1)>' }]);
  await Products.create(Array.from({ length: 15 }, (_, index) => ({ name: 'Search test book ' + String(index + 1).padStart(2, '0') })));
  await Packages.create({ _id: pack, name: 'Selected package', slug: 'selected-package', salePrice: 400, products: [] });
  const breakdown = [
    { campaignId: '111', campaignName: 'Book launch <script>bad()</script>', spend: 80 },
    { campaignId: '111', campaignName: 'Book launch <script>bad()</script>', spend: 20 },
    { campaignId: '222', campaignName: 'Retargeting', spend: 50 },
    { campaignId: '333', campaignName: 'Package campaign', spend: 100 },
  ];
  await Spend.create({ date, source: 'api', spend: 250, breakdown });
  const service = new CampaignProductService(Mappings, Spend, Orders, Products, Packages, GoogleDays, tiktokAds);
  let data = (await service.report(date, date)).data;
  assert.equal(data.campaigns.length, 3); assert.equal(data.campaigns.find((row) => row.campaignId === '111').spend, 100);
  assert.equal(data.results.length, 0); assert.equal(data.complete, true);
  for (const [campaignId, productId] of [['111', a], ['222', a], ['333', pack]]) await service.pair({ campaignId, productId: String(productId) });
  await service.pair({ campaignId: '111', productId: String(a) });
  assert.equal(await Mappings.countDocuments(), 3, 'repeat save is an upsert');
  const line = (product = a, extra = {}) => ({ _id: product, quantity: 1, salePrice: 100, ...extra });
  const order = (extra = {}) => ({ _id: id(), createdAt: new Date('2026-12-07T18:00:00Z'), orderStatus: 1,
    grandTotal: 160, deliveryCharge: 60, orderedItems: [line()], phoneNo: 'PRIVATE PHONE', ...extra });
  await Orders.collection.insertMany([
    order({ orderedItems: [line(a, { quantity: 2 }), line(b)], grandTotal: 330, orderStatus: 5 }), // 270 net → A 180, B 90
    order({ orderedItems: [line(), line()], grandTotal: 210, refundAmount: 30, courierStatus: { status: 'delivered' }, createdAt: new Date('2026-12-08T17:59:59.999Z') }), // A 120
    order({ orderOrigin: 'admin' }), // 100, all sources
    order({ orderedItems: [line(pack, { salePrice: 400, quantity: 2 })], grandTotal: 860 }),
    order({ createdAt: new Date('2026-12-07T17:59:59.999Z') }), order({ createdAt: new Date('2026-12-08T18:00:00Z') }),
    ...[6, 7, 9].map((orderStatus) => order({ orderStatus })),
    ...['cancelled', 'returned', 'refunded'].map((status) => order({ courierStatus: { status } })),
    order({ orderedItems: [line(a, { salePrice: 0, isGift: true }), line(b)], grandTotal: 160 }),
  ]);
  data = (await service.report(date, date)).data;
  let row = data.results.find((row) => row.productId === String(a));
  assert.equal(row.spend, 150); assert.equal(row.campaignIds.length, 2);
  assert.equal(row.orders, 3); assert.equal(row.units, 5, 'repeated lines and quantities do not multiply order count');
  assert.equal(row.revenue, 400, 'mixed baskets, shipping, discounts and partial refunds respected');
  assert.equal(row.roas, 2.67); assert.equal(row.costPerOrder, 50);
  assert.equal(row.deliveredOrders, 2); assert.equal(row.deliveredRevenue, 300); assert.equal(row.deliveredRoas, 2);
  assert.equal(data.results.find((row) => row.productId === String(pack)).revenue, 800);
  assert.equal(data.summary.totalAdSpend, 250);
  assert.equal(data.summary.pairedAdSpend, 250);
  assert.equal(data.summary.revenue, 1200);
  assert.equal(data.summary.averageRoas, 4.8, 'average is total revenue / total spend, not an average of rounded ratios');
  await service.pair({ campaignId: '111', productIds: [String(a), String(b), String(a)] });
  assert.equal((await Mappings.findOne({ campaignId: '111' })).products.length, 2, 'duplicate IDs cannot multiply counts');
  data = (await service.report(date, date)).data;
  row = data.results.find((row) => row.productIds.includes(String(a)));
  assert.equal(row.productIds.length, 2); assert.equal(row.orders, 4, 'one basket containing both books counts once');
  assert.equal(row.units, 7); assert.equal(row.revenue, 590); assert.equal(row.spend, 150);
  assert.equal(data.summary.averageRoas, 5.56);
  await assert.rejects(service.pair({ campaignId: '111', productId: String(a) }), /Reload/, 'a stale single-product panel cannot erase a multi-product selection');
  await assert.rejects(service.pair({ campaignId: '111', productIds: [String(a), String(missing)] }), /Product not found/);
  assert.equal((await Mappings.findOne({ campaignId: '111' })).products.length, 2, 'invalid selection leaves the whole saved pairing intact');
  await service.pair({ campaignId: '222', productIds: [String(b), String(pack)] });
  data = (await service.report(date, date)).data;
  assert.equal(data.results.length, 1, 'transitively overlapping campaigns form one group');
  assert.equal(data.results[0].productIds.length, 3); assert.equal(data.results[0].campaignIds.length, 3);
  assert.equal(data.results[0].spend, 250); assert.equal(data.results[0].orders, 5);
  assert.equal(data.results[0].units, 9); assert.equal(data.results[0].revenue, 1390);
  assert.equal(data.summary.revenue, 1390); assert.equal(data.summary.averageRoas, 5.56, 'shared product revenue and campaign spend each counted once');
  await service.pair({ campaignId: '111', productIds: [String(a)] });
  await service.pair({ campaignId: '222', productIds: [] });
  data = (await service.report(date, date)).data;
  assert.equal(data.summary.totalAdSpend, 250); assert.equal(data.summary.pairedAdSpend, 200);
  assert.equal(data.summary.unpairedCampaigns, 1); assert.equal(data.summary.averageRoas, 6);
  await service.pair({ campaignId: '222', productIds: [String(a)] });
  await Mappings.updateOne({ campaignId: '111' }, { $unset: { products: 1 } });
  data = (await service.report(date, date)).data;
  assert.deepEqual(data.campaigns.find((row) => row.campaignId === '111').productIds, [String(a)], 'original scalar mappings work without a data migration');
  assert.equal(data.summary.averageRoas, 4.8);
  assert.ok(!JSON.stringify(data).includes('PRIVATE PHONE'));
  for (const bad of [null, {}, { campaignId: { $ne: null }, productId: String(a) }, { campaignId: '111' }, { campaignId: '111', productId: { $ne: null } }]) await assert.rejects(service.pair(bad));
  await assert.rejects(service.pair({ campaignId: '999', productId: String(a) }), /Campaign not found/);
  await assert.rejects(service.pair({ campaignId: '111', productId: String(missing) }), /Product not found/);
  for (const productIds of [null, {}, [null], ['bad'], [String(a), { $ne: null }]]) await assert.rejects(service.pair({ campaignId: '111', productIds }));
  await assert.rejects(service.pair({ campaignId: '111', productIds: [String(a)], productId: String(b) }));
  for (const args of [[undefined, date], [{ $ne: null }, date], ['2026-02-30', date], ['2026-12-09', date]]) await assert.rejects(service.report(...args));
  let partial = (await service.report('2026-12-07', date)).data;
  assert.equal(partial.complete, false); assert.ok(partial.results.every((row) => row.roas === null && row.costPerOrder === null));
  assert.equal(partial.summary.averageRoas, null);
  await Spend.create({ date: '2026-12-07', spend: 0, source: 'api', breakdown: [] });
  assert.equal((await service.report('2026-12-07', date)).data.complete, true, 'explicit zero-spend days count as coverage');
  await Spend.updateOne({ date: '2026-12-07' }, { source: 'manual', spend: 20 });
  assert.equal((await service.report('2026-12-07', date)).data.complete, false, 'unallocated manual spend cannot imply complete campaign costs');
  assert.equal((await service.report('2026-12-07', date)).data.summary.totalAdSpend, 270, 'total spend includes unallocated manual spend');
  await Spend.deleteOne({ date: '2026-12-07' });
  const malformed = order({ orderedItems: [line(a, { quantity: 0 })] });
  await Orders.collection.insertOne(malformed);
  row = (await service.report(date, date)).data.results.find((row) => row.productId === String(a));
  assert.equal(row.units, null); assert.equal(row.revenue, null); assert.equal(row.roas, null);
  await Orders.deleteOne({ _id: malformed._id });
  await service.pair({ campaignId: '222', productId: null });
  assert.equal((await service.report(date, date)).data.results.find((row) => row.productId === String(a)).spend, 100);
  await service.pair({ campaignId: '222', productId: String(a) });
  await service.pair({ campaignId: '333', productId: String(b) });
  await Orders.deleteMany({ 'orderedItems._id': b });
  row = (await service.report(date, date)).data.results.find((row) => row.productId === String(b));
  assert.equal(row.orders, 0); assert.equal(row.revenue, 0); assert.equal(row.roas, 0); assert.equal(row.costPerOrder, null, 'zero orders have no cost-per-order denominator');
  // Restore the mixed basket removed above and the package pairing.
  await Orders.collection.insertOne(order({ orderedItems: [line(a, { quantity: 2 }), line(b)], grandTotal: 330, orderStatus: 5 }));
  await service.pair({ campaignId: '333', productId: String(pack) });
  await Products.deleteOne({ _id: a });
  assert.equal((await service.report(date, date)).data.products.find((row) => row.productId === String(a)).deleted, true, 'deleted products keep saved pairing and historical order results');
  await service.pair({ campaignId: '111', productIds: [String(a), String(b)] });
  assert.equal((await Mappings.findOne({ campaignId: '111' })).products.length, 2, 'editing a pairing preserves a previously saved, removed product');
  await service.pair({ campaignId: '111', productIds: [String(a)] });
  await Products.create({ _id: a, name: 'নামাজ হৃদয়ের প্রশান্তি' });

  /* ---------- The same book on Meta, Google and TikTok ---------- */
  const find = (report, product) => report.results.find((one) => one.productIds.includes(String(product)));
  const alone = find((await service.report(date, date)).data, a);
  assert.deepEqual([alone.channels, alone.missing, alone.complete], [[{ key: 'meta', label: 'Meta', spend: 150 }], [], true]);
  // The Google campaign has the number of a Meta campaign on purpose; campaign 444 has no cost.
  await GoogleDays.create({ date, rate: 100, cost: 0.75, campaigns: [{ id: '111', name: 'Shopping', cost: 0.5 }, { id: '445', name: 'Other', cost: 0.25 }, { id: '444', name: 'No cost', cost: 0 }] });
  await TiktokSettings.create({ _id: 'tiktok', account: '7', currency: 'USD', rate: 120, rateFor: 'USD', lastAt: new Date() });
  await TiktokDays.create([{ account: '7', date, rate: 120, cost: 1, campaigns: [{ id: '888', name: 'Reel <script>bad()</script>', cost: 1 }] }, { account: '8', date, rate: 120, cost: 50, campaigns: [{ id: '999', name: 'Another shop', cost: 50 }] }]);
  data = (await service.report(date, date)).data;
  assert.deepEqual(data.campaigns.map((one) => [one.campaignId, one.channel, one.spend, one.productIds.length]),
    [['tiktok:888', 'tiktok', 120, 0], ['111', 'meta', 100, 1], ['333', 'meta', 100, 1], ['222', 'meta', 50, 1], ['google:111', 'google', 50, 0], ['google:445', 'google', 25, 0]], 'every platform, in taka, and a Meta pairing never leaks to Google');
  assert.deepEqual([data.complete, data.summary.totalAdSpend, data.summary.pairedAdSpend, data.summary.unpairedCampaigns, find(data, a).spend], [true, 445, 250, 3, 150]);
  for (const campaignId of ['google:999', 'tiktok:999', 'tiktok:111', '888']) await assert.rejects(service.pair({ campaignId, productIds: [String(a)] }), /Campaign not found/, campaignId);
  for (const campaignId of ['meta:111', 'google:', 'google:tiktok:1', 'Google:111', 'google:111 ']) await assert.rejects(service.pair({ campaignId, productIds: [String(a)] }), /Select a synced campaign/, campaignId);
  await service.pair({ campaignId: 'google:111', productIds: [String(a)] });
  await service.pair({ campaignId: 'tiktok:888', productIds: [String(a)] });
  data = (await service.report(date, date)).data;
  row = find(data, a);
  assert.deepEqual(row.channels, [{ key: 'meta', label: 'Meta', spend: 150 }, { key: 'google', label: 'Google', spend: 50 }, { key: 'tiktok', label: 'TikTok', spend: 120 }]);
  assert.deepEqual([row.spend, row.campaignIds.length, row.orders, row.units, row.revenue], [320, 4, alone.orders, alone.units, alone.revenue], 'the cost of all three, the sales once');
  assert.equal(row.roas, Math.round(alone.revenue / 320 * 100) / 100); assert.equal(row.costPerOrder, Math.round(320 / alone.orders * 100) / 100);
  assert.deepEqual([data.summary.pairedAdSpend, data.summary.averageRoas], [420, Math.round(data.summary.revenue / 420 * 100) / 100]);
  // Groups that grow together keep the cost of each platform.
  await service.pair({ campaignId: 'tiktok:888', productIds: [String(a), String(pack)] });
  row = find((await service.report(date, date)).data, a);
  assert.deepEqual([row.spend, row.channels.map((one) => one.spend)], [420, [250, 50, 120]]);
  await service.pair({ campaignId: 'tiktok:888', productIds: [String(a)] });
  // A cost that is not known is never a zero, and only touches the books of that platform.
  await TiktokDays.updateOne({ account: '7' }, { $set: { rate: null } });
  data = (await service.report(date, date)).data;
  row = find(data, a);
  assert.deepEqual([data.complete, data.gaps, data.campaigns.find((one) => one.campaignId === 'tiktok:888').spend], [false, ['TikTok cost has no taka rate yet.'], null]);
  assert.deepEqual([row.missing, row.spend, row.channels[2].spend, row.roas, row.deliveredRoas, row.costPerOrder], [['TikTok'], 200, null, null, null, null]);
  assert.deepEqual([find(data, pack).roas, find(data, pack).complete, data.summary.averageRoas], [8, true, null], 'the package has no TikTok campaign');
  await TiktokDays.deleteMany({ account: '7' });
  data = (await service.report(date, date)).data;
  assert.deepEqual([data.gaps, find(data, a).roas, find(data, a).missing], [['TikTok cost is missing for 1 day.'], null, ['TikTok']], 'a paired campaign that did not come in');
  await TiktokDays.create({ account: '7', date, rate: 120, cost: 1, campaigns: [{ id: '888', name: 'Reel', cost: 1 }] });
  // A Meta gap leaves a book that is only on Google alone.
  await Spend.updateOne({ date }, { $set: { source: 'manual' } });
  await service.pair({ campaignId: 'google:445', productIds: [String(b)] });
  data = (await service.report(date, date)).data;
  assert.deepEqual([data.complete, find(data, b).complete, find(data, b).roas === null, find(data, a).roas, data.summary.averageRoas], [false, true, false, null, null]);
  await Spend.updateOne({ date }, { $set: { source: 'api' } });
  for (const campaignId of ['google:111', 'google:445', 'tiktok:888']) await service.pair({ campaignId, productIds: [] });
  assert.equal(await Mappings.countDocuments(), 3, 'clearing one platform keeps the others');
  await Promise.all([GoogleDays.deleteMany({}), TiktokDays.deleteMany({}), TiktokSettings.deleteMany({})]);
  assert.deepEqual(find((await service.report(date, date)).data, a), alone);

  const secret = 'isolated-campaign-products-secret';
  const token = (role) => jwt.sign({ _id: String(id()), username: 'fixture', role }, secret, { expiresIn: '1h' });
  class FixtureModule {}
  Module({ imports: [
    PassportModule,
    ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
    MongooseModule.forRoot('mongodb://127.0.0.1:27046/campaign_products_fixture'),
    MetaAdsModule,
  ], providers: [
    { provide: JwtAdminStrategy, useValue: new JwtAdminStrategy({ get: () => secret }) },
  ] })(FixtureModule);
  app = await NestFactory.create(FixtureModule, { logger: false });
  app.use(customerManagerPages(root));
  app.use('/upload/static', require(deps + '/express').static(root + '/api/upload/static'));
  app.setGlobalPrefix('api'); app.enableVersioning({ type: VersioningType.URI });
  await app.listen(0, '127.0.0.1');
  const origin = 'http://localhost:' + app.getHttpServer().address().port;
  const endpoint = origin + '/api/meta-ads/campaign-products';
  const params = '?startDate=' + date + '&endDate=' + date;
  assert.equal((await fetch(endpoint + params)).status, 401);
  for (const role of ['salesman', 'editor']) for (const method of ['GET', 'POST']) assert.equal((await fetch(endpoint + (method === 'GET' ? params : ''), {
    method, headers: { administrator: token(role), 'Content-Type': 'application/json' },
    ...(method === 'POST' ? { body: JSON.stringify({ campaignId: '111', productId: null }) } : {}),
  })).status, 401);
  assert.equal((await fetch(endpoint + params, { headers: { administrator: token('super_admin') } })).status, 200);
  const save = (body) => fetch(endpoint, { method: 'POST', headers: { administrator: token('admin'), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await save({ campaignId: '111', productId: String(a) })).status, 201);
  assert.equal((await save({ campaignId: '111', productId: {} })).status, 400);
  assert.equal((await save({ campaignId: '111', productIds: [String(a), String(b)] })).status, 201);
  assert.equal((await save({ campaignId: '111', productId: String(a) })).status, 400);
  assert.equal((await save({ campaignId: '111', productIds: [String(a)] })).status, 201);
  const htmlResponse = await fetch(origin + '/upload/static/profit-dashboard.html');
  const html = await htmlResponse.text();
  assert.equal(htmlResponse.headers.get('cache-control'), 'private, no-cache');
  assert.ok(html.includes('amol:profit-range')); assert.ok(html.includes('id = \'ab-campaign-products\''));

  // Exercise the real page and its injected controls, mocking only unrelated analytics APIs.
  const analytics = Object.create(DecisionDashboardService.prototype);
  analytics.getOrders = async (start, end) => Orders.find({ createdAt: { $gte: start, $lte: end } }).lean();
  analytics.getManualSales = async () => [];
  analytics.tiktokAds = { costDays: async () => [], periodState: async () => ({ connected: false, missingDays: 0, noRate: false, staleSince: null }) };
  analytics.metaSpendModel = Spend; analytics.googleAdDays = GoogleDays;
  analytics.productModel = Products; analytics.specialPackageModel = Packages;
  analytics.getCustomerHistory = async () => new Map();
  analytics.getGa4Analytics = async () => ({ available: false, funnel: {}, products: {} });
  analytics.attachExperimentState = async () => {};
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  await context.addInitScript(({ token, date }) => {
    localStorage.setItem('profit_admin_token', token);
    const original = Intl.DateTimeFormat;
    Intl.DateTimeFormat = function (locale, options) {
      const formatter = new original(locale, options);
      if (locale === 'en-CA') formatter.formatToParts = () => [{ type: 'year', value: date.slice(0, 4) }, { type: 'month', value: date.slice(5, 7) }, { type: 'day', value: date.slice(8, 10) }];
      return formatter;
    };
  }, { token: token('admin'), date });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/meta-ads/campaign-products') return route.continue();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    let payload = { success: true, data: [], count: 0 };
    if (url.pathname.endsWith('/decision-analytics')) payload = await analytics.getDecisionAnalytics(url.searchParams.get('startDate'), url.searchParams.get('endDate'));
    if (url.pathname.endsWith('/status')) payload = { connected: true };
    if (url.pathname.endsWith('/meta-tracking-health')) payload = { success: true, data: { totals: {}, days: [] } };
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(payload) });
  });
  await page.goto(origin + '/upload/static/profit-dashboard.html#ads'); // the panel lives in the Ads section
  const panel = page.locator('#ab-campaign-products');
  await panel.locator('[data-open-editor]').waitFor();
  fs.mkdirSync(root + '/tmp/campaign-products', { recursive: true });
  await page.waitForFunction(() => !document.getElementById('report').hidden, undefined, { timeout: 10000 }).catch(async (error) => {
    console.error('Dashboard browser errors:', errors, 'Banner:', await page.locator('#errorBanner').textContent());
    throw error;
  });
  await page.evaluate(() => Promise.all(document.getAnimations().filter((animation) => animation.effect.getTiming().iterations !== Infinity).map((animation) => animation.finished.catch(() => {}))));
  await page.screenshot({ path: root + '/tmp/campaign-products/dashboard-desktop.png' });
  const editor = panel.locator('#ab-campaign-editor');
  const picker = (campaign) => panel.locator('[data-campaign="' + campaign + '"]');
  const productNames = { [a]: 'নামাজ হৃদয়ের প্রশান্তি', [b]: '<img src=x onerror=alert(1)>', [pack]: 'Selected package' };
  const editCampaign = async (campaign) => {
    if (!await editor.isVisible()) await panel.locator('[data-open-editor]').click();
    const platform = editor.locator('[data-platform="' + (campaign.includes(':') ? campaign.split(':')[0] : 'meta') + '"]');
    if (await platform.getAttribute('aria-pressed') !== 'true') await platform.click();
    if (await editor.locator('[data-campaign-select]').inputValue() !== campaign) await editor.locator('[data-campaign-select]').selectOption(campaign);
    await picker(campaign).waitFor();
  };
  const closeEditor = async () => { if (await editor.isVisible()) await editor.getByRole('button', { name: 'Close', exact: true }).click(); };
  const addProduct = async (campaign, id) => {
    await editCampaign(campaign);
    await picker(campaign).locator('[data-product-search]').fill(productNames[id]);
    await picker(campaign).locator('[data-product-add="' + id + '"]').click();
  };
  const contrast = await page.evaluate(() => {
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    const rgb = (color) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1); return Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3); };
    const luminance = (color) => rgb(color).map((v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
    const token = (name) => getComputedStyle(document.body).getPropertyValue(name).trim();
    const ratio = (a, b) => { const values = [luminance(a), luminance(b)].sort((a, b) => b - a); return (values[0] + .05) / (values[1] + .05); };
    return {
      body: ratio(token('--color-ink'), token('--color-paper-2')),
      muted: ratio(token('--color-muted'), token('--color-paper-2')),
      activeTab: ratio(getComputedStyle(document.querySelector('.tab[aria-selected="true"]')).color, token('--color-paper-2')),
      focus: ratio(token('--color-focus'), token('--color-paper-2')),
    };
  });
  for (const name of ['body', 'muted', 'activeTab']) assert.ok(contrast[name] >= 4.5, name + ' contrast ' + contrast[name]);
  assert.ok(contrast.focus >= 3, 'visible focus contrast');
  assert.equal(await editor.isVisible(), false, 'configuration stays hidden by default');
  assert.equal(await panel.locator('[data-product-search]').count(), 0, 'no repeated inline editors');
  assert.equal(await panel.locator('.ab-campaign-table').count(), 0);
  assert.ok((await panel.boundingBox()).height < 650, 'campaign summary stays compact');
  await editCampaign('111');
  await editor.getByRole('button', { name: 'TikTok', exact: true }).click();
  assert.match(await editor.locator('[data-popup-status]').textContent(), /No TikTok campaign had cost/);
  assert.equal(await editor.locator('[data-campaign-select]').inputValue(), '111', 'an empty platform changes nothing');
  assert.equal(await page.getByRole('dialog', { name: 'Campaign products' }).isVisible(), true);
  await editor.locator('[data-pair]').focus(); await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => document.getElementById('ab-campaign-editor').contains(document.activeElement)), 'native popup traps keyboard focus');
  assert.equal(await picker('111').locator('select').count(), 0, 'product search requires no native dropdown');
  assert.equal(await picker('111').locator('[data-remove="' + a + '"]').count(), 1);
  assert.equal(await panel.locator('[data-results] tbody tr').count(), 2);
  assert.ok((await panel.locator('[data-results]').textContent()).includes('2.67×'));
  assert.equal(await panel.locator('[data-summary] article').count(), 4);
  assert.equal(await panel.locator('[data-summary] article').nth(0).locator('strong').textContent(), '৳250');
  assert.equal(await panel.locator('[data-summary] article').nth(3).locator('strong').textContent(), '4.8×');
  assert.equal(await panel.locator('script, img').count(), 0, 'campaign and product names render safely');
  await page.route('**/api/meta-ads/campaign-products', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Fixture save failed' }) });
  }, { times: 1 });
  const search = picker('111').locator('[data-product-search]');
  await search.fill('not a real book');
  assert.match(await picker('111').locator('[data-search-status]').textContent(), /No unselected matches/);
  await search.fill('Search test');
  assert.equal(await picker('111').getByRole('option').count(), 12, 'large results are bounded');
  assert.match(await picker('111').locator('[data-search-status]').textContent(), /15 matches.*Showing 12/);
  await search.press('End');
  assert.equal(await picker('111').getByRole('option').last().getAttribute('aria-selected'), 'true');
  await search.press('Home');
  assert.equal(await picker('111').getByRole('option').first().getAttribute('aria-selected'), 'true');
  await search.fill('<img');
  assert.equal(await picker('111').getByRole('option').count(), 1, 'typing directly exposes matching results');
  await search.press('Escape');
  assert.equal(await search.getAttribute('aria-expanded'), 'false');
  await search.press('ArrowUp');
  assert.equal(await search.getAttribute('aria-expanded'), 'true');
  assert.ok(await search.getAttribute('aria-activedescendant'));
  await search.press('Enter');
  await search.press('Escape');
  assert.equal(await editor.isVisible(), false, 'Escape closes the editor once results are closed');
  assert.equal(await panel.locator('[data-open-editor]').evaluate((element) => element === document.activeElement), true, 'focus returns to Customize');
  assert.equal(String((await Mappings.findOne({ campaignId: '111' })).productId), String(a), 'closing the popup never saves');
  await editCampaign('111');
  assert.equal(await picker('111').locator('[data-remove]').count(), 2);
  await panel.locator('[data-pair="111"]').click();
  await page.waitForFunction(() => document.querySelector('#ab-campaign-products .ab-state').textContent === 'Fixture save failed');
  assert.equal(String((await Mappings.findOne({ campaignId: '111' })).productId), String(a), 'failed save preserves the saved mapping');
  assert.equal(await panel.locator('[data-pair="111"]').isEnabled(), true);
  await picker('111').locator('[data-remove="' + a + '"]').click();
  await panel.locator('[data-pair="111"]').click();
  await page.waitForFunction(() => document.querySelector('#ab-campaign-products .ab-state').textContent.includes('Pairing saved'));
  assert.equal(String((await Mappings.findOne({ campaignId: '111' })).productId), String(b));
  assert.equal(await panel.locator('[data-results] tbody tr').count(), 3);
  await page.reload(); await panel.locator('[data-open-editor]').waitFor();
  await editCampaign('111');
  assert.equal(await picker('111').locator('[data-remove="' + b + '"]').count(), 1, 'pairing survives page reload');
  await addProduct('111', String(a)); await panel.locator('[data-pair="111"]').click();
  await page.waitForFunction(() => document.querySelector('#ab-campaign-products .ab-state').textContent.includes('Pairing saved'));
  assert.equal((await Mappings.findOne({ campaignId: '111' })).products.length, 2, 'multi-product selection saved through the real HTTP endpoint');
  await page.reload(); await panel.locator('[data-open-editor]').waitFor();
  await editCampaign('111');
  assert.equal(await picker('111').locator('[data-remove]').count(), 2, 'all selected products survive reload');
  assert.equal(await panel.locator('[data-results] tbody tr').count(), 2, 'shared products use one result group');
  assert.equal(await panel.locator('[data-summary] article').nth(3).locator('strong').textContent(), '5.16×');
  await addProduct('333', String(a));
  await editCampaign('111');
  await panel.locator('[data-pair="111"]').click();
  await page.waitForFunction(() => document.querySelector('#ab-campaign-products .ab-state').textContent.includes('Pairing saved'));
  await editCampaign('333');
  assert.equal(await picker('333').locator('[data-remove]').count(), 2, 'saving one campaign preserves another campaign’s unsaved selection');
  assert.match(await picker('333').locator('[data-draft]').textContent(), /Unsaved/);
  await picker('333').locator('[data-remove="' + a + '"]').click(); await panel.locator('[data-pair="333"]').click();
  await page.waitForFunction(() => document.querySelector('#ab-campaign-products .ab-state').textContent.includes('Pairing saved'));
  const out = root + '/tmp/campaign-products'; fs.mkdirSync(out, { recursive: true });
  const screenshotStyle = '.topbar, .ab-sb, .ab-sb-overlay { visibility: hidden !important; }';
  await editor.screenshot({ path: out + '/editor-desktop.png' });
  await closeEditor();
  await panel.screenshot({ path: out + '/desktop.png', style: screenshotStyle });
  for (const width of [320, 375, 390, 414, 768, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no document overflow at ' + width);
    const bounds = await panel.boundingBox(); assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width, 'panel fits ' + width);
    if (width <= 768) {
      assert.ok(await panel.locator('.ab-result-table').evaluate((table) => table.scrollWidth <= table.clientWidth + 1), 'phone results fit without horizontal scrolling at ' + width);
      assert.ok(await panel.locator('td[data-label]').count() > 0, 'phone results retain column labels');
    }
    if (width === 390) {
      await addProduct('111', String(pack)); await panel.locator('[data-pair="111"]').click();
      await page.waitForFunction(() => document.querySelector('#ab-campaign-products .ab-state').textContent.includes('Pairing saved'));
      assert.equal(await panel.locator('[data-results] tbody tr').count(), 1, 'click-to-add product search works on a phone');
      await editor.screenshot({ path: out + '/editor-mobile.png' });
      await picker('111').locator('[data-remove="' + pack + '"]').click(); await panel.locator('[data-pair="111"]').click();
      await page.waitForFunction(() => document.querySelector('#ab-campaign-products .ab-state').textContent.includes('Pairing saved'));
      await closeEditor();
      await panel.screenshot({ path: out + '/mobile.png', style: screenshotStyle });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: out + '/dashboard-mobile.png' });
    }
  }
  for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    await editCampaign('111');
    await picker('111').locator('[data-product-search]').fill('Search test');
    const popup = await editor.boundingBox(), save = await editor.locator('[data-pair]').boundingBox();
    assert.ok(popup.x >= 0 && popup.y >= 0 && popup.x + popup.width <= viewport.width && popup.y + popup.height <= viewport.height, 'popup fits a short screen ' + JSON.stringify(viewport));
    assert.ok(save.y >= popup.y && save.y + save.height <= viewport.height, 'Save stays visible with expanded search results');
    assert.ok(await editor.evaluate((element) => element.scrollWidth <= element.clientWidth), 'popup never scrolls horizontally');
    await closeEditor();
  }
  // The same book on three platforms, chosen on a phone and read on both sizes.
  await GoogleDays.create({ date, rate: 100, cost: 0.5, campaigns: [{ id: '111', name: 'Shopping', cost: 0.5 }] });
  await TiktokSettings.create({ _id: 'tiktok', account: '7', currency: 'USD', rate: 120, rateFor: 'USD', lastAt: new Date() });
  await TiktokDays.create({ account: '7', date, rate: 120, cost: 1, campaigns: [{ id: '888', name: 'Reel <img src=x onerror=alert(1)>', cost: 1 }] });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload(); await panel.locator('[data-open-editor]').waitFor();
  const metaOnly = await panel.locator('[data-results] tbody tr').count();
  for (const campaign of ['google:111', 'tiktok:888']) {
    await addProduct(campaign, String(a));
    assert.ok((await editor.locator('[data-popup-spend]').textContent()).startsWith(campaign.startsWith('google') ? 'Google campaign spend: ৳50' : 'TikTok campaign spend: ৳120'));
    await panel.locator('[data-pair="' + campaign + '"]').click();
    await editor.locator('[data-popup-status]', { hasText: 'Campaign saved.' }).waitFor();
  }
  const choices = [];
  for (const button of await editor.locator('[data-platform]').all()) {
    await button.click();
    assert.ok((await button.locator('use').boundingBox()).width > 10, 'the logo is drawn');
    assert.ok(await button.evaluate((one) => one.scrollWidth <= one.clientWidth + 1), 'logo and name fit the button');
    choices.push(await button.innerText() + await editor.locator('option').count());
  }
  assert.deepEqual(choices, ['Meta3', 'Google1', 'TikTok1']);
  await editor.screenshot({ path: out + '/editor-platforms.png' });
  await closeEditor();
  const three = panel.locator('[data-results] tbody tr', { hasText: 'TikTok' });
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    assert.equal(await panel.locator('[data-results] tbody tr').count(), metaOnly, 'no second line for the same book');
    assert.match((await three.locator('.ab-channels').innerText()).replace(/\s+/g, ' '), /Meta ৳\d+ Google ৳50 TikTok ৳120/);
    assert.deepEqual(await three.locator('use').evaluateAll((all) => all.map((one) => one.getAttribute('href') + (one.getBoundingClientRect().width > 8))), ['#ad-logo-metatrue', '#ad-logo-googletrue', '#ad-logo-tiktoktrue']);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'platforms fit ' + width);
    await panel.screenshot({ path: out + '/platforms-' + width + '.png', style: screenshotStyle });
  }
  assert.equal(await panel.locator('img').count(), 0);
  await TiktokDays.updateOne({ account: '7' }, { $set: { rate: null } });
  await panel.locator('[data-refresh]').click();
  await panel.locator('.ab-state', { hasText: 'TikTok cost has no taka rate yet.' }).waitFor();
  assert.ok((await three.innerText()).includes('TikTok cost is not complete.') && (await three.locator('.ab-channels').innerText()).includes('TikTok —'));
  await page.locator('#tab-overview').click();
  await page.locator('#bookNote', { hasText: 'TikTok cost has no taka rate yet.' }).waitFor();
  await page.locator('#tab-ads').click();
  await Promise.all([GoogleDays.deleteMany({}), TiktokDays.deleteMany({}), TiktokSettings.deleteMany({}), Mappings.deleteMany({ campaignId: /:/ })]);
  await page.reload(); await panel.locator('[data-open-editor]').waitFor();
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await editCampaign('111');
  await picker('111').locator('[data-product-search]').fill('Search test');
  assert.equal(await picker('111').locator('[data-search-results]').evaluate((element) => getComputedStyle(element).animationName), 'none', 'reduced-motion disables search entry animation');
  await picker('111').locator('[data-product-search]').fill('');
  await closeEditor();
  await page.locator('[data-range="today"]').click();
  await panel.locator('[data-open-editor]').waitFor();
  assert.equal(await page.locator('[data-range="today"]').getAttribute('aria-pressed'), 'true');
  await page.locator('#customBtn').click(); await page.locator('#customFrom').fill('2026-12-07'); await page.locator('#customTo').fill(date);
  await page.evaluate(() => window.applyCustom());
  await page.waitForFunction(() => document.querySelector('#ab-campaign-products .ab-state').textContent.includes('1/2 days'));
  assert.ok(!(await panel.locator('[data-results]').textContent()).includes('2.67×'), 'date changes invalidate old ratios');
  await page.locator('#customBtn').click(); await page.locator('#customFrom').fill('2026-12-09'); await page.locator('#customTo').fill('2026-12-09'); await page.evaluate(() => window.applyCustom());
  await page.waitForFunction(() => document.querySelector('#ab-campaign-products [data-campaigns]').textContent.includes('No campaign spend'));
  assert.equal(await panel.locator('[data-open-editor]').count(), 0);
  assert.equal(await editor.isVisible(), false);
  assert.deepEqual(errors, []);
  console.log('Campaign product checks passed: legacy/multi-product persistence, transitive overlap, weighted ROAS/total spend, distinct baskets, validation/atomicity, dates/net revenue/losses/gifts, auth, searchable/removable selections, failed saves, reload and responsive UI.');
})().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close(); if (app) await app.close(); if (connection) await connection.close();
  if (mongo.exitCode === null) await new Promise((resolve) => { mongo.once('exit', resolve); mongo.kill('SIGTERM'); });
  fs.rmSync(dbPath, { recursive: true, force: true });
});
