// What a visitor who is not signed in may reach: real controllers, guards and page gate over HTTP,
// stand-in services, no database and no outside requests. Build api/ first.
// `--serve` keeps the pages on http://localhost:3124 (any username, password "test").
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
const lib = createRequire(path.join(root, 'api/package.json'));
lib('reflect-metadata');
const jwt = lib('jsonwebtoken');
const express = lib('express');
const { NestFactory } = lib('@nestjs/core');
const { Module, VersioningType } = lib('@nestjs/common');
const { ConfigModule } = lib('@nestjs/config');
const { PassportModule } = lib('@nestjs/passport');
const dist = (file) => require('../api/dist/' + file);
const { JwtAdminStrategy } = dist('pages/admin/jwt-admin.strategy');
const { adminPageGate } = dist('pages/customer-manager/admin-page-gate');
const { customerManagerPages } = dist('pages/customer-manager/customer-manager-pages');
const { invoiceGate, invoiceLink } = dist('shared/utils/invoice-link');
const { publicSettingSelect } = dist('pages/customization/setting/public-setting');

const serve = process.argv.includes('--serve');
const secret = 'isolated-admin-access-secret';
const ID = '6abe2123b1f44997b7ca5950';
const CONTROLLERS = {
  order: 'pages/sales/order/order.controller',
  dashboard: 'pages/dashboard/dashboard.controller',
  setting: 'pages/customization/setting/setting.controller',
  contact: 'pages/contact/contact/contact.controller',
  newsletter: 'pages/contact/newsletter/newsletter.controller',
  manuscript: 'pages/manuscript/manuscript.controller',
  profile: 'pages/profile/profile/profile.controller',
  notification: 'pages/notification/notification.controller',
  preOrder: 'pages/pre-order/pre-order.controller',
};
// Routes that must refuse visitors.
const PRIVATE = [
  ['POST', 'order/get-all'], ['POST', 'order/repeat-customers'], ['POST', 'order/check-fraud-spy'],
  ['POST', 'order/generate-invoices'], ['GET', 'order/generate-invoice/' + ID], ['GET', 'order/sales-stats/publisher/' + ID],
  ['PUT', 'order/updateDate'], ['DELETE', 'order/delete/' + ID],
  ['GET', 'dashboard/admin-dashboard'], ['GET', 'dashboard/graph'], ['GET', 'dashboard/sales'],
  ...['contact', 'newsletter', 'manuscript', 'profile'].flatMap((name) => [
    ['POST', name + '/get-all'], ['GET', name + '/get-all-basic'], ['GET', name + '/' + ID]]),
  ['POST', 'notification/get-all'],
  ['POST', 'pre-order/get-all'], ['GET', 'pre-order/' + ID], ['PUT', 'pre-order/update-status/' + ID], ['DELETE', 'pre-order/' + ID],
];

(async () => {
  const controllers = Object.values(CONTROLLERS).map((file) => Object.values(dist(file)).find((item) => typeof item === 'function' && /Controller$/.test(item.name)));
  const calls = [];
  const standIn = new Proxy({}, {
    get: (_target, method) => (method === 'then' || typeof method === 'symbol' || /^on[A-Z]/.test(method) || method === 'beforeApplicationShutdown'
      ? undefined
      : async (...args) => { calls.push([method, args]); return { success: true, data: [], count: 0 }; }),
  });
  const services = new Set(controllers.flatMap((item) => Reflect.getMetadata('design:paramtypes', item) || []));
  class FixtureModule {}
  Module({
    imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [() => ({ adminJwtSecret: secret })] }), PassportModule],
    controllers,
    providers: [JwtAdminStrategy, ...[...services].map((provide) => ({ provide, useValue: standIn }))],
  })(FixtureModule);
  const app = await NestFactory.create(FixtureModule, { logger: ['error'] });
  const upload = fs.mkdtempSync(path.join(os.tmpdir(), 'amol-access-'));
  fs.mkdirSync(path.join(upload, 'invoice'));
  fs.writeFileSync(path.join(upload, 'invoice/invoice-0123.pdf'), 'customer details');
  fs.cpSync(path.join(root, 'api/upload/static'), path.join(upload, 'static'), { recursive: true });
  // Same order as main.ts.
  const main = fs.readFileSync(path.join(root, 'api/src/main.ts'), 'utf8');
  const order = ['app.use(adminPageGate(', 'app.use(invoiceGate(', 'app.use(customerManagerPages(', "'/upload/static',", "app.use('/upload', express.static", 'await app.init()'].map((text) => main.indexOf(text));
  assert.ok(order.every((at, index) => at > 0 && (!index || at > order[index - 1])), 'main.ts checks sign-in before any page or file is served');
  app.use(adminPageGate(() => secret));
  app.use(invoiceGate(() => secret));
  app.use(customerManagerPages(root));
  app.use('/upload', express.static(upload));
  app.use('/invoice', express.static(path.join(upload, 'invoice')));
  const token = (role = 'super_admin', options = { expiresIn: '1h' }, key = secret) => jwt.sign({ _id: ID, username: 'test', role, permissions: [] }, key, options);
  app.use('/api/admin/login', express.json(), (req, res) => (req.body.password === 'test'
    ? res.json({ success: true, token: token() })
    : res.json({ success: false, token: null })));
  app.enableVersioning({ type: VersioningType.URI });
  app.setGlobalPrefix('api');
  try {
    await app.listen(serve ? 3124 : 0, '127.0.0.1');
    const base = 'http://127.0.0.1:' + app.getHttpServer().address().port;
    if (serve) return console.log('Pages: http://localhost:3124/upload/static/whatsapp-inbox.html');
    const request = async (method, url, headers = {}) => {
      const init = { method, headers: { 'content-type': 'application/json', ...headers }, body: ['POST', 'PUT'].includes(method) ? '{}' : undefined };
      const found = await fetch(base + '/api/' + url, init);
      return found.status === 404 ? fetch(base + '/api/v1/' + url, init) : found;
    };

    // Data: refused without a login, with an expired one and with one signed by someone else.
    for (const [method, url] of PRIVATE) {
      calls.length = 0;
      for (const administrator of [undefined, token('super_admin', { expiresIn: -10 }), token('super_admin', {}, 'someone-else')]) {
        const response = await request(method, url, administrator ? { administrator } : {});
        assert.equal(response.status, 401, method + ' ' + url + ' must need a login');
      }
      assert.equal(calls.length, 0, method + ' ' + url + ' must not run');
      const allowed = await request(method, url, { administrator: token('salesman') });
      assert.notEqual(allowed.status, 401, method + ' ' + url + ' still works for signed-in staff');
      assert.notEqual(allowed.status, 404, method + ' ' + url + ' exists');
    }

    // What the shop needs stays open.
    calls.length = 0;
    for (const url of ['order/' + ID, 'order/recent-buyers/some-book', 'order/get-order-by-order-id/0123?select=phoneNo', 'setting/get-chat-link']) {
      assert.equal((await request('GET', url)).status, 200, url);
    }
    assert.deepEqual(calls.find(([method]) => method === 'getOrderByOrderId')[1], ['0123'], 'A visitor cannot choose the order fields');
    const service = fs.readFileSync(path.join(root, 'api/src/pages/sales/order/order.service.ts'), 'utf8');
    const lookup = service.slice(service.indexOf('async getOrderByOrderId('), service.indexOf('async insertManyOrder('));
    assert.match(lookup, /createdAt: \{ \$gte: new Date\(Date\.now\(\) - 60 \* 60 \* 1000\) \}/);
    assert.match(lookup, /\.select\('orderId orderedItems grandTotal -_id'\)/);

    // Settings: keys only for signed-in staff.
    const settingFields = async (query, headers) => {
      calls.length = 0;
      assert.equal((await request('GET', 'setting/get' + query, headers)).status, 200);
      return calls[0][1][0];
    };
    for (const query of ['', '?select=courierMethods', '?select=metaAds%20analytics', '?select=analytics.facebookPixelAccessToken', '?select=-createdAt', '?select[]=metaAds', '?select=%2BmetaAds', '?select=constructor']) {
      assert.doesNotMatch(await settingFields(query), /courier|metaAds|sms|payment|AccessToken|createdAt|constructor/i, 'Private settings: ' + query);
    }
    assert.match(await settingFields('?select=analytics%20googleSearchConsoleToken%20currency%20-_id'), /^analytics\.tagManagerId .*googleSearchConsoleToken currency -_id$/);
    assert.equal(publicSettingSelect('incompleteOrder'), 'incompleteOrder');
    assert.equal(await settingFields('?select=courierMethods', { administrator: token() }), 'courierMethods');

    // Pages: a visitor gets the sign-in form only, however the address is written.
    const page = (url, cookie) => fetch(base + url, { headers: cookie ? { cookie: 'x=1; ab_admin_page=' + cookie } : {} }).then((response) => response.text());
    const nav = fs.readFileSync(path.join(root, 'api/src/pages/customer-manager/admin-sidebar.ts'), 'utf8');
    const pages = [...new Set([...nav.matchAll(/href: '([\w-]+\.html)/g)].map((match) => match[1]))].concat('redirect-urls.html');
    assert.ok(pages.length >= 11);
    for (const name of pages) {
      const signedOut = await page('/upload/static/' + name);
      assert.match(signedOut, /<title>Sign in \| Amolbooks<\/title>/, name);
      assert.doesNotMatch(signedOut, /WhatsApp|Customer Manager|Profit Dashboard|ab-sb/, name);
      assert.doesNotMatch(await page('/upload/static/' + name, token()), /<title>Sign in \|/, name + ' opens when signed in');
    }
    for (const url of ['/upload/static/custom%2Dorders.html', '/upload//static/custom-orders.html', '/upload/static/custom-orders.HTML', '/upload/images/%2e%2e/static/custom-orders.html', '/upload/static%2Fcustom-orders.html', '/upload/static/custom-orders.html?view=stock', '/upload/static/']) {
      assert.doesNotMatch(await page(url), /Order Management|sidebar-nav/, url);
    }
    for (const bad of [token('super_admin', { expiresIn: -10 }), token('super_admin', {}, 'someone-else'), 'junk']) {
      assert.match(await page('/upload/static/custom-orders.html', bad), /<title>Sign in \|/);
    }
    assert.match(await page('/upload/static/custom-orders.html', token()), /id="ab-admin-page-session"/);
    assert.match(await page('/upload/static/whatsapp-inbox.html', token()), /id="ab-admin-page-session"/);
    assert.equal((await fetch(base + '/upload/static/profit-dashboard-tokens.css')).status, 200, 'Styles are not pages');

    // Invoices: only the link from the customer's email.
    const good = invoiceLink('0123', secret).replace('https://apisub.amolbooks.com', '');
    assert.equal(await page(good), 'customer details');
    const key = good.split('?k=')[1];
    for (const url of ['/invoice/invoice-0123.pdf', '/upload/invoice/invoice-0123.pdf', '/invoice/invoice%2D0123.pdf', '/invoice/INVOICE-0123.pdf', '/upload//invoice/invoice-0123.pdf', '/invoice/invoice-0123.pdf?k=', '/invoice/invoice-0123.pdf?k=' + 'a'.repeat(32), '/invoice/invoice-0124.pdf?k=' + key]) {
      const response = await fetch(base + url);
      assert.equal(response.status, 404, url);
      assert.doesNotMatch(await response.text(), /customer/, url);
    }
    console.log(`Admin access checks passed: ${PRIVATE.length} private routes, ${pages.length} pages`);
  } finally {
    if (!serve) { await app.close(); fs.rmSync(upload, { recursive: true, force: true }); }
  }
})().catch((error) => { console.error(error); process.exit(1); });
