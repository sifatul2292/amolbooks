// Uses an isolated MongoDB on port 27039; never connects to the app database.
// Needs api/dist, mongod, and Playwright on NODE_PATH.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const deps = path.join(root, 'api/node_modules');
require(path.join(deps, 'reflect-metadata'));
const mongoose = require(path.join(deps, 'mongoose'));
const { validate } = require(path.join(deps, 'class-validator'));
const { OrderService } = require('../api/dist/pages/sales/order/order.service');
const { FilterAndPaginationOrderDto } = require('../api/dist/dto/order.dto');
const { customerManagerPages } = require('../api/dist/pages/customer-manager/customer-manager-pages');
const { chromium } = require('playwright');
const dbPath = fs.mkdtempSync(path.join(os.tmpdir(), 'order-publication-'));
const mongo = spawn('mongod', ['--dbpath', dbPath, '--port', '27039', '--bind_ip', '127.0.0.1'], { stdio: ['ignore', 'pipe', 'pipe'] });
let connection, browser, server;

(async () => {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Fixture MongoDB did not start')), 15000);
    mongo.once('error', reject);
    mongo.once('exit', (code) => { clearTimeout(timeout); reject(new Error('Fixture MongoDB exited: ' + code)); });
    mongo.stdout.on('data', (data) => {
      if (String(data).includes('Waiting for connections')) { clearTimeout(timeout); resolve(); }
    });
  });
  connection = await mongoose.createConnection('mongodb://127.0.0.1:27039/order_publication_fixture').asPromise();
  const model = (name) => connection.model(name, new mongoose.Schema({}, { strict: false }));
  const Orders = model('Order'), Products = model('Product'), Packages = model('SpecialPackage');
  const id = () => new mongoose.Types.ObjectId();
  const pub = id(), otherPub = id(), noSalesPub = id();
  const a = id(), a2 = id(), b = id(), bundle = id();
  await Products.collection.insertMany([
    { _id: a, publisher: { _id: pub } }, { _id: a2, publisher: { _id: pub } },
    { _id: b, publisher: { _id: otherPub } },
  ]);
  await Packages.collection.insertOne({ _id: bundle, products: [{ product: a, quantity: 1 }, { product: b, quantity: 1 }] });
  const line = (_id, publisher) => ({ _id, name: 'Fixture book', quantity: 1, unitPrice: 100, ...(publisher ? { publisher: { _id: publisher } } : {}) });
  const order = (orderId, orderedItems, grandTotal, extra = {}) => ({
    _id: id(), orderId, orderedItems, grandTotal, name: 'Fixture Reader', phoneNo: '01711123456',
    shippingAddress: 'Fixture address', paymentType: 'cash_on_delivery', paymentStatus: 'unpaid', orderStatus: 2,
    createdAt: new Date('2026-11-28T03:00:00Z'), ...extra,
  });
  await Orders.collection.insertMany([
    order('MIX', [line(b, otherPub), line(a, pub), line(a2, pub)], 300),
    order('CAT', [line(a)], 200, { orderStatus: 3 }),
    order('SNAP', [line(id(), pub)], 100, { createdAt: new Date('2026-11-27T18:00:00Z') }),
    order('STR', [line(id(), String(pub))], 50, { createdAt: new Date('2026-11-28T17:59:59.999Z') }),
    order('BUNDLE', [line(bundle)], 400),
    order('OTHER', [line(b, otherPub)], 500),
    order('BEFORE', [line(a)], 700, { createdAt: new Date('2026-11-27T17:59:59.999Z') }),
    order('AFTER', [line(a)], 800, { createdAt: new Date('2026-11-28T18:00:00Z') }),
    order('NONE', [line(id())], 100),
  ]);
  // Avoid constructing the service: its constructor starts real courier/analytics jobs.
  const service = Object.create(OrderService.prototype);
  Object.assign(service, { orderModel: Orders, productModel: Products, specialPackageModel: Packages, logger: { error: () => {} } });
  const request = (extra = {}) => ({
    publisherId: String(pub), filter: { createdAt: { $gte: '2026-11-28', $lte: '2026-11-28' } },
    pagination: { pageSize: 2, currentPage: 0 }, sort: { orderId: 1 }, select: { orderId: 1, orderedItems: 1, grandTotal: 1 }, ...extra,
  });
  const result = await service.getAllOrders(request());
  assert.equal(result.count, 5, 'any matching book qualifies; multiple matches never duplicate an order');
  assert.equal(result.data.length, 2, 'filter runs before pagination');
  assert.equal(result.calculation.grandTotal, 1050, 'total covers whole orders across all matching pages');
  const full = await service.getAllOrders(request({ pagination: undefined }));
  assert.deepEqual(full.data.map((o) => o.orderId), ['BUNDLE', 'CAT', 'MIX', 'SNAP', 'STR']);
  assert.equal(full.data.find((o) => o.orderId === 'MIX').orderedItems.length, 3, 'mixed order keeps every book');
  assert.equal((await service.getAllOrders(request(), 'MIX')).count, 1, 'publication combines with search');
  assert.equal((await service.getAllOrders(request({ filter: { orderStatus: 3 } }))).count, 1, 'publication combines with status');
  assert.equal((await service.getAllOrders(request({ publisherId: String(noSalesPub) }))).data.length, 0);
  assert.equal((await service.getAllOrders(request({ publisherId: undefined }))).count, 7, 'All publications preserves the date filter');
  assert.equal((await service.getAllOrders(request({ filter: undefined }))).count, 7, 'publication also works without a date');
  await assert.rejects(service.getAllOrders(request({ publisherId: 'bad' })), /Invalid publication/);
  assert.ok((await validate(Object.assign(new FilterAndPaginationOrderDto(), { publisherId: 'bad' }))).some((e) => e.property === 'publisherId'));
  assert.equal((await validate(Object.assign(new FilterAndPaginationOrderDto(), { publisherId: String(pub) }))).length, 0);

  const middleware = customerManagerPages(root);
  server = http.createServer((req, res) => {
    req.path = new URL(req.url, 'http://localhost').pathname;
    res.setHeader = res.setHeader.bind(res);
    res.type = () => { res.setHeader('Content-Type', 'text/html'); return res; };
    res.send = (body) => res.end(body);
    middleware(req, res, () => { res.statusCode = 404; res.end(); });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://localhost:' + server.address().port + '/upload/static/custom-orders.html';
  const served = await (await fetch(url)).text();
  assert.ok(served.includes('body.publisherId = publication.value'), 'served panel connects the dropdown to request state');
  assert.ok(served.includes("select.id = 'orderPublication'"), 'snippet is injected without editing compiled admin or uploaded page');
  assert.ok(served.includes('id="navPublicationCosts"'), 'cost settings are reachable through the shared menu');
  assert.equal((served.match(/body\.publisherId = publication\.value/g) || []).length, 1);
  assert.ok(served.indexOf('body.publisherId = publication.value') > served.indexOf('function buildRequestBody()'), 'publication state is added to the list request rather than the earlier bundle save');
  for (const [, script] of served.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) new Function(script);

  browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.addInitScript(() => {
    localStorage.setItem('co_admin_token', 'fixture.' + btoa(JSON.stringify({ role: 'salesman', exp: 9999999999 })) + '.fixture');
  });
  const requests = [];
  await page.route('**/*', async (route) => {
    const req = route.request(), target = new URL(req.url());
    if (target.port === String(server.address().port) && !target.pathname.startsWith('/api/')) return route.continue();
    let data = { success: true, data: [] };
    if (target.pathname === '/api/publisher/get-all') {
      const body = req.postDataJSON();
      assert.equal(body.pagination, undefined, 'publication options are not truncated to one page');
      data.data = [{ _id: String(pub), name: 'আমল বুকস' }, { _id: String(otherPub), name: 'Other <Publication>' }, { _id: String(noSalesPub), name: 'No sales today' }];
    } else if (target.pathname === '/api/order/get-all') {
      const body = req.postDataJSON();
      requests.push(structuredClone(body));
      data = await service.getAllOrders(body, target.searchParams.get('q') || undefined);
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });
  await page.goto(url);
  await page.locator('#orderPublication:not([disabled])').waitFor();
  assert.equal(await page.locator('#orderPublication option').count(), 4);
  assert.equal(await page.locator('#orderPublication option').filter({ hasText: 'Other <Publication>' }).textContent(), 'Other <Publication>', 'names remain text');
  await page.locator('#createdFrom').fill('2026-11-28');
  await page.locator('#createdFrom').dispatchEvent('change');
  await page.locator('#createdTo').fill('2026-11-28');
  await page.locator('#createdTo').dispatchEvent('change');
  await page.selectOption('#perPageSelect', '10');
  const waitList = (publisherId, currentPage = 0) => page.waitForResponse((response) => {
    if (!response.url().endsWith('/api/order/get-all')) return false;
    const body = response.request().postDataJSON();
    return body?.pagination?.pageSize === 10 && body.pagination.currentPage === currentPage && (body.publisherId || '') === publisherId;
  });
  let loaded = waitList(String(pub));
  await page.selectOption('#orderPublication', String(pub));
  const filtered = await (await loaded).json();
  assert.equal(filtered.count, 5);
  const sent = requests.findLast((body) => body.publisherId === String(pub));
  assert.deepEqual(sent.filter.createdAt, { $gte: '2026-11-28', $lte: '2026-11-28' });
  await page.waitForFunction(() => document.getElementById('totalOrders').textContent === '5');
  assert.equal(await page.locator('#ordersBody .row-check').count(), 5);
  assert.equal(await page.locator('#orderPublication').inputValue(), String(pub));
  loaded = waitList(String(noSalesPub));
  await page.selectOption('#orderPublication', String(noSalesPub));
  assert.equal((await (await loaded).json()).data.length, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#orderPublication').scrollIntoViewIfNeeded(); // the filters are one line that slides
  const box = await page.locator('#orderPublication').boundingBox();
  assert.ok(box && box.x >= 0 && box.x + box.width <= 390, 'publication filter fits a phone');
  loaded = waitList('');
  await page.evaluate(() => window.resetAllFilters());
  await loaded;
  assert.equal(await page.locator('#orderPublication').inputValue(), '');
  assert.equal(await page.locator('#createdFrom').inputValue(), '');
  for (const view of ['stock', 'incomplete', 'insights']) {
    await page.goto(url + '?view=' + view);
    assert.equal(await page.locator('#orderPublication').count(), 0, 'other panels keep their own filters');
  }
  console.log('Order publication checks passed: any-book matching, mixed orders, snapshots, catalogue, bundles, Dhaka dates, pagination, totals, search/status, validation, dropdown/reset and mobile.');
})().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  if (connection) await connection.close();
  if (mongo.exitCode === null) await new Promise((resolve) => { mongo.once('exit', resolve); mongo.kill('SIGTERM'); });
  fs.rmSync(dbPath, { recursive: true, force: true });
});
