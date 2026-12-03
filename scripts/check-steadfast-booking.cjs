// Real isolated MongoDB + mock courier HTTP. Never loads app config, credentials or starts jobs.
const assert = require('node:assert/strict');
const path = require('node:path');
const crypto = require('node:crypto');
const { createRequire, Module } = require('node:module');
const root = path.resolve(__dirname, '..');
process.env.NODE_PATH = [path.join(root, 'api/dist'), process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
Module._initPaths();
const lib = createRequire(path.join(root, 'api/package.json'));
lib('reflect-metadata');
const mongoose = lib('mongoose');
const { of, throwError, Observable } = lib('rxjs');
const { CourierService } = require('../api/dist/shared/courier/courier.service');
const { OrderService } = require('../api/dist/pages/sales/order/order.service');
const { OrderSchema } = require('../api/dist/schema/order.schema');
const { recoverBooking } = require('./recover-steadfast-booking.cjs');
const uri = 'mongodb://127.0.0.1:27017/amol_steadfast_test_' + crypto.randomBytes(6).toString('hex');
const names = ['রাহে বেলায়াত', 'হাদীসের নামে জালিয়াতি', 'এহ্ইয়াউস সুনান',
  'কুরআন-সুন্নাহর আলোকে পোশাক, পর্দা ও দেহ-সজ্জা', 'আল-ফিকহুল আকবার (বঙ্গানুবাদ ও ব্যাখ্যা)',
  'জিজ্ঞাসা ও জবাব (১ম খণ্ড)', 'জিজ্ঞাসা ও জবাব (২য় খণ্ড)', 'কুরআন-সুন্নাহর আলোকে ইসলামী আকীদা'];
const description = names.map((name) => name + ' x1').join(', ');
const config = { providerName: 'Steadfast Courier', status: 'active', apiKey: 'fixture', secretKey: 'fixture' };
let connection;
(async () => {
  assert.equal(Array.from(description).length, 256, 'The reported eight-book payload is over the cap');
  let calls = 0, sent, mode = 'success', delay = 0;
  const courier = new CourierService({ post(url, payload) {
    assert.equal(url, 'https://portal.packzy.com/api/v1/create_order');
    calls++; sent = payload;
    if (mode === 'timeout') return throwError(() => new Error('timeout'));
    const data = mode === 'validation' ? { status: 422, errors: { recipient_phone: ['Must be 11 digits.'] } }
      : mode === 'duplicate' ? { status: 422, errors: { invoice: ['Already exists.'] } }
      : mode === 'server' ? { status: 500, errors: { recipient_phone: ['Must be 11 digits.'] } }
      : mode === 'malformed' ? { status: 200 }
      : { status: 200, consignment: { consignment_id: 'fixture-' + calls, tracking_code: 'fixture', status: 'in_review' } };
    if (mode === 'validationHttp') return throwError(() => ({ response: { status: 422, data: { errors: { item_description: ['Maximum 255 characters.'] } } } }));
    return delay ? new Observable((subscriber) => {
      setTimeout(() => { subscriber.next({ data, status: 200 }); subscriber.complete(); }, delay);
    }) : of({ data, status: 200 });
  } }, {});
  courier.logger = { warn() {} };
  const input = { invoice: 'fixture', recipient_phone: '01700000000', cod_amount: 1234, item_description: description };
  await courier.createOrderWithProvider(config, input);
  assert.equal(Array.from(sent.item_description).length, 255);
  assert.ok(sent.item_description.endsWith('...'));
  assert.equal(input.item_description, description, 'Never mutate the saved order input');
  assert.equal(sent.cod_amount, 1234);
  for (const text of ['Short book x2', 'ক'.repeat(255), '📚'.repeat(256), '']) {
    await courier.createOrderWithProvider(config, { ...input, item_description: text });
    assert.ok(Array.from(sent.item_description).length <= 255);
    assert.equal(sent.item_description, Array.from(text).length <= 255 ? text : Array.from(text).slice(0, 252).join('') + '...');
  }
  mode = 'validationHttp';
  let result = await courier.createOrderWithProvider(config, input);
  assert.equal(result.bookingRejected, true);
  assert.match(result.message, /item_description: Maximum 255/);
  for (mode of ['duplicate', 'server', 'timeout', 'malformed']) {
    result = await courier.createOrderWithProvider(config, input);
    assert.equal(result.bookingRejected, false, 'Uncertain failures retain the claim: ' + mode);
  }

  connection = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 3000 }).asPromise();
  const Order = connection.model('Order', OrderSchema);
  const Setting = connection.model('Setting', new mongoose.Schema({}, { strict: false }));
  await Setting.create({ courierMethods: [config] });
  const service = Object.create(OrderService.prototype);
  Object.assign(service, { orderModel: Order, settingModel: Setting, courierService: courier,
    utilsService: { getDateString: () => '2026-12-04' }, staffActor: async () => null,
    trackStaff: async () => {}, notifyWhatsapp() {} });
  const seed = async (extra = {}) => {
    const _id = new mongoose.Types.ObjectId();
    const order = { _id, orderId: 'fixture-' + _id, orderStatus: 1, paymentStatus: 'unpaid',
      name: 'Fixture customer', phoneNo: '01700000000', shippingAddress: 'Fixture address',
      grandTotal: 2345, orderedItems: names.map((name) => ({ name, quantity: 1 })), ...extra };
    await Order.collection.insertOne(order);
    return order;
  };
  const read = (order) => Order.collection.findOne({ _id: order._id });
  const single = (order) => service.sendToCourier(String(order._id));
  const a = await seed();
  mode = 'validation';
  await assert.rejects(single(a), /recipient_phone: Must be 11 digits/);
  assert.equal((await read(a)).courierBookingStartedAt, undefined, 'Definitive validation releases this claim');
  assert.equal((await read(a)).orderStatus, 1, 'Failure does not mark the order sent');
  mode = 'success';
  await single(a);
  let after = await read(a);
  assert.ok(after.courierData.consignmentId);
  assert.ok(after.courierBookingStartedAt);
  assert.equal(after.orderStatus, 2);
  assert.deepEqual(after.orderedItems, a.orderedItems, 'Full book list is saved unchanged');
  assert.equal(after.grandTotal, a.grandTotal);
  assert.equal(sent.cod_amount, a.grandTotal);
  const count = calls;
  await assert.rejects(single(a));
  assert.equal(calls, count, 'Already booked orders never call the courier twice');
  for (mode of ['timeout', 'duplicate', 'server', 'malformed']) {
    const order = await seed();
    await assert.rejects(single(order), /Check this invoice in Steadfast/);
    assert.ok((await read(order)).courierBookingStartedAt, mode + ' retains lock');
    assert.equal((await read(order)).orderStatus, 1);
    const count = calls;
    await assert.rejects(single(order));
    assert.equal(calls, count);
  }
  mode = 'success'; delay = 20;
  const race = await seed();
  const countBeforeRace = calls;
  const raced = await Promise.allSettled([single(race), single(race)]);
  assert.equal(calls, countBeforeRace + 1, 'Parallel clicks book exactly once');
  assert.equal(raced.filter((r) => r.status === 'fulfilled').length, 1);
  delay = 0;
  for (const method of ['updateOrderById', 'updateMultipleOrderById']) {
    mode = 'validationHttp';
    const order = await seed();
    const id = String(order._id);
    await assert.rejects(service[method](method === 'updateOrderById' ? id : [id], { orderStatus: 8 }), /Maximum 255/);
    assert.equal((await read(order)).courierBookingStartedAt, undefined, method + ' awaits failure and releases validation lock');
  }
  // A rejection must never release a different/newer claim or erase a saved parcel.
  for (const change of [{ courierBookingStartedAt: new Date(Date.now() + 1000) },
    { courierData: { consignmentId: 'another-worker' } }]) {
    const order = await seed();
    const claimed = await service.claimCourierBooking(String(order._id));
    await Order.collection.updateOne({ _id: order._id }, { $set: change });
    const rejectingService = Object.create(service);
    rejectingService.courierService = { createOrderWithProvider: async () => ({ bookingRejected: true, message: 'Fixture validation' }) };
    await assert.rejects(rejectingService.createSteadfastOrder(claimed, config, input), /Fixture validation/);
    const after = await read(order);
    assert.ok(after.courierBookingStartedAt);
    for (const key of Object.keys(change)) assert.deepEqual(after[key], change[key]);
  }
  mode = 'success';
  const cancelled = await seed({ orderStatus: 6, customerCancelledAt: new Date() });
  const countBeforeCancel = calls;
  await assert.rejects(single(cancelled));
  assert.equal(calls, countBeforeCancel, 'Cancelled orders cannot book');

  // Recovery of an existing lock: provider must explicitly confirm a missing invoice.
  const locked = await seed({ orderId: '17125', courierBookingStartedAt: new Date(Date.now() - 3600000) });
  let lookup = { status: 200, data: { status: 404, message: 'Invalid Invoice' } }, gets = 0;
  const http = { get: async (url) => { gets++; assert.ok(url.endsWith('/17125')); return lookup; } };
  const recovery = (apply = false) => recoverBooking({ Order, Setting, http, invoice: '17125', apply });
  assert.equal((await recovery()).readyToUnlock, true);
  assert.deepEqual(await read(locked), locked, 'Dry run changes nothing');
  // Axios rejects HTTP 404 before the old recovery code could inspect the invoice result.
  const normalGet = http.get;
  http.get = async () => { throw { response: { status: 404, data: { status: 404, message: 'Invalid Invoice' } } }; };
  assert.equal((await recovery()).readyToUnlock, true, 'Explicit missing-invoice HTTP 404 is inspectable');
  assert.deepEqual(await read(locked), locked, 'HTTP 404 dry run leaves the lock alone');
  http.get = normalGet;
  for (lookup of [{ status: 200, data: { status: 200, delivery_status: 'in_review' } },
    { status: 404, data: '<html>Not found</html>' },
    { status: 404, data: { status: 404, message: 'Route not found' } },
    { status: 401, data: { status: 404, message: 'Invalid Invoice' } },
    { status: 500, data: { status: 404, message: 'Invalid Invoice' } },
    { status: 200, data: { status: 404, message: 'Unauthenticated' } },
    { status: 200, data: { status: 404, message: 'Invalid Invoice', consignment: { consignment_id: 1 } } }]) {
    await assert.rejects(recovery(true), /Lock retained/);
    assert.deepEqual(await read(locked), locked);
  }
  lookup = { status: 200, data: { status: 404, message: 'Invalid Invoice' } };
  const originalGet = http.get;
  http.get = async () => { throw Object.assign(Error('private request config'), { code: 'ECONNABORTED' }); };
  await assert.rejects(recovery(true), (error) => {
    assert.match(error.message, /ECONNABORTED.*Lock retained/);
    assert.ok(!error.message.includes('private request config'));
    return true;
  });
  http.get = async () => { throw { response: { status: 401, data: { status: 401, message: 'Invalid key: fixture' } } }; };
  await assert.rejects(recovery(true), (error) => {
    assert.match(error.message, /HTTP 401.*API status 401.*\[redacted\].*Lock retained/);
    assert.ok(!error.message.includes('fixture'));
    return true;
  });
  assert.deepEqual(await read(locked), locked, 'Authentication and timeout diagnostics never unlock');
  // Actual Axios + HTTP: the provider-specific JSON 404 survives Axios rejection.
  const server = require('node:http').createServer((_req, res) => {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 404, message: 'Invalid Invoice' }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    http.get = (_url, options) => lib('axios').get('http://127.0.0.1:' + server.address().port, options);
    assert.equal((await recovery()).readyToUnlock, true);
    assert.deepEqual(await read(locked), locked);
  } finally { await new Promise((resolve) => server.close(resolve)); }
  http.get = async (...args) => {
    const response = await originalGet(...args);
    await Order.collection.updateOne({ _id: locked._id }, { $set: { courierBookingStartedAt: new Date() } });
    return response;
  };
  await assert.rejects(recovery(true), /Order changed/);
  http.get = originalGet;
  await Order.collection.updateOne({ _id: locked._id }, { $set: { courierBookingStartedAt: locked.courierBookingStartedAt } });
  http.get = async (...args) => { throw { response: { ...await originalGet(...args), status: 404 } }; };
  assert.equal((await recovery(true)).changed, true);
  http.get = originalGet;
  const { courierBookingStartedAt, ...unchanged } = locked;
  assert.deepEqual(await read(locked), unchanged, 'Recovery changes only this lock');
  await assert.rejects(recovery(true), /No old booking lock/);
  for (const change of [{ courierData: { consignmentId: 'already-booked' } },
    { orderStatus: 6 }, { customerCancelledAt: new Date() }, { stockOperationInProgress: true },
    { courierLink: 'fixture-link' }, { courierBookingStartedAt: new Date() }]) {
    await Order.collection.replaceOne({ _id: locked._id }, { ...locked, ...change });
    const beforeGets = gets;
    await assert.rejects(recovery(true));
    assert.equal(gets, beforeGets, 'Ineligible recovery does not even call Steadfast');
  }
  assert.ok(gets > 0);
  console.log('Steadfast checks passed: 256-character book list, validation/retries, uncertain locks, concurrency, bulk and guarded #17125 recovery.');
})().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (connection) { await connection.dropDatabase(); await connection.close(); }
});
