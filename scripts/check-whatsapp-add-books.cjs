// Books added by the customer on WhatsApp (whatsapp-book-choice.ts, WhatsappService.addChosenBooks,
// OrderService.changeWhatsappBooks) and the "To answer" count: what counts as a choice, the order's
// totals, undo, asking back, everything that must go to staff instead, two messages at once, and
// the one-time recount of old chats. A fake WhatsApp server on 127.0.0.1 answers instead of Meta
// (nothing is sent to anyone); the database is a throwaway one on the local mongod. Needs `api/dist`.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const crypto = require('node:crypto');
const { createRequire, Module } = require('node:module');
const root = path.resolve(__dirname, '..');
process.env.NODE_PATH = [path.join(root, 'api/dist'), process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
Module._initPaths();
const lib = createRequire(path.join(root, 'api/package.json'));
lib('reflect-metadata');
const mongoose = lib('mongoose');
const { WhatsappService } = require('../api/dist/shared/whatsapp/whatsapp.service');
const { WhatsappInboxService } = require('../api/dist/shared/whatsapp/whatsapp-inbox.service');
const { readBookChoice } = require('../api/dist/shared/whatsapp/whatsapp-book-choice');
const { WhatsappChatSchema, WhatsappChatMessageSchema } = require('../api/dist/shared/whatsapp/whatsapp-chat.schema');
const { prepareCatalogue } = require('../api/dist/pages/sales/order-assist/order-message-parser');
const { OrderService } = require('../api/dist/pages/sales/order/order.service');
const { OrderSchema } = require('../api/dist/schema/order.schema');
const { ProductSchema } = require('../api/dist/schema/product.schema');
const { AdminSchema } = require('../api/dist/schema/admin.schema');

const uri = 'mongodb://127.0.0.1:27017/amol_whatsapp_books_test_' + crypto.randomBytes(6).toString('hex');
assert.match(uri, /^mongodb:\/\/127\.0\.0\.1:27017\/amol_whatsapp_books_test_[a-f0-9]+$/, 'Only a throwaway local database is permitted');
const silent = { error() {}, warn() {}, log() {} };
const HOUR = 3600 * 1000;
let connection;
let server;

/** What a customer can write, against a list of five: the books, "ask" (which one?) or "none" (staff). */
function checkReader() {
  const names = ['প্রোডাক্টিভ মুসলিম', 'দ্য বারাকাহ ইফেক্ট', 'ইসলামি অর্থনীতি ও সফল উদ্যোক্তার মাইন্ডম্যাপ', 'দ্য স্টোরি অব মুহাম্মাদ (সা.)', 'সম্পদ ও রিজিকের গোপন রহস্য (হার্ডকভার)',
    '৫০০ শব্দে কুরআনের ৭৫% (নতুন সংস্করণ)', 'পড়ো ১', 'পড়ো ২', 'পড়ো ৩', 'বেলা ফুরাবার আগে', 'প্রত্যাবর্তন', 'ভালোবাসার চাদর', 'আমল বিশ্বকোষ - ৩৬৫ দিনের আমল', 'দুয়া বিশ্বকোষ', 'মুসলিম মনীষী', 'জীবন যেখানে যেমন'];
  const catalogue = prepareCatalogue(names.map((name, i) => ({ _id: 'b' + (i + 1), name, price: 300, nameEn: ['Productive Muslim', 'The Barakah Effect'][i] })));
  const list = names.slice(0, 5).map((name, i) => ({ _id: 'b' + (i + 1), name }));
  const cases = {
    b4: ['4', '৪', ' ৪। ', '৪ নম্বর', '4 no', 'no 4', '৪নং বইটা দিন', '4 number ta den vai', 'চার নম্বর', '৪ 👍', '৪. দ্য স্টোরি অব মুহাম্মাদ (সা.) — ৩২০ টাকা', 'আসসালামু আলাইকুম\n৪ নম্বর বইটা দিবেন', 'দ্য স্টোরি অব মুহাম্মাদ', 'story of muhammad'],
    'b2,b4': ['2 and 4', '২,৪', '2+4', '২ ও ৪ নাম্বার বই নিবো'],
    'b1,b3': ['1 no and 3 no'],
    b4x2: ['৪ নম্বর ২ কপি', '4x2'],
    b1: ['প্রোডাক্টিভ মুসলিম', 'Productive muslim boita nibo'],
    b1x2: ['প্রোডাক্টিভ মুসলিম ২ কপি'],
    b2: ['barakah effect', 'বারাকাহ'],
    b3: ['ইসলামি অর্থনীতি ও সফল উদ্যোক্তার মাইন্ডম্যাপ', 'মাইন্ডম্যাপ'],
    'b1,b2': ['প্রোডাক্টিভ মুসলিম ও বারাকাহ ইফেক্ট', 'প্রোডাক্টিভ মুসলিম, বারাকাহ ইফেক্ট'],
    'b1,b10': ['প্রোডাক্টিভ মুসলিম\nবেলা ফুরাবার আগে'],
    b8: ['পড়ো ২'],
    b10: ['বেলা ফুরাবার আগে'],
    ask: ['৪ টা', '4ta', '9', '24', '0', '২টা বই দিন', 'মুসলিম', 'প্রত্যাবর্তন', '২. দ্য স্টোরি অব মুহাম্মাদ (সা.) — ৩২০ টাকা'],
    none: ['৪ নম্বর বইয়ের দাম কত', '4?', '৪ লাগবে না', '৪ লাগবেনা', '4 na', 'nibo na', 'no', '01712345678', '320', '৪ টাকা', '৫ দিন লাগবে', 'ধন্যবাদ', 'ok', 'জি', '৪ বাদ দিন', '4 নয় 2', '4 or 5',
      'ঠিকানা: মিরপুর ১০', '4\nঠিকানা মিরপুর', 'রোড ৪ বাসা ২', '৪ তারিখে দিবেন', 'কল দিবেন', '৪ নম্বর ২০ কপি', 'প্রোডাক্টিভ মুসলিম ভালো লেগেছে', 'ভালো বই', 'জীবন', 'অন্য বই', 'দুইটা বই চাই', 'সবগুলো', ''],
  };
  let count = 0;
  for (const [want, texts] of Object.entries(cases)) {
    for (const text of texts) {
      const choice = readBookChoice(text, list, catalogue);
      const got = choice.kind === 'books' ? choice.books.map((b) => b._id + (b.quantity > 1 ? 'x' + b.quantity : '')).join(',') : choice.kind;
      assert.equal(got, want, JSON.stringify(text));
      count += 1;
    }
  }
  assert.equal(readBookChoice('4', [], catalogue).kind, 'none', 'No list, no number');
  return count;
}

(async () => {
  const read = checkReader();

  // Pages show what the server did.
  const page = (file) => fs.readFileSync(path.join(root, file), 'utf8');
  for (const needle of ['Choosing more books', 'order.addedByCustomer', 'item.byCustomer', "chat.request.auto ? '<span class=\"ask-pill auto\""]) assert.ok(page('gtm-snippets/whatsapp-inbox.html').includes(needle), 'Inbox: ' + needle);
  for (const needle of ['whatsappAdds:1', 'add.undoneAt', 'added on WhatsApp</span>']) assert.ok(page('api/upload/static/custom-orders.html').includes(needle), 'Orders: ' + needle);

  // Fake WhatsApp server.
  const calls = [];
  let answer = 'ok';
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      const message = JSON.parse(body || '{}');
      res.setHeader('Content-Type', 'application/json');
      if (answer === 'fail' || (answer === 'no-buttons' && message.type === 'interactive')) {
        res.statusCode = 400;
        return res.end(JSON.stringify({ error: { code: 131000, message: 'Refused by the test' } }));
      }
      calls.push(message);
      res.end(JSON.stringify({ messages: [{ id: 'wamid.OUT' + calls.length }] }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  for (const key of Object.keys(process.env)) if (key.startsWith('WHATSAPP_')) delete process.env[key];
  Object.assign(process.env, {
    WHATSAPP_ENABLED: 'true', WHATSAPP_ACCESS_TOKEN: 'test-only-token', WHATSAPP_PHONE_NUMBER_ID: 'TEST_PHONE_ID',
    WHATSAPP_GRAPH_BASE: 'http://127.0.0.1:' + server.address().port,
  });
  const textOf = (call) => (call.type === 'interactive' ? call.interactive.body.text : call.text.body);
  const last = () => textOf(calls.at(-1));

  connection = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 3000 }).asPromise();
  const Order = connection.model('Order', OrderSchema);
  const Product = connection.model('Product', ProductSchema);
  const Chat = connection.model('WhatsappChat', WhatsappChatSchema);
  const Message = connection.model('WhatsappChatMessage', WhatsappChatMessageSchema);
  const Admin = connection.model('Admin', AdminSchema);
  const Movement = connection.model('StockMovement', new mongoose.Schema({}, { strict: false }));
  await Promise.all([Order.init(), Chat.init(), Message.init()]);
  const pid = () => new mongoose.Types.ObjectId();
  const product = (slug, name, salePrice, extra = {}) => ({ _id: pid(), slug, name, salePrice, costPrice: Math.round(salePrice / 2), status: 'publish', images: ['/img/' + slug + '.jpg'], stock: 10, publisher: { name: 'Sample' }, ...extra });
  const P = [
    product('productive muslim', 'প্রোডাক্টিভ মুসলিম', 500, { discountType: 2, discountAmount: 185 }),
    product('the-barakah-effect', 'দ্য বারাকাহ ইফেক্ট', 600, { discountType: 1, discountAmount: 50 }),
    product('the-story-of-muhammad', 'দ্য স্টোরি অব মুহাম্মাদ (সা.)', 320),
    product('sold-out', 'শেষ হয়ে যাওয়া বই', 200, { trackQuantity: true, quantity: 0 }),
    product('poro-1', 'পড়ো নিয়মিত ১', 210), product('poro-2', 'পড়ো নিয়মিত ২', 220),
    product('hidden', 'লুকানো খসড়া বই', 100, { status: 'draft' }),
    product('first', 'প্রথম কেনা বই', 385),
  ];
  await Product.collection.insertMany(P);
  process.env.WHATSAPP_BOOK_LIST = 'productive muslim, sold-out, the-barakah-effect, the-story-of-muhammad';

  const orders = Object.create(OrderService.prototype);
  Object.assign(orders, { orderModel: Order, productModel: Product, stockMovementModel: Movement, logger: silent });
  const make = () => {
    const service = new WhatsappService(Order, Chat, Message, Product);
    service.logger = silent;
    service.onCustomerReply((reply) => orders.handleWhatsappReply(reply));
    service.onBooks((request) => orders.changeWhatsappBooks(request));
    return service;
  };
  const whatsapp = make();
  const inbox = new WhatsappInboxService(Chat, Message, Order, Admin, whatsapp);
  inbox.logger = silent;
  let serial = 0;
  const deliver = (from, message, service = whatsapp) => service.receiveWebhook({ entry: [{ changes: [{ value: { messages: [{ id: 'wamid.IN' + ++serial, from, ...message }] } }] }] });
  const say = (from, body, service) => deliver(from, { type: 'text', text: { body } }, service);
  const tap = (from, payload, text = 'tap') => deliver(from, { type: 'button', button: { payload, text } });
  const press = (from, id) => deliver(from, { type: 'interactive', interactive: { type: 'button_reply', button_reply: { id, title: '❌ বাদ দিন' } } });
  let phones = 0;
  const seed = async (extra = {}) => {
    const phone = '017000001' + String(++phones).padStart(2, '0');
    const doc = {
      _id: pid(), orderId: 'T-' + (9000 + phones), name: 'Test customer', phoneNo: phone, shippingAddress: 'Test', paymentType: 'cash_on_delivery', paymentStatus: 'unpaid', orderStatus: 1,
      orderedItems: [
        { _id: P[7]._id, name: P[7].name, quantity: 1, regularPrice: 385, unitPrice: 385, salePrice: 350, orderType: 'regular' },
        { _id: pid(), name: 'Gift notebook', quantity: 1, regularPrice: 100, unitPrice: 0, salePrice: 0, orderType: 'regular', isGift: true },
      ],
      subTotal: 385, discount: 35, deliveryCharge: 60, grandTotal: 410, createdAt: new Date(), ...extra,
    };
    await Order.collection.insertOne(doc);
    return { ...doc, wa: '88' + phone };
  };
  const get = (order) => Order.findById(order._id).lean();
  const chatOf = (order) => Chat.findOne({ wa: order.wa }).lean();
  const waiting = async (order) => !!(await Chat.exists({ wa: order.wa, ...WhatsappInboxService.waitingFilter() }));
  const money = (order) => [order.subTotal, order.discount, order.deliveryCharge, order.grandTotal];
  const offered = async (extra) => {
    const order = await seed(extra);
    await tap(order.wa, 'more:' + order._id, 'একই ডেলিভারি চার্জে আরও বই নিবো');
    return order;
  };

  // 1. The tap: numbered list, nothing for staff to do yet.
  const A = await offered();
  assert.match(last(), /১\. প্রোডাক্টিভ মুসলিম — ৩১৫ টাকা\n২\. দ্য বারাকাহ ইফেক্ট — ৩০০ টাকা\n৩\. দ্য স্টোরি অব মুহাম্মাদ \(সা\.\) — ৩২০ টাকা\n\n/, 'Sold-out book left out');
  assert.match(last(), /সাথে সাথে অর্ডারে যোগ হয়ে যাবে/);
  let chat = await chatOf(A);
  assert.deepEqual([chat.unread, chat.request.kind, chat.request.auto, chat.bookOffer.books.length], [0, 'more', true, 3]);
  assert.equal(await waiting(A), false);
  assert.equal((await inbox.chats({ needs: '1' })).data.needsAction, 0);

  // 2. "৩": added at the shop's price, same delivery charge, gift and custom price untouched.
  await say(A.wa, '৩');
  let order = await get(A);
  assert.deepEqual(money(order), [705, 35, 60, 730]);
  assert.deepEqual(order.orderedItems.map((i) => [i.name, i.quantity, i.salePrice, !!i.isGift]), [[P[7].name, 1, 350, false], ['Gift notebook', 1, 0, true], [P[2].name, 1, 320, false]]);
  const line = order.orderedItems[2];
  assert.deepEqual([line.costPriceAtOrder, line.regularPrice, line.unitPrice, line.slug, line.image, line.publisher.name, line.orderType], [160, 320, 320, P[2].slug, P[2].images[0], 'Sample', 'regular']);
  let button = calls.at(-1);
  assert.equal(button.type, 'interactive');
  assert.match(last(), new RegExp(`অর্ডার #${A.orderId}-এ যোগ হয়েছে ✅\\n• দ্য স্টোরি অব মুহাম্মাদ \\(সা\\.\\)\\n\\nএখন মোট: ৭৩০ টাকা`));
  const undo = button.interactive.action.buttons[0].reply;
  assert.ok(undo.title.length <= 20 && undo.id.startsWith('undo:' + A._id + ':'));
  chat = await chatOf(A);
  assert.deepEqual([chat.unread, chat.request, await waiting(A)], [0, undefined, false]);
  assert.ok(order.customerRequest.doneAt && /Automatic/.test(order.customerRequest.doneBy));
  let row = (await inbox.messages(A.wa, {}, {})).data.orders[0];
  assert.deepEqual([row.addedByCustomer, row.items.map((i) => i.byCustomer)], [1, [false, false, true]]);

  // 3. The same message again (also after a restart), the same book again: never twice.
  const again = { entry: [{ changes: [{ value: { messages: [{ id: 'wamid.IN' + serial, from: A.wa, type: 'text', text: { body: '৩' } }] } }] }] };
  let n = calls.length;
  await make().receiveWebhook(again);
  assert.equal((await orders.changeWhatsappBooks({ order: String(A._id), from: A.wa, messageId: 'wamid.IN' + serial, books: [{ _id: String(P[0]._id), name: 'x', quantity: 1 }] })).status, 'repeat');
  assert.equal(calls.length, n);
  await say(A.wa, '3');
  assert.match(last(), /আগে থেকেই আছে ✅/);
  assert.equal((await get(A)).grandTotal, 730);

  // 4. Undo: exactly that book leaves; a second press does nothing.
  await press(A.wa, undo.id);
  order = await get(A);
  assert.deepEqual([money(order), order.orderedItems.length], [[385, 35, 60, 410], 2]);
  assert.match(last(), /থেকে বাদ দেওয়া হয়েছে:\n• দ্য স্টোরি[\s\S]*এখন মোট: ৪১০ টাকা/);
  n = calls.length;
  await press(A.wa, undo.id);
  assert.deepEqual([calls.length, (await get(A)).grandTotal, (await chatOf(A)).unread, await waiting(A)], [n, 410, 0, false]);
  assert.equal((await inbox.messages(A.wa, {}, {})).data.orders[0].addedByCustomer, 0);

  // 5. Two at once with a discount, copies, a name that is not on the list.
  await say(A.wa, '1 and 2');
  order = await get(A);
  assert.deepEqual(money(order), [385 + 500 + 600, 35 + 185 + 300, 60, 410 + 315 + 300]);
  await say(A.wa, 'পড়ো নিয়মিত ২ ২ কপি');
  order = await get(A);
  assert.deepEqual([order.orderedItems.at(-1).name, order.orderedItems.at(-1).quantity, order.grandTotal], [P[5].name, 2, 1025 + 440]);
  assert.match(last(), /• পড়ো নিয়মিত ২ × ২/);

  // 6. Not clear which: ask with a numbered choice, then the number means that choice.
  const B = await offered();
  await say(B.wa, 'পড়ো নিয়মিত');
  assert.match(last(), /^কোন বইটি নিতে চান\? নম্বরটি লিখুন:\n১\. পড়ো নিয়মিত/);
  assert.equal((await get(B)).grandTotal, 410);
  assert.deepEqual([(await chatOf(B)).unread, await waiting(B)], [0, false]);
  const second = last().match(/২\. (.+) — /)[1];
  await say(B.wa, '২');
  assert.equal((await get(B)).orderedItems.at(-1).name, second);
  // Still unclear after two questions: staff.
  const C = await offered();
  await say(C.wa, '9');
  assert.match(last(), /শুধু বইয়ের নম্বর লিখুন \(১ থেকে ৩\)/);
  await say(C.wa, '২টা');
  n = calls.length;
  await say(C.wa, '8');
  assert.match(textOf(calls[n]), /আমাদের টিম এখানেই উত্তর দেবে/);
  chat = await chatOf(C);
  assert.deepEqual([chat.unread, chat.request.auto, await waiting(C), (await get(C)).orderedItems.length], [1, undefined, true, 2]);

  // 7. A question is for staff, and stays on the list after it was opened; "No answer needed" clears it.
  const D = await offered();
  await say(D.wa, '৩ নম্বর বইয়ের দাম কম হবে?');
  assert.deepEqual([(await chatOf(D)).unread, await waiting(D), (await get(D)).orderedItems.length], [1, true, 2]);
  await inbox.requestDone(D.wa, {});
  assert.equal((await inbox.messages(D.wa, {}, {})).data.chat.unread, 0);
  const F = await seed();
  await say(F.wa, 'ঠিকানা বদলাতে চাই');
  assert.equal((await inbox.messages(F.wa, {}, {})).data.chat.unanswered, true, '"Our team will answer" is no answer');
  assert.equal(await waiting(F), true);
  await inbox.noReply(F.wa);
  assert.equal(await waiting(F), false);

  // 8. Staff are talking with them: the server stays out.
  const G = await offered();
  await whatsapp.sendChatText(G.wa, 'কোন বই লাগবে?', { kind: 'staff', by: { name: 'Test Staff' } });
  n = calls.length;
  await say(G.wa, '1');
  assert.deepEqual([calls.length, (await get(G)).orderedItems.length, (await chatOf(G)).unread], [n, 2, 1]);
  // A list older than three days is no longer answered by itself.
  const H = await offered();
  await Chat.updateOne({ wa: H.wa }, { $set: { 'bookOffer.at': new Date(Date.now() - 73 * HOUR) } });
  await say(H.wa, '1');
  assert.deepEqual([(await get(H)).orderedItems.length, await waiting(H)], [2, true]);

  // "Change" after the list: a book's name can mean "take it out", so staff read it.
  const I = await offered();
  await tap(I.wa, 'change:' + I._id, 'পরিবর্তন চাই');
  await say(I.wa, 'প্রোডাক্টিভ মুসলিম');
  assert.deepEqual([(await get(I)).orderedItems.length, await waiting(I)], [2, true]);

  // 9. Orders that must not change by themselves.
  for (const [why, set] of Object.entries({
    booked: { 'courierData.consignmentId': 'C-1' }, booking: { courierBookingStartedAt: new Date() }, shipped: { orderStatus: 4 }, cancelled: { customerCancelledAt: new Date() },
  })) {
    const X = await offered();
    await Order.collection.updateOne({ _id: X._id }, { $set: set });
    await say(X.wa, '1');
    assert.match(last(), /কুরিয়ারে পাঠানো বা বাতিল হয়ে গেছে/, why);
    assert.deepEqual([(await get(X)).grandTotal, (await get(X)).orderedItems.length, await waiting(X)], [410, 2, true], why);
  }
  for (const set of [{ paymentType: 'online_payment' }, { paymentStatus: 'paid' }, { paidAmount: 410 }]) {
    const X = await offered(set);
    await say(X.wa, '1');
    assert.deepEqual([(await get(X)).orderedItems.length, await waiting(X)], [2, true], JSON.stringify(set));
  }
  // Someone else's number, sold out since, a draft.
  const other = await seed();
  assert.equal((await orders.changeWhatsappBooks({ order: String(A._id), from: other.wa, books: [{ _id: String(P[4]._id), name: 'x', quantity: 1 }] })).status, 'staff');
  for (const i of [3, 6]) assert.equal((await orders.changeWhatsappBooks({ order: String(other._id), from: other.wa, books: [{ _id: String(P[i]._id), name: 'x', quantity: 1 }] })).status, 'staff');
  assert.equal((await orders.changeWhatsappBooks({ order: 'nonsense', from: other.wa, undo: 'abc' })).status, 'staff');

  // 10. At the same moment: the same number twice is one book, two numbers are two, booking wins or loses whole.
  const J = await offered();
  await Promise.all([say(J.wa, '1'), say(J.wa, '1'), say(J.wa, '3')]);
  order = await get(J);
  assert.deepEqual([order.orderedItems.length, order.grandTotal], [4, 410 + 315 + 320]);
  assert.equal((await chatOf(J)).unread, 0);

  // 11. Stock already taken follows; staff points do not count the customer's books.
  const K = await offered({ stockDecremented: true, staffCredit: { items: { base: 1 } } });
  await say(K.wa, '2');
  assert.equal((await Product.findById(P[1]._id).lean()).stock, 9);
  assert.equal((await get(K)).staffCredit.items.base, 2);
  await press(K.wa, calls.at(-1).interactive.action.buttons[0].reply.id);
  assert.equal((await Product.findById(P[1]._id).lean()).stock, 10);
  assert.equal((await get(K)).staffCredit.items.base, 1);
  assert.equal(await Movement.countDocuments({ referenceId: String(K._id) }), 2);

  // 12. Undo after staff changed that line, or after booking: staff.
  const L = await offered();
  await say(L.wa, '1');
  const undoL = calls.at(-1).interactive.action.buttons[0].reply.id;
  await Order.updateOne({ _id: L._id, 'orderedItems._id': P[0]._id }, { $set: { 'orderedItems.$.quantity': 3 } });
  await press(L.wa, undoL);
  assert.deepEqual([(await get(L)).orderedItems.length, await waiting(L)], [3, true]);
  await Order.updateOne({ _id: L._id, 'orderedItems._id': P[0]._id }, { $set: { 'orderedItems.$.quantity': 1, 'courierData.consignmentId': 'C-2' } });
  await press(L.wa, undoL);
  assert.match(last(), /কুরিয়ারে পাঠানো/);
  assert.equal((await get(L)).orderedItems.length, 3);

  // 13. An order page opened before the book came in: the first save is refused, the second counts.
  const M = await offered();
  const stale = (await get(M)).orderedItems;
  await say(M.wa, '1');
  await assert.rejects(orders.updateOrderByAdmin(String(M._id), { orderedItems: stale, subTotal: 385, grandTotal: 410 }, {}), (e) => e.getStatus() === 409 && /প্রোডাক্টিভ মুসলিম/.test(e.message));
  assert.equal((await get(M)).orderedItems.length, 3);
  await orders.updateOrderByAdmin(String(M._id), { orderedItems: stale, subTotal: 385, grandTotal: 410 }, {});
  assert.equal((await get(M)).orderedItems.length, 2);

  // 14. WhatsApp refuses the button: plain text. Refuses everything: the book is in, staff must tell them.
  const N = await offered();
  answer = 'no-buttons';
  await say(N.wa, '1');
  assert.deepEqual([calls.at(-1).type, await waiting(N)], ['text', false]);
  assert.ok(!/বাটন/.test(last()), 'No word about a button that is not there');
  answer = 'fail';
  await say(N.wa, '3');
  answer = 'ok';
  order = await get(N);
  assert.deepEqual([order.orderedItems.length, order.customerRequest.doneAt, await waiting(N)], [4, undefined, true]);

  // 15. Switched off: as before, staff add the books.
  process.env.WHATSAPP_AUTO_ADD_BOOKS = 'off';
  const Q = await offered();
  assert.match(last(), /আমাদের টিম অর্ডারে যোগ করে দেবে/);
  assert.deepEqual([(await chatOf(Q)).request.auto, await waiting(Q)], [undefined, true]);
  await say(Q.wa, '1');
  assert.equal((await get(Q)).orderedItems.length, 2);
  delete process.env.WHATSAPP_AUTO_ADD_BOOKS;

  // 16. The count: answered taps and 👍 are nothing to answer; an earlier question stays.
  const R = await seed();
  await tap(R.wa, 'confirm:' + R._id, 'অর্ডার কনফার্ম');
  assert.deepEqual([(await chatOf(R)).unread, await waiting(R)], [0, false]);
  await deliver(R.wa, { type: 'reaction', reaction: { emoji: '👍', message_id: 'x' } });
  assert.deepEqual([(await chatOf(R)).unread, await waiting(R)], [0, false]);
  const T = await seed();
  await say(T.wa, 'কবে পাবো?');
  await tap(T.wa, 'confirm:' + T._id, 'অর্ডার কনফার্ম');
  assert.deepEqual([(await chatOf(T)).unread, await waiting(T)], [1, true]);
  await tap(T.wa, 'change:' + T._id, 'পরিবর্তন চাই');
  assert.deepEqual([(await chatOf(T)).unread, (await chatOf(T)).request.kind], [2, 'change']);

  // 17. Old chats are counted again once.
  const old = async (wa, unread, rows) => {
    await Chat.collection.insertOne({ wa, unread, lastAt: new Date(), lastCustomerAt: new Date(Date.now() - 48 * HOUR), lastDirection: 'out' });
    await Message.collection.insertMany(rows.map(([direction, kind, type, text], i) => ({ wa, direction, kind, type, text, at: new Date(Date.now() - 50 * HOUR + i * 1000) })));
  };
  const confirmTap = ['in', 'customer', 'button', 'অর্ডার কনফার্ম'];
  const confirmed = ['out', 'auto', 'text', whatsapp.replyText({ status: 'confirmed', orderId: '1' })];
  const handover = ['out', 'auto', 'text', whatsapp.replyText({ status: 'unknown', orderId: '1' })];
  await old('8801800000001', 1, [confirmTap, confirmed]);
  await old('8801800000002', 2, [['in', 'customer', 'text', 'কবে পাবো?'], handover, confirmTap, ['out', 'auto', 'text', whatsapp.replyText({ status: 'already', orderId: '1' })]]);
  await old('8801800000003', 1, [['in', 'customer', 'button', 'পরিবর্তন চাই'], ['out', 'auto', 'text', whatsapp.replyText({ status: 'change', orderId: '1' })]]);
  await old('8801800000004', 1, [confirmTap, ['out', 'auto', 'text', whatsapp.replyText({ status: 'closed', orderId: '1' })]]);
  await old('8801800000005', 2, [['in', 'customer', 'text', 'ধন্যবাদ'], ['in', 'customer', 'reaction', '👍']]);
  const before = await Promise.all([T, C, G].map(async (o) => (await chatOf(o)).unread));
  assert.equal(await inbox.recount(), 3);
  const counts = await Chat.find({ wa: /^88018/ }).sort({ wa: 1 }).lean();
  assert.deepEqual(counts.map((c) => c.unread), [0, 1, 1, 1, 1]);
  assert.deepEqual(await Promise.all([T, C, G].map(async (o) => (await chatOf(o)).unread)), before, 'New chats are left alone');
  assert.equal(await inbox.recount(), 0, 'Once only');

  console.log(`WhatsApp add books: ${read} ways to write a choice, list with numbers, add/undo with totals, stock and staff points, asking back, staff cases (question, staff talking, booked, paid, sold out, other number), three messages at once, stale order page, refused messages, off switch, "To answer" count and one-time recount verified.`);
})()
  .catch((error) => { console.error(error); process.exitCode = 1; })
  .finally(async () => {
    if (connection) { await connection.dropDatabase().catch(() => {}); await connection.close().catch(() => {}); }
    if (server) server.close();
  });
