// Customer Journeys: the steps of single visitors, the filters, the numbers of all, and the page.
// Uses the sample preview (scripts/preview-profit-dashboard.cjs) on its own port and database.
//   NODE_PATH=<folder with playwright> node scripts/check-customer-journeys.cjs [folder for screenshots]
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const { MongoClient, ObjectId } = require(root + '/api/node_modules/mongodb');
const { chromium } = require('playwright');

const port = 3069, mongoPort = 27069, base = 'http://localhost:' + port, shots = process.argv[2];
const PHONE = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36';
const preview = spawn(process.execPath, [root + '/scripts/preview-profit-dashboard.cjs'], {
  env: { ...process.env, PORT: port, PREVIEW_MONGO_PORT: mongoPort, PREVIEW_ORDER_S: 0, PREVIEW_PEOPLE: 0 }, stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
process.on('exit', () => preview.exitCode === null && preview.kill('SIGTERM'));
setTimeout(() => { console.error('Stopped: the checks took longer than 80 seconds'); process.exit(1); }, 80000).unref();
const until = async (check, label, ms = 12000) => {
  for (const end = Date.now() + ms; ; await new Promise((resolve) => setTimeout(resolve, 100))) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error('Timed out: ' + label);
  }
};

(async () => {
  await new Promise((resolve, reject) => {
    preview.stdout.on('data', (text) => String(text).includes('Open http') && resolve());
    preview.once('exit', (code) => reject(new Error('Preview stopped: ' + code)));
  });
  const client = await new MongoClient('mongodb://127.0.0.1:' + mongoPort + '/profit_preview').connect(), db = client.db();
  const visits = db.collection('shopvisits');
  const [A, B, C] = await Promise.all([1, 2, 3].map((n) => db.collection('products').findOne({ slug: 'sample-book-' + n })));
  const signIn = async (role) => (await (await fetch(base + '/preview' + (role ? '?role=' + role : ''))).text()).match(/token","([^"]+)"/)[1];
  const owner = await signIn(), sales = await signIn('salesman');
  const ask = async (url, token = owner) => { const response = await fetch(base + '/api/live-visitors/journeys' + url, { headers: token ? { administrator: token } : {} }); return response.ok ? (await response.json()).data : response.status; };
  const list = (query = {}) => ask('?' + new URLSearchParams(query));
  let ip = 1;
  const say = async (n, message, agent = PHONE) => {
    const response = await fetch(base + '/api/live-visitors/here', {
      method: 'POST', headers: { 'Content-Type': 'text/plain', 'User-Agent': agent, 'X-Forwarded-For': '10.3.0.' + (ip++ % 250) },
      body: JSON.stringify({ v: 'journey-visit-' + n, p: 'journey-person-' + n, u: '/', s: { source: 'direct' }, j: 1, c: [], a: 0, ...message }),
    });
    assert.equal(response.status, 200);
  };
  const line = (book, quantity = 1) => [String(book._id), quantity];
  const bookPage = (n) => '/product-details/sample-book-' + n;
  const kinds = (visit) => visit.steps.map((step) => step.kind).join('');
  const find = async (n) => (await ask('/person/journey-visit-' + n)).visits.find((visit) => visit.id === 'journey-visit-' + n);

  /* ---------- Who may read ---------- */
  for (const url of ['', '/summary?days=1', '/person/journey-visit-1']) {
    assert.equal(await ask(url, ''), 401);
    assert.equal(await ask(url, sales), 401, 'not for sales staff');
  }
  assert.deepEqual([(await list()).total, (await ask('/summary?days=1')).visits], [0, 0]);

  /* ---------- An ad, a book, more books, a mistake, an order ---------- */
  const ad = { s: { source: 'fb', medium: 'cpc', campaign: '120001', ad: 'Winter video' } };
  const place = async (total) => { const order = { _id: new ObjectId(), orderId: String(88000 + ip), createdAt: new Date(), orderStatus: 1, orderFrom: 'Website', grandTotal: total, orderedItems: [{ _id: A._id, name: A.name, quantity: 1 }, { _id: B._id, name: B.name, quantity: 2 }] }; await db.collection('orders').insertOne(order); return order; };
  await say(1, { ...ad, u: bookPage(1) });
  await say(1, { u: bookPage(1), c: [line(A)] });
  await say(1, { u: bookPage(2), c: [line(A)], e: [['l', B.name, 300]] });
  await say(1, { u: bookPage(2), c: [line(A), line(B, 2)] });
  await say(1, { u: '/product-list', c: [line(A), line(B, 2)], e: [['s', 'দোয়া 01712345678 me@mail.com', 0]] });
  await say(1, { u: bookPage(3), c: [line(A), line(B, 2)] });
  await say(1, { u: '/checkout', c: [line(A), line(B, 2), line(C)] }); // "Order now" puts the book in the cart and opens checkout
  await say(1, { u: '/checkout', c: [line(A), line(B, 2)], e: [['i', '', 900], ['e', 'phone,address', 100]] }); // takes one out again
  await say(1, { u: '/checkout', c: [line(A), line(B, 2)], e: [['d', '', 200], ['o', '', 100]] });
  const order = await place(760);
  await say(1, { u: '/checkout', c: [] }); // the shop empties the cart
  await say(1, { u: '/checkout/order-success/' + order._id, c: [] });
  const one = await until(async () => { const visit = await find(1); return visit.order && visit; }, 'the order is found');
  // Book, cart; second book, look inside, cart; search; third book, cart, checkout; one out; mistake; order.
  assert.equal(kinds(one).replace(/r/, ''), 'papl' + 'aps' + 'pap' + 'ie' + 'do' + 'pb', 'every step, in order');
  assert.equal(kinds(one).match(/r/g).length, 1, 'the emptied cart of an order is not taken out by the shopper');
  assert.deepEqual([one.source, one.paid, one.campaign, one.ad, one.end, one.nth, one.of], ['Facebook', true, 'Productive Muslim – Winter', 'Winter video', 'ordered', 1, 1]);
  assert.deepEqual(one.order, { number: order.orderId, total: 760, books: [{ name: A.name, quantity: 1 }, { name: B.name, quantity: 2 }] });
  assert.deepEqual(one.steps.filter((step) => step.kind === 'a').map((step) => [step.name, step.quantity, step.path]), [[A.name, 1, bookPage(1)], [B.name, 2, bookPage(2)], [C.name, 1, bookPage(3)]]);
  assert.equal(one.steps.find((step) => step.kind === 's').name, 'দোয়া', 'no phone number or email in search words');
  assert.ok(one.steps.every((step, index) => !index || step.at >= one.steps[index - 1].at));

  /* ---------- The same person comes back, and never buys ---------- */
  await say(2, { p: 'journey-person-1', u: '/', s: { source: 'google.com', medium: 'referral' }, c: [line(A)] });
  await say(2, { p: 'journey-person-1', u: '/checkout', c: [line(A)] });
  await say(2, { p: 'journey-person-1', u: '/checkout', c: [line(A)], e: [['w', '', 100]], g: 1 }); // the last words of a page that closes
  const both = await ask('/person/journey-visit-2');
  assert.deepEqual(both.visits.map((visit) => [visit.id, visit.nth, visit.of, visit.end]), [['journey-visit-1', 1, 2, 'ordered'], ['journey-visit-2', 2, 2, 'checkout']]);
  assert.equal(kinds(both.visits[1]), 'phpw');

  /* ---------- Other ways ---------- */
  // A search on a page that was just loaded, and a book put in the cart as the page closes.
  await say(9, { u: bookPage(1), s: { source: 'bing.com' } });
  await say(9, { u: bookPage(1), c: [line(A)], g: 1 });
  await say(9, { u: '/product-list', t: 3100, c: [line(A)], e: [['s', 'sahabi', 2500]] });
  assert.equal(kinds(await find(9)), 'paps');
  await visits.deleteOne({ _id: 'journey-visit-9' });
  await say(3, { u: bookPage(1), s: { source: 'direct' } }, PHONE + ' musical_ly_2024 BytedanceWebview'); // TikTok's own browser says nothing else
  await say(3, { u: bookPage(1), c: [line(A)] }, PHONE);
  await say(3, { u: '/product-list', c: [line(A)] });
  await say(3, { u: bookPage(2), c: [line(A)] });
  await say(4, { u: '/', s: { source: 'tiktok', medium: 'cpc' } });
  await say(5, { u: '/product-list', k: 'dua-bishwokosh', s: { source: 'ig', medium: 'paid' } });
  await say(5, { u: '/product-list', k: 'dua-bishwokosh', o: 1, e: [['i', '', 0]] });
  await say(5, { u: '/product-list', k: 'dua-bishwokosh', o: 1, e: [['d', '', 60], ['o', '', 50], ['x', '500', 10]] });
  await say(6, { u: bookPage(1), c: [] });
  await say(6, { u: bookPage(1), c: [line(A)] });
  // Nonsense, code, and the same message twice.
  await say(7, { u: '/', e: [['z', 'x'], ['b', '99999'], ['p', '/secret'], [{ $gt: 1 }], 'e', ['s', '<img src=x onerror=alert(1)>', -5], ['s', { a: 1 }, 'x'], ['e', '$where,phone;drop', 0]] });
  await say(7, { u: '/', e: [['t', '', 1000]] });
  await say(7, { u: '/', e: [['t', '', 1100]] });
  assert.deepEqual((await find(3)).source, 'TikTok');
  assert.equal(kinds(await find(5)), 'pfidox');
  // Words still being typed are one search; one that finds nothing is told apart.
  await say(10, { u: bookPage(1), s: { source: 'bing.com' } });
  await say(10, { u: bookPage(1), e: [['s', 'prod', 4000], ['s', 'Productive', 3000], ['s', 'produc', 2000]] });
  await say(10, { u: bookPage(2), e: [['n', 'Atomic Habits', 400], ['n', '01712345678', 300]] });
  await say(10, { u: bookPage(2), c: [line(B)] });
  const ten = await find(10);
  assert.deepEqual([kinds(ten), ten.steps.filter((step) => 'sn'.includes(step.kind)).map((step) => step.name)], ['pspna', ['Productive', 'Atomic Habits']]);
  const kept = await visits.findOne({ _id: 'journey-visit-10' });
  assert.deepEqual(kept.searches, [{ w: 'productive', n: 0, d: 1 }, { w: 'atomic habits', n: 1, d: 2 }]);
  assert.deepEqual(kept.did, ['several', 'search']);
  assert.equal((await list({ search: 'ATOMIC habits' })).total, 1);
  assert.deepEqual((await visits.findOne({ _id: 'journey-visit-1' })).did, [], 'what came after the first book in the cart does not count');
  await visits.deleteOne({ _id: 'journey-visit-10' });
  const seven = kinds(await find(7));
  assert.ok(!/[bz]/.test(seven) && seven.match(/p/g).length === 1 && seven.match(/t/g).length === 1, seven);
  // Older rows have no steps.
  const day = new Date(Date.now() + 6 * 36e5 - 2 * 864e5).toISOString().slice(0, 10);
  await visits.insertOne({ _id: 'older-visit-1', day, visitor: 'older', source: 'Google', paid: false, campaign: '', phone: false, entry: '/', step: 2, pages: 2, seen: ['/', bookPage(1)], startedAt: new Date(Date.now() - 2 * 864e5), lastAt: new Date(Date.now() - 2 * 864e5 + 60000) });
  const old = (await list({ days: 7, source: 'Google', paid: 0 })).visits.find((visit) => visit.id === 'older-visit-1');
  assert.deepEqual([old.rough, kinds(old)], [true, 'pp']);

  /* ---------- Filters ---------- */
  const ids = async (query) => (await list(query)).visits.map((visit) => visit.id.replace('journey-visit-', '')).sort().join();
  const table = [
    [{}, '1,2,3,4,5,6,7'], [{ source: 'Facebook', paid: 1 }, '1'], [{ source: 'Facebook', paid: 0 }, ''], [{ first: 'book' }, '1,3,6'], [{ first: 'home' }, '2,4,7'], [{ first: 'landing' }, '5'], [{ first: 'other' }, ''],
    [{ end: 'ordered' }, '1'], [{ end: 'checkout' }, '2,5'], [{ end: 'cart' }, '3,6'], [{ end: 'once' }, '4,7'], [{ end: 'looked' }, ''],
    [{ after: 'added' }, '1'], [{ after: 'looked' }, '3'], [{ after: 'left' }, '6'], [{ after: 'kept' }, '2'], [{ stuck: 'failed' }, '5'], [{ stuck: 'opened' }, '2'], [{ mistake: 'phone' }, '1'], [{ asked: 1 }, '2,7'],
    [{ page: bookPage(2) }, '1,3'], [{ entry: bookPage(1), end: 'cart' }, '3,6'],
    [{ end: { $ne: 1 }, first: '$where', source: '' }, '1,2,3,4,5,6,7'], // unknown words are left out
  ];
  for (const [query, expected] of table) assert.equal(await ids(query), expected, JSON.stringify(query));
  assert.equal((await fetch(base + '/api/live-visitors/journeys?source[$ne]=1&page[$gt]=&before[]=x&end[$ne]=a', { headers: { administrator: owner } })).status, 200);

  /* ---------- The numbers of all agree with the lists ---------- */
  const all = await until(async () => { const data = await ask('/summary?days=1'); return data.visits === 7 && data; }, 'today is counted again', 20000);
  assert.deepEqual(all.ends, { once: 2, looked: 0, cart: 2, checkout: 2, ordered: 1 });
  assert.equal(all.flow.reduce((sum, cell) => sum + cell.visits, 0), 7);
  for (const cell of all.flow) assert.equal((await list({ source: cell.source, paid: cell.paid ? 1 : 0, first: cell.first, end: cell.end })).total, cell.visits, JSON.stringify(cell));
  assert.deepEqual(all.after.map((row) => [row.key, row.visits, row.checkout, row.ordered]), [['added', 1, 1, 1], ['looked', 1, 0, 0], ['left', 1, 0, 0], ['kept', 1, 1, 0]]);
  assert.deepEqual(all.stuck, [{ key: 'opened', visits: 1 }, { key: 'failed', visits: 1 }]);
  assert.deepEqual(all.mistakes.map((row) => [row.box, row.visits]), [['address', 1], ['phone', 1]]);
  assert.deepEqual([all.asked, all.again, all.once], [{ visits: 2, ordered: 0 }, { people: 1, ordered: 1 }, { people: 5, ordered: 0 }]);
  const bookA = all.books.find((row) => row.name === A.name);
  assert.deepEqual([bookA.opened, bookA.added, bookA.ordered, bookA.path], [3, 3, 1, bookPage(1)], 'opened by address and added by number are one book');
  assert.deepEqual(all.findings.map((row) => row.key), ['failed'], 'an error is always shown; shares need more visits');

  /* ---------- Many visits: pages of the list, suggestions ---------- */
  const now = Date.now(), many = [];
  for (let n = 0; n < 200; n++) {
    const end = n % 10 < 4 ? 2 : n % 10 < 7 ? 3 : n % 10 < 9 ? 4 : 5; // 80 looked, 60 cart, 40 checkout, 20 ordered
    many.push({ _id: 'many-' + n, day, visitor: 'many' + n, source: 'Source ' + (n % 11), paid: false, campaign: '', phone: true, entry: n % 2 ? bookPage(4) : '/', step: end, pages: n % 2 ? 1 : 3, seen: n % 2 ? [bookPage(4)] : ['/', bookPage(5)], startedAt: new Date(now - 2 * 864e5 - (n >> 1) * 1000), lastAt: new Date(now - 2 * 864e5), trail: [[0, 'p', '/']], added: end > 2 && !(n % 2) ? [String((await db.collection('products').findOne({ slug: 'sample-book-5' }))._id)] : [], after: end > 2 ? 'direct' : '', stuck: end === 4 ? 'mistake' : '', mistakes: end === 4 ? ['phone'] : [] });
  }
  await visits.insertMany(many);
  const seen = [];
  for (let next = '', turn = 0; turn === 0 || next; turn++) {
    const part = await list({ days: 7, ...(next ? { before: next } : {}) });
    if (!turn) assert.equal(part.total, 208);
    seen.push(...part.visits.map((visit) => visit.id)); next = part.next;
  }
  assert.deepEqual([seen.length, new Set(seen).size], [208, 208], 'no visit twice, none missing, also when many began in the same second');
  const week = await ask('/summary?days=7');
  assert.equal(new Set(week.flow.map((cell) => cell.source + cell.paid)).size, 7, 'small sources together');
  assert.deepEqual(week.findings.map((row) => [row.key, row.count, row.of]).slice(0, 4).sort(), [['cart', 62, 125], ['checkout', 42, 63], ['failed', 1, 63], ['mistake', 41, 63]]);
  const weak = week.findings.find((row) => row.key === 'book');
  assert.deepEqual([weak.filter.page, weak.of], [bookPage(4), 100]);
  for (const row of week.findings.filter((one) => one.filter.end)) assert.equal((await list({ days: 7, ...row.filter })).total, row.count);

  /* ---------- Ads, searches, buyers ---------- */
  const extra = [];
  const put = (count, row) => { for (let n = 0; n < count; n++) extra.push({ _id: 'extra-' + extra.length, day, visitor: 'extra' + extra.length, source: 'Facebook', paid: true, campaign: '120001', phone: true, entry: bookPage(6), pages: 2, seen: [bookPage(6)], startedAt: new Date(now - 3 * 864e5), lastAt: new Date(now - 3 * 864e5), trail: [[0, 'p', bookPage(6)]], step: 2, did: [], searches: [], ...row }); };
  put(80, { ad: 'Video' }); put(25, { ad: 'Video', step: 5, did: ['inside'] }); put(15, { ad: 'Photo', source: 'Instagram', campaign: 'Productive Muslim – Winter', step: 3, did: ['inside'] });
  put(116, { campaign: 'Weak <img src=x onerror=alert(1)>' }); put(4, { campaign: 'Weak <img src=x onerror=alert(1)>', step: 3 });
  put(6, { source: 'TikTok', campaign: '', searches: [{ w: 'atomic habits', n: 1, d: 0 }] }); put(3, { source: 'Google', paid: false, campaign: '', searches: [{ w: 'দোয়া', n: 0, d: 2 }], step: 5 });
  await visits.insertMany(extra);
  await db.collection('shopvisits').updateMany({ _id: /^many-/ }, { $set: { did: ['computer'] } });
  preview.kill('SIGUSR2'); // forgets the shared answers
  const more = await until(async () => { const data = await ask('/summary?days=7'); return data.visits === 208 + extra.length && data; }, 'the week is counted again');
  const winter = more.ads.find((row) => row.name === 'Productive Muslim – Winter');
  assert.deepEqual([winter.sources, winter.visits, winter.cart, winter.ordered, winter.ads.map((row) => [row.name, row.visits])], [['Facebook', 'Instagram'], 121, 41, 26, [['Video', 105], ['Photo', 15], ['Winter video', 1]]], 'number and name, Facebook and Instagram are one campaign');
  const poor = more.ads.find((row) => row.name.startsWith('Weak'));
  assert.deepEqual([poor.weak, winter.weak, poor.once, poor.ads], [true, false, 0, []]);
  for (const row of more.ads.flatMap((one) => [one, ...one.ads])) assert.equal((await list({ days: 7, ...row.filter })).total, row.visits, JSON.stringify(row.filter));
  const habits = more.searches.find((row) => row.name === 'atomic habits'), dua = more.searches.find((row) => row.name === 'দোয়া');
  assert.deepEqual([habits, dua], [{ name: 'atomic habits', visits: 6, none: 6, opened: 0, added: 0, ordered: 0 }, { name: 'দোয়া', visits: 4, none: 0, opened: 4, added: 4, ordered: 4 }]);
  for (const row of more.searches) assert.equal((await list({ days: 7, search: row.name })).total, row.visits);
  const inside = more.buyers.did.find((row) => row.key === 'inside'), computer = more.buyers.did.find((row) => row.key === 'computer');
  assert.deepEqual([more.buyers.buyers, inside.buyers, inside.others, inside.sure, computer.sure], [49, 25, 15, true, false]);
  assert.equal((await list({ days: 7, did: 'inside' })).total, 40);
  for (const key of ['search', 'ad']) assert.ok(more.findings.some((row) => row.key === key), key);

  /* ---------- The page ---------- */
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const open = async (viewport, hash = '') => {
    const context = await browser.newContext({ viewport });
    await context.addInitScript((value) => localStorage.setItem('co_admin_token', value), owner);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.problems = [];
    page.on('pageerror', (error) => page.problems.push(error.message));
    page.on('dialog', (dialog) => { page.problems.push('dialog ' + dialog.message()); dialog.dismiss(); });
    await page.goto(base + '/upload/static/customer-journeys.html' + hash);
    return page;
  };
  const [page, small, linked] = await Promise.all([open({ width: 1360, height: 900 }), open({ width: 390, height: 844 }), open({ width: 1280, height: 900 }, '#visit=journey-visit-2')]);
  await Promise.all([page, small].map((p) => p.locator('.visit').nth(6).waitFor()));
  assert.equal(await page.locator('#navCustomerJourneys[aria-current]').count(), 1);
  assert.equal(await page.locator('.node').count(), await page.evaluate(() => new Set([...document.querySelectorAll('.node')].map((n) => n.dataset.column + n.dataset.key)).size));
  // Click, keyboard and menu do the same.
  const node = (p, column, key) => p.locator(`.node[data-column="${column}"][data-key="${key}"]`);
  const shown = (p) => p.locator('.visit').count();
  await node(page, 'end', 'checkout').click();
  await until(async () => (await shown(page)) === 2, 'only checkout visits');
  assert.equal(await page.locator('#f-end').inputValue(), 'checkout');
  await node(page, 'source', 'Instagram|1').focus();
  await page.keyboard.press('Enter');
  await until(async () => (await shown(page)) === 1, 'Instagram and checkout');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'Instagram|1', 'the keyboard keeps its place');
  await page.locator('.visit > button').click();
  await page.locator('.story', { hasText: 'The order did not go through (error 500)' }).waitFor();
  await page.locator('#f-source').selectOption('');
  await page.locator('#f-end').selectOption('ordered');
  const row = page.locator('.visit', { hasText: 'Winter video' });
  await row.locator('> button').click();
  for (const words of ['Pressed Order, but these boxes were not right: phone number, address', 'Searched for “দোয়া”', 'Read the sample pages of', 'out of the cart', 'for ৳760']) await row.locator('.story', { hasText: words }).waitFor();
  await row.locator('[data-whole]').click();
  await row.locator('h3', { hasText: 'Visit 2: Google' }).waitFor();
  if (shots) await page.screenshot({ path: path.join(shots, 'journeys-story.png'), fullPage: true });
  // Text from outside is never page code.
  await page.locator('#f-end').selectOption('once');
  await page.locator('.visit', { hasText: 'Mistake in form' }).locator('> button').click();
  assert.equal(await page.locator('main img').count(), 0);
  // While somebody reads, new visits wait behind a button.
  await page.locator('#f-end').selectOption('');
  await page.locator('.visit').nth(6).waitFor();
  await page.locator('.visit > button').first().click();
  await say(8, { u: '/offers' });
  await page.locator('#new', { hasText: 'Show 1 new visit' }).waitFor({ timeout: 20000 });
  await page.locator('#new').click();
  await until(async () => (await shown(page)) === 8, 'the new visit is listed');
  // What to improve, and back to the visits behind a number.
  await page.locator('#period [data-value="7"]').click();
  await page.locator('#view [data-value="improve"]').click();
  await page.locator('#findings li', { hasText: 'never opened checkout' }).waitFor();
  await page.locator('#did button', { hasText: 'Read the sample pages' }).waitFor();
  assert.ok((await page.locator('#did button').first().innerText()).includes('63% of those who did this ordered'));
  await page.locator('#tbody .low', { hasText: '4' }).first().waitFor();
  await page.locator('#tbody tr.sub button', { hasText: 'Photo' }).click();
  await until(async () => (await page.locator('#count').textContent()) === '15 visits like this', 'the visits of one ad');
  await page.locator('#view [data-value="improve"]').click();
  await page.locator('#table [data-value="searches"]').click();
  await page.locator('#missing').click();
  assert.deepEqual(await page.locator('#tbody button').allTextContents(), ['atomic habits']);
  if (shots) await page.screenshot({ path: path.join(shots, 'improve.png'), fullPage: true });
  await page.locator('#tbody button').click();
  await until(async () => (await page.locator('#count').textContent()) === '6 visits like this', 'the visits with this search');
  await page.locator('#view [data-value="improve"]').click();
  await page.locator('#table [data-value="books"]').click();
  await page.locator('#tbody button', { hasText: A.name }).first().waitFor();
  await page.locator('#stuck button', { hasText: 'Had a mistake in the form' }).click();
  await until(async () => (await page.locator('#count').textContent()) === '40 visits like this', 'the visits behind the bar');
  await page.locator('#more').click();
  await until(async () => (await shown(page)) === 40, 'older visits');
  await page.locator('#f-extra').click();
  await until(async () => (await page.locator('#count').textContent()) === 209 + extra.length + ' visits', 'the filter is removed');
  await linked.locator('#one h3', { hasText: 'Visit 1: Facebook ad' }).waitFor();
  await linked.locator('#one-close').click();
  assert.equal(await linked.locator('#one').isVisible(), false);
  // Phone.
  const fits = () => small.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  assert.ok(await fits());
  assert.equal(await small.locator('.node .name', { hasText: '…' }).count(), 0, 'names are not cut off');
  await small.locator('.visit > button').nth(6).click();
  if (shots) await small.screenshot({ path: path.join(shots, 'journeys-390.png'), fullPage: true });
  await small.locator('#period [data-value="7"]').click();
  await small.locator('#view [data-value="improve"]').click();
  await small.locator('#findings li').nth(3).waitFor();
  for (const name of ['searches', 'books', 'entries', 'ads']) { await small.locator(`#table [data-value="${name}"]`).click(); assert.ok(await fits(), name); }
  if (shots) await small.screenshot({ path: path.join(shots, 'improve-390.png'), fullPage: true });
  // No connection, and again.
  await small.route('**/journeys**', (route) => (route.request().url().includes('/api/') ? route.abort() : route.continue()));
  await small.locator('#period [data-value="1"]').click();
  await small.locator('#problem').waitFor();
  await small.unroute('**/journeys**');
  await small.locator('#period [data-value="7"]').click();
  await small.locator('#problem').waitFor({ state: 'hidden' });
  assert.deepEqual([...page.problems, ...small.problems, ...linked.problems], []);
  console.log('Customer Journeys checks passed: steps, coming back, filters, numbers, suggestions, ads, searches, buyers, privacy, the page on computer and phone.');
  await browser.close();
  process.exit(0);
})().catch((error) => { console.error(error); process.exit(1); });
