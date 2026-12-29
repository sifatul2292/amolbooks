// Live Visitors: what the shop may send, what is kept, who may read it, and the page in a browser.
// Uses the sample preview (scripts/preview-profit-dashboard.cjs) on its own port and database.
//   NODE_PATH=<folder with playwright> node scripts/check-live-visitors.cjs [folder for screenshots]
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const { MongoClient, ObjectId } = require(root + '/api/node_modules/mongodb');
const { chromium } = require('playwright');

const port = 3068;
const mongoPort = 27068;
const base = 'http://localhost:' + port;
const shots = process.argv[2];
const PHONE = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36';
const preview = spawn(process.execPath, [root + '/scripts/preview-profit-dashboard.cjs'], {
  env: { ...process.env, PORT: port, PREVIEW_MONGO_PORT: mongoPort, PREVIEW_ORDER_S: 0, PREVIEW_PEOPLE: 0 }, stdio: ['ignore', 'pipe', 'inherit'],
});
let browser, client;
process.on('exit', () => preview.exitCode === null && preview.kill('SIGTERM'));
setTimeout(() => { console.error('Stopped: the checks took longer than 80 seconds'); process.exit(1); }, 80000).unref();
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (check, label, ms = 14000) => {
  for (const end = Date.now() + ms; ; await pause(80)) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error('Timed out: ' + label);
  }
};

/** The last half hour, with messages from earlier and a restart. The real service on its own database. */
async function halfHour() {
  const deps = root + '/api/node_modules';
  process.env.NODE_PATH = [root + '/api', deps, process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
  require('node:module')._initPaths();
  require(deps + '/ts-node').register({ transpileOnly: true, project: root + '/api/tsconfig.json' });
  require('reflect-metadata');
  const mongoose = require(deps + '/mongoose');
  const { LiveVisitorsService } = require(root + '/api/src/pages/live-visitors/live-visitors.service');
  const { ShopVisitSchema, LiveVisitorSettingSchema } = require(root + '/api/src/pages/live-visitors/live-visitors.schema');
  const connection = await mongoose.createConnection('mongodb://127.0.0.1:' + mongoPort + '/half_hour').asPromise();
  const any = (name) => connection.model(name, new mongoose.Schema({}, { strict: false, timestamps: true }));
  const models = [connection.model('ShopVisit', ShopVisitSchema), connection.model('LiveVisitorSetting', LiveVisitorSettingSchema), ...['Order', 'Product', 'SpecialPackage', 'Author', 'Blog', 'MetaAdSpend', 'GoogleAdDay'].map(any)];
  const start = async () => { const service = new LiveVisitorsService(...models); await service.onModuleInit(); return service; };
  const service = await start();
  if (Date.now() % 60000 > 50000) await pause(60000 - (Date.now() % 60000)); // the minute must not change below
  const now = Date.now();
  const say = (n, back, more) => service.hear(JSON.stringify({ v: 'half-visit-' + n, p: 'half-person-' + n, u: '/', s: { source: 'direct' }, c: [], ...more }), { 'user-agent': PHONE }, '10.2.0.1', now - back * 60000);
  const fb = { source: 'fb', medium: 'cpc', campaign: '1' };
  for (const back of [40, 29, 28, 5]) say(1, back, { s: fb, u: back > 28 ? '/offers' : '/cart' }); // came before the half hour, was away for a while
  say(2, 31); // too long ago
  say(3, 30); // one minute too long ago
  say(4, 5); say(5, 5, { p: 'half-person-4', s: { source: 'google' } }); // one person, two visits
  say(6, 0); say(6, 0);
  const expected = new Array(30).fill(0);
  Object.assign(expected, { 0: 1, 1: 1, 24: 2, 29: 1 });
  const seen = async (from) => {
    const [{ data }, pages] = await Promise.all([from.report(), from.pages(0)]);
    return { ...data.halfHour, here: data.now.people, visits: pages.data.visits, pages: pages.data.pages.map((row) => [row.page, row.visits]) };
  };
  const before = await seen(service);
  assert.deepEqual(before, {
    people: 3, minutes: expected, here: 1, visits: 4, pages: [['Homepage', 3], ['Cart', 1], ['Offers', 1]],
    sources: [{ name: 'Direct', paid: false, people: 2 }, { name: 'Facebook', paid: true, people: 1 }],
  });
  // Here, but this minute's message has not come yet: the newest bar counts them already.
  say(7, 1.1);
  const minute = (time) => Math.floor(time / 60000);
  Object.assign(expected, { 29: 2 });
  expected[29 - minute(now) + minute(now - 66000)]++;
  assert.deepEqual((await seen(service)).minutes, expected);
  await service.onModuleDestroy();
  const again = await start();
  const after = await seen(again);
  assert.equal(after.here, 0, 'nobody is shown as here until the next message');
  assert.deepEqual([after.people, after.visits], [4, 5], 'the half hour survives a restart');
  expected[29]--; // one was only taken as here
  assert.deepEqual(after.minutes, expected);
  again.hear(JSON.stringify({ v: 'half-visit-6', p: 'half-person-6', u: '/cart', s: fb, c: [] }), { 'user-agent': PHONE }, '10.2.0.1');
  const back = (await again.report()).data;
  assert.deepEqual([back.now.people, back.visitors[0].source, back.visitors[0].page, back.halfHour.people], [1, 'Direct', 'Cart', 4], 'the visit goes on where it was');
  await again.setOn(false, {});
  assert.equal((await again.report()).data.halfHour.people, 0);
  await again.onModuleDestroy();
  await connection.close();
}

(async () => {
  await new Promise((resolve, reject) => {
    preview.stdout.on('data', (text) => String(text).includes('Open http') && resolve());
    preview.once('exit', (code) => reject(new Error('Preview stopped: ' + code)));
  });
  const separate = halfHour();
  separate.catch(() => {}); // reported where it is waited for
  client = await new MongoClient('mongodb://127.0.0.1:' + mongoPort + '/profit_preview').connect();
  const db = client.db();
  const visits = db.collection('shopvisits');
  const book = await db.collection('products').findOne({ slug: 'sample-book-1' });
  const signIn = async (role) => (await (await fetch(base + '/preview' + (role ? '?role=' + role : ''))).text()).match(/token","([^"]+)"/)[1];
  const owner = await signIn();
  const sales = await signIn('salesman');
  const read = async (token = owner) => {
    const response = await fetch(base + '/api/live-visitors', { headers: token ? { administrator: token } : {} });
    return { status: response.status, data: (await response.json()).data };
  };
  let ip = 1;
  const say = async (message, { agent = PHONE, address = '10.1.0.' + ip++, raw } = {}) => {
    const response = await fetch(base + '/api/live-visitors/here', { method: 'POST', headers: { 'Content-Type': 'text/plain', 'User-Agent': agent, 'X-Forwarded-For': address }, body: raw ?? JSON.stringify(message) });
    return { status: response.status, on: response.ok ? (await response.json()).on : undefined };
  };
  const visitor = (n, more) => ({ v: 'visit-number-' + n, p: 'person-number-' + n, u: '/', s: { source: 'direct' }, c: [], a: 0, ...more });

  /* ---------- Who may read ---------- */
  assert.equal((await read('')).status, 401);
  assert.equal((await read(sales)).status, 401, 'sales staff cannot open it');
  assert.equal((await fetch(base + '/api/live-visitors/on', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{"on":false}' })).status, 401);
  const quiet = (await read()).data;
  assert.equal(quiet.now.people, 0);
  assert.equal(quiet.halfHour.people, 0);

  /* ---------- One shopper's way through the shop ---------- */
  const ad = { source: 'fb', medium: 'cpc', campaign: '120001' };
  const line = [[String(book._id), 2]];
  assert.deepEqual(await say(visitor(1, { s: ad })), { status: 200, on: 1 });
  await say(visitor(1, { s: { source: 'google' }, u: '/product-details/sample-book-1' }));
  let one = (await read()).data.visitors[0];
  assert.deepEqual([one.page, one.source, one.paid, one.campaign, one.step, one.pages], [book.name, 'Facebook', true, 'Productive Muslim – Winter', 2, 2], 'the first source stays; names come from the shop');
  await say(visitor(1, { u: '/product-details/sample-book-1', c: line, a: 700 }));
  await say(visitor(1, { u: '/checkout', c: line, a: 700 }));
  let state = (await read()).data;
  assert.deepEqual([state.now.cart, state.now.cartValue, state.now.checkout], [1, 700, 1]);
  assert.deepEqual(state.visitors[0].cart, [{ name: book.name, quantity: 2 }]);
  // A made-up thank-you page is not an order.
  await say(visitor(1, { u: '/checkout/order-success/' + new ObjectId() }));
  await pause(150);
  assert.equal((await read()).data.visitors[0].order, '');
  const order = { _id: new ObjectId(), orderId: '99001', createdAt: new Date(), updatedAt: new Date(), orderStatus: 1, orderFrom: 'Website', grandTotal: 760, name: 'Private Name', phoneNo: '01711111111' };
  await db.collection('orders').insertOne(order);
  await say(visitor(1, { u: '/checkout/order-success/' + order._id }));
  one = await until(async () => (await read()).data.visitors.find((v) => v.order), 'the real order is found');
  assert.deepEqual([one.order, one.page, one.step], ['99001', 'Thank-you page', 5]);

  /* ---------- What does not count ---------- */
  assert.equal((await say(visitor(2), { agent: 'Googlebot/2.1' })).on, 0);
  assert.equal((await say(visitor(2), { agent: '' })).status, 200);
  for (const raw of ['', 'nonsense', '[]', 'null', '{"v":{"$gt":""},"p":"x"}', '{"v":"short","p":"short"}']) assert.equal((await say(null, { raw })).status, 200, raw);
  assert.equal((await say(null, { raw: 'x'.repeat(5000) })).status, 413, 'a long message is refused');
  assert.equal((await read()).data.now.people, 1);

  /* ---------- Private things stay out; strange text is harmless ---------- */
  await say(visitor(3, { u: '/reset-password/secret-token?phone=01712345678', s: { source: '<img src=x onerror=alert(1)>', campaign: '<b>Bold</b>' } }));
  await say(visitor(4, { u: '/order-track/99001', c: [['not-an-id', 1], [{ $ne: 1 }, 2]], a: 'lots' }));
  await say(visitor(5, { u: '/product-list', k: 'dua-bishwokosh' }));
  await say(visitor(6, { u: '/product-list', k: 'dua-bishwokosh', o: 1 }));
  await say(visitor(7));
  await say(visitor(7, { g: 1 }));
  state = (await read()).data;
  assert.deepEqual(state.visitors.map((v) => v.page).sort(), ['/reset-password', 'Dua Bishwokosh', 'Dua Bishwokosh', 'Homepage', 'Order tracking', 'Thank-you page'].sort());
  assert.deepEqual([state.now.cart, state.now.checkout], [0, 1], 'an order form on a collection page is a checkout');
  await until(async () => (await read()).data.now.people === 5, 'a closed page leaves the list after some seconds');
  state = await until(async () => { const { today } = (await read()).data; return today.visits === 6 && today; }, 'today is read again');
  assert.deepEqual([state.people, state.book, state.cart, state.checkout, state.ordered], [6, 3, 2, 2, 1]);
  assert.deepEqual(state.sources.find((row) => row.paid && row.name === 'Facebook').campaigns.map((row) => [row.name, row.ordered]), [['Productive Muslim – Winter', 1]]);
  const kept = JSON.stringify(await visits.find().toArray());
  for (const secret of ['secret-token', '01712345678', 'Private Name', '01711111111', '10.1.0.', 'person-number', String(order._id)]) assert.ok(!kept.includes(secret), 'not kept: ' + secret);
  assert.equal(await visits.countDocuments({ startedAt: { $type: 'date' } }), 6);
  assert.ok((await visits.indexes()).some((index) => index.expireAfterSeconds === 90 * 86400), 'deleted after 90 days');

  /* ---------- Pages of today, 7 and 30 days ---------- */
  const old = (n, back, seen, step = 2) => ({ _id: 'older-visit-' + n, day: new Date(Date.now() + 6 * 36e5 - back * 864e5).toISOString().slice(0, 10), visitor: 'x' + n, step, seen, startedAt: new Date(Date.now() - back * 864e5), lastAt: new Date() });
  const author = { _id: new ObjectId(), name: 'Sample Author', slug: 'sample-author' };
  await db.collection('authors').insertOne(author);
  await visits.insertMany([
    old(1, 6, ['/product-details/sample-book-3', '/'], 5), old(2, 7, ['/product-details/sample-book-3', '/author-list/author-details/sample-author']),
    old(3, 29, ['/product-details/sample-book-3', '/blogs/blog-details/' + new ObjectId()]), old(4, 30, ['/product-details/sample-book-3']),
  ]);
  const pages = async (days, token = owner) => { const response = await fetch(base + '/api/live-visitors/pages?days=' + days, { headers: { administrator: token } }); return response.ok ? (await response.json()).data : response.status; };
  assert.equal(await pages(1, sales), 401);
  const [day, week, month, odd] = await Promise.all([pages(1), pages(7), pages(30), pages('x')]);
  const third = (data) => { const row = data.pages.find((one) => one.path === '/product-details/sample-book-3'); return row ? [row.visits, row.ordered] : null; };
  assert.deepEqual([day, week, month].map((data) => data.visits), [6, 7, 9], 'today counts as one of the days; the 31st day is out');
  assert.deepEqual([day, week, month].map(third), [null, [1, 1], [3, 1]]);
  assert.equal(odd.days, 1);
  const first = day.pages.find((row) => row.path === '/product-details/sample-book-1');
  assert.deepEqual([first.page, first.visits, first.ordered], [book.name, 1, 1], 'opened twice in a visit is one');
  assert.ok(month.pages.some((row) => row.page === 'Author: Sample Author') && month.pages.some((row) => row.page === 'Blog post'));

  /* ---------- A flood from one address ---------- */
  for (let batch = 0; batch < 13; batch++) await Promise.all(Array.from({ length: 100 }, (_, i) => say(visitor('flood-' + batch + '-' + i), { address: '10.9.9.9' })));
  assert.ok((await read()).data.now.people <= 5 + 200, 'at most 200 new visits a minute from one address');
  assert.equal((await say(visitor(8))).on, 1, 'others are still heard');

  /* ---------- The page ---------- */
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const open = async (token, viewport) => {
    const context = await browser.newContext({ viewport });
    await context.addInitScript((value) => localStorage.setItem('co_admin_token', value), token);
    const page = await context.newPage();
    page.problems = [];
    page.on('pageerror', (error) => page.problems.push(error.message));
    page.on('dialog', (dialog) => { page.problems.push('dialog ' + dialog.message()); dialog.dismiss(); });
    await page.goto(base + '/upload/static/live-visitors.html');
    return page;
  };
  const [page, small] = await Promise.all([open(owner, { width: 1280, height: 900 }), open(owner, { width: 390, height: 844 })]);
  await Promise.all([page, small].map((p) => p.locator('.person').first().waitFor()));
  assert.equal(await page.locator('.people img, .sources b').count(), 0, 'text from an address is never page code');
  assert.equal(await page.locator('#navLiveVisitors[aria-current]').count(), 1);
  assert.ok(await small.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.sources .scroll').scrollWidth <= document.querySelector('.sources .scroll').clientWidth + 1), 'fits a phone');
  // The bars of the last half hour: with the mouse, the keys and a finger.
  assert.equal(await page.locator('#bars > span').count(), 30);
  await page.waitForFunction(() => document.querySelector('#bars > span:last-child i').offsetHeight > 60);
  await page.locator('#bars').hover({ position: { x: 4, y: 40 } });
  await page.locator('#tip', { hasText: '29 min ago' }).waitFor();
  await page.mouse.move(5, 5);
  await page.locator('#tip').waitFor({ state: 'hidden' });
  await page.locator('#bars').focus();
  await page.keyboard.press('ArrowLeft');
  await page.locator('#tip', { hasText: 'This minute' }).waitFor();
  await page.keyboard.press('ArrowLeft');
  await page.locator('#tip', { hasText: '1 min ago' }).waitFor();
  assert.match(await page.locator('#bars').getAttribute('aria-valuetext'), /^\d+ (person|people), 1 min ago, \d/);
  await page.keyboard.press('Escape');
  await small.locator('#bars > span').last().click();
  const tip = await small.locator('#tip').boundingBox();
  assert.ok(tip.x >= 0 && tip.x + tip.width <= 390, 'the note stays on the screen');
  await page.locator('[data-days="0"]').click();
  await page.locator('#pages-foot', { hasText: 'in the last 30 minutes' }).waitFor({ timeout: 5000 });
  const listed = () => page.locator('#pages tr').count();
  await page.locator('#pages a').first().waitFor();
  await page.locator('[data-days="30"]').click();
  await page.locator('#pages', { hasText: 'Author: Sample Author' }).waitFor({ timeout: 5000 });
  const every = await listed();
  await page.locator('#find').fill('sample author');
  assert.equal(await listed(), 1);
  await page.locator('#find').fill('');
  assert.equal(await listed(), every);
  await page.locator('[data-days="1"]').click();
  assert.equal(await page.locator('#pages', { hasText: 'Author: Sample Author' }).count(), 0);
  await say(visitor(9, { u: '/product-details/sample-book-2', c: line, a: 700 }));
  await page.locator('.person', { hasText: '2 books' }).waitFor({ timeout: 8000 });
  if (shots) await Promise.all([page.screenshot({ path: path.join(shots, 'live-1280.png') }), small.screenshot({ path: path.join(shots, 'live-390.png'), fullPage: true })]);

  // A server that does not know the half hour yet: the rest of the page works.
  await small.route('**/api/live-visitors', async (route) => { const response = await route.fetch(); const body = await response.json(); delete body.data.halfHour; await route.fulfill({ response, json: body }); });
  await small.locator('#half').waitFor({ state: 'hidden', timeout: 8000 });
  await small.unroute('**/api/live-visitors');
  await small.locator('#half').waitFor({ timeout: 8000 });

  /* ---------- No connection, then the switch ---------- */
  await small.route('**/api/live-visitors', (route) => route.abort());
  await small.locator('#problem').waitFor({ timeout: 8000 });
  await small.unroute('**/api/live-visitors');
  await small.locator('#problem').waitFor({ state: 'hidden', timeout: 8000 });
  await page.locator('#toggle').click();
  await page.locator('#ask-no').click();
  assert.equal((await say(visitor(8))).on, 1);
  await page.locator('#toggle').click();
  await page.locator('#ask-yes').click();
  await page.getByText('Counting is off', { exact: true }).waitFor();
  assert.equal((await say(visitor(8))).on, 0, 'browsers are told to stop');
  assert.equal((await db.collection('livevisitorsettings').findOne()).on, false, 'remembered over a restart');
  await page.locator('#toggle').click();
  await page.getByText('Counting is on', { exact: true }).waitFor();
  assert.equal((await say(visitor(8))).on, 1);
  assert.deepEqual([...page.problems, ...small.problems], []);
  await separate;
  console.log('Live Visitors checks passed: access, path to a real order, robots, privacy, floods, the last half hour, the page, the switch.');
  await browser.close();
  process.exit(0);
})().catch((error) => { console.error(error); process.exit(1); });
