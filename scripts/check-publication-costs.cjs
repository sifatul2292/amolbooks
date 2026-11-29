// Isolated MongoDB + real guarded HTTP routes + Chrome. Needs api/dist and Playwright on NODE_PATH.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const deps = path.join(root, 'api/node_modules');
require(path.join(deps, 'reflect-metadata'));
const mongoose = require(path.join(deps, 'mongoose'));
const { Module, VersioningType } = require(path.join(deps, '@nestjs/common'));
const { NestFactory } = require(path.join(deps, '@nestjs/core'));
const { PassportModule } = require(path.join(deps, '@nestjs/passport'));
const jwt = require(path.join(deps, 'jsonwebtoken'));
const cache = require(path.join(deps, 'cache-manager')).caching({ store: 'memory', ttl: 300 });
const { chromium } = require('playwright');
const { PublisherSchema } = require('../api/dist/schema/publisher.schema');
const { ProductSchema } = require('../api/dist/schema/product.schema');
const { PublisherService } = require('../api/dist/pages/catalog/publisher/publisher.service');
const { PublisherController } = require('../api/dist/pages/catalog/publisher/publisher.controller');
const { ProductService } = require('../api/dist/pages/product/product.service');
const { OrderService } = require('../api/dist/pages/sales/order/order.service');
const { DecisionDashboardService } = require('../api/dist/pages/dashboard/decision-dashboard.service');
const { JwtAdminStrategy } = require('../api/dist/pages/admin/jwt-admin.strategy');
const { customerManagerPages } = require('../api/dist/pages/customer-manager/customer-manager-pages');
const { publicationCost } = require('../api/dist/shared/utils/publication-cost.util');
const dbPath = fs.mkdtempSync(path.join(os.tmpdir(), 'publication-costs-'));
const mongo = spawn('mongod', ['--dbpath', dbPath, '--port', '27040', '--bind_ip', '127.0.0.1'], { stdio: ['ignore', 'pipe', 'pipe'] });
let connection, app, browser;
(async () => {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Fixture MongoDB startup timed out')), 15000);
    mongo.once('error', reject);
    mongo.once('exit', (code) => { clearTimeout(timeout); reject(new Error('Fixture MongoDB exited: ' + code)); });
    mongo.stdout.on('data', (data) => { if (String(data).includes('Waiting for connections')) { clearTimeout(timeout); resolve(); } });
  });
  connection = await mongoose.createConnection('mongodb://127.0.0.1:27040/publication_costs_fixture').asPromise();
  const Publishers = connection.model('Publisher', PublisherSchema);
  const Products = connection.model('Product', ProductSchema);
  const plain = (name) => connection.model(name, new mongoose.Schema({}, { strict: false }));
  const Settings = plain('Setting'), Purchases = plain('StockPurchase'), Movements = plain('StockMovement'), Orders = plain('Order');
  await Settings.create({ facebookCatalog: { isEnableFacebookCatalog: false } });
  const a = await Publishers.create({ name: 'আমল বুকস', slug: 'a' });
  const b = await Publishers.create({ name: 'Other <Publication>', slug: 'b' });
  const make = (slug, publisher, extra = {}) => ({ name: slug, nameEn: slug, slug, sku: slug, publisher: { _id: publisher._id, name: publisher.name }, salePrice: 850, costPrice: 120, afterDiscountPrice: 550, stock: 0, status: 'publish', ...extra });
  const [book, second, missing, zero, other] = await Products.create([
    make('book', a), make('second', a, { salePrice: 1000, costPrice: 420 }),
    make('missing', a, { salePrice: undefined, costPrice: 77 }),
    make('zero', a, { salePrice: 0, costPrice: 4 }), make('other', b, { costPrice: 111 }),
  ]);
  const utils = { transformToSlug: (value) => String(value).toLowerCase(), getRandomInt: () => 17 };
  const service = new PublisherService(Publishers, null, Products, cache, null, utils);
  const products = Object.create(ProductService.prototype);
  Object.assign(products, { productModel: Products, publisherModel: Publishers, settingModel: Settings, stockPurchaseModel: Purchases, stockMovementModel: Movements, utilsService: utils, cacheManager: cache, logger: { log() {}, warn() {} } });
  const cost = async (product) => (await Products.findById(product._id)).costPrice;
  assert.equal(publicationCost(850, 55), 382.5);
  assert.equal(publicationCost(850, 55.55), 377.83);
  assert.equal(publicationCost(0, 55), 0);
  for (const value of [null, undefined, '', false, -1, Infinity]) assert.equal(publicationCost(value, 55), undefined);
  await cache.set('getAllProducts:fixture', { stale: true }); await cache.set('unrelated', 42);
  let saved = await service.setWholesaleDiscount(String(a._id), 55);
  assert.equal(saved.data.updatedProducts, 3); assert.equal(saved.data.skippedProducts, 1);
  assert.equal(await cost(book), 382.5); assert.equal(await cost(second), 450); assert.equal(await cost(zero), 0);
  assert.equal(await cost(missing), 77, 'missing Sale Price never becomes a fabricated zero cost');
  assert.equal(await cost(other), 111, 'other publication is untouched');
  assert.equal((await Products.findById(book._id)).afterDiscountPrice, 550, 'customer discount does not change');
  assert.equal(await cache.get('getAllProducts:fixture'), undefined); assert.equal(await cache.get('unrelated'), 42);
  assert.equal((await service.getWholesaleSettings()).data.find((p) => String(p._id) === String(a._id)).productCount, 4);
  assert.equal((await service.getAllPublishersBasic()).data[0].wholesaleDiscountPercent, undefined, 'public basic catalogue excludes wholesale rates');
  for (const select of [undefined, 'name wholesaleDiscountPercent']) {
    assert.equal((await service.getPublisherById(String(a._id), select)).data.wholesaleDiscountPercent, undefined, 'public detail cannot select wholesale rates');
  }
  for (const pagination of [undefined, { pageSize: 10, currentPage: 0 }]) {
    const catalogue = await service.getAllPublishers({ select: { name: 1, wholesaleDiscountPercent: 1 }, pagination });
    assert.ok(catalogue.data.every((publisher) => publisher.wholesaleDiscountPercent === undefined), 'public projections exclude wholesale rates');
  }
  await service.setWholesaleDiscount(String(a._id), 0); assert.equal(await cost(book), 850);
  await service.setWholesaleDiscount(String(a._id), 100); assert.equal(await cost(book), 0);
  await service.setWholesaleDiscount(String(a._id), 55.55); assert.equal(await cost(book), 377.83, 'MongoDB matches JS rounding');
  await service.setWholesaleDiscount(String(a._id), 55);
  for (const invalid of [-1, 101, 55.555, '55', undefined, NaN]) await assert.rejects(service.setWholesaleDiscount(String(a._id), invalid), /Wholesale discount/);
  await assert.rejects(service.setWholesaleDiscount(String(new mongoose.Types.ObjectId()), 55), /not found/);
  for (const mutate of [
    () => service.addPublisher({ name: 'Bad', wholesaleDiscountPercent: 5 }),
    () => service.updatePublisherById(String(a._id), { wholesaleDiscountPercent: 5 }),
    () => service.insertManyPublisher([{ wholesaleDiscountPercent: 5 }], {}),
    () => service.updateMultiplePublisherById([String(a._id)], { wholesaleDiscountPercent: 5 }),
  ]) await assert.rejects(mutate(), /protected wholesale/);

  const created = await products.addProduct(make('new-book', a, { costPrice: 999 }));
  const newBook = await Products.findById(created.data._id); assert.equal(newBook.costPrice, 382.5);
  await products.updateProductById(String(newBook._id), { salePrice: 1000, costPrice: 1 }); assert.equal(await cost(newBook), 450);
  await products.updateProductById(String(newBook._id), { publisher: { _id: b._id }, costPrice: 123 }); assert.equal(await cost(newBook), 123);
  await products.updateProductById(String(newBook._id), { publisher: { _id: a._id } }); assert.equal(await cost(newBook), 450);
  await products.updateMultipleProductById([String(book._id), String(other._id)], { salePrice: 800, costPrice: 333 });
  assert.equal(await cost(book), 360); assert.equal(await cost(other), 333);
  const clone = await products.cloneSingleProduct(String(book._id)); assert.equal((await Products.findById(clone.data._id)).costPrice, 360);
  await products.insertManyProduct([make('imported', a, { costPrice: 9 })], {});
  assert.equal((await Products.findOne({ slug: 'imported' })).costPrice, 382.5);
  await products.addStockPurchase({ productId: String(book._id), qty: 3, unitCost: 55 });
  assert.equal(await cost(book), 360, 'restock preserves the active rule');
  assert.equal((await Purchases.findOne()).unitCost, 55, 'purchase ledger keeps the actual unit cost entered');
  await assert.rejects(products.addProduct(make('bad-price', a, { salePrice: null })), /valid Sale Price/);
  const beforeImport = await Products.countDocuments();
  await assert.rejects(products.insertManyProduct([make('bad-import', a, { salePrice: null })], { deleteMany: true }), /valid Sale Price/);
  assert.equal(await Products.countDocuments(), beforeImport, 'invalid automatic costs are rejected before replace-import deletes products');
  await Orders.create({ orderedItems: [{ _id: book._id, quantity: 1, costPriceAtOrder: 120 }] });
  const orderService = Object.create(OrderService.prototype); orderService.productModel = Products;
  assert.equal((await orderService.attachCostSnapshots([{ _id: book._id }]))[0].costPriceAtOrder, 360);
  assert.equal((await orderService.attachCostSnapshots([{ _id: book._id, costPriceAtOrder: 120 }]))[0].costPriceAtOrder, 120);
  const dashboard = Object.create(DecisionDashboardService.prototype);
  const map = new Map([[String(book._id), await Products.findById(book._id).lean()]]);
  assert.equal(dashboard.orderCogs({ orderedItems: [{ _id: book._id, quantity: 2 }] }, map).amount, 720);
  assert.equal(dashboard.orderCogs({ orderedItems: [{ _id: book._id, quantity: 2, costPriceAtOrder: 120 }] }, map).amount, 240);
  assert.equal(dashboard.packageCatalogCost({ products: [{ product: map.get(String(book._id)), quantity: 2 }] }), 720);
  await service.setWholesaleDiscount(String(a._id), null); assert.equal(await cost(book), 360);
  await products.updateProductById(String(book._id), { costPrice: 88 }); assert.equal(await cost(book), 88, 'manual costing resumes after clearing the rule');
  await service.setWholesaleDiscount(String(a._id), 55);
  assert.equal((await Orders.findOne()).orderedItems[0].costPriceAtOrder, 120, 'existing orders are never rewritten');

  const secret = 'isolated-wholesale-fixture-secret';
  const token = (role) => jwt.sign({ _id: String(new mongoose.Types.ObjectId()), username: 'fixture', role }, secret, { expiresIn: '1h' });
  class FixtureModule {}
  Module({ imports: [PassportModule], controllers: [PublisherController], providers: [
    { provide: PublisherService, useValue: service },
    { provide: JwtAdminStrategy, useValue: new JwtAdminStrategy({ get: () => secret }) },
  ] })(FixtureModule);
  app = await NestFactory.create(FixtureModule, { logger: false });
  app.use(customerManagerPages(root)); app.setGlobalPrefix('api'); app.enableVersioning({ type: VersioningType.URI });
  await app.listen(0, '127.0.0.1');
  const origin = 'http://localhost:' + app.getHttpServer().address().port;
  const call = async (url, role = 'super_admin', body) => {
    const response = await fetch(origin + '/api/publisher' + url, { method: body ? 'PUT' : 'GET', headers: { 'Content-Type': 'application/json', administrator: role ? token(role) : '' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, body: await response.json() };
  };
  for (const role of [null, 'salesman', 'editor']) {
    assert.equal((await call('/wholesale-settings', role)).status, 401);
    assert.equal((await call('/' + a._id + '/wholesale-discount', role, { wholesaleDiscountPercent: 55 })).status, 401);
  }
  for (const role of ['super_admin', 'admin']) assert.equal((await call('/wholesale-settings', role)).status, 200);
  for (const body of [{}, { wholesaleDiscountPercent: -1 }, { wholesaleDiscountPercent: 101 }, { wholesaleDiscountPercent: '55' }, { wholesaleDiscountPercent: 55.555 }, { wholesaleDiscountPercent: 55, name: 'cannot edit' }]) {
    assert.equal((await call('/' + a._id + '/wholesale-discount', 'super_admin', body)).status, 400);
  }
  assert.equal((await call('/bad-id/wholesale-discount', 'super_admin', { wholesaleDiscountPercent: 55 })).status, 400);
  assert.equal((await call('/' + a._id + '/wholesale-discount', 'admin', { wholesaleDiscountPercent: 55 })).status, 200);

  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  await page.addInitScript((value) => localStorage.setItem('co_admin_token', value), token('super_admin'));
  await page.goto(origin + '/upload/static/publication-costs.html');
  const row = page.locator('[data-publication-id="' + a._id + '"]');
  await row.waitFor(); assert.equal(await row.locator('input').inputValue(), '55');
  assert.equal(await page.locator('.publication').count(), 2);
  assert.equal(await page.locator('.name').filter({ hasText: 'Other <Publication>' }).textContent(), 'Other <Publication>');
  await row.locator('input').fill('55.55'); assert.match(await row.locator('.example').textContent(), /377\.83/);
  await row.getByRole('button', { name: 'Save', exact: true }).click();
  await row.locator('.success').waitFor(); assert.equal(await cost(newBook), 444.5);
  assert.match(await row.locator('.row-status').textContent(), /skipped/);
  await page.reload(); await row.waitFor(); assert.equal(await row.locator('input').inputValue(), '55.55', 'saved setting survives a reload');
  await row.locator('input').fill('55'); await row.getByRole('button', { name: 'Save', exact: true }).click(); await row.locator('.success').waitFor();
  fs.mkdirSync(path.join(root, 'tmp'), { recursive: true });
  await page.screenshot({ path: path.join(root, 'tmp/publication-costs-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.querySelector('.ab-sb').getBoundingClientRect().right <= 0, 'shared mobile sidebar settles off screen');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page fits a phone without horizontal scrolling');
  await page.screenshot({ path: path.join(root, 'tmp/publication-costs-mobile.png'), fullPage: true });
  await row.locator('input').fill(''); await row.getByRole('button', { name: 'Save', exact: true }).click(); await row.locator('.success').waitFor();
  assert.equal((await Publishers.findById(a._id)).wholesaleDiscountPercent, null);
  await page.evaluate(() => localStorage.removeItem('co_admin_token')); await page.locator('#reload').click();
  await page.locator('#login:not([hidden])').waitFor();
  await page.route('**/api/admin/login', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, token: token('super_admin') }) }));
  await page.locator('#username').fill('fixture'); await page.locator('#password').fill('fixture'); await page.locator('#sign-in').click();
  await page.locator('#login').waitFor({ state: 'hidden' }); await row.waitFor();
  console.log('Publication cost checks passed: formula/rounding, bulk scope, invalid prices/rates, new/edit/import/clone/restock, manual mode, order snapshots, dashboard/package COGS, cache invalidation, HTTP permissions/validation, persistence, login and mobile layout.');
})().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close();
  if (app) await app.close();
  if (connection) await connection.close();
  if (mongo.exitCode === null) await new Promise((resolve) => { mongo.once('exit', resolve); mongo.kill('SIGTERM'); });
  fs.rmSync(dbPath, { recursive: true, force: true });
});
