// The code that confirms a cash order after checkout (order-otp API, the step before the thank-you page).
// Real API code from api/src on a throwaway database (MongoDB on 127.0.0.1:27017); no SMS is sent.
//   node scripts/check-order-otp.cjs                     API only
//   NODE_PATH=<folder with playwright> SHOP=<built storefront copy> node scripts/check-order-otp.cjs [folder for screenshots]
// Build that copy with NEXT_PUBLIC_API_BASE_URL=http://localhost:4013 NEXT_PUBLIC_API_URL=http://localhost:4013/api
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const Module_ = require('node:module');
const root = path.resolve(__dirname, '..'), api = root + '/api', deps = api + '/node_modules';
process.env.NODE_PATH = [api, deps, process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
Module_._initPaths();
require(deps + '/ts-node').register({ transpileOnly: true, project: api + '/tsconfig.json' });
require('reflect-metadata');
const mongoose = require('mongoose');
const { Module } = require('@nestjs/common');
const { from } = require('rxjs');
const { NestFactory } = require('@nestjs/core');
const src = (file) => require(api + '/src/' + file);
const { OrderOtpSchema } = src('pages/guest-orders/order-otp.schema');
const { OrderOtpService } = src('pages/guest-orders/order-otp.service');
const { OrderOtpController } = src('pages/guest-orders/order-otp.controller');
const { OrderSchema } = src('schema/order.schema');
const { OrderService } = src('pages/sales/order/order.service');
const { BulkSmsService } = src('shared/bulk-sms/bulk-sms.service');
const { WhatsappService } = src('shared/whatsapp/whatsapp.service');

const API_PORT = 4013, SHOP_PORT = 3013, shots = process.argv[2];
let db, app, shop, browser;
const until = async (check, label, ms = 15000) => {
  for (const end = Date.now() + ms; ;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error('Timed out: ' + label);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
};

(async () => {
  db = await mongoose.createConnection('mongodb://127.0.0.1:27017/amol_order_otp_test_' + process.pid, { serverSelectionTimeoutMS: 3000 }).asPromise();
  const Otp = db.model('OrderOtp', OrderOtpSchema), Order = db.model('Order', OrderSchema.clone().set('autoIndex', false));
  await Otp.init();
  const sent = [];
  let smsFails = false, smsDelay = 0;
  // The real SMS code against a stand-in gateway that answers as api.bdbulksms.net does (its API page,
  // 2026-12-31): plain text, or JSON when the address ends in ?json.
  const sms = new BulkSmsService({ post: (url, body) => from((async () => {
    await new Promise((r) => setTimeout(r, smsDelay));
    const form = new URLSearchParams(body), to = '+88' + form.get('to'), message = form.get('message');
    const statusmsg = smsFails ? to + ' Invalid Number' : 'SMS Sent Successfully To ' + to;
    if (!smsFails) sent.push({ phone: form.get('to'), text: message, code: message.match(/\b\d{4}\b/)[0] });
    return { data: /\?json$/.test(url) ? [{ to, message, status: smsFails ? 'FAILED' : 'SENT', statusmsg }] : `${smsFails ? 'Error' : 'Ok'}: ${statusmsg}` };
  })()) }, { get: () => 'test-only' });
  const whatsapp = new WhatsappService(Order);
  const service = new OrderOtpService(Otp, Order, sms, whatsapp);
  let number = 50000, phones = 0;
  const newPhone = () => '017' + String(10000000 + ++phones);
  const place = async (fields = {}) => (await Order.create({ orderId: String(++number), name: 'Demo Customer', phoneNo: newPhone(), paymentType: 'cash_on_delivery', paymentStatus: 'unpaid', orderStatus: 1, grandTotal: 410, subTotal: 350, discount: 0, deliveryCharge: 60, shippingAddress: 'Road 5, Mirpur 10, Dhaka', orderedItems: [{ _id: new mongoose.Types.ObjectId(), name: 'Demo book', orderType: 'regular', quantity: 1, salePrice: 350, unitPrice: 350 }], ...fields })).toObject();

  class TestModule {}
  Module({ controllers: [OrderOtpController], providers: [{ provide: OrderOtpService, useValue: service }] })(TestModule);
  app = await NestFactory.create(TestModule, { logger: false });
  app.setGlobalPrefix('api');
  app.enableCors();
  // The rest of the shop's API, only as far as checkout needs it.
  const placed = [], fired = [], graph = [], noWhatsapp = new Set();
  let otpGone = false;
  app.use(require('express').json());
  app.use(async (req, res, next) => {
    if (req.method === 'OPTIONS') return next();
    res.set('Access-Control-Allow-Origin', '*');
    if (req.path.startsWith('/graph/')) { graph.push(req.body); if (noWhatsapp.has(req.body.to)) return res.status(400).json({ error: { code: 131026, message: 'Message undeliverable' } }); return res.json({ messages: [{ id: 'wamid.' + graph.length }] }); }
    const id = req.path.match(/^\/api\/order\/([a-f0-9]{24})$/)?.[1];
    if (otpGone && req.path.startsWith('/api/order-otp')) return res.status(404).json({ statusCode: 404, message: 'Cannot POST' });
    if (req.path.startsWith('/api/order-otp')) return next();
    if (id) return res.json({ success: true, data: await Order.findById(id).lean() });
    if (req.path === '/api/order/purchase-fired') { fired.push(req.body); return res.json({ success: true }); }
    if (req.path === '/api/order/add-order-by-anonymous') {
      const order = await place({ phoneNo: req.body.phoneNo, name: req.body.name });
      placed.push(order);
      return res.json({ success: true, data: { _id: order._id, orderId: order.orderId } });
    }
    return res.status(503).json({ success: false });
  });
  await app.listen(API_PORT);
  const post = async (url, body = {}) => { const res = await fetch(`http://localhost:${API_PORT}/api/order-otp/${url}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: res.status, ...(await res.json()) }; };
  const saved = async (order) => (await Order.findById(order._id).lean()).customerConfirmation;
  const later = (order) => Otp.updateOne({ _id: order._id }, { $set: { resendAfter: new Date(0) } });
  const wrong = (code) => (code === '1111' ? '2222' : '1111');

  // The WhatsApp order message: another text once the code was right. A local stand-in answers for Meta.
  const checkWhatsapp = async () => {
    const orders = Object.create(OrderService.prototype);
    const smsOut = [];
    Object.assign(orders, { orderModel: Order, whatsappService: whatsapp, logger: { warn() {}, error() {}, log() {} } });
    whatsapp.onOrderSms(async (id) => { smsOut.push(id); });
    Object.assign(process.env, { WHATSAPP_ENABLED: 'true', WHATSAPP_ACCESS_TOKEN: 'test', WHATSAPP_PHONE_NUMBER_ID: '1', WHATSAPP_GRAPH_BASE: `http://localhost:${API_PORT}/graph`, WHATSAPP_TEMPLATE_ORDER_PLACED: 'order_confirm_v2', WHATSAPP_CONFIRM_BUTTONS: 'true', WHATSAPP_TEMPLATE_ORDER_CONFIRMED: '' });
    // What OrderService does after an order is saved.
    const tasks = async (order) => {
      const held = await orders.holdOrderSmsForWhatsapp(order);
      if (!(await orders.holdWhatsappForOtp(order))) await whatsapp.notifyOrder('order_placed', order);
      return held;
    };
    const to = (order) => graph.filter((m) => m.to === '88' + order.phoneNo).map((m) => [m.template.name, ...m.template.components.filter((c) => c.type === 'button').map((c) => c.parameters[0].payload.split(':')[0])]);
    const got = (order) => until(() => to(order).length, 'the WhatsApp message');
    const ask = async (order) => { await post(`${order._id}/send`); return sent[sent.length - 1].code; };
    const ASK = ['order_confirm_v2', 'confirm', 'more'], DONE = ['order_confirmed', 'more'];

    let o = await place();
    await tasks(o);
    await post(`${o._id}/verify`, { code: await ask(o) });
    await until(() => smsOut.includes(String(o._id)), 'the order SMS');
    await whatsapp.sendHeldOrderMessages();
    assert.deepEqual([to(o), smsOut.length], [[], 1], 'right code, new template not approved yet: never asked to confirm again, one order SMS');
    o = await place(); // the same, with the code typed before the order's own tasks are done
    await post(`${o._id}/verify`, { code: await ask(o) });
    await tasks(o);
    await Order.updateOne({ _id: o._id }, { $set: { whatsappDueAt: new Date(0) } });
    await whatsapp.sendHeldOrderMessages();
    assert.deepEqual([to(o), smsOut.filter((id) => id === String(o._id)).length], [[], 1]);
    o = await place();
    await tasks(o);
    await ask(o);
    await post(`${o._id}/skip`);
    await got(o);
    assert.deepEqual(to(o), [ASK], 'skipped: asked on WhatsApp');
    smsOut.length = 0;

    process.env.WHATSAPP_TEMPLATE_ORDER_CONFIRMED = 'order_confirmed';
    o = await place();
    assert.equal(await tasks(o), true);
    let code = await ask(o);
    await whatsapp.sendHeldOrderMessages();
    await whatsapp.settleOrderSms();
    assert.deepEqual([to(o), smsOut], [[], []], 'nothing goes out while the code is asked for');
    await post(`${o._id}/verify`, { code });
    await got(o);
    assert.deepEqual(to(o), [DONE], 'right code: confirmed, with only the more-books button');
    assert.equal(graph[graph.length - 1].template.components[0].parameters.length, 4);
    assert.equal(await orders.holdOrderSmsForWhatsapp({ ...o, manualOrderSource: 'phone' }), false);

    o = await place(); // the code is typed before the order's own tasks are done
    code = await ask(o);
    await post(`${o._id}/verify`, { code });
    await got(o);
    await tasks(o);
    await Order.updateOne({ _id: o._id }, { $set: { whatsappDueAt: new Date(0) } });
    await whatsapp.sendHeldOrderMessages();
    assert.deepEqual(to(o), [DONE], 'one message, whatever comes first');

    o = await place();
    await tasks(o);
    code = await ask(o);
    await post(`${o._id}/verify`, { code: wrong(code) });
    await post(`${o._id}/skip`);
    await got(o);
    assert.deepEqual(to(o), [ASK], 'skipped: asked to confirm on WhatsApp');

    o = await place(); // page closed
    await tasks(o);
    await ask(o);
    const due = (await Order.findById(o._id).lean()).whatsappDueAt - Date.now();
    assert.ok(due > 170000 && due <= 180000, 'three minutes');
    await Order.updateOne({ _id: o._id }, { $set: { whatsappDueAt: new Date() } });
    await Promise.all([whatsapp.sendHeldOrderMessages(), whatsapp.sendHeldOrderMessages()]);
    assert.deepEqual(to(o), [ASK], 'page closed: after the wait, once');

    o = await place();
    await tasks(o);
    smsFails = true; await post(`${o._id}/send`); smsFails = false;
    await got(o);
    assert.deepEqual(to(o), [ASK], 'no SMS: no waiting');

    o = await place();
    await tasks(o);
    await Order.updateOne({ _id: o._id }, { $set: { orderStatus: 6, whatsappDueAt: new Date() } });
    await whatsapp.sendHeldOrderMessages();
    const gone = await Order.findById(o._id).lean();
    assert.deepEqual([to(o), gone.orderSmsDueAt, gone.whatsappDueAt], [[], undefined, undefined], 'cancelled while waiting: no message, no SMS');
    assert.equal((await post(`${(await place({ orderOrigin: 'admin' }))._id}/send`)).data.needed, false, 'not for orders staff made');

    // The owner's four cases (2026-12-31): code right or not, number on WhatsApp or not.
    smsOut.length = 0;
    const texts = (order) => smsOut.filter((id) => id === String(order._id)).length;
    const lastId = (order) => Order.findById(order._id).lean().then((row) => row.whatsappMessages[0].messageId);
    for (const right of [true, false]) {
      for (const has of ['WhatsApp', 'none, refused at once', 'none, known later', 'no answer from Meta']) {
        const name = `${right ? 'OTP confirmed' : 'OTP not confirmed'}, ${has}`;
        o = await place();
        if (has === 'none, refused at once') noWhatsapp.add('88' + o.phoneNo);
        await tasks(o);
        code = await ask(o);
        await post(`${o._id}/${right ? 'verify' : 'skip'}`, right ? { code } : {});
        await got(o);
        assert.deepEqual(to(o), [right ? DONE : ASK], name);
        await until(async () => (await Order.findById(o._id).lean()).whatsappMessages[0].status !== 'sending', name);
        const wait = (await Order.findById(o._id).lean()).orderSmsDueAt - Date.now();
        if (has !== 'none, refused at once') assert.ok(wait > 100000 && wait <= 120000, name + ': SMS two minutes after the WhatsApp message');
        if (has === 'WhatsApp') await whatsapp.applyStatus({ id: await lastId(o), status: 'delivered' });
        if (has === 'none, known later') await whatsapp.applyStatus({ id: await lastId(o), status: 'failed', errors: [{ code: 131026, title: 'Message undeliverable' }] });
        if (has === 'no answer from Meta') await Order.updateOne({ _id: o._id }, { $set: { orderSmsDueAt: new Date() } });
        await whatsapp.settleOrderSms();
        await whatsapp.sendHeldOrderMessages();
        assert.deepEqual([to(o).length, texts(o)], [1, has === 'WhatsApp' ? 0 : 1], name + ': ' + (has === 'WhatsApp' ? 'no SMS' : 'one SMS'));
      }
    }
    console.log('WhatsApp or SMS, the four cases: ok');
    process.env.WHATSAPP_ENABLED = 'false';
  };

  // ── API ──
  const a = await place();
  let res = await post(`${a._id}/send`);
  assert.deepEqual([res.status, res.data.needed, res.data.retryAfter], [200, true, 60]);
  assert.equal(sent[0].phone, a.phoneNo);
  assert.ok(sent[0].text.length <= 160 && /^[\x20-\x7e]+$/.test(sent[0].text), 'one plain SMS');
  assert.equal(sent[0].text, sent[0].code + ' is your OTP to confirm your order. Valid for 10 minutes. amolbooks.com');
  assert.ok(/^\d{4}$/.test(sent[0].code) && !sent[0].text.includes(a.orderId), 'four digits, without the order number');
  assert.ok(!JSON.stringify(res).includes(sent[0].code) && !(await Otp.findById(a._id).lean()).codes.includes(sent[0].code), 'the code is neither answered nor stored');
  await post(`${a._id}/send`);
  assert.equal(sent.length, 1, 'a reload sends no second SMS');
  res = await post(`${a._id}/verify`, { code: wrong(sent[0].code) });
  assert.equal(res.status, 400, 'a wrong code is not 401, which would log a customer out of the shop');
  assert.equal((await Order.findById(a._id).lean()).orderStatus, 1);
  assert.ok(!(await saved(a))?.status);
  await later(a);
  await post(`${a._id}/send`, { again: true });
  assert.equal(sent.length, 2);
  res = await post(`${a._id}/verify`, { code: sent[0].code });
  assert.equal(res.status, 200, 'the earlier SMS still works after "send again"');
  const mark = await saved(a);
  assert.deepEqual([mark.status, mark.via], ['confirmed', 'otp']);
  assert.equal((await Order.findById(a._id).lean()).orderStatus, 1, 'the status stays for staff');
  assert.equal((await post(`${a._id}/send`)).data.needed, false);

  const b = await place();
  await Promise.all([post(`${b._id}/send`), post(`${b._id}/send`)]);
  assert.equal(sent.filter((s) => s.phone === b.phoneNo).length, 1, 'two requests at once: one SMS');
  const codeB = sent[sent.length - 1].code;
  assert.equal((await post(`${(await place())._id}/verify`, { code: codeB })).status, 400, 'a code belongs to one order');
  for (let i = 0; i < 5; i++) assert.equal((await post(`${b._id}/verify`, { code: wrong(codeB) })).status, 400);
  assert.equal((await post(`${b._id}/verify`, { code: codeB })).status, 400, 'five tries');
  await later(b); await post(`${b._id}/send`, { again: true });
  await later(b); await post(`${b._id}/send`, { again: true });
  await later(b);
  assert.equal((await post(`${b._id}/send`, { again: true })).status, 429, 'three SMS an order');
  assert.equal((await post(`${b._id}/verify`, { code: sent[sent.length - 1].code })).status, 200);

  const same = newPhone();
  let last;
  for (let i = 0; i < 6; i++) last = await post(`${(await place({ phoneNo: same }))._id}/send`);
  assert.equal(last.status, 429, 'five SMS an hour to one number');

  const c = await place();
  await post(`${c._id}/send`);
  const codeC = sent[sent.length - 1].code;
  await Order.updateOne({ _id: c._id }, { $set: { phoneNo: newPhone() } });
  assert.equal((await post(`${c._id}/verify`, { code: codeC })).status, 400, 'the code of the old number does not confirm a changed number');
  await Order.updateOne({ _id: c._id }, { $set: { phoneNo: c.phoneNo } });
  await Otp.updateOne({ _id: c._id }, { $set: { codeExpiresAt: new Date(0) } });
  assert.equal((await post(`${c._id}/verify`, { code: codeC })).status, 400, 'an old code');

  const before = sent.length;
  for (const fields of [{ paymentType: 'online_payment' }, { orderStatus: 2 }, { orderStatus: 6 }, { customerCancelledAt: new Date() }, { createdAt: new Date(Date.now() - 3600000) }, { phoneNo: '12345' }, { customerConfirmation: { status: 'confirmed', via: 'whatsapp' } }]) {
    assert.equal((await post(`${(await place(fields))._id}/send`)).data.needed, false, JSON.stringify(fields));
  }
  assert.equal(sent.length, before, 'no SMS for those');
  const d = await place();
  await post(`${d._id}/send`);
  await Order.updateOne({ _id: d._id }, { $set: { orderStatus: 6 } });
  assert.equal((await post(`${d._id}/verify`, { code: sent[sent.length - 1].code })).status, 409, 'a cancelled order is not confirmed');
  smsFails = true;
  assert.equal((await post(`${(await place())._id}/send`)).status, 503);
  smsFails = false;
  assert.equal((await post('zzz/send')).status, 404);
  assert.equal((await post(`${a._id}/verify`, { code: { $ne: null } })).status, 400);
  const orders = Object.create(OrderService.prototype);
  assert.deepEqual(orders.stripStaffStamps({ name: 'x', customerConfirmation: { status: 'confirmed' } }), { name: 'x' }, 'the mark cannot be sent in with an order change');
  await checkWhatsapp();
  console.log('API: ok');

  if (!process.env.SHOP) return;
  // ── Shop ──
  shop = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(SHOP_PORT)], { cwd: process.env.SHOP, stdio: ['ignore', 'ignore', 'inherit'] });
  const base = 'http://localhost:' + SHOP_PORT;
  await until(() => fetch(base + '/cart').then((r) => r.ok, () => false), 'the shop starts', 30000);
  browser = await require('playwright').chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
  const errors = [];
  const checkout = async (phone, viewport = { width: 390, height: 844 }) => {
    const context = await browser.newContext({ viewport });
    await context.route((url) => url.hostname !== 'localhost', (route) => route.abort());
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
      window.google_tag_manager = { 'GTM-NNZV54QJ': {} }; // the shop holds its events until the tags are there
      window.pixel = [];
      window.fbq = (...args) => window.pixel.push(args);
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem('amolbooks-cart', JSON.stringify({ state: { items: [{ _id: '65f0000000000000000000aa', quantity: 1, product: { _id: '65f0000000000000000000aa', name: 'Demo book', slug: 'demo', images: [], salePrice: 350 } }] }, version: 0 }));
      }
    });
    await page.goto(base + '/checkout');
    await page.fill('#co-name', 'Demo Customer');
    await page.fill('#co-phone', phone);
    await page.fill('#co-address', 'Road 5, Mirpur 10, Dhaka');
    await page.click('.bk-paybar button[type=submit]');
    await page.waitForURL('**/order-success/**');
    return page;
  };
  const sale = async (page) => {
    const order = placed[placed.length - 1];
    await until(() => fired.some((f) => f.orderId === order.orderId), 'the sale is reported');
    const layer = await page.evaluate(() => (window.dataLayer || []).filter((e) => e.event === 'purchase_stape').map((e) => e.event_id));
    const pixel = await page.evaluate(() => window.pixel.filter((e) => e[2] === 'Purchase').length);
    assert.deepEqual([layer, pixel, fired.filter((f) => f.orderId === order.orderId).length], [['order_' + order.orderId], 1, 1], 'one Purchase, no more');
    return order;
  };
  const thanks = (page, text) => until(async () => (await page.locator('.bk-thanks h1').count()) && (await page.textContent('.bk-thanks h1')).includes(text), 'thank-you page: ' + text);
  const shot = (page, name) => shots && page.screenshot({ path: path.join(shots, name + '.png') });

  // Right code: the sale is already reported while the code is asked for.
  let page = await checkout('01811111111');
  await page.waitForSelector('#otp-code');
  let order = await sale(page);
  assert.equal(await page.locator('.bk-thanks').count(), 0);
  assert.ok(!(await page.textContent('.bk-otp')).includes(order.orderId), 'no order number beside the code');
  await shot(page, 'otp-phone');
  await page.reload();
  await page.waitForSelector('#otp-code');
  assert.equal(sent.filter((s) => s.phone === '01811111111').length, 1);
  await page.locator('#otp-code').pressSequentially(sent[sent.length - 1].code);
  await thanks(page, 'কনফার্ম হয়েছে');
  assert.equal((await saved(order)).via, 'otp');
  await shot(page, 'thanks-confirmed');
  await page.reload();
  await thanks(page, 'কনফার্ম হয়েছে');

  // Wrong code, then on without one.
  page = await checkout('01822222222', { width: 1280, height: 900 });
  await page.waitForSelector('#otp-code');
  order = await sale(page);
  await page.locator('#otp-code').pressSequentially(wrong(sent[sent.length - 1].code));
  await page.waitForSelector('.bk-otp .has-error');
  await shot(page, 'otp-wrong');
  await page.click('text=OTP ছাড়াই এগিয়ে যান');
  await thanks(page, 'অর্ডারটি পেয়েছি');
  await sale(page);
  assert.ok(!(await saved(order))?.status);
  await page.reload();
  await thanks(page, 'অর্ডারটি পেয়েছি');

  // Page closed at the code step: the sale is in.
  page = await checkout('01833333333');
  await page.waitForSelector('#otp-code');
  await sale(page);
  await page.close();

  // SMS service down, an API without this step, and a very slow SMS service.
  smsFails = true;
  page = await checkout('01844444444');
  await thanks(page, 'অর্ডারটি পেয়েছি');
  await sale(page);
  smsFails = false; otpGone = true;
  page = await checkout('01855555555');
  await thanks(page, 'অর্ডারটি পেয়েছি');
  await sale(page);
  otpGone = false; smsDelay = 7000;
  page = await checkout('01866666666');
  await page.waitForSelector('#otp-code', { timeout: 6500 });
  await sale(page);
  assert.deepEqual(errors, []);
  console.log('Shop: ok');
})().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await browser?.close();
  shop?.kill('SIGTERM');
  await app?.close();
  if (db) { await db.dropDatabase(); await db.close(); }
  process.exit();
});
