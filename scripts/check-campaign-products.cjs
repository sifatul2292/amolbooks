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
const { MetaAdsModule } = require('../api/dist/pages/meta-ads/meta-ads.module');
const { DecisionDashboardService } = require('../api/dist/pages/dashboard/decision-dashboard.service');
const { JwtAdminStrategy } = require('../api/dist/pages/admin/jwt-admin.strategy');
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
  const Products = plain('Product'), Orders = plain('Order'), Packages = plain('SpecialPackage');
  const Mappings = connection.model('CampaignProduct', CampaignProductSchema), Spend = connection.model('MetaAdSpend', MetaAdSpendSchema);
  await Mappings.init();
  const id = () => new mongoose.Types.ObjectId(), a = id(), b = id(), pack = id(), missing = id();
  const date = '2026-12-08';
  await Products.create([{ _id: a, name: 'নামাজ হৃদয়ের প্রশান্তি' }, { _id: b, name: '<img src=x onerror=alert(1)>' }]);
  await Packages.create({ _id: pack, name: 'Selected package', products: [] });
  const breakdown = [
    { campaignId: '111', campaignName: 'Book launch <script>bad()</script>', spend: 80 },
    { campaignId: '111', campaignName: 'Book launch <script>bad()</script>', spend: 20 },
    { campaignId: '222', campaignName: 'Retargeting', spend: 50 },
    { campaignId: '333', campaignName: 'Package campaign', spend: 100 },
  ];
  await Spend.create({ date, source: 'api', spend: 250, breakdown });
  const service = new CampaignProductService(Mappings, Spend, Orders, Products, Packages);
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
  assert.ok(!JSON.stringify(data).includes('PRIVATE PHONE'));
  for (const bad of [null, {}, { campaignId: { $ne: null }, productId: String(a) }, { campaignId: '111' }, { campaignId: '111', productId: { $ne: null } }]) await assert.rejects(service.pair(bad));
  await assert.rejects(service.pair({ campaignId: '999', productId: String(a) }), /Campaign not found/);
  await assert.rejects(service.pair({ campaignId: '111', productId: String(missing) }), /Product not found/);
  for (const args of [[undefined, date], [{ $ne: null }, date], ['2026-02-30', date], ['2026-12-09', date]]) await assert.rejects(service.report(...args));
  let partial = (await service.report('2026-12-07', date)).data;
  assert.equal(partial.complete, false); assert.ok(partial.results.every((row) => row.roas === null && row.costPerOrder === null));
  await Spend.create({ date: '2026-12-07', spend: 0, source: 'api', breakdown: [] });
  assert.equal((await service.report('2026-12-07', date)).data.complete, true, 'explicit zero-spend days count as coverage');
  await Spend.updateOne({ date: '2026-12-07' }, { source: 'manual', spend: 20 });
  assert.equal((await service.report('2026-12-07', date)).data.complete, false, 'unallocated manual spend cannot imply complete campaign costs');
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
  await Products.create({ _id: a, name: 'নামাজ হৃদয়ের প্রশান্তি' });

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
  const htmlResponse = await fetch(origin + '/upload/static/profit-dashboard.html');
  const html = await htmlResponse.text();
  assert.equal(htmlResponse.headers.get('cache-control'), 'no-store');
  assert.ok(html.includes('amol:profit-range')); assert.ok(html.includes('id = \'ab-campaign-products\''));

  // Exercise the real page and its injected controls, mocking only unrelated analytics APIs.
  const analytics = Object.create(DecisionDashboardService.prototype);
  analytics.getOrders = async (start, end) => Orders.find({ createdAt: { $gte: start, $lte: end } }).lean();
  analytics.getManualSales = async () => [];
  analytics.getSpendRows = async (start, end) => Spend.find({ date: { $gte: start, $lte: end } }).lean();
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
  await page.goto(origin + '/upload/static/profit-dashboard.html');
  const panel = page.locator('#ab-campaign-products');
  await panel.locator('[data-pair="111"]').waitFor();
  assert.equal(await panel.locator('[data-campaign="111"]').inputValue(), String(a));
  assert.equal(await panel.locator('[data-results] tbody tr').count(), 2);
  assert.ok((await panel.locator('[data-results]').textContent()).includes('2.67×'));
  assert.equal(await panel.locator('script, img').count(), 0, 'campaign and product names render safely');
  await page.route('**/api/meta-ads/campaign-products', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Fixture save failed' }) });
  }, { times: 1 });
  await panel.locator('[data-campaign="111"]').selectOption(String(b));
  await panel.locator('[data-pair="111"]').click();
  await page.waitForFunction(() => document.querySelector('#ab-campaign-products .ab-state').textContent === 'Fixture save failed');
  assert.equal(String((await Mappings.findOne({ campaignId: '111' })).productId), String(a), 'failed save preserves the saved mapping');
  assert.equal(await panel.locator('[data-pair="111"]').isEnabled(), true);
  await panel.locator('[data-campaign="111"]').selectOption(String(b));
  await panel.locator('[data-pair="111"]').click();
  await page.waitForFunction((id) => document.querySelector('[data-campaign="111"]')?.value === id && document.querySelector('#ab-campaign-products .ab-state').textContent.includes('Pairing saved'), String(b));
  assert.equal(String((await Mappings.findOne({ campaignId: '111' })).productId), String(b));
  assert.equal(await panel.locator('[data-results] tbody tr').count(), 3);
  await page.reload(); await panel.locator('[data-pair="111"]').waitFor();
  assert.equal(await panel.locator('[data-campaign="111"]').inputValue(), String(b), 'pairing survives page reload');
  await panel.locator('[data-campaign="111"]').selectOption(String(a)); await panel.locator('[data-pair="111"]').click();
  await page.waitForFunction(() => document.querySelector('#ab-campaign-products .ab-state').textContent.includes('Pairing saved'));
  const out = root + '/tmp/campaign-products'; fs.mkdirSync(out, { recursive: true });
  await panel.screenshot({ path: out + '/desktop.png' });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no document overflow at ' + width);
    const bounds = await panel.boundingBox(); assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width, 'panel fits ' + width);
    if (width === 390) await panel.screenshot({ path: out + '/mobile.png' });
  }
  await page.locator('#customFrom').fill('2026-12-07'); await page.locator('#customTo').fill(date);
  await page.evaluate(() => window.applyCustom());
  await page.waitForFunction(() => document.querySelector('#ab-campaign-products .ab-state').textContent.includes('1/2 days'));
  assert.ok(!(await panel.locator('[data-results]').textContent()).includes('2.67×'), 'date changes invalidate old ratios');
  await page.locator('#customFrom').fill('2026-12-09'); await page.locator('#customTo').fill('2026-12-09'); await page.evaluate(() => window.applyCustom());
  await page.waitForFunction(() => document.querySelector('#ab-campaign-products [data-campaigns]').textContent.includes('No campaign spend'));
  assert.equal(await panel.locator('[data-pair]').count(), 0);
  assert.deepEqual(errors, []);
  console.log('Campaign product checks passed: persistence, campaign aggregation, Dhaka boundaries, order/unit counts, mixed baskets, net revenue, losses/gifts, packages, missing data, coverage, auth, safe UI, reload/date changes and responsive layout.');
})().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close(); if (app) await app.close(); if (connection) await connection.close();
  if (mongo.exitCode === null) await new Promise((resolve) => { mongo.once('exit', resolve); mongo.kill('SIGTERM'); });
  fs.rmSync(dbPath, { recursive: true, force: true });
});
