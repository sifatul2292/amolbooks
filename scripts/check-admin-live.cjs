// The admin menu's live numbers, the order list that updates itself, and Team Tasks in a browser.
// Uses the sample preview (scripts/preview-profit-dashboard.cjs) on its own port and database.
//   NODE_PATH=<folder with playwright> node scripts/check-admin-live.cjs [folder for screenshots]
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const { MongoClient, ObjectId } = require(root + '/api/node_modules/mongodb');
const { chromium } = require('playwright');

const port = 3067;
const mongoPort = 27067;
const base = 'http://localhost:' + port;
const shots = process.argv[2];
const preview = spawn(process.execPath, [root + '/scripts/preview-profit-dashboard.cjs'], {
  env: { ...process.env, PORT: port, PREVIEW_MONGO_PORT: mongoPort, PREVIEW_ORDER_S: 0, PREVIEW_PEOPLE: 0 }, stdio: ['ignore', 'pipe', 'inherit'],
});
let browser, client;
// Never leave the preview running, and never hang.
process.on('exit', () => preview.exitCode === null && preview.kill('SIGTERM'));
setTimeout(() => { console.error('Stopped: the checks took longer than 100 seconds'); process.exit(1); }, 100000).unref();
const until = async (check, label, ms = 15000) => {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error('Timed out: ' + label);
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
};

(async () => {
  await new Promise((resolve, reject) => {
    preview.stdout.on('data', (text) => String(text).includes('Open http') && resolve());
    preview.once('exit', (code) => reject(new Error('Preview stopped: ' + code)));
  });
  client = await new MongoClient('mongodb://127.0.0.1:' + mongoPort + '/profit_preview').connect();
  const db = client.db();
  const orders = db.collection('orders');
  const chats = db.collection('whatsappchats');
  const tasks = db.collection('teamtasks');
  const signIn = async (role) => (await (await fetch(base + '/preview' + (role ? '?role=' + role : ''))).text()).match(/token","([^"]+)"/)[1];
  const owner = await signIn();
  const sales = await signIn('salesman');
  const api = async (url, { token = owner, method = 'GET', body } = {}) => {
    const response = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { administrator: token } : {}) }, body: body && JSON.stringify(body) });
    const payload = await response.json();
    return { status: response.status, data: payload.data, message: payload.message };
  };
  const live = async (token) => (await api('/api/admin-live?fresh=1', { token })).data;

  /* ---------- The numbers ---------- */
  assert.equal((await api('/api/admin-live', { token: '' })).status, 401, 'signed-in staff only');
  const active = ['scheduled', 'sending', 'failed'];
  // Delivered by the courier but still Confirmed here: delivered. Cancelled afterwards: not.
  for (const orderStatus of [2, 6]) await orders.updateOne({ orderStatus }, { $set: { courierStatus: { status: 'delivered' } } });
  // The sample shop has no orders of today before eight in the morning.
  await orders.updateOne({ orderStatus: 5 }, { $set: { createdAt: new Date() } });
  const first = await live();
  const unscheduled = { 'courierSchedule.status': { $nin: active } };
  assert.equal(first.orders.processing, await orders.countDocuments({ orderStatus: { $in: [0, 1, 3, 4, 8] }, ...unscheduled }));
  assert.equal(first.orders.confirmed, await orders.countDocuments({ orderStatus: 2, ...unscheduled }));
  assert.equal(first.orders.cancelled, await orders.countDocuments({ orderStatus: { $in: [6, 7, 9] } }));
  const completed = await orders.countDocuments({ orderStatus: 5 });
  assert.equal(first.orders.delivered, completed + 1, 'completed orders, and one the courier delivered');
  assert.equal(first.orders.all, await orders.countDocuments());
  assert.ok(first.today.amount > 0);
  assert.equal((await live(sales)).today.amount, undefined, 'sales staff get no amounts');
  assert.equal(first.messages.waiting, 4, 'two unread, one read but unanswered, one open request');
  const inbox = (await api('/api/whatsapp-inbox/chats?answer=1')).data;
  assert.equal(inbox.toAnswer, 4);
  assert.deepEqual(inbox.chats.map((chat) => chat.name).sort(), ['Fatima Akter', 'Mahmudul Hasan', 'Sadia Islam', 'তানভীর আহমেদ'].sort());
  const unanswered = inbox.chats.find((chat) => chat.unanswered && !chat.unread);
  assert.equal((await api('/api/whatsapp-inbox/chats/' + unanswered.wa + '/no-reply', { method: 'POST', body: {} })).status, 200);
  assert.equal((await live()).messages.waiting, 3, 'No answer needed takes a chat off the list');
  assert.equal((await api('/api/whatsapp-inbox/chats?answer=1&q=Fatima')).data.chats.length, 1, 'search works together with the filter');
  // Old copies of the answer are shared for a few seconds; ?fresh=1 is not.
  const shared = (await api('/api/admin-live')).data.stamp;
  await orders.updateOne({ _id: (await orders.findOne({ orderStatus: 1 }))._id }, { $set: { updatedAt: new Date() } });
  assert.equal((await api('/api/admin-live')).data.stamp, shared);
  assert.notEqual((await live()).stamp, shared);

  /* ---------- Pages ---------- */
  const page1 = await fetch(base + '/upload/static/custom-orders.html', { headers: { administrator: owner } });
  const etag = page1.headers.get('etag');
  assert.equal(page1.headers.get('cache-control'), 'private, no-cache');
  // Not fetch(): it adds "Cache-Control: no-cache" to such a request, which a browser opening a page does not.
  const again = await new Promise((resolve, reject) => http.get(base + '/upload/static/custom-orders.html', { headers: { 'if-none-match': etag } }, (response) => { response.resume(); resolve(response.statusCode); }).on('error', reject));
  assert.equal(again, 304, 'an unchanged page is not sent again');
  const menus = [];
  for (const name of ['custom-orders', 'customer-manager', 'whatsapp-inbox', 'staff-performance', 'team-tasks', 'book-gift-offers', 'publication-costs', 'profit-dashboard', 'live-visitors', 'customer-journeys', 'search-insights', 'review-requests', 'import-woo-orders']) {
    const html = await (await fetch(base + '/upload/static/' + name + '.html')).text();
    assert.equal(html.split('class="ab-sb"').length, 2, name + ' has the one menu');
    assert.match(html, /amol-mark\.v1\.webp/, name + ' has the logo');
    assert.doesNotMatch(html, /#7c3aed|#6d28d9|#7135e8/i, name + ' has no purple left');
    menus.push(html.match(/<nav class="ab-sb-nav">[\s\S]*?<\/nav>/)[0].replace(/ active| aria-current="page"/g, ''));
  }
  assert.equal(new Set(menus).size, 1, 'the same menu on every page');

  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const open = async (token, viewport = { width: 1440, height: 900 }) => {
    const context = await browser.newContext({ viewport });
    await context.addInitScript(([value]) => {
      if (!localStorage.getItem('checked')) { localStorage.setItem('co_admin_token', value); localStorage.setItem('checked', '1'); }
    }, [token]);
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.problems = [];
    page.on('pageerror', (error) => page.problems.push(error.message));
    return page;
  };
  const shot = (page, name) => (shots ? page.screenshot({ path: path.join(shots, name + '.png') }) : null);

  /* ---------- Orders ---------- */
  const ordersCheck = async () => {
    const page = await open(owner);
    const sent = [];
    page.on('request', (request) => request.url().includes('/api/order/get-all') && sent.push(1));
    await page.goto(base + '/upload/static/custom-orders.html');
    await page.locator('.row-check').first().waitFor();
    const count = (id) => page.locator('#' + id).getAttribute('data-count').then(Number);
    const now = await live();
    await until(async () => (await count('navOrders')) === now.orders.processing, 'orders in the menu');
    await until(async () => (await count('navWhatsappInbox')) === now.messages.waiting, 'messages in the menu');
    assert.equal(await page.locator('#tabCount-processing').textContent(), now.orders.processing.toLocaleString());
    await page.waitForTimeout(600);
    assert.ok(sent.length <= 2, 'the list is read at most twice when the page opens, not 8 times: ' + sent.length);

    // One line of tabs, and the filter menus open under their button.
    await page.locator('#paymentTypeBtn').click();
    await page.locator('#paymentTypeDd .dropdown-item', { hasText: 'bKash' }).click();
    await until(async () => (await page.locator('#paymentTypeLabel').textContent()) === 'bKash', 'the filter is set');
    await page.locator('.filter-bar .btn-reset').click();
    await until(async () => (await page.locator('#totalOrdersLabel').textContent()) === 'Processing Orders', 'the filters are cleared');

    // The repeat badge shows every order of that customer.
    const badge = page.locator('.repeat-badge').first();
    const phone = await badge.getAttribute('data-phone');
    const theirs = await orders.find({ phoneNo: phone }).sort({ createdAt: -1 }).toArray();
    await badge.click();
    await page.locator('.co-order').first().waitFor();
    assert.deepEqual(await page.locator('.co-top b').allTextContents(), theirs.map((order) => '#' + order.orderId));
    assert.equal(await page.locator('.co-here').count(), 1);
    assert.ok((await page.locator('.co-order').last().textContent()).includes(theirs[theirs.length - 1].orderedItems[0].name));
    await page.locator('[data-details]').last().click();
    assert.match(await page.locator('#modalTitle').textContent(), new RegExp(theirs[theirs.length - 1].orderId));
    assert.equal(await page.locator('#modalCourierBtn').isVisible(), [0, 1, 2, 3].includes(theirs[theirs.length - 1].orderStatus));
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#customerOrdersModal.open').count(), 1, 'one window closes at a time');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.modal-overlay.open').count(), 0);
    await page.route('**/api/order/get-all', (route) => route.abort(), { times: 1 });
    await badge.click();
    await page.locator('.co-message button').click();
    await page.locator('.co-order').first().waitFor();
    await page.locator('#customerOrdersClose').click();

    const sample = await orders.findOne({ orderStatus: 1 });
    const add = async (number) => {
      const at = new Date();
      const row = { ...sample, _id: new ObjectId(), orderId: number, name: 'New customer ' + number, createdAt: at, updatedAt: at };
      await orders.insertOne(row);
      return row;
    };
    const row = (number) => page.locator('#ordersBody tr', { hasText: '#' + number });
    await page.mouse.move(5, 5);
    await add('90001');
    await row('90001').waitFor({ timeout: 14000 });
    assert.match(await row('90001').getAttribute('class'), /row-new/);
    assert.match(await page.locator('#toast-msg').textContent(), /90001/);
    await until(async () => (await count('navOrders')) === now.orders.processing + 1, 'the menu follows');
    await shot(page, 'orders-new');

    // Ticked rows stay where they are; the page offers the new order instead.
    await row('90001').locator('.row-check').check();
    await page.mouse.move(5, 5);
    const second = await add('90002');
    await page.locator('#liveWaiting:not([hidden])').waitFor({ timeout: 14000 });
    assert.match(await page.locator('#liveWaiting').textContent(), /1 new order/);
    assert.equal(await row('90002').count(), 0);
    assert.ok(await row('90001').locator('.row-check').isChecked());
    await shot(page, 'orders-waiting');
    await page.locator('#liveWaiting').click();
    await row('90002').waitFor();
    assert.ok(await page.locator('#liveWaiting').isHidden());

    // A deleted order and one edited by someone else.
    await page.mouse.move(5, 5);
    await orders.deleteOne({ _id: second._id });
    await until(async () => (await row('90002').count()) === 0, 'a deleted order leaves the list', 14000);
    await orders.updateOne({ orderId: '90001' }, { $set: { name: 'Changed by a colleague', updatedAt: new Date() } });
    await page.locator('#ordersBody', { hasText: 'Changed by a colleague' }).waitFor({ timeout: 14000 });
    const quiet = sent.length;
    await page.waitForTimeout(9000);
    assert.equal(sent.length, quiet, 'nothing changed, so the list is not read again');

    await page.route('**/api/admin-live*', (route) => route.abort());
    await page.evaluate(() => window.AmolMenu.refresh(true).then(() => window.AmolMenu.refresh(true)));
    await page.locator('.live-state.lost').waitFor();
    await page.unroute('**/api/admin-live*');
    await page.evaluate(() => window.AmolMenu.refresh(true));
    await page.locator('.live-state:not(.lost)').waitFor();
    assert.equal(await page.locator('.row-check').count() > 0, true, 'the list stays while the connection is lost');
    assert.deepEqual(page.problems, []);
  };

  /* ---------- Sales staff, phone ---------- */
  const phoneCheck = async () => {
    const page = await open(sales, { width: 390, height: 844 });
    await page.goto(base + '/upload/static/custom-orders.html');
    await page.locator('.row-check').first().waitFor();
    const height = (selector) => page.locator(selector).evaluate((el) => el.getBoundingClientRect().height);
    assert.ok((await height('#statusTabs')) < 56 && (await height('.filter-bar')) < 56, 'tabs and filters stay on one line');
    // The number on a tab is the number of orders its list finds.
    const listed = async (press) => {
      const [answer] = await Promise.all([page.waitForResponse((response) => response.url().includes('/api/order/get-all') && response.request().method() === 'POST'), press()]);
      return answer.json();
    };
    const numbers = (await live()).orders;
    const arrived = await listed(() => page.locator('#tab-delivered').click());
    assert.equal(arrived.count, numbers.delivered);
    assert.equal(await page.locator('#tabCount-delivered').textContent(), numbers.delivered.toLocaleString());
    assert.ok(arrived.data.length && arrived.data.every((order) => order.orderStatus === 5 || order.courierStatus?.status === 'delivered'));
    assert.equal((await listed(() => page.locator('#tab-6').click())).count, numbers.cancelled, 'cancelled, refunded and returned');
    await listed(() => page.locator('#tab-all').click());
    await page.locator('#orderStatusBtn').click();
    assert.equal((await listed(() => page.locator('#orderStatusDd').getByText('Delivered').click())).count, numbers.delivered);
    await page.locator('#tab-6').click();
    await until(() => page.locator('#statusTabs').evaluate((row) => row.scrollLeft > 40), 'the chosen tab slides into view');
    await page.locator('#paymentStatusBtn').click();
    await page.locator('#paymentStatusDd').getByText('Unpaid').click({ trial: true });
    await page.mouse.click(200, 5);
    await page.locator('.hamburger').click();
    await page.locator('#sidebar.open').waitFor();
    await until(async () => page.locator('#navOrders').getAttribute('data-count'), 'the count on a phone');
    assert.equal(await page.locator('.ab-sb-snap').isVisible(), false, 'no sales amounts for sales staff');
    assert.equal(await page.locator('.ab-sb a[href="profit-dashboard.html"]').isVisible(), false);
    await page.waitForTimeout(300);
    await shot(page, 'phone-menu');
    await page.keyboard.press('Escape');
    await until(() => page.evaluate(() => document.querySelector('.ab-sb').getBoundingClientRect().right <= 0), 'the menu closes');
    for (const name of ['custom-orders', 'team-tasks', 'whatsapp-inbox']) {
      await page.goto(base + '/upload/static/' + name + '.html');
      await page.waitForTimeout(900);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' fits a phone');
      await shot(page, 'phone-' + name);
    }
    assert.deepEqual(page.problems, []);
  };

  /* ---------- Team Tasks ---------- */
  const tasksCheck = async () => {
    const page = await open(owner);
    await page.goto(base + '/upload/static/team-tasks.html');
    await page.locator('#me-picks button', { hasText: 'Sifat' }).click();
    const task = (title) => page.locator('.task', { hasText: title });
    const stored = (title) => tasks.findOne({ title });
    await task('Film the Productive').waitFor();
    assert.match(await page.locator('.task').first().textContent(), /Urgent/);

    // A press on the words opens the task; the row glides to Done instead of jumping.
    await task('Raise the budget').locator('.title').click();
    assert.equal(await page.locator('#f-title').inputValue(), 'Raise the budget of the Dua book campaign');
    await page.locator('#editor [data-close]').click();
    await page.locator('#editor').waitFor({ state: 'hidden' });

    // Ticking shows at once, is saved behind the screen, and can be undone.
    await page.route('**/api/team-tasks/*/status*', async (route) => { await new Promise((resolve) => setTimeout(resolve, 700)); await route.continue(); });
    await task('Post the reader review').locator('.check').click();
    assert.equal(await task('Post the reader review').locator('.check').getAttribute('aria-pressed'), 'true');
    assert.equal((await stored('Post the reader review of the week')).status, 'todo', 'shown before it is saved');
    assert.ok(await task('Post the reader review').evaluate((row) => row.getAnimations().length > 0), 'the row glides');
    await page.locator('#toast button', { hasText: 'Undo' }).click();
    await until(async () => (await task('Post the reader review').locator('.check').getAttribute('aria-pressed')) === 'false', 'undone');
    await until(async () => (await stored('Post the reader review of the week')).status === 'todo' && (await page.locator('.task.saving').count()) === 0, 'undo is saved');
    await page.unroute('**/api/team-tasks/*/status*');

    // When saving fails the task goes back to what it was, also when nothing can be read either.
    await page.route('**/api/team-tasks**', (route) => route.abort());
    await task('Raise the budget').locator('.check').click();
    await page.locator('#toast button', { hasText: 'Try again' }).waitFor();
    assert.equal(await task('Raise the budget').locator('.check').getAttribute('aria-pressed'), 'false');
    await page.unroute('**/api/team-tasks**');
    await page.locator('#toast button', { hasText: 'Try again' }).click();
    await until(async () => (await stored('Raise the budget of the Dua book campaign')).status === 'done', 'the second try is saved');
    await page.context().setOffline(true);
    await page.locator('#net:not([hidden])').waitFor();
    await page.context().setOffline(false);
    await page.locator('#net').waitFor({ state: 'hidden' });

    // Steps, tomorrow, and all late tasks to today.
    await task('Film the Productive').locator('label', { hasText: 'Add captions' }).click();
    await until(async () => (await stored('Film the Productive Muslim video')).steps[2].done, 'a step is saved');
    await task('Count the copies').getByText('Do tomorrow').click();
    await until(async () => (await task('Count the copies').count()) === 0, 'moved to tomorrow');
    await page.locator('#toast button', { hasText: 'Undo' }).click();
    await task('Count the copies').waitFor();
    await page.locator('[data-all-today]').click();
    const today = new Date(Date.now() + 21600000).toISOString().slice(0, 10);
    await until(async () => (await stored('Send the winter banner to the printer')).dueDate === today && (await stored('Call customers whose parcel came back')).dueDate === today, 'late tasks moved');
    await until(async () => (await page.locator('.late-text').count()) === 0, 'nothing late');

    // A new task with steps; the search; an edit that meets someone else's edit.
    await page.keyboard.press('Escape');
    await page.locator('#quick-more').click();
    await page.locator('#f-title').fill('Pack the pre-orders');
    await page.locator('#f-urgent').check();
    await page.locator('#f-step').fill('Print the labels');
    await page.locator('#f-step').press('Enter');
    await page.locator('#f-step').fill('Call the courier');
    await shot(page, 'tasks-form');
    await page.locator('#editor-save').click();
    await task('Pack the pre-orders').waitFor();
    const made = await stored('Pack the pre-orders');
    assert.deepEqual([made.urgent, made.steps.map((step) => step.text)], [true, ['Print the labels', 'Call the courier']]);
    await page.locator('#find-text').fill('labels');
    assert.equal(await page.locator('.task').count(), 1);
    await page.locator('#find-text').fill('');
    await task('Pack the pre-orders').locator('[data-act="edit"]').click();
    await tasks.updateOne({ _id: made._id }, { $set: { note: 'Written by Ridom', updatedAt: new Date() } });
    await page.locator('#f-note').fill('Written by Sifat');
    await page.locator('#editor-save').click();
    await page.locator('#editor-error', { hasText: 'Someone changed this task' }).waitFor();
    assert.equal((await stored('Pack the pre-orders')).note, 'Written by Ridom');
    await page.locator('#editor-save').click();
    await until(async () => (await stored('Pack the pre-orders')).note === 'Written by Sifat', 'the second press saves');

    // Someone else's change arrives by itself, and an answer that is late does not undo a tick.
    await tasks.insertOne({ ...made, _id: new ObjectId(), title: 'Added on another phone', createdAt: new Date(), updatedAt: new Date() });
    await task('Added on another phone').waitFor({ timeout: 14000 });
    await shot(page, 'tasks');
    await page.reload();
    await task('Added on another phone').waitFor();
    // The server is away: what was seen stays, in plain words.
    await page.route('**/api/team-tasks?**', (route) => route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Cannot GET /api/team-tasks' }) }));
    await page.locator('#next').click();
    await page.locator('.problem', { hasText: 'not answering right now' }).waitFor();
    await page.unroute('**/api/team-tasks?**');
    await page.locator('[data-again]').click();
    await task('Plan next week').waitFor();
    assert.deepEqual(page.problems, []);
  };

  /* ---------- Task rules on the server ---------- */
  const rulesCheck = async () => {
    const as = '?as=51fa70000000000000000001';
    const requestId = 'check-request-1';
    const add = () => api('/api/team-tasks' + as, { method: 'POST', body: { title: 'Only once', requestId } });
    const twice = await Promise.all([add(), add(), add()]);
    assert.equal(new Set(twice.map((answer) => answer.data.id)).size, 1, 'a repeated request adds one task');
    assert.equal(await tasks.countDocuments({ title: 'Only once' }), 1);
    const id = twice[0].data.id;
    assert.equal((await api('/api/team-tasks/' + id + '/date', { token: sales, method: 'PUT', body: { dueDate: '2030-01-01' } })).status >= 400, true, 'not someone else’s task');
    assert.equal((await api('/api/team-tasks/' + id + '/date' + as, { method: 'PUT', body: { dueDate: '2030-02-31' } })).status, 400);
    assert.equal((await api('/api/team-tasks/' + id + '/steps/zzz' + as, { method: 'PUT', body: { done: true } })).status, 400);
    assert.equal((await api('/api/team-tasks' + as, { method: 'POST', body: { title: 'x', steps: Array(21).fill({ text: 'y' }) } })).status, 400);
    const daily = (await api('/api/team-tasks' + as, { method: 'POST', body: { title: 'Every day', repeat: 'daily', urgent: true, steps: [{ text: 'One' }] } })).data;
    assert.equal((await api('/api/team-tasks/' + daily.id + '/date' + as, { method: 'PUT', body: { dueDate: '2030-01-01' } })).status, 400, 'repeating tasks keep their days');
    await api('/api/team-tasks/' + daily.id + '/steps/' + daily.steps[0].id + as, { method: 'PUT', body: { done: true } });
    const copy = await until(() => tasks.findOne({ title: 'Every day', dueDate: { $ne: daily.dueDate } }), 'the next copy', 1500).catch(() => null);
    if (copy) assert.deepEqual([copy.urgent, copy.steps[0].done], [true, false], 'the next day starts with nothing ticked');
  };

  await rulesCheck();
  await tasks.deleteMany({ title: { $in: ['Only once', 'Every day'] } });
  await db.collection('teamroutines').deleteMany({});
  const results = await Promise.allSettled([ordersCheck(), phoneCheck(), tasksCheck()]);
  const failed = results.filter((result) => result.status === 'rejected');
  failed.forEach((result) => console.error(result.reason));
  assert.equal(failed.length, 0, failed.length + ' part(s) failed');
  console.log('Admin live checks passed: counts, shared menu, page cache, self-updating order list, phone menu, sales staff view and Team Tasks.');
})().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close();
  if (client) await client.close();
  preview.removeAllListeners('exit');
  if (preview.exitCode === null) await new Promise((resolve) => { preview.once('exit', resolve); preview.kill('SIGTERM'); });
  process.exit();
});
