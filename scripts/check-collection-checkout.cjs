// Real collection/order code, disposable localhost database, and mocked payment transport.
// No live orders, payments, messages or analytics. Requires api/dist and Playwright on NODE_PATH.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const deps = path.join(root, 'api/node_modules');
require(path.join(deps, 'reflect-metadata'));
const mongoose = require(path.join(deps, 'mongoose'));
const { Module, VersioningType } = require(path.join(deps, '@nestjs/common'));
const { NestFactory } = require(path.join(deps, '@nestjs/core'));
const { OrderService } = require('../api/dist/pages/sales/order/order.service');
const { OrderController } = require('../api/dist/pages/sales/order/order.controller');
const { OrderSchema } = require('../api/dist/schema/order.schema');
const { ProductSchema } = require('../api/dist/schema/product.schema');
const { ShippingChargeSchema } = require('../api/dist/schema/shipping-charge.schema');
const { DeliveryZoneService } = require('../api/dist/shared/delivery-zone/delivery-zone.service');
const { UtilsService } = require('../api/dist/shared/utils/utils.service');
const { PaymentService } = require('../api/dist/pages/payment/payment.service');
const { hasFreeDeliveryJahangirSet } = require('../api/dist/shared/utils/package-free-delivery.util');
const { setup, ready, select, books, addOnBooks, shipping, origin, other } = require('./check-jahangir-books.cjs');
const { chromium } = require('playwright');
let connection, app, browser;
(async () => {
  const database = 'amol_collection_checkout_fixture_' + process.pid;
  assert.match(database, /^amol_collection_checkout_fixture_\d+$/);
  connection = await mongoose.createConnection('mongodb://127.0.0.1:27017/' + database, { serverSelectionTimeoutMS: 3000 }).asPromise();
  const Products = connection.model('Product', ProductSchema.clone().set('autoIndex', false)), Orders = connection.model('Order', OrderSchema);
  const Shipping = connection.model('ShippingCharge', ShippingChargeSchema);
  const Unique = connection.model('UniqueId', new mongoose.Schema({ orderId: Number }));
  await Promise.all([Products.init(), Orders.init()]);
  await Products.create(books.concat(addOnBooks).map((book) => ({ ...book, _id: new mongoose.Types.ObjectId(book._id), costPrice: 100 })));
  await Shipping.collection.insertOne(shipping);
  const service = Object.create(OrderService.prototype);
  let backgrounds = 0, purchases = 0;
  Object.assign(service, {
    productModel: Products, orderModel: Orders, uniqueIdModel: Unique,
    utilsService: new UtilsService(Products), deliveryZoneService: new DeliveryZoneService(Shipping, Products),
    collectionCheckouts: new Map(), logger: { log() {}, warn() {}, error() {} },
    evaluateGiftLine: async () => null, calculateCouponDiscount: async () => 0, calculateOrderDiscount: async () => 0,
    cleanupIncompleteOrdersForPlacedOrder: async () => {},
    processOrderBackgroundTasks: async () => { backgrounds++; }, sendWebsiteOrderToMeta: async () => { purchases++; },
  });
  async function startApi() {
    class FixtureModule {}
    Module({ controllers: [OrderController], providers: [{ provide: OrderService, useValue: service }] })(FixtureModule);
    app = await NestFactory.create(FixtureModule, { logger: false });
    if (process.env.COLLECTION_CHECKOUT_PREVIEW === '1') {
      app.getHttpAdapter().getInstance().get('/api/product/get-by-slug/:slug', async (req, res) => {
        const book = await Products.findOne({slug:req.params.slug}).lean();
        return book ? res.json({success:true,data:book}) : res.sendStatus(404);
      });
      app.getHttpAdapter().getInstance().get('/api/payment/eps/config', (_req, res) => res.json({success:true,data:{enabled:true}}));
      app.getHttpAdapter().getInstance().get('/api/payment/eps/status/:id', async (req, res) => {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.sendStatus(404);
        const order = await Orders.findById(req.params.id).select('paymentStatus').lean();
        return order ? res.json({ success: true, data: { paymentStatus: order.paymentStatus } }) : res.sendStatus(404);
      });
    }
    app.setGlobalPrefix('api'); app.enableVersioning({ type: VersioningType.URI }); await app.listen(0, '127.0.0.1');
    return 'http://127.0.0.1:' + app.getHttpServer().address().port;
  }
  if (process.env.COLLECTION_CHECKOUT_PREVIEW === '1') {
    for (const book of books.concat(addOnBooks)) {
      const response = await fetch('https://apisub.amolbooks.com/api/product/get-by-slug/' + encodeURIComponent(book.slug));
      const data = (await response.json()).data;
      if (!response.ok || !data || String(data._id) !== book._id) throw new Error('Preview catalogue could not be verified');
      await Products.collection.replaceOne({ _id: new mongoose.Types.ObjectId(data._id) }, { ...data, _id: new mongoose.Types.ObjectId(data._id) });
    }
    const response = await fetch('https://apisub.amolbooks.com/api/shipping-charge/get');
    const liveShipping = (await response.json()).data;
    if (!response.ok || !liveShipping) throw new Error('Preview shipping could not be verified');
    await Shipping.collection.deleteMany({}); await Shipping.collection.insertOne(liveShipping);
    const api = await startApi();
    const child = require('node:child_process').spawn(process.execPath, ['scripts/dev-storefront.cjs'], {
      cwd: root, stdio: 'inherit', env: { ...process.env, PORT: '3002', COLLECTION_CHECKOUT_PREVIEW_PORT: new URL(api).port },
    });
    console.log('Collection checkout sandbox: http://localhost:3002/product-list?collection=abdullah-jahangir');
    await new Promise((resolve) => { process.once('SIGINT', resolve); process.once('SIGTERM', resolve); child.once('exit', resolve); });
    child.kill('SIGTERM'); return;
  }
  const slugs = books.map((book) => book.slug);
  const quoteBody = (selected = slugs, extra = {}) => ({ bookSlugs: selected, shippingAddress: 'House 12, Mirpur, Dhaka', deliveryOptions: '1', ...extra });
  const token = () => 'collection_' + new mongoose.Types.ObjectId();
  const body = (requestId = token(), extra = {}) => ({ ...quoteBody(), name: 'Fixture Buyer', phoneNo: '+880 1711-123456', paymentType: 'cash_on_delivery', expectedTotal: 2004, requestId, ...extra });
  assert.equal(hasFreeDeliveryJahangirSet(books.map((product) => ({ product, selectedQty: 1, cartType: 0 }))), true);
  assert.equal(hasFreeDeliveryJahangirSet(books.slice(1).map((product) => ({ product, selectedQty: 1, cartType: 0 }))), false);
  assert.equal(hasFreeDeliveryJahangirSet(books.map((product, i) => ({ product, selectedQty: i ? 1 : 0.5, cartType: 0 }))), false);
  let quote = (await service.quoteCollection(quoteBody())).data;
  assert.equal(quote.deliveryCharge, 0); assert.equal(quote.grandTotal, 2004);
  assert.equal((await service.quoteCollection(quoteBody(slugs, { shippingAddress: 'Chattogram', deliveryOptions: '2' }))).data.deliveryCharge, 0);
  assert.equal((await service.quoteCollection(quoteBody([slugs[0], slugs[5]]))).data.deliveryCharge, 80);
  assert.equal((await service.quoteCollection(quoteBody([slugs[0], slugs[5]], { shippingAddress: 'Chattogram', deliveryOptions: '1' }))).data.deliveryCharge, 95, 'address overrides a falsely chosen inside-Dhaka rate');
  await assert.rejects(service.quoteCollection(quoteBody(['other-book'])), /collection/);
  await assert.rejects(service.quoteCollection(quoteBody([slugs[0], slugs[0]])), /collection/);
  await assert.rejects(service.checkoutCollection(body(token(), { expectedTotal: 1 })), /price or delivery/);
  assert.equal(await Orders.countDocuments(), 0, 'price mismatch never saves an order');
  const request = body();
  const result = await Promise.all(Array.from({ length: 4 }, () => service.checkoutCollection({ ...request })));
  assert.equal(new Set(result.map((r) => String(r.data._id))).size, 1);
  assert.equal(await Orders.countDocuments(), 1); assert.equal(backgrounds, 1); assert.equal(purchases, 1);
  const saved = await Orders.findById(result[0].data._id).lean();
  assert.equal(saved.deliveryCharge, 0); assert.equal(saved.grandTotal, 2004); assert.equal(saved.orderedItems.length, 6);
  assert.ok(saved.orderedItems.every((item) => item.costPriceAtOrder === 100));
  assert.equal(saved.phoneNo, '01711123456'); assert.equal(saved.orderOrigin, 'website');
  assert.equal(saved.paymentStatus, 'unpaid'); assert.equal(saved.user, null);
  assert.equal((await service.checkoutCollection({ ...request })).data.orderId, saved.orderId, 'saved retry returns the original order');
  await assert.rejects(service.checkoutCollection({ ...request, phoneNo: '01811123456' }), /different order/);
  await Products.updateOne({ slug: slugs[0] }, { $set: { quantity: 0 } });
  await assert.rejects(service.checkoutCollection(body()), /no longer available/);
  assert.equal((await service.checkoutCollection({ ...request })).data.orderId, saved.orderId, 'saved retries work even when stock later changes');
  await Products.updateOne({ slug: slugs[0] }, { $set: { quantity: 20 } });
  // Simulate two separate API processes: only the unique index can arbitrate this race.
  const second = Object.create(OrderService.prototype); Object.assign(second, service, { collectionCheckouts: new Map() });
  const race = body();
  const raced = await Promise.all([service.checkoutCollection({ ...race }), second.checkoutCollection({ ...race })]);
  assert.equal(String(raced[0].data._id), String(raced[1].data._id)); assert.equal(await Orders.countDocuments(), 2);
  const payment = Object.create(PaymentService.prototype); payment.configService = { get: () => 'https://www.amolbooks.com' };
  for (const state of ['failed', 'pending', 'cancelled']) assert.match(payment.epsResultUrl(saved, state), /product-list\?collection=abdullah-jahangir&order=.*&payment=/);
  assert.match(payment.epsResultUrl(saved, 'paid'), /checkout\/order-success\/.*\?payment=paid&collection=abdullah-jahangir/);
  assert.match(payment.epsResultUrl({ _id: saved._id }, 'paid'), /checkout\/order-success/, 'ordinary payment returns remain unchanged');

  // The optional five-volume set preserves the original six-title delivery condition.
  const expandedSlugs = slugs.concat(addOnBooks.map(book => book.slug));
  const expandedQuote = (await service.quoteCollection(quoteBody(expandedSlugs))).data;
  assert.equal(expandedQuote.bookTotal, 2793); assert.equal(expandedQuote.deliveryCharge, 0);
  assert.equal(expandedQuote.items.length, 11);
  const partialWithAddOn = [slugs[0], ...addOnBooks.map(book => book.slug)];
  assert.ok((await service.quoteCollection(quoteBody(partialWithAddOn))).data.deliveryCharge > 0, 'Six arbitrary titles do not qualify');
  assert.ok((await service.quoteCollection(quoteBody(addOnBooks.map(book => book.slug)))).data.deliveryCharge > 0, 'The add-on alone does not qualify');
  await Products.updateOne({slug:addOnBooks[0].slug}, {$set:{quantity:0}});
  await assert.rejects(service.quoteCollection(quoteBody(expandedSlugs)), /no longer available/);
  await Products.updateOne({slug:addOnBooks[0].slug}, {$set:{quantity:20}});
  const expandedOrder = (await service.checkoutCollection(body(token(), {bookSlugs:expandedSlugs, expectedTotal:2793}))).data;
  const expandedSaved = await Orders.findById(expandedOrder._id).lean();
  assert.equal(expandedSaved.orderedItems.length, 11); assert.equal(expandedSaved.grandTotal, 2793);
  assert.ok(expandedSaved.orderedItems.every(item => item.costPriceAtOrder === 100));
  assert.equal(expandedSaved.freeGift, undefined);

  const apiOrigin = await startApi();
  const call = (route, value) => fetch(apiOrigin + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
  for (const invalid of [{ ...body(), grandTotal: 1 }, { ...body(), freeDelivery: true }, { ...body(), name: '' }, { ...body(), phoneNo: '12' }, { ...body(), requestId: 'short' }, { ...body(), bookSlugs: ['other-book'] }, { ...body(), paymentType: 'paid' }]) {
    assert.equal((await call('/api/order/collection-checkout', invalid)).status, 400);
  }
  assert.equal((await call('/api/order/collection-quote', quoteBody(expandedSlugs))).status, 201, 'HTTP validation accepts the eleven catalogue titles');
  assert.equal((await call('/api/order/collection-quote', quoteBody(expandedSlugs, {collection:'sahabi-series'}))).status, 400, 'Other collections cannot order this add-on');
  const beforeBrowser = await Orders.countDocuments();
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  let lostResponse = false, gatewayFail = false, paymentState = 'unpaid', gatewayState = null, attempts = 0;
  const quoteSelections=[];
  const bridge = async (route, req, pathname) => {
    if(pathname==='/api/order/collection-quote')quoteSelections.push(req.postDataJSON().bookSlugs);
    if (pathname === '/api/payment/eps/config') return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data:{enabled:true}})});
    if (pathname === '/api/payment/init-ssl') {
      attempts++;
      return route.fulfill({ status: gatewayFail ? 503 : 200, contentType: 'application/json', body: JSON.stringify(gatewayFail ? { success: false, message: 'Gateway unavailable' } : { success: true, data: { GatewayPageURL: 'https://payment.collection.test/pay' } }) });
    }
    if (pathname.startsWith('/api/payment/eps/status/')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data: { paymentStatus: paymentState, paymentGatewayStatus: gatewayState,amount:2004,paidAmount:paymentState==='paid'?2004:0,paidWith:'bKash (fixture)' } }) });
    const response = req.method()==='GET'?await fetch(apiOrigin+pathname):await call(pathname, req.postDataJSON());
    const json = await response.text();
    if (pathname.endsWith('/collection-checkout') && lostResponse) { lostResponse = false; return route.abort(); }
    return route.fulfill({ status: response.status, contentType: 'application/json', body: json });
  };
  const fill = async (page, pay = 'cash_on_delivery') => {
    await page.locator('#aj-checkout input[name=name]').fill('Fixture Buyer');
    await page.locator('#aj-checkout input[name=phoneNo]').fill('+880 1711-123456');
    await page.locator('#aj-checkout textarea').fill('House 12, Mirpur, Dhaka');
    await page.locator('#aj-checkout input[name=note]').fill('Leave with the caretaker');
    await page.locator('#aj-checkout [name=paymentType][value="' + pay + '"]').check();
    await page.locator('#aj-checkout [type=submit]:not([disabled])').waitFor();
  };
  const thankYou=async(page)=>{await page.waitForURL(/\/checkout\/order-success\/[a-f0-9]{24}/);await page.locator('app-order-success .order-success-card').waitFor();await page.locator('.ab-order-summary').waitFor();};
  const expandedBrowser = await setup(browser, {api:bridge, tracking:true, existing:[{product:other._id, selectedQty:2}]});
  await ready(expandedBrowser.page);await expandedBrowser.page.locator('[data-aj-addon-toggle]').waitFor();
  await expandedBrowser.page.waitForFunction(()=>document.querySelector('[data-aj-checkout-total]').textContent.includes('২,০০৪'));
  assert.deepEqual(quoteSelections.at(-1),slugs,'No add-on slugs reach the server before explicit selection');
  await expandedBrowser.page.locator('[data-aj-addon-toggle]').click();
  await expandedBrowser.page.waitForFunction(()=>document.querySelector('[data-aj-checkout-total]').textContent.includes('২,৭৯৩'));
  assert.deepEqual(quoteSelections.at(-1),expandedSlugs,'Selection includes all five volumes');
  await expandedBrowser.page.locator('[data-aj-addon-toggle]').click();
  await expandedBrowser.page.waitForFunction(()=>document.querySelector('[data-aj-checkout-total]').textContent.includes('২,০০৪'));
  assert.deepEqual(quoteSelections.at(-1),slugs,'Deselecting removes every add-on from the server quote');
  await expandedBrowser.page.reload();await ready(expandedBrowser.page);
  await expandedBrowser.page.locator('[data-aj-addon-toggle][aria-pressed=false]').waitFor();
  assert.equal(await expandedBrowser.page.locator('.aj-selected-list li').count(),6,'Deselecting stays deselected after reload');
  await expandedBrowser.page.locator('[data-aj-addon-toggle]').click();
  await fill(expandedBrowser.page);
  await expandedBrowser.page.waitForFunction(()=>document.querySelector('[data-aj-checkout-total]').textContent.includes('২,৭৯৩'));
  await expandedBrowser.page.locator('#aj-checkout [type=submit]').click();await thankYou(expandedBrowser.page);
  const expandedPurchase=await expandedBrowser.page.evaluate(()=>JSON.parse(sessionStorage.getItem('_pendingPurchase')));
  assert.equal(expandedPurchase.ecommerce.items.length,11);assert.equal(expandedPurchase.ecommerce.value,2793);assert.equal(expandedPurchase.ecommerce.shipping,0);
  const storedExpanded=await Orders.findById(expandedBrowser.page.url().match(/order-success\/([a-f0-9]{24})/)[1]).lean();
  assert.equal(storedExpanded.orderedItems.length,11);assert.equal(expandedBrowser.posts.length,0,'Expanded checkout preserves existing carts');
  assert.deepEqual(expandedBrowser.errors,[]);await expandedBrowser.context.close();
  for (const auth of [false, true]) {
    let t = await setup(browser, { auth, api: bridge, tracking: true, existing: [{ product: other._id, selectedQty: 2 }] });
    if(!auth)await t.page.goto(origin+'/product-list?collection=abdullah-jahangir&utm_source=fixture&utm_campaign=collection-test&fbclid=fixture-click');
    await ready(t.page); await t.page.locator('[data-aj-full-buy]').click();
    assert.equal(new URL(t.page.url()).searchParams.get('collection'),'abdullah-jahangir'); assert.equal(t.posts.length, 0, 'opening checkout never adds cart items');
    await fill(t.page);
    for (const width of [320, 375, 414, 768, 1440]) {
      await t.page.setViewportSize({ width, height: 900 });
      assert.equal(await t.page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'inline form fits ' + width);
    }
    if(auth){await t.page.setViewportSize({width:390,height:844});await t.page.locator('#aj-checkout').scrollIntoViewIfNeeded();await t.page.locator('.aj-mobile-buy [data-aj-submit-inline]').click();}
    else await t.page.locator('#aj-checkout [type=submit]').evaluate((button) => { button.click(); button.click(); });
    await thankYou(t.page);
    assert.equal(t.posts.length, 0); assert.match(t.page.url(),/\/checkout\/order-success\//);
    const tracking = await t.page.evaluate(() => ({ pending: JSON.parse(sessionStorage.getItem('_pendingPurchase') || 'null'), events: JSON.parse(sessionStorage.getItem('fixture-events')||'[]').concat(window.dataLayer||[]).filter((event) => String(event&&event.event_id || '').startsWith('amol_inline_')) }));
    assert.equal(tracking.pending.ecommerce.value, 2004); assert.equal(tracking.pending.ecommerce.shipping, 0); assert.equal(tracking.pending.ecommerce.items.length, 6);
    assert.ok(tracking.events.some((event) => event.event === 'begin_checkout_stape'));
    assert.ok(tracking.events.some((event) => event.event === 'add_shipping_info_stape'));
    assert.ok(tracking.events.some((event) => event.event === 'add_payment_info_stape'));

    assert.match(tracking.pending.user_data.phone_number,/^[a-f0-9]{64}$/);assert.match(tracking.pending.user_data.first_name,/^[a-f0-9]{64}$/);
    assert.ok(!JSON.stringify(tracking.events).includes('01711123456'),'No raw phone in funnel dataLayer');
    await t.page.evaluate(()=>{window.__amolGtmReady=true;window.dispatchEvent(new Event('amol-gtm-ready'));});
    assert.equal(await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('fixture-events')||'[]').concat(window.dataLayer||[]).filter(event=>event&&event.event==='purchase_stape').length),1,'Native thank-you helper releases exactly one purchase');
    const placed=await Orders.findOne().sort({createdAt:-1}).lean();assert.equal(placed.note,'Leave with the caretaker');assert.equal(placed.shippingAddress,'House 12, Mirpur, Dhaka');assert.equal(placed.phoneNo,'01711123456');assert.equal(placed.paymentType,'cash_on_delivery');if(!auth){assert.equal(placed.attribution.lastTouch.source,'fixture');assert.equal(placed.attribution.lastTouch.campaign,'collection-test');assert.equal(placed.attribution.lastTouch.fbclid,'fixture-click');}
    assert.ok((auth ? t.account() : await t.page.evaluate(() => JSON.parse(localStorage.getItem('Amolbooks_USER_CART_1')))).some((item) => (item.product._id || item.product) === other._id), 'unrelated cart is retained');
    await t.page.reload();await thankYou(t.page);await t.page.evaluate(()=>{window.__amolGtmReady=true;window.dispatchEvent(new Event('amol-gtm-ready'));});assert.equal(await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('fixture-events')||'[]').concat(window.dataLayer||[]).filter(event=>event&&event.event==='purchase_stape').length),1,'Refreshing thank-you never repeats Purchase');
    assert.deepEqual(t.errors, []); await t.context.close();
  }
  assert.equal(await Orders.countDocuments(), beforeBrowser + 3, 'expanded checkout and double taps produced one order per buyer');
  let t = await setup(browser, { api: bridge, tracking: true }); await ready(t.page); await fill(t.page);
  lostResponse = true; await t.page.locator('#aj-checkout [type=submit]').click();
  await t.page.waitForFunction(() => document.querySelector('[data-aj-checkout-message]').textContent.includes('একই অনুরোধ'));
  const afterLoss = await Orders.countDocuments(); await t.page.reload(); await ready(t.page);
  await t.page.locator('#aj-checkout [type=submit]').click(); await thankYou(t.page);
  assert.equal(await Orders.countDocuments(), afterLoss, 'network loss plus reload retries the saved order'); await t.context.close();
  t = await setup(browser, { api: bridge, tracking: true }); await ready(t.page); await select(t.page, [0, 5]); await fill(t.page);
  await t.page.waitForFunction(() => document.querySelector('[data-aj-checkout-total]').textContent.includes('৳৮০'));
  await t.page.locator('#aj-checkout [type=submit]').click(); await thankYou(t.page);
  const partial = await Orders.findOne().sort({ createdAt: -1 }).lean(); assert.equal(partial.deliveryCharge, 80); await t.context.close();
  t = await setup(browser, { api: bridge, tracking: true }); await ready(t.page); await fill(t.page, 'online_payment'); gatewayFail = true;
  await t.page.locator('#aj-checkout [type=submit]').click(); await t.page.waitForFunction(() => document.querySelector('[data-aj-checkout-message]').textContent.includes('অর্ডারটি সংরক্ষিত'));
  const afterGateway = await Orders.countDocuments(); await t.page.locator('[data-aj-pay]').click();
  await t.page.waitForFunction(() => document.querySelector('[data-aj-checkout-message]').textContent.includes('অর্ডারটি সংরক্ষিত'));
  assert.equal(await Orders.countDocuments(), afterGateway); assert.ok(attempts >= 2); assert.deepEqual(t.errors, []);
  fs.mkdirSync(path.join(root, 'tmp/collection-checkout'), { recursive: true });
  await t.page.setViewportSize({ width: 390, height: 844 }); await t.page.screenshot({ path: path.join(root, 'tmp/collection-checkout/confirmation.png'), fullPage: true });
  const online = await t.page.evaluate(() => JSON.parse(sessionStorage.getItem('aj-inline-order-v1')).saved);
  gatewayFail = false;
  await t.context.route('https://payment.collection.test/pay', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Fake payment gateway</h1>' }));
  await t.page.locator('[data-aj-pay]').click(); await t.page.waitForURL('https://payment.collection.test/pay');
  gatewayState = 'pending'; await t.page.goBack(); await ready(t.page);
  await t.page.locator('[data-aj-check-payment]:not([hidden])').waitFor();
  assert.equal(await t.page.locator('[data-aj-pay]').isVisible(), false, 'browser Back also preserves pending payment protection');
  gatewayState = null;
  await t.page.goto(origin + '/product-list?collection=abdullah-jahangir&order=' + online._id + '&payment=paid'); await ready(t.page);
  await t.page.waitForFunction(() => document.querySelector('[data-aj-checkout-message]').textContent.includes('এখনও সম্পন্ন হয়নি'));
  assert.equal(await t.page.locator('[data-aj-pay]').isVisible(), true, 'a forged paid URL never marks payment paid');
  gatewayState = 'pending'; await t.page.reload(); await ready(t.page);
  await t.page.locator('[data-aj-check-payment]:not([hidden])').waitFor();
  assert.equal(await t.page.locator('[data-aj-pay]').isVisible(), false, 'pending verification never offers a second payment');
  paymentState = 'paid'; gatewayState = 'success'; await t.page.locator('[data-aj-check-payment]').click();
  await thankYou(t.page);
  assert.equal(await t.page.locator('#aj-checkout').count(), 0);
  assert.ok(await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('_pendingPurchase')).event_id.startsWith('order_')),'Paid return stages Purchase on native thank-you'); assert.equal(await Orders.countDocuments(), afterGateway);
  await t.context.close();
  // Real callback shape: gateway goes directly to native thank-you, without visiting the collection first.
  paymentState='unpaid';gatewayState=null;
  t=await setup(browser,{api:bridge,tracking:true,existing:[{product:other._id,selectedQty:2}]});await ready(t.page);await fill(t.page,'online_payment');
  await t.context.route('https://payment.collection.test/pay',route=>route.fulfill({contentType:'text/html',body:'<h1>Fake gateway</h1>'}));
  await t.page.locator('#aj-checkout [type=submit]').click();await t.page.waitForURL('https://payment.collection.test/pay');
  // sessionStorage belongs to the storefront origin, so read it when returning there.
  paymentState='paid';gatewayState='success';
  const callbackOrder=await Orders.findOne().sort({createdAt:-1}).lean();const callbackUrl=new URL(payment.epsResultUrl(callbackOrder,'paid'));
  await t.page.goto(origin+callbackUrl.pathname+callbackUrl.search);await thankYou(t.page);await t.page.locator('.ab-eps-paid[data-state=paid]').waitFor();
  await t.page.waitForFunction(()=>!!sessionStorage.getItem('_pendingPurchase'));
  assert.ok((await t.page.evaluate(()=>JSON.parse(localStorage.getItem('Amolbooks_USER_CART_1')))).some(item=>item.product==='000000000000000000000001'),'Paid direct callback preserves unrelated cart');
  await t.page.evaluate(()=>{window.__amolGtmReady=true;window.dispatchEvent(new Event('amol-gtm-ready'));});
  assert.equal(await t.page.evaluate(()=>(window.dataLayer||[]).filter(event=>event&&event.event==='purchase_stape').length),1,'Direct paid callback fires native Purchase once');await t.context.close();
  t=await setup(browser,{api:async(route,req,p)=>p==='/api/payment/eps/config'?route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data:{enabled:false}})}):bridge(route,req,p)});await ready(t.page);assert.equal(await t.page.locator('[data-aj-online-payment]').isVisible(),false,'Disabled EPS is not offered');assert.equal(await t.page.locator('[name=paymentType][value=cash_on_delivery]').isChecked(),true);await t.context.close();
  t = await setup(browser, { api: bridge, tracking: true }); await ready(t.page); await fill(t.page); await t.page.setViewportSize({ width: 390, height: 844 });
  await t.page.locator('#aj-checkout').scrollIntoViewIfNeeded();
  await t.page.screenshot({ path: path.join(root, 'tmp/collection-checkout/form-mobile.png') }); await t.context.close();
  console.log('Collection checkout passed: authoritative free/partial delivery, prices, stock, DTO validation, guest/auth cart preservation, order snapshots/tracking handoff, cross-process/reload/network retries, native COD/paid thank-you, hashed funnel/Purchase dataLayer and deduplication, payment failure retry/returns and 320–1440px layouts.');
})().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close();
  if (app) await app.close();
  if (connection) { await connection.dropDatabase(); await connection.close(); }
});
