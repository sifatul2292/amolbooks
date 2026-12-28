// Local preview of the admin panel with invented sample data: orders, WhatsApp inbox, staff
// performance, team tasks and Profit & Growth. A sample order arrives every PREVIEW_ORDER_S
// seconds (default 25, 0 = never) and a chat message now and then, to see the live numbers.
// Runs the real page and the real API code from api/src against a throwaway
// MongoDB. It never reads .env, the local database or production, and it makes
// no Meta, Google, courier or WhatsApp requests. Stop it with Ctrl+C; the sample database is removed.
//   node scripts/preview-profit-dashboard.cjs            → http://localhost:3000/preview
//   PORT=3055 node scripts/preview-profit-dashboard.cjs
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const Module_ = require('node:module');

const root = path.resolve(__dirname, '..');
const api = root + '/api';
const deps = api + '/node_modules';
process.env.NODE_PATH = [api, deps, process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
Module_._initPaths(); // lets `src/...` imports resolve without a build
require(deps + '/ts-node').register({ transpileOnly: true, project: api + '/tsconfig.json' });
require('reflect-metadata');

const mongoose = require('mongoose');
const express = require('express');
const jwt = require('jsonwebtoken');
const moment = require('moment-timezone');
const { Global, Module, VersioningType } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { PassportModule } = require('@nestjs/passport');
const { getModelToken, MongooseModule } = require('@nestjs/mongoose');
const { ConfigModule } = require('@nestjs/config');
const src = (file) => require(api + '/src/' + file);
const { DashboardModule } = src('pages/dashboard/dashboard.module');
const { MetaAdsModule } = src('pages/meta-ads/meta-ads.module');
const { DecisionDashboardService } = src('pages/dashboard/decision-dashboard.service');
const { MetaAdsService } = src('pages/meta-ads/meta-ads.service');
const { AdminLiveModule } = src('pages/admin-live/admin-live.module');
const { TeamTasksModule } = src('pages/team-tasks/team-tasks.module');
const { StaffActivityModule } = src('pages/staff-activity/staff-activity.module');
const { StaffActivityService } = src('pages/staff-activity/staff-activity.service');
const { OrderController } = src('pages/sales/order/order.controller');
const { OrderService } = src('pages/sales/order/order.service');
const { WhatsappInboxController } = src('shared/whatsapp/whatsapp-inbox.controller');
const { WhatsappInboxService } = src('shared/whatsapp/whatsapp-inbox.service');
const { WhatsappService } = src('shared/whatsapp/whatsapp.service');
const { WhatsappChatSchema, WhatsappChatMessageSchema } = src('shared/whatsapp/whatsapp-chat.schema');
const { OrderSchema } = src('schema/order.schema');
const { IncompleteOrderSchema } = src('schema/incomplete-order.schema');
const { UtilsService } = src('shared/utils/utils.service');
const { UtilsModule } = src('shared/utils/utils.module');
const { JwtAdminStrategy } = src('pages/admin/jwt-admin.strategy');
const { customerManagerPages } = src('pages/customer-manager/customer-manager-pages');

const port = Number(process.env.PORT) || 3000;
const mongoPort = Number(process.env.PREVIEW_MONGO_PORT) || 27053;
const delay = Number(process.env.PREVIEW_DELAY_MS) || 0;
const mongoUrl = 'mongodb://127.0.0.1:' + mongoPort + '/profit_preview';
const secret = 'local-preview-only-' + process.pid;
const TZ = 'Asia/Dhaka';

let seed = 20261228;
const random = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const between = (low, high) => low + Math.floor(random() * (high - low + 1));
const pick = (weighted) => {
  let left = random() * weighted.reduce((sum, row) => sum + row[1], 0);
  for (const [value, weight] of weighted) if ((left -= weight) <= 0) return value;
  return weighted[0][0];
};

const NAMES = ['Abdullah Rahman', 'Fatima Akter', 'নুসরাত জাহান', 'Mahmudul Hasan', 'তানভীর আহমেদ', 'Sadia Islam', 'Rakib Hossain', 'মরিয়ম বেগম', 'Imran Khan', 'Tasnim Ara', 'Yusuf Ali', 'আয়েশা সিদ্দিকা'];
const AREAS = [['Dhaka', 'House 12, Road 5, Mirpur 10'], ['Chattogram', 'Agrabad C/A, Access Road'], ['Sylhet', 'Zindabazar, Block B'], ['Rajshahi', 'Shaheb Bazar, Zero Point'], ['Khulna', 'Sonadanga R/A, Road 3'], ['Rangpur', 'Jahaj Company More']];
const ADMIN_ID = '65f000000000000000000001';

const oid = () => new mongoose.Types.ObjectId();
let books = [];
let orderNumber = 0;

/** People, chats, tasks and unfinished checkouts around the sample orders. */
async function seedPanel(db, orders) {
  const open = orders.find((row) => row.orderStatus === 1 && row.createdAt > new Date(Date.now() - 3 * 86400000));
  await db.collection('orders').updateOne({ _id: open._id }, { $set: { customerRequest: { kind: 'change', at: new Date() } } });
  const now = Date.now();
  const ago = (minutes) => new Date(now - minutes * 60000);
  const person = (id, name, username, role) => ({ _id: new mongoose.Types.ObjectId(id), name, username, role, hasAccess: true, createdAt: ago(90000), updatedAt: ago(90000) });
  const staff = [person(ADMIN_ID, 'Amol Admin', 'preview', 'super_admin'), person('65f000000000000000000002', 'Sample Karim', 'karim', 'admin'), person('65f000000000000000000003', 'Sample Rahima', 'rahima', 'salesman')];
  await db.collection('admins').insertMany(staff);

  const chats = [], messages = [];
  const talk = (index, name, lines, extra = {}) => {
    const wa = '88017000090' + String(10 + index);
    let last;
    for (const [minutes, direction, text, kind] of lines) {
      last = { wa, direction, kind: kind || (direction === 'in' ? 'customer' : 'staff'), type: 'text', text, at: ago(minutes), wamid: 'sample.' + index + '.' + minutes, status: direction === 'out' ? 'read' : undefined, by: direction === 'out' ? { name: 'Sample Karim' } : undefined };
      messages.push({ _id: oid(), ...last, createdAt: last.at, updatedAt: last.at });
    }
    const incoming = lines.filter((line) => line[1] === 'in');
    chats.push({ _id: oid(), wa, name, lastAt: last.at, lastText: last.text, lastDirection: last.direction, lastKind: last.kind, lastCustomerAt: ago(incoming[incoming.length - 1][0]), unread: 0, createdAt: last.at, updatedAt: last.at, ...extra });
  };
  talk(0, 'Fatima Akter', [[34, 'in', 'আসসালামু আলাইকুম, প্রোডাক্টিভ মুসলিম বইটা কি আছে?'], [6, 'in', 'ঢাকার বাইরে ডেলিভারি কত দিন?']], { unread: 2 });
  talk(1, 'Mahmudul Hasan', [[50, 'in', 'Order ta ekhono pai nai. Kobe pabo?']], { unread: 1 });
  talk(2, 'তানভীর আহমেদ', [[95, 'out', 'আপনার অর্ডারটি আজ পাঠানো হয়েছে।'], [72, 'in', 'আরেকটা বই যোগ করা যাবে?']]);
  talk(3, 'Sadia Islam', [[200, 'in', 'ঠিকানা বদলাতে চাই'], [198, 'out', 'জি, নতুন ঠিকানাটি লিখে দিন।']], { request: { kind: 'change', at: ago(200), order: open._id, orderId: open.orderId } });
  talk(4, 'Rakib Hossain', [[400, 'in', 'Total koto?'], [390, 'out', 'ডেলিভারি সহ ৪১০ টাকা।']]);
  talk(5, 'Imran Khan', [[3000, 'in', 'জাযাকাল্লাহ খাইরান']]);
  await db.collection('whatsappchats').insertMany(chats);
  await db.collection('whatsappchatmessages').insertMany(messages);

  const today = moment.tz(TZ).format('YYYY-MM-DD');
  const day = (shift) => moment.tz(TZ).add(shift, 'days').format('YYYY-MM-DD');
  const who = (row) => ({ _id: row._id, name: row.name });
  const owner = { _id: new mongoose.Types.ObjectId('6a5f00000000000000000001'), name: 'Sifat' };
  let made = 0;
  const task = (title, type, assignee, dueDate, extra = {}) => {
    const at = ago(600 - made++);
    return { _id: oid(), title, note: '', type, books: [], quantity: 1, link: '', urgent: false, steps: [], assignee, createdBy: owner, dueDate, status: 'todo', doneDate: null, routine: null, createdAt: at, updatedAt: at, ...extra };
  };
  const steps = (...rows) => rows.map(([text, done]) => ({ _id: oid(), text, done: !!done }));
  const about = (row) => ({ productId: row._id, name: row.name, image: '' });
  await db.collection('teamtasks').insertMany([
    task('Call customers whose parcel came back', 'orders', who(staff[2]), day(-2)),
    task('Send the winter banner to the printer', 'post', who(staff[1]), day(-1)),
    task('Film the Productive Muslim video', 'video', who(staff[1]), today, { urgent: true, status: 'doing', books: [about(books[0])], quantity: 2, steps: steps(['Write the script', true], ['Record at the office', true], ['Add captions', false], ['Send to Sifat for a check', false]) }),
    task('Answer all WhatsApp messages before 12', 'orders', who(staff[2]), today),
    task('Count the copies of the Seerah mindmap', 'stock', who(staff[2]), today, { books: [about(books[4])] }),
    task('Raise the budget of the Dua book campaign', 'ads', who(staff[0]), today, { note: 'Only if yesterday’s cost per order stayed under ৳90.' }),
    task('Post the reader review of the week', 'post', who(staff[1]), today),
    task('Check the new product photos', 'website', who(staff[0]), today, { status: 'done', doneDate: today, doneAt: ago(90), doneBy: who(staff[0]) }),
    task('Plan next week’s videos', 'video', who(staff[1]), day(1), { quantity: 3 }),
    task('Order more bubble wrap', 'stock', who(staff[2]), day(3)),
  ]);
  await db.collection('incompleteorders').insertMany(NAMES.slice(0, 7).map((name, index) => ({
    _id: oid(), orderId: 'INC-' + (300 + index), name, phoneNo: '018000000' + (10 + index), shippingAddress: AREAS[index % 6][1], division: { name: AREAS[index % 6][0] },
    orderedItems: [{ _id: books[index]._id, name: books[index].name, quantity: 1, salePrice: books[index].salePrice }], grandTotal: books[index].salePrice + 60, deliveryCharge: 60, status: index === 6 ? 'converted' : 'incomplete',
    createdAt: ago(30 + index * 150), updatedAt: ago(30 + index * 150),
  })));
}

/** One more order, as if a customer had just pressed "Order". */
function newOrder(extra = {}) {
  const item = books[between(0, 8)];
  const area = AREAS[between(0, 5)];
  const at = new Date();
  return {
    _id: oid(), orderId: String(orderNumber++), createdAt: at, updatedAt: at, name: NAMES[between(0, NAMES.length - 1)], phoneNo: '0170000' + between(1000, 1899),
    shippingAddress: area[1], division: { name: area[0] }, orderStatus: 1, paymentType: 'Cash on Delivery', paymentStatus: 'unpaid', orderFrom: 'Website', orderOrigin: 'website', deliveryCharge: 60,
    orderedItems: [{ _id: item._id, name: item.name, quantity: 1, salePrice: item.salePrice, regularPrice: item.salePrice, costPriceAtOrder: item.costPrice, publisher: item.publisher }],
    subTotal: item.salePrice, discount: 0, grandTotal: item.salePrice + 60, metaPurchaseStatus: 'pending', ...extra,
  };
}

async function seedData(db) {
  const id = () => new mongoose.Types.ObjectId();
  const book = (name, publisher, price, cost, stock, weight) => ({
    _id: id(), name, publisher: publisher ? { _id: id(), name: publisher } : undefined,
    salePrice: price, costPrice: cost, stock, quantity: stock, weight,
  });
  const products = [
    book('প্রোডাক্টিভ মুসলিম', 'আমল বুকস', 350, 140, 260, 22),
    book('নামাজ হৃদয়ের প্রশান্তি', 'আমল বুকস', 320, 130, 18, 18),
    book('দ্য পাওয়ার অব দোয়া', 'আমল বুকস', 380, 150, 410, 15),
    book('বারাকাহ ইফেক্ট', 'আমল বুকস', 340, 135, 95, 11),
    book('সীরাহ মাইন্ডম্যাপ', 'আমল বুকস', 450, 210, 60, 9),
    book('প্রত্যাবর্তন', 'সমকালীন প্রকাশন', 290, 174, 40, 7),
    book('বেলা ফুরাবার আগে', 'সমকালীন প্রকাশন', 280, 168, 6, 6),
    book('জীবন যেখানে যেমন', 'সমকালীন প্রকাশন', 240, 144, 120, 4),
    book('ম্যাসেজ', 'সন্দীপন প্রকাশন', 330, 149, 75, 4),
    book('মুমিনের ক্যারিয়ার ভাবনা', 'সন্দীপন প্রকাশন', 180, 176, 33, 5),
    book('ফেরা', 'সন্দীপন প্রকাশন', 210, 95, 0, 3),
    book('হিফজ করতে হলে', 'আসলাফ একাডেমি', 160, 172, 48, 3),
    book('Amol Notebook', null, 120, 55, 500, 6),
  ];
  books = products;
  await db.collection('products').insertMany(products.map(({ weight, ...row }) => row));

  const today = moment.tz(TZ).startOf('day');
  const now = moment();
  const campaigns = [['120001', 'Productive Muslim – Winter', 0.45], ['120002', 'Dua book – Video views', 0.33], ['120003', 'Retargeting – All visitors', 0.22]];
  const phones = Array.from({ length: 900 }, (_, index) => '0170000' + String(1000 + index));
  const orders = [], spend = [], manual = [];
  let number = 41000;
  for (let back = 75; back >= 0; back--) {
    const day = today.clone().subtract(back, 'days');
    const count = Math.round((16 + (75 - back) * 0.14) * (0.75 + random() * 0.5) * (day.day() === 5 ? 1.35 : 1));
    for (let index = 0; index < count; index++) {
      const createdAt = day.clone().add(between(8 * 60, 23 * 60 + 50), 'minutes');
      if (createdAt.isAfter(now)) continue;
      const lines = Array.from({ length: pick([[1, 60], [2, 28], [3, 12]]) }, () => pick(products.map((row) => [row, row.weight])));
      const items = Array.from(new Set(lines)).map((row) => ({
        _id: row._id, name: row.name, quantity: pick([[1, 88], [2, 12]]), salePrice: row.salePrice,
        costPriceAtOrder: random() < 0.9 ? row.costPrice : undefined, publisher: row.publisher,
      }));
      const deliveryCharge = pick([[60, 45], [120, 55]]);
      const origin = pick([['website', 74], ['admin', 18], ['incomplete', 8]]);
      const source = pick([['facebook', 58], ['google', 14], ['instagram', 12], ['', 16]]);
      const status = back > 6
        ? pick([[5, 82], [6, 9], [9, 6], [7, 1], [8, 2]])
        : back > 2 ? pick([[5, 45], [8, 38], [6, 8], [2, 9]]) : pick([[1, 45], [2, 32], [8, 17], [6, 6]]);
      const campaign = source === 'facebook' || source === 'instagram' ? pick(campaigns.map((row) => [row, row[2]])) : null;
      const web = origin === 'website';
      orders.push({
        orderId: String(number++), createdAt: createdAt.toDate(), updatedAt: createdAt.toDate(),
        name: NAMES[Math.floor(random() * NAMES.length)], shippingAddress: 'Sample address, road ' + (number % 40), paymentStatus: 'unpaid',
        courierStatus: status === 8 && back < 2 && random() < 0.5 ? { status: 'in_review' } : undefined,
        phoneNo: phones[Math.floor(random() * phones.length)], orderStatus: status, orderedItems: items,
        deliveryCharge, grandTotal: items.reduce((sum, row) => sum + row.salePrice * row.quantity, 0) + deliveryCharge,
        actualCourierCost: status === 5 && random() < 0.7 ? deliveryCharge + 5 : undefined,
        paymentType: pick([['Cash on Delivery', 86], ['bKash', 14]]), division: { name: pick([['Dhaka', 48], ['Chattogram', 20], ['Sylhet', 10], ['Rajshahi', 9], ['Khulna', 8], ['Rangpur', 5]]) },
        orderFrom: web ? 'Website' : 'Admin', orderOrigin: origin,
        attribution: web && source ? { lastTouch: { source, campaignId: campaign?.[0], campaign: campaign?.[1] }, firstTouch: { source } } : undefined,
        metaPurchaseStatus: random() < 0.93 ? 'sent' : pick([['failed', 1], ['pending', 3]]),
        browserPurchaseFiredAt: web && random() < 0.8 ? createdAt.toDate() : null,
        metaPurchaseError: undefined,
      });
    }
    const amount = Math.round((1250 + (75 - back) * 9) * (0.8 + random() * 0.4));
    spend.push({
      date: day.format('YYYY-MM-DD'), spend: amount, currency: 'BDT', source: 'api', purchases: 9, purchaseValue: 4200,
      breakdown: campaigns.map(([campaignId, campaignName, share], index) => ({ campaignId, campaignName, spend: index ? Math.round(amount * share) : amount - campaigns.slice(1).reduce((sum, row) => sum + Math.round(amount * row[2]), 0), purchases: Math.round(12 * share), purchaseValue: Math.round(5200 * share) })),
    });
    if (back % 6 === 0) manual.push({ date: day.format('YYYY-MM-DD'), source: back % 12 ? 'phone' : 'whatsapp', revenue: between(6, 18) * 100, cost: between(2, 6) * 100, orders: 1, outcome: back > 6 ? 'delivered' : 'active', paymentStatus: 'unpaid', createdAt: day.toDate() });
  }
  orders.filter((row) => row.metaPurchaseStatus === 'failed').forEach((row) => { row.metaPurchaseError = 'Sample error: Meta did not answer in time'; });
  await db.collection('orders').insertMany(orders);
  await db.collection('metaadspends').insertMany(spend);
  await db.collection('manualsales').insertMany(manual);
  const pair = (campaignId, rows) => {
    const list = rows.map((row) => ({ productId: row._id, productName: row.name, kind: 'product' }));
    return { campaignId, ...list[0], products: list };
  };
  await db.collection('campaignproducts').insertMany([pair('120001', [products[0]]), pair('120002', [products[2], products[1]])]); // the third stays unpaired
  orderNumber = number;
  await seedPanel(db, orders);
  return { orders: orders.length, products: products.length };
}

const dbPath = fs.mkdtempSync(path.join(os.tmpdir(), 'profit-preview-'));
const mongo = spawn('mongod', ['--dbpath', dbPath, '--port', String(mongoPort), '--bind_ip', '127.0.0.1'], { stdio: ['ignore', 'pipe', 'inherit'] });
let app;
let stopping = false;
async function stop(code) {
  if (stopping) return;
  stopping = true;
  if (app) await app.close().catch(() => {});
  if (mongo.exitCode === null) await new Promise((resolve) => { mongo.once('exit', resolve); mongo.kill('SIGTERM'); });
  fs.rmSync(dbPath, { recursive: true, force: true }); // the folder made by mkdtemp above
  process.exit(code);
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
process.on('SIGHUP', () => stop(0));
process.on('exit', () => { if (mongo.exitCode === null) mongo.kill('SIGTERM'); }); // never leave the sample database running

(async () => {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Sample MongoDB did not start')), 20000);
    mongo.once('error', reject);
    mongo.once('exit', (code) => reject(new Error('Sample MongoDB stopped: ' + code)));
    mongo.stdout.on('data', (data) => { if (String(data).includes('Waiting for connections')) { clearTimeout(timer); resolve(); } });
  });
  const connection = await mongoose.createConnection(mongoUrl).asPromise();
  const counts = await seedData(connection.db);

  // Invented visitor numbers: the real ones come from Google Analytics.
  DecisionDashboardService.prototype.getGa4Analytics = async function (start, end) {
    const days = Math.max(1, moment(end).diff(moment(start), 'days') + 1);
    return { available: true, funnel: { page_view: 1240 * days, view_item: 690 * days, add_to_cart: 118 * days, begin_checkout: 52 * days }, products: {} };
  };
  // Nothing in the preview may talk to Meta.
  Object.assign(MetaAdsService.prototype, {
    getStatus: async () => ({ success: true, connected: true, adAccountId: 'act_sample' }),
    syncSpend: async () => ({ success: true }),
    setAdAccountId: async (adAccountId) => ({ success: true, adAccountId }),
    disconnect: async () => ({ success: true }),
    diagnose: async () => ({ success: true }),
    getAuthUrl: () => null,
    handleCallback: async () => {},
  });

  // The order list and the inbox are the real ones; what would reach a courier, a customer or Meta is not here.
  const orderService = {
    provide: OrderService,
    inject: [getModelToken('Order'), getModelToken('IncompleteOrder'), getModelToken('Admin'), getModelToken('Product'), StaffActivityService],
    useFactory: (orderModel, incompleteOrderModel, adminModel, productModel, staffActivityService) => {
      const service = Object.create(OrderService.prototype);
      Object.assign(service, {
        orderModel, incompleteOrderModel, adminModel, productModel, staffActivityService, settingModel: { findOne: () => ({ select: () => ({ lean: async () => null }), lean: async () => null }) },
        utilsService: new UtilsService(productModel), logger: { log() {}, warn() {}, error: console.error, debug() {} },
        bulkSmsService: { sentSingleSms() {}, sendOrderAccessOtp() {} }, courierService: {}, configService: { get: () => undefined },
      });
      service.sendManualOrderToMeta = service.processOrderBackgroundTasks = async () => {};
      service.syncSteadfastInReview = async () => ({ success: true, data: { currentCount: 0, moved: 0, entered: 0 } });
      return service;
    },
  };
  class PanelModule {}
  Module({
    imports: [
      StaffActivityModule,
      MongooseModule.forFeature([
        { name: 'Order', schema: OrderSchema }, { name: 'IncompleteOrder', schema: IncompleteOrderSchema },
        { name: 'Admin', schema: src('schema/admin.schema').AdminSchema }, { name: 'Product', schema: src('schema/product.schema').ProductSchema },
        { name: 'WhatsappChat', schema: WhatsappChatSchema }, { name: 'WhatsappChatMessage', schema: WhatsappChatMessageSchema },
      ]),
    ],
    controllers: [OrderController, WhatsappInboxController],
    exports: [WhatsappInboxService],
    providers: [orderService, WhatsappInboxService, { provide: WhatsappService, useValue: { isConfigured: () => false } }],
  })(PanelModule);
  Global()(PanelModule);
  class PreviewModule {}
  Module({
    imports: [PassportModule, ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), MongooseModule.forRoot(mongoUrl), UtilsModule, DashboardModule, MetaAdsModule, TeamTasksModule, AdminLiveModule, PanelModule],
    providers: [{ provide: JwtAdminStrategy, useValue: new JwtAdminStrategy({ get: () => secret }) }],
  })(PreviewModule);
  app = await NestFactory.create(PreviewModule, { logger: ['error', 'warn'] });
  // /preview signs in as the owner, /preview?role=salesman as sales staff.
  const token = (role) => jwt.sign(role === 'salesman' ? { _id: '65f000000000000000000003', username: 'rahima', role } : { _id: ADMIN_ID, username: 'preview', role: 'super_admin' }, secret, { expiresIn: '12h' });
  app.use((req, res, next) => {
    if (req.path === '/preview') return res.type('html').send('<script>localStorage.setItem("profit_admin_token",' + JSON.stringify(token(req.query.role)) + ');localStorage.setItem("co_admin_token",localStorage.getItem("profit_admin_token"));location.replace("/upload/static/" + (location.hash.slice(1) || "custom-orders.html"))</script>');
    if (req.method === 'POST' && req.path === '/api/admin/login') return res.json({ success: true, token: token() }); // sample only: accepts anything
    if (/^\/upload\/static\/[\w-]+\.html$/.test(req.path)) {
      const send = res.send.bind(res);
      res.send = (body) => send(typeof body === 'string' ? body.replace(/<\/body>(?![\s\S]*<\/body>)/, '<style>@media(max-width:900px){#sample-mark{right:auto!important;left:12px}}</style><div id="sample-mark" style="position:fixed;right:12px;bottom:12px;z-index:250;padding:5px 12px;border-radius:14px;background:#fff3d1;color:#5c4300;font:500 12.5px/1.4 system-ui;pointer-events:none">Preview: invented sample data</div></body>') : body);
    }
    if (delay && req.path.includes('/decision-analytics')) return setTimeout(next, delay);
    next();
  });
  app.use(customerManagerPages(root));
  app.use('/upload/static', express.static(api + '/upload/static'));
  app.use('/api/storefront-assets/delivery-zone-core.js', (req, res) => res.type('js').sendFile(root + '/gtm-snippets/delivery-zone-core.js'));
  app.use('/incomplete-order-editor.js', (req, res) => res.type('js').send(src('admin-incomplete-order-editor-script').ADMIN_INCOMPLETE_ORDER_EDITOR_SCRIPT));
  app.use('/api/publisher/get-all', (req, res) => res.json({ success: true, data: [...new Map(books.filter((row) => row.publisher).map((row) => [row.publisher.name, row.publisher])).values()] }));
  app.use('/api/storefront-assets', express.static(root + '/gtm-snippets/assets'));
  // The pages that need more of the shop than the preview has say so in plain words.
  app.use((req, res, next) => {
    if (/^\/api\/(customer-manager|search-insights|order-offer|order-review|publisher|courier-schedule|order-assist|review|product)\b/.test(req.path)) return res.status(503).json({ success: false, message: 'This part is not in the sample preview.' });
    next();
  });
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI });
  await app.listen(port, '127.0.0.1');
  const every = process.env.PREVIEW_ORDER_S === undefined ? 25 : Number(process.env.PREVIEW_ORDER_S);
  let round = 0;
  if (every) setInterval(async () => {
    if (stopping) return;
    try {
      await connection.db.collection('orders').insertOne(newOrder());
      if (++round % 3 === 0) {
        const at = new Date();
        const chat = await connection.db.collection('whatsappchats').findOneAndUpdate({ name: 'Rakib Hossain' }, { $set: { lastAt: at, lastCustomerAt: at, lastText: 'ভাই, আরেকটু জানতে চাই', lastDirection: 'in', lastKind: 'customer', updatedAt: at }, $inc: { unread: 1 } });
        const wa = (chat.value || chat).wa;
        await connection.db.collection('whatsappchatmessages').insertOne({ wa, direction: 'in', kind: 'customer', type: 'text', text: 'ভাই, আরেকটু জানতে চাই', at, wamid: 'sample.live.' + round, createdAt: at, updatedAt: at });
      }
    } catch (error) {
      if (!stopping) console.error(error.message);
    }
  }, every * 1000).unref();
  console.log('Sample data: ' + counts.orders + ' orders, ' + counts.products + ' products. Open http://localhost:' + port + '/preview');
})().catch((error) => { console.error(error); stop(1); });
