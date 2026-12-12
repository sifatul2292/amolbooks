// Isolated MongoDB + guarded HTTP + Chrome. Never sends a real WhatsApp message.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..'), deps = path.join(root, 'api/node_modules');
require(path.join(deps, 'reflect-metadata'));
const mongoose = require(path.join(deps, 'mongoose'));
const { Module, VersioningType } = require(path.join(deps, '@nestjs/common'));
const { NestFactory } = require(path.join(deps, '@nestjs/core'));
const { PassportModule } = require(path.join(deps, '@nestjs/passport'));
const jwt = require(path.join(deps, 'jsonwebtoken'));
const { chromium } = require('playwright');
const { PublicationReportService } = require('../api/dist/pages/sales/order/publication-report.service');
const { PublicationReportController } = require('../api/dist/pages/sales/order/publication-report.controller');
const { SpecialPackageSchema } = require('../api/dist/schema/special-package.schema');
const { OrderSchema } = require('../api/dist/schema/order.schema');
const { JwtAdminStrategy } = require('../api/dist/pages/admin/jwt-admin.strategy');
const { customerManagerPages } = require('../api/dist/pages/customer-manager/customer-manager-pages');
const dbPath = fs.mkdtempSync(path.join(os.tmpdir(), 'publication-report-'));
const mongo = spawn('mongod', ['--dbpath', dbPath, '--port', '27044', '--bind_ip', '127.0.0.1'], { stdio: ['ignore', 'pipe', 'pipe'] });
let connection, app, browser;
(async () => {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Fixture MongoDB timed out')), 15000);
    mongo.once('error', reject); mongo.once('exit', (code) => { clearTimeout(timeout); reject(new Error('Fixture MongoDB exited: ' + code)); });
    mongo.stdout.on('data', (data) => { if (String(data).includes('Waiting for connections')) { clearTimeout(timeout); resolve(); } });
  });
  connection = await mongoose.createConnection('mongodb://127.0.0.1:27044/publication_report_fixture').asPromise();
  const plain = (name) => connection.model(name, new mongoose.Schema({}, { strict: false }));
  const Products = plain('Product'), Publishers = plain('Publisher');
  const Orders = connection.model('Order', OrderSchema), Packages = connection.model('SpecialPackage', SpecialPackageSchema);
  const id = () => new mongoose.Types.ObjectId();
  const pub = id(), other = id(), a = id(), b = id(), pack = id();
  await Publishers.create([{ _id: pub, name: 'আস-সুন্নাহ পাবলিকেশন্স', wholesaleDiscountPercent: 55 }, { _id: other, name: 'Other <Publication>', wholesaleDiscountPercent: 20 }]);
  await Products.create([{ _id: a, name: 'হাদীসের নামে জালিয়াতি', publisher: { _id: pub }, salePrice: 1000 }, { _id: b, name: 'Other book', publisher: { _id: other }, salePrice: 500 }]);
  await Packages.create({ _id: pack, name: 'Mixed bundle', slug: 'fixture-bundle', salePrice: 2500, products: [{ product: a, quantity: 2 }, { product: b, quantity: 1 }] });
  const line = (product = a, extra = {}) => ({ _id: product, name: 'হাদীসের নামে জালিয়াতি', publisher: { _id: pub }, regularPrice: 1000, salePrice: 700, unitPrice: 700, quantity: 1, orderType: 'regular', costPriceAtOrder: 1, ...extra });
  const makeOrder = (orderId, extra = {}) => ({ _id: id(), orderId, name: 'PRIVATE CUSTOMER', phoneNo: '01711123456', shippingAddress: 'PRIVATE ADDRESS', orderedItems: [line()], courierData: { providerName: 'Steadfast Courier', consignmentId: '328273522' }, courierStatus: { status: 'in_review' }, grandTotal: 760, deliveryCharge: 60, createdAt: new Date('2026-12-02T18:00:00Z'), ...extra });
  await Orders.collection.insertMany([
    makeOrder('FIRST'), makeOrder('LAST', { courierData: { providerName: 'steadfast', consignmentId: '328252603' }, createdAt: new Date('2026-12-03T17:59:59.999Z') }),
    makeOrder('MIXED', { orderedItems: [line(a, { quantity: 2 }), line(b, { name: 'OTHER PRIVATE BOOK', publisher: { _id: other }, salePrice: 300 })], grandTotal: 1590, courierData: { consignmentId: '328176357' } }),
    makeOrder('PACKAGE', { orderedItems: [line(pack, { name: 'Mixed bundle', publisher: undefined, salePrice: 2000, quantity: 2 })], grandTotal: 4060, courierData: { consignmentId: '328176620' } }),
    makeOrder('SNAPSHOT', { orderedItems: [line(a, { publisher: { _id: String(pub) }, regularPrice: 9999 })], courierData: { consignmentId: '328185062' } }),
    makeOrder('BEFORE', { createdAt: new Date('2026-12-02T17:59:59.999Z') }), makeOrder('AFTER', { createdAt: new Date('2026-12-03T18:00:00Z') }),
    makeOrder('DELIVERED', { courierStatus: { status: 'delivered' } }), makeOrder('OTHER', { orderedItems: [line(b, { publisher: { _id: other } })] }),
  ]);
  const service = new PublicationReportService(Orders, Products, Packages, Publishers);
  const screenshotBook = id();
  await Products.create({ _id: screenshotBook, name: 'Sale Price 550 example', publisher: { _id: pub }, salePrice: 550, costPrice: 286 });
  await Orders.collection.insertOne(makeOrder('SALE-PRICE-BASIS', {
    orderedItems: [line(screenshotBook, { regularPrice: 1000, salePrice: 336, unitPrice: 336, costPriceAtOrder: 286 })],
    grandTotal: 396, createdAt: new Date('2026-12-07T03:00:00Z'),
  }));
  const screenshot = (await service.report({ publisherId: String(pub), date: '2026-12-07' })).data;
  assert.equal(screenshot.baseSaleTotal, 550);
  assert.equal(screenshot.cost, 264, '550 Sale Price less 52% discount is 264, regardless of old regularPrice or saved cost');
  assert.equal(screenshot.profit, 72, '336 customer revenue less 264 supplier cost is 72');
  assert.equal(screenshot.rows[0].items[0].baseSalePrice, 550);
  assert.equal((await Products.findById(screenshotBook)).costPrice, 286, 'report reads Sale Price without overwriting stored product costs');

  const input = { publisherId: String(pub), date: '2026-12-03' };
  let report = (await service.report(input)).data;
  assert.equal(report.orderCount, 5, 'all pages, one Dhaka creation date and In Review only');
  assert.equal(report.discountPercent, 52, 'As Sunnah uses the requested discount without mutating saved costs');
  assert.equal(report.units, 9);
  const ownSection = report.sections[0], mixedSection = report.sections[1];
  assert.equal(ownSection.orderCount, 3); assert.equal(ownSection.units, 3);
  assert.equal(mixedSection.orderCount, 2); assert.equal(mixedSection.units, 6);
  assert.deepEqual(ownSection.rows.map((row) => row.orderId).sort(), ['FIRST', 'LAST', 'SNAPSHOT']);
  assert.deepEqual(mixedSection.rows.map((row) => row.orderId).sort(), ['MIXED', 'PACKAGE']);
  assert.equal(mixedSection.rows.find((row) => row.orderId === 'MIXED').otherItems[0].name, 'OTHER PRIVATE BOOK');
  assert.equal(mixedSection.rows.find((row) => row.orderId === 'PACKAGE').otherItems[0].quantity, 2);
  assert.ok(!ownSection.text.includes('328176357')); assert.ok(mixedSection.text.includes('328176357'));
  assert.ok(!mixedSection.text.includes('328273522'));
  assert.ok(mixedSection.text.includes('মিশ্র অর্ডার'));
  assert.equal(ownSection.shareable, true); assert.equal(mixedSection.shareable, true);

  assert.equal(report.baseSaleTotal, 9000);
  assert.equal(report.revenue, 6560); assert.equal(report.cost, 4320); assert.equal(report.profit, 2240);
  assert.equal(report.rows.find((row) => row.orderId === 'MIXED').revenue, 1260, 'extra order discount allocated across both publishers');
  assert.equal(report.rows.find((row) => row.orderId === 'PACKAGE').revenue, 3200);
  assert.equal(report.rows.find((row) => row.orderId === 'PACKAGE').items[0].quantity, 4, 'bundle and component quantities multiply');
  assert.equal(report.recipient, '8801730747001');
  const allDates = (await service.report({ publisherId: String(pub) })).data;
  assert.equal(allDates.date, null);
  assert.equal(allDates.orderCount, 8, 'all-dates scope includes older and newer In Review orders');
  assert.equal(allDates.revenue, 8296); assert.equal(allDates.cost, 5544); assert.equal(allDates.profit, 2752);
  assert.ok(allDates.text.includes('সব তারিখের In Review অর্ডার'));
  for (const orderId of ['BEFORE', 'AFTER', 'SALE-PRICE-BASIS']) assert.ok(allDates.rows.some(row => row.orderId === orderId));
  for (const orderId of ['DELIVERED', 'OTHER']) assert.ok(!allDates.rows.some(row => row.orderId === orderId));
  await Orders.collection.insertMany([
    makeOrder('NEW-1', { createdAt: new Date('2026-12-01T03:00:00Z'), courierData: { consignmentId: '777777001' } }),
    makeOrder('NEW-2', { createdAt: new Date('2026-12-02T03:00:00Z'), courierData: { consignmentId: '777777002' } }),
  ]);
  const updatedAllDates = (await service.report({ publisherId: String(pub) })).data;
  assert.equal(updatedAllDates.orderCount, 10, 'two new orders enter the dynamic all-dates report');
  assert.ok(updatedAllDates.text.includes('777777001') && updatedAllDates.text.includes('777777002'));
  await Orders.updateOne({ orderId: 'NEW-2' }, { $set: { 'courierStatus.status': 'delivered' } });
  assert.equal((await service.report({ publisherId: String(pub) })).data.orderCount, 9, 'orders leaving In Review leave the report');
  await Orders.deleteMany({ orderId: { $in: ['NEW-1', 'NEW-2'] } });
  assert.ok(report.text.includes('৩টি অর্ডার'), 'identical book selections share one clearly labeled heading');
  for (const secret of ['PRIVATE CUSTOMER', '01711123456', 'PRIVATE ADDRESS', 'OTHER PRIVATE BOOK', 'Gross profit', '2240']) assert.ok(!report.text.includes(secret), 'supplier text excludes private/unrelated fields: ' + secret);
  assert.equal((await Orders.findOne({ orderId: 'FIRST' })).orderedItems[0].costPriceAtOrder, 1, 'no order costs rewritten');
  assert.equal((await Publishers.findById(pub)).wholesaleDiscountPercent, 55, 'no publication writes');
  for (const bad of [null, {}, { ...input, publisherId: { $ne: null } }, { ...input, date: '2026-02-30' }, { ...input, date: 'bad' }, { ...input, date: '' }, { ...input, date: null }]) await assert.rejects(service.report(bad), /Select/);
  assert.equal((await service.report({ ...input, date: '2026-12-04' })).data.orderCount, 1);
  assert.equal((await service.report({ ...input, date: '2026-12-05' })).data.orderCount, 0);
  assert.equal((await service.report({ ...input, date: '2026-12-05' })).data.shareable, false);
  assert.equal((await service.report({ ...input, publisherId: String(pub).toUpperCase() })).data.orderCount, 5);
  const setBooks = Array.from({ length: 6 }, () => id());
  const setSlugs = require('../api/dist/shared/utils/package-free-delivery.util').JAHANGIR_COLLECTION_SLUGS;
  const setSalePrices = [550, 540, 360, 550, 540, 480];
  const setSellingPrices = [336, 378, 249, 410, 360, 357];
  await Products.create(setBooks.map((_id, index) => ({ _id, slug: setSlugs[index], publisher: { _id: pub }, salePrice: setSalePrices[index] })));
  await Orders.collection.insertMany(Array.from({ length: 8 }, (_, index) => makeOrder('SIX-BOOK-SET-' + index, {
    createdAt: new Date('2026-12-06T03:00:00Z'), grandTotal: 2090, deliveryCharge: 0,
    courierData: { consignmentId: String(328273530 + index) },
    orderedItems: Array.from({ length: 6 }, (_, book) => line(setBooks[book], { name: 'বান্ডেল বই ' + (book + 1), regularPrice: 9999, salePrice: setSellingPrices[book], unitPrice: setSellingPrices[book] })),
  })));
  const fullSets = (await service.report({ ...input, date: '2026-12-06' })).data;
  assert.equal(fullSets.orderCount, 8); assert.equal(fullSets.units, 48); assert.equal(fullSets.baseSaleTotal, 24160); assert.equal(fullSets.revenue, 16720); assert.equal(fullSets.cost, 11596.8); assert.equal(fullSets.profit, 5123.2);
  for (const row of fullSets.rows) {
    assert.equal(row.baseSaleTotal, 3020); assert.equal(row.cost, 1449.6); assert.equal(row.profit, 640.4);
  }
  assert.ok(fullSets.text.includes('৮ সেট — ৬টি বইয়ের পূর্ণ বান্ডেল'));
  assert.ok(fullSets.text.includes('প্রতি সেটে ১ কপি করে:'));
  assert.ok(fullSets.text.includes('Steadfast IDs (৮টি অর্ডার):'));
  assert.ok(fullSets.text.includes('বান্ডেল বই 6'));
  assert.ok(!fullSets.text.includes('× 1'));
  // Classify complete baskets, including snapshots, catalogue fallbacks and bundle components.
  const ownPack = id(), incompletePack = id(), emptyPack = id();
  await Packages.create([
    { _id: ownPack, name: 'Own bundle', slug: 'own-bundle', salePrice: 1000, products: [{ product: a, quantity: 2 }] },
    { _id: incompletePack, name: 'Incomplete bundle', slug: 'incomplete-bundle', salePrice: 1000, products: [{ product: a, quantity: 1 }, { product: id(), quantity: 1 }] },
    { _id: emptyPack, name: 'Empty bundle', slug: 'empty-bundle', salePrice: 1000, products: [] },
  ]);
  const cases = [
    makeOrder('OWN-MULTIPLE', { orderedItems: [line(), line(id(), { name: 'Second own book' })] }),
    makeOrder('OWN-STRING', { orderedItems: [line(a, { publisher: String(pub) })] }),
    makeOrder('OWN-CATALOGUE', { orderedItems: [line(a, { publisher: undefined })] }),
    makeOrder('SAVED-FOREIGN', { orderedItems: [line(), line(a, { publisher: String(other), name: 'Historical foreign book' })] }),
    makeOrder('UNKNOWN', { orderedItems: [line(), line(id(), { publisher: undefined, name: 'Unknown publication book' })] }),
    makeOrder('FOREIGN-DELETED', { orderedItems: [line(), line(id(), { publisher: { _id: other }, name: 'Deleted foreign book' })] }),
    makeOrder('OWN-PACKAGE', { orderedItems: [line(ownPack, { publisher: undefined })] }),
    makeOrder('INCOMPLETE-PACKAGE', { orderedItems: [line(incompletePack, { publisher: undefined })] }),
    makeOrder('EMPTY-PACKAGE', { orderedItems: [line(), line(emptyPack, { publisher: undefined })] }),
  ];
  await Orders.collection.insertMany(cases);
  const classified = (await service.report(input)).data;
  for (const orderId of ['OWN-MULTIPLE', 'OWN-STRING', 'OWN-CATALOGUE', 'OWN-PACKAGE']) assert.equal(classified.rows.find((row) => row.orderId === orderId).mixed, false, orderId);
  for (const orderId of ['SAVED-FOREIGN', 'UNKNOWN', 'FOREIGN-DELETED', 'INCOMPLETE-PACKAGE', 'EMPTY-PACKAGE']) assert.equal(classified.rows.find((row) => row.orderId === orderId).mixed, true, orderId);
  assert.equal(classified.rows.find((row) => row.orderId === 'OWN-PACKAGE').items[0].quantity, 2);
  assert.equal(classified.rows.find((row) => row.orderId === 'SAVED-FOREIGN').items.length, 1, 'saved foreign publisher wins over changed catalogue');
  await Orders.deleteMany({ _id: { $in: cases.map((order) => order._id) } });
  await Orders.collection.insertOne(makeOrder('FALLBACK', { orderedItems: [line(a, { regularPrice: undefined })] }));
  assert.equal((await service.report(input)).data.rows.find((row) => row.orderId === 'FALLBACK').cost, 480);
  await Orders.deleteOne({ orderId: 'FALLBACK' });
  await Orders.collection.insertOne(makeOrder('GIFT', { orderedItems: [line(a, { regularPrice: 0, salePrice: 0, unitPrice: 0, isGift: true })], grandTotal: 60 }));
  assert.equal((await service.report(input)).data.rows.find((row) => row.orderId === 'GIFT').profit, -480, 'free gifts retain supplier cost');
  await Orders.deleteOne({ orderId: 'GIFT' });
  const otherReport = (await service.report({ ...input, publisherId: String(other) })).data;
  assert.equal(otherReport.discountPercent, 20); assert.equal(otherReport.recipient, null);
  await Orders.collection.insertOne(makeOrder('MISSING', { orderedItems: [line(id(), { regularPrice: 1000 })], courierData: {} }));
  let incomplete = (await service.report(input)).data;
  assert.equal(incomplete.sections[0].shareable, false); assert.equal(incomplete.sections[1].shareable, true);
  assert.equal(incomplete.cost, null); assert.equal(incomplete.profit, null); assert.equal(incomplete.shareable, false);
  assert.ok(incomplete.warnings.some((value) => value.includes('Steadfast ID')));
  await Orders.deleteOne({ orderId: 'MISSING' });
  await Orders.collection.insertOne(makeOrder('BAD-QTY', { orderedItems: [line(a, { quantity: 0 })] }));
  assert.equal((await service.report(input)).data.shareable, false); await Orders.deleteOne({ orderId: 'BAD-QTY' });
  await Products.updateOne({ _id: a }, { $set: { salePrice: 1000.01 } });
  const cents = (await service.report(input)).data.rows.find((row) => row.orderId === 'PACKAGE'); assert.equal(cents.cost, 1920, 'unit supplier cost rounded before multiplying');
  await Products.updateOne({ _id: a }, { $set: { salePrice: 1000 } });
  const secret = 'isolated-publication-report-secret', token = (role) => jwt.sign({ _id: String(id()), username: 'fixture', role }, secret, { expiresIn: '1h' });
  class FixtureModule {}
  Module({ imports: [PassportModule], controllers: [PublicationReportController], providers: [{ provide: PublicationReportService, useValue: service }, { provide: JwtAdminStrategy, useValue: new JwtAdminStrategy({ get: () => secret }) }] })(FixtureModule);
  app = await NestFactory.create(FixtureModule, { logger: false }); app.use(customerManagerPages(root)); app.setGlobalPrefix('api'); app.enableVersioning({ type: VersioningType.URI });
  await app.listen(0, '127.0.0.1'); const origin = 'http://localhost:' + app.getHttpServer().address().port;
  const call = (suffix, role, body = input) => fetch(origin + '/api/order/publication-report' + suffix, { method: 'POST', headers: { 'Content-Type': 'application/json', administrator: role ? token(role) : '' }, body: JSON.stringify(body) });
  for (const role of [null, 'salesman', 'editor', 'accountant']) for (const endpoint of ['', '/pdf']) assert.equal((await call(endpoint, role)).status, 401);
  for (const role of ['admin', 'super_admin']) assert.equal((await call('', role)).status, 201);
  assert.equal((await call('', 'admin', { ...input, date: '2026-02-30' })).status, 400);
  assert.equal((await call('/pdf', 'admin', { ...input, date: '2026-02-30' })).status, 400);
  assert.equal((await call('/pdf', 'admin', { ...input, date: '2026-12-05' })).status, 400);
  assert.equal((await call('/pdf', 'admin', { ...input, section: 'invalid' })).status, 400);
  await Orders.collection.insertOne(makeOrder('MIXED-MISSING-ID', { orderedItems: [line(), line(b, { publisher: { _id: other } })], courierData: {} }));
  const isolated = (await service.report(input)).data;
  assert.equal(isolated.sections[0].shareable, true); assert.equal(isolated.sections[1].shareable, false);
  assert.equal((await call('/pdf', 'admin', { ...input, section: 'publication' })).status, 201);
  assert.equal((await call('/pdf', 'admin', { ...input, section: 'mixed' })).status, 400);
  await Orders.deleteOne({ orderId: 'MIXED-MISSING-ID' });
  await Orders.collection.insertOne(makeOrder('OWN-MISSING-ID', { courierData: {} }));
  assert.equal((await call('/pdf', 'admin', { ...input, section: 'mixed' })).status, 201);
  assert.equal((await call('/pdf', 'admin', { ...input, section: 'publication' })).status, 400);
  await Orders.deleteOne({ orderId: 'OWN-MISSING-ID' });
  const served = await (await fetch(origin + '/upload/static/custom-orders.html')).text();
  assert.ok(served.includes("amol:order-filters"));
  for (const [, script] of served.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) new Function(script);
  browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript((value) => localStorage.setItem('co_admin_token', value), token('super_admin'));
  await page.route('**/*', async (route) => {
    const target = new URL(route.request().url());
    if (target.origin === origin && !target.pathname.startsWith('/api/')) return route.continue();
    if (route.request().resourceType() === 'script') return route.fulfill({ contentType: 'application/javascript', body: '' });
    let data = { success: true, data: [], count: 0 };
    if (target.pathname === '/api/publisher/get-all') data.data = [{ _id: String(pub), name: 'আস-সুন্নাহ পাবলিকেশন্স' }, { _id: String(other), name: 'Other <Publication>' }];
    if (target.pathname.startsWith('/api/order/publication-report')) return route.continue();
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
  });
  await page.goto(origin + '/upload/static/custom-orders.html');
  await page.locator('#orderPublication:not([disabled])').waitFor();
  await page.locator('#createdFrom').fill(input.date); await page.locator('#createdFrom').dispatchEvent('change');
  await page.locator('#createdTo').fill(input.date); await page.locator('#createdTo').dispatchEvent('change');
  await page.selectOption('#orderPublication', String(pub));
  assert.equal(await page.locator('#publicationReport').isVisible(), false);
  await page.locator('#tab-in_review').click();
  const defaultReport = (await service.report({ publisherId: String(pub) })).data;
  await page.waitForFunction(count => document.getElementById('pr-status').textContent.includes(count + ' orders'), defaultReport.orderCount);
  assert.equal(await page.locator('#pr-scope').inputValue(), 'all');
  assert.equal(await page.locator('#pr-date-field').isVisible(), false);
  await page.locator('#pr-publication-copy').click(); assert.equal(await page.evaluate(() => navigator.clipboard.readText()), defaultReport.sections[0].text);
  fs.mkdirSync(path.join(root, 'tmp/publication-report'), { recursive: true });
  const allDownloadPromise = page.waitForEvent('download');
  await page.locator('#pr-publication-pdf').click(); const allDownload = await allDownloadPromise;
  assert.equal(allDownload.suggestedFilename(), 'supplier-orders-publication-all-in-review.pdf');
  await allDownload.saveAs(path.join(root, 'tmp/publication-report/all-dates.pdf'));
  await page.selectOption('#pr-scope', 'day');
  assert.equal(await page.locator('#pr-date-field').isVisible(), true);
  await page.waitForFunction(() => document.getElementById('pr-status').textContent.includes('5 orders'));
  assert.match(await page.locator('#pr-totals').textContent(), /2,240\.00/);
  assert.match(await page.locator('#pr-totals').textContent(), /9,000\.00/);
  assert.match(await page.locator('.pr-orders tr').first().textContent(), /Sale Price ৳1,000\.00/);
  assert.equal(await page.locator('#pr-publication-orders tr').count(), 3);
  assert.equal(await page.locator('#pr-mixed-orders tr').count(), 2);
  assert.ok(!(await page.locator('#pr-publication').textContent()).includes('OTHER PRIVATE BOOK'));
  assert.ok((await page.locator('#pr-mixed-orders').textContent()).includes('OTHER PRIVATE BOOK'));
  assert.ok((await page.locator('#pr-mixed-orders').textContent()).includes('Other book'));
  assert.ok((await page.locator('#pr-publication .pr-count').textContent()).includes('3 orders · 3 books'));
  assert.ok((await page.locator('#pr-mixed .pr-count').textContent()).includes('2 orders · 6 books'));
  await page.locator('#pr-publication-copy').click(); assert.equal(await page.evaluate(() => navigator.clipboard.readText()), report.sections[0].text);
  await page.waitForFunction(() => document.getElementById('pr-publication-copy').textContent === 'Copied ✓');
  assert.equal(await page.locator('#pr-publication-copy').evaluate(button => getComputedStyle(button).animationName), 'pr-copy-success');
  await page.waitForFunction(() => document.getElementById('pr-publication-copy').textContent === 'Copy text');
  await page.evaluate(() => { window.prClipboardWrite = navigator.clipboard.writeText.bind(navigator.clipboard); navigator.clipboard.writeText = () => Promise.reject(new Error('denied')); });
  await page.locator('#pr-publication-copy').click();
  await page.waitForFunction(() => document.getElementById('pr-publication-copy').textContent === 'Select & copy');
  assert.equal(await page.locator('#pr-publication-copy').evaluate(button => button.classList.contains('pr-copied')), false, 'copy failure never shows success');
  await page.evaluate(() => { navigator.clipboard.writeText = window.prClipboardWrite; });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('#pr-publication-copy').click();
  await page.waitForFunction(() => document.getElementById('pr-publication-copy').textContent === 'Copied ✓');
  assert.equal(await page.locator('#pr-publication-copy').evaluate(button => getComputedStyle(button).animationName), 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  fs.mkdirSync(path.join(root, 'tmp/publication-report'), { recursive: true });
  const beforeTabs = context.pages().length;
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#pr-publication-pdf').click(); const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), 'supplier-orders-publication-' + input.date + '.pdf');
  const pdfPath = path.join(root, 'tmp/publication-report/supplier-report.pdf');
  await download.saveAs(pdfPath);
  assert.equal(fs.readFileSync(pdfPath).subarray(0, 5).toString(), '%PDF-');
  assert.ok(fs.statSync(pdfPath).size > 5000, 'actual PDF embeds Bengali font');
  assert.equal(context.pages().length, beforeTabs, 'PDF downloads without a popup or print dialog');
  await page.waitForFunction(() => document.getElementById('pr-status').textContent.includes('PDF downloaded'));
  const fullSetPdf = await call('/pdf', 'admin', { ...input, date: '2026-12-06' });
  assert.equal(fullSetPdf.status, 201);
  assert.match(fullSetPdf.headers.get('content-type'), /application\/pdf/);
  assert.match(fullSetPdf.headers.get('content-disposition'), /attachment/);
  fs.writeFileSync(path.join(root, 'tmp/publication-report/eight-bundles.pdf'), Buffer.from(await fullSetPdf.arrayBuffer()));
  await page.evaluate(() => { window.prOriginalOpen = window.open; window.open = (url) => { window.prSharedUrl = url; return null; }; });
  await page.locator('#pr-publication-whatsapp').click();
  const shared = new URL(await page.evaluate(() => window.prSharedUrl));
  assert.equal(shared.hostname, 'wa.me'); assert.equal(shared.pathname, '/8801730747001'); assert.equal(shared.searchParams.get('text'), report.sections[0].text);
  await page.locator('#pr-mixed-whatsapp').click();
  assert.equal(new URL(await page.evaluate(() => window.prSharedUrl)).searchParams.get('text'), mixedSection.text);
  await page.locator('#pr-mixed-copy').click(); assert.equal(await page.evaluate(() => navigator.clipboard.readText()), mixedSection.text);
  await page.evaluate(() => { window.open = window.prOriginalOpen; });
  const mixedDownloadPromise = page.waitForEvent('download');
  await page.locator('#pr-mixed-pdf').click(); const mixedDownload = await mixedDownloadPromise;
  assert.equal(mixedDownload.suggestedFilename(), 'supplier-orders-mixed-' + input.date + '.pdf');
  await mixedDownload.saveAs(path.join(root, 'tmp/publication-report/mixed-orders.pdf'));
  assert.equal(await page.locator('.pr-orders tr').first().evaluate(row => getComputedStyle(row).display), 'table-row', 'desktop retains the comparison table');
  await page.locator('#publicationReport').screenshot({ path: path.join(root, 'tmp/publication-report/desktop.png') });
  await Orders.collection.insertMany(Array.from({ length: 45 }, (_, index) => makeOrder('QUEUE-' + String(index + 1).padStart(3, '0'), {
    orderedItems: setBooks.map((_id, book) => line(_id, { name: 'বান্ডেল বই ' + (book + 1), salePrice: setSellingPrices[book], unitPrice: setSellingPrices[book] })),
    grandTotal: 2090, deliveryCharge: 0, courierData: { consignmentId: String(888880001 + index) },
  })));
  await page.locator('#pr-reload').click();
  await page.waitForFunction(() => document.getElementById('pr-status').textContent.includes('50 orders'));
  assert.equal(await page.locator('.pr-orders tr').count(), 50, 'all 50 orders remain available');
  for (const width of [320, 375, 390, 545]) {
    await page.setViewportSize({ width, height: 844 });
    const panelWidth = await page.locator('#publicationReport').boundingBox(); assert.ok(panelWidth.x >= 0 && panelWidth.x + panelWidth.width <= width);
    const compact = page.locator('.pr-orders tr').first();
    assert.equal(await compact.locator('.pr-books-cell').isVisible(), false, 'books are collapsed on mobile');
    assert.equal(await compact.locator('.pr-metric').first().isVisible(), false, 'price breakdown is collapsed on mobile');
    assert.equal(await compact.locator('.pr-compact-profit').isVisible(), true, 'profit stays visible while collapsed');
    assert.ok((await compact.boundingBox()).height < 170, 'collapsed orders are compact enough for a long queue');
    await compact.locator('.pr-details-toggle').click();
    assert.equal(await compact.locator('.pr-details-toggle').getAttribute('aria-expanded'), 'true');
    const geometry = await page.locator('.pr-orders tr').first().evaluate(row => {
      const card = row.getBoundingClientRect(), books = row.querySelector('.pr-books-cell').getBoundingClientRect();
      return { display: getComputedStyle(row).display, fullWidthBooks: books.width >= card.width - 32,
        fullWidthIdentity: row.querySelector('.pr-order-cell').getBoundingClientRect().width >= card.width - 32,
        metrics: Array.from(row.querySelectorAll('.pr-metric')).map(cell => ({
          label: getComputedStyle(cell.querySelector('.pr-metric-label')).display,
          clipped: cell.scrollWidth > cell.clientWidth,
          inside: cell.getBoundingClientRect().left >= card.left && cell.getBoundingClientRect().right <= card.right,
        })) };
    });
    assert.equal(geometry.display, 'grid', 'phone uses readable order cards');
    assert.equal(geometry.fullWidthBooks, true, 'book titles occupy the full card width');
    assert.equal(geometry.fullWidthIdentity, true, 'order identity is not squeezed by native checkbox-column widths');
    assert.equal(geometry.metrics.length, 4);
    assert.ok(geometry.metrics.every(metric => metric.label === 'block' && !metric.clipped && metric.inside), 'all money amounts and labels fit without truncation');
    assert.ok(await page.evaluate(() => document.getElementById('publicationReport').scrollWidth <= document.getElementById('publicationReport').clientWidth), 'report has no horizontal scroll');
    await compact.locator('.pr-details-toggle').press('Enter');
    assert.equal(await compact.locator('.pr-details-toggle').getAttribute('aria-expanded'), 'false');
    const mixedCard = page.locator('#pr-mixed-orders tr').first();
    assert.equal(await mixedCard.locator('.pr-books-cell').first().isVisible(), false);
    await mixedCard.locator('.pr-details-toggle').click();
    assert.equal(await mixedCard.locator('.pr-books-cell').count(), 2);
    assert.ok((await mixedCard.innerText()).includes('OTHER PRIVATE BOOK'), 'expanded mixed cards show other publications’ books');
    assert.ok(await mixedCard.evaluate(row => row.scrollWidth <= row.clientWidth), 'mixed order details fit the phone card');
    await mixedCard.locator('.pr-details-toggle').click();
  }
  const bundleCard = page.locator('.pr-orders tr').filter({ hasText: '#QUEUE-001' });
  const collapsedHeight = (await bundleCard.boundingBox()).height;
  assert.ok(collapsedHeight < 170, 'six-book orders are just as compact when collapsed');
  await bundleCard.locator('.pr-details-toggle').click();
  assert.equal(await bundleCard.locator('.pr-book-name').count(), 6);
  assert.ok((await bundleCard.boundingBox()).height > collapsedHeight + 100, 'full book list is revealed on demand');
  const refreshed = page.waitForResponse(response => response.url().endsWith('/api/order/publication-report'));
  await page.locator('#pr-reload').click(); await refreshed;
  await page.waitForFunction(() => document.getElementById('pr-status').textContent.includes('50 orders'));
  assert.equal(await bundleCard.locator('.pr-details-toggle').getAttribute('aria-expanded'), 'true', 'refresh preserves the order being read');
  await bundleCard.locator('.pr-details-toggle').click();
  await page.locator('.pr-orders tr').first().screenshot({ path: path.join(root, 'tmp/publication-report/mobile-card.png') });
  await page.locator('#pr-date').fill('2026-12-05'); await page.locator('#pr-date').dispatchEvent('change');
  await page.waitForFunction(() => document.getElementById('pr-status').textContent.includes('0 orders')); assert.equal(await page.locator('#pr-publication-copy').isDisabled(), true);
  await page.selectOption('#orderPublication', String(other)); await page.waitForFunction(() => document.getElementById('pr-status').textContent.includes('Other <Publication>'));
  assert.equal(await page.locator('#pr-publication-whatsapp').isDisabled(), true); assert.equal(await page.locator('.pr-orders script').count(), 0);
  await page.selectOption('#orderPublication', String(pub));
  await page.locator('#pr-date').fill(input.date); await page.locator('#pr-date').dispatchEvent('change');
  await page.waitForFunction(() => document.getElementById('pr-status').textContent.includes('50 orders'));
  await Orders.collection.insertOne(makeOrder('UI-MIXED-MISSING', { orderedItems: [line(), line(b, { publisher: { _id: other } })], courierData: {} }));
  await page.locator('#pr-reload').click();
  await page.waitForFunction(() => document.getElementById('pr-status').textContent.includes('51 orders'));
  assert.equal(await page.locator('#pr-publication-copy').isEnabled(), true);
  assert.equal(await page.locator('#pr-mixed-copy').isDisabled(), true);
  assert.equal(await page.locator('#pr-mixed-pdf').isDisabled(), true);
  await Orders.deleteOne({ orderId: 'UI-MIXED-MISSING' });
  await page.locator('#tab-all').click(); assert.equal(await page.locator('#publicationReport').isVisible(), false);
  assert.deepEqual(errors, []);
  console.log('Publication report checks passed: publication-only/mixed rows, independent copy/PDF/WhatsApp and missing-ID gates, all-date/Dhaka day scope, grouping, snapshots, mixed publishers, bundles/quantities, gross profit/discount allocation, missing data, supplier privacy, guarded HTTP, WhatsApp destination, copy/PDF and desktop/mobile UI.');
})().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close(); if (app) await app.close(); if (connection) await connection.close();
  if (mongo.exitCode === null) await new Promise((resolve) => { mongo.once('exit', resolve); mongo.kill('SIGTERM'); });
  fs.rmSync(dbPath, { recursive: true, force: true });
});
