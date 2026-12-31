// Barcode scanner on the Orders and Stock pages (custom-orders.html): parcel label opens its order,
// book barcode opens the book, unknown barcode is remembered, a scan never becomes a stock number.
// Real page and API code from api/src on sample data; keys are sent at the speed of a scanner.
//   NODE_PATH=<folder with playwright> node scripts/check-barcode-scan.cjs [folder for screenshots]
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const { MongoClient } = require(root + '/api/node_modules/mongodb');
const { chromium } = require('playwright');

const port = 3069;
const mongoPort = 27069;
const base = 'http://localhost:' + port;
const shots = process.argv[2];
const preview = spawn(process.execPath, [root + '/scripts/preview-profit-dashboard.cjs'], {
  env: { ...process.env, PORT: port, PREVIEW_MONGO_PORT: mongoPort, PREVIEW_ORDER_S: 0, PREVIEW_PEOPLE: 0 }, stdio: ['ignore', 'pipe', 'inherit'],
});
let browser, client;
process.on('exit', () => preview.exitCode === null && preview.kill('SIGTERM'));
setTimeout(() => { console.error('Stopped: the checks took longer than 100 seconds'); process.exit(1); }, 100000).unref();
const until = async (check, label, ms = 8000) => {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error('Timed out: ' + label);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
};

(async () => {
  await new Promise((resolve, reject) => {
    preview.stdout.on('data', (text) => String(text).includes('Open http') && resolve());
    preview.once('exit', (code) => reject(new Error('Preview stopped: ' + code)));
  });
  client = await new MongoClient('mongodb://127.0.0.1:' + mongoPort + '/profit_preview').connect();
  const orders = client.db().collection('orders'), products = client.db().collection('products');
  const [parcelA, parcelB] = await orders.find({}).sort({ createdAt: 1 }).limit(2).toArray(); // the oldest: not on the first page
  await orders.updateOne({ _id: parcelA._id }, { $set: { courierData: { providerName: 'Steadfast Courier', consignmentId: '245781903', trackingId: '15BAEB8A' } } });
  await orders.updateOne({ _id: parcelB._id }, { $set: { courierData: { providerName: 'Steadfast Courier', consignmentId: '245781904', trackingId: '15BAEB8B' } } });
  const [bookA, bookB, bookC, bookD] = await products.find({}).sort({ slug: 1 }).toArray();
  const ISBN_A = '9789849328278', ISBN_NEW = '9789842930164', OTHER = '8941100500019';
  await products.updateOne({ _id: bookA._id }, { $set: { isbn: '978-984-93282-7-8', stock: 12 } });
  await products.updateOne({ _id: bookB._id }, { $set: { isbn: '978-984-8046-04-3, 978-984-8046-05-0', stock: 5 }, $unset: { barcodes: 1 } });
  await products.updateMany({ _id: { $in: [bookC._id, bookD._id] } }, { $unset: { isbn: 1 } });
  const book = (row) => products.findOne({ _id: row._id });

  browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
  const errors = [], writes = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => ['PUT', 'DELETE'].includes(request.method()) && writes.push(request.method() + ' ' + new URL(request.url()).pathname));
  const cdp = await page.context().newCDPSession(page);
  // Real key events, sent without waiting for each other, like a USB scanner.
  const scan = async (code, { enter = true, layout = (char) => char } = {}) => {
    const keys = [...code].map((char) => ({ key: layout(char), text: layout(char), code: /\d/.test(char) ? 'Digit' + char : 'Key' + char.toUpperCase(), windowsVirtualKeyCode: char.toUpperCase().charCodeAt(0) }));
    if (enter) keys.push({ key: 'Enter', code: 'Enter', text: '\r', windowsVirtualKeyCode: 13 });
    await Promise.all(keys.flatMap((key) => [cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', ...key }), cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key, text: undefined })]));
  };
  const shot = (name) => shots && page.screenshot({ path: path.join(shots, name + '.png') });
  const toast = (text) => until(async () => (await page.textContent('#toast-msg')).includes(text), 'toast: ' + text);
  const title = () => page.textContent('#modalTitle');
  const orderOpen = (row) => until(async () => await page.isVisible('#productsModal.open') && (await title()) === 'Order #' + row.orderId, 'order ' + row.orderId + ' opens');

  // ── Orders ──
  await page.goto(base + '/preview');
  await page.goto(base + '/upload/static/custom-orders.html');
  await page.waitForSelector('#ordersBody tr td button');
  assert.equal(await page.locator('#ordersBody').getByText('#' + parcelA.orderId).count(), 0, 'the sample parcel is not on the first page');
  await page.click('#tab-2'); // another tab must not hide the parcel
  await scan('245781903');
  await orderOpen(parcelA);
  await until(async () => (await page.inputValue('#searchInput')) === '245781903' && (await page.locator('#ordersBody .status-select').count()) === 1, 'the list shows the parcel');
  await shot('orders-parcel');
  await scan('15baeb8b'); // the QR code, over the open order, with Caps Lock
  await orderOpen(parcelB);
  await page.keyboard.press('Escape');
  await page.fill('#searchInput', 'Karim');
  await page.focus('#searchInput');
  await scan('245781903', { enter: false }); // a scanner without Enter, into a filled search box
  await orderOpen(parcelA);
  assert.equal(await page.inputValue('#searchInput'), '245781903');
  await page.keyboard.press('Escape');
  await scan('999999999');
  await toast('No order has the parcel code 999999999');
  assert.equal(await page.isVisible('#productsModal.open'), false);
  // Typed by hand: the same search, no window.
  await page.fill('#searchInput', '');
  await page.type('#searchInput', '245781904', { delay: 90 });
  await until(async () => (await page.locator('#ordersBody .status-select').count()) === 1 && (await page.textContent('#ordersBody')).includes(parcelB.orderId), 'typed parcel ID finds the order');
  assert.equal(await page.isVisible('#productsModal.open'), false, 'typing does not open the order');
  await page.fill('#searchInput', '24578190');
  await until(async () => (await page.locator('#ordersBody .status-select').count()) === 0, 'half a parcel ID finds nothing');
  // A scan's Enter must not press the button that has the focus.
  await page.fill('#searchInput', '');
  await page.waitForSelector('#ordersBody .btn-delete');
  await page.focus('#ordersBody .btn-delete');
  await scan('245781903');
  await orderOpen(parcelA);
  assert.equal(await page.locator('.del-overlay:not([hidden])').count(), 0, 'the delete question stays closed');
  await page.keyboard.press('Escape');
  // A note keeps what is scanned into it.
  await page.click('#ordersBody [onclick^="editAdminNote"]');
  await page.focus('.admin-note-input');
  await scan('245781904', { enter: false });
  await page.waitForTimeout(400);
  assert.match(await page.inputValue('.admin-note-input'), /245781904$/);
  assert.equal(await page.isVisible('#productsModal.open'), false);

  // ── Stock ──
  await page.goto(base + '/upload/static/custom-orders.html?view=stock');
  const cards = () => page.locator('.stock-card');
  const only = (row) => until(async () => (await cards().count()) === 1 && (await cards().getAttribute('data-id')) === String(row._id), 'only ' + row.name);
  await until(async () => (await cards().count()) > 3, 'stock list');
  await page.selectOption('#stockPublisher', { index: 0 });
  await page.click('#stockLowToggle');
  await scan(ISBN_A);
  await only(bookA); // saved with dashes, hidden by the low-stock filter
  assert.equal(await page.inputValue('#stockSearch'), ISBN_A);
  await shot('stock-found');
  await scan('9789848046050'); // the second ISBN of a set
  await only(bookB);
  // The dangerous one: the cursor is in the stock box.
  writes.length = 0;
  await page.focus('.stock-qty-input');
  await scan(ISBN_A);
  await only(bookA);
  await page.focus('.stock-qty-input');
  await scan(ISBN_A, { enter: false });
  await page.waitForTimeout(1200);
  assert.deepEqual(writes, [], 'a scan into the stock box saves nothing');
  assert.equal((await book(bookA)).stock, 12);
  assert.equal((await book(bookB)).stock, 5);
  // A number typed just before the scan is still saved.
  await until(async () => (await cards().count()) === 1, 'card back');
  await page.fill('.stock-qty-input', '14');
  await scan('9789848046043');
  await only(bookB);
  await until(async () => (await book(bookA)).stock === 14, 'the typed number is saved');
  // Digits from a Bangla keyboard setting.
  await scan(ISBN_A, { layout: (char) => '০১২৩৪৫৬৭৮৯'[Number(char)] });
  await only(bookA);

  // Restock window: each scan is one copy; another book is not counted.
  await page.click('.stock-card [onclick^="openRestockModal"]');
  await page.focus('#restockQty');
  for (const count of ['1', '2', '3']) { await scan(ISBN_A); await until(async () => (await page.inputValue('#restockQty')) === count, count + ' copies'); }
  await scan('9789848046043');
  await toast('Another book');
  assert.equal(await page.inputValue('#restockQty'), '3');
  await shot('restock-count');
  await page.fill('#restockUnitCost', '140');
  await page.click('#restockSubmitBtn');
  await until(async () => (await book(bookA)).stock === 17, 'three copies added');

  // Unknown barcode: choose the book once.
  await scan(ISBN_NEW);
  await page.waitForSelector('#barcodeBook');
  await shot('barcode-unknown');
  await page.type('#barcodeBook', bookC.name.slice(0, 8), { delay: 30 });
  await page.click('.barcode-choice:has-text("' + bookC.name + '") button');
  await only(bookC);
  await shot('barcode-saved');
  assert.deepEqual((({ isbn, barcodes }) => ({ isbn, barcodes }))(await book(bookC)), { isbn: ISBN_NEW, barcodes: [ISBN_NEW] });
  // Another kind of barcode never becomes an ISBN.
  await scan(OTHER);
  await page.waitForSelector('#barcodeBook');
  await page.fill('#barcodeBook', bookD.name);
  await page.click('.barcode-choice button');
  await only(bookD);
  assert.equal((await book(bookD)).isbn, undefined);
  assert.deepEqual((await book(bookD)).barcodes, [OTHER]);
  // Wrong choice: undo, with the ISBN it filled in.
  await scan(ISBN_NEW);
  await only(bookC);
  page.once('dialog', (dialog) => dialog.accept());
  await page.click('.barcode-found button');
  await page.waitForSelector('#barcodeBook');
  assert.equal((await book(bookC)).isbn, undefined);
  assert.deepEqual((await book(bookC)).barcodes, []);
  await scan('245781903ABC');
  await toast('Not a book barcode');

  // The API itself.
  const token = await page.evaluate(() => localStorage.getItem('co_admin_token'));
  const call = (method, url, body, auth = token) => fetch(base + '/api/product/stock' + url, { method, headers: { 'Content-Type': 'application/json', ...(auth ? { administrator: auth } : {}) }, body: body && JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json() }));
  assert.equal((await call('PUT', '/' + bookC._id + '/barcode', { barcode: ISBN_NEW }, null)).status, 401, 'needs an admin login');
  assert.equal((await call('DELETE', '/' + bookD._id + '/barcode/' + OTHER, null, null)).status, 401);
  const taken = await call('PUT', '/' + bookC._id + '/barcode', { barcode: ISBN_A });
  assert.equal(taken.status, 400);
  assert.match(JSON.stringify(taken.body), /already belongs to/);
  assert.equal((await call('PUT', '/' + bookC._id + '/barcode', { barcode: '123' })).status, 400);
  assert.equal((await call('PUT', '/' + bookC._id + '/barcode', { barcode: { $ne: 1 } })).status, 400);
  // The ISBN staff typed before is never replaced.
  await call('PUT', '/' + bookA._id + '/barcode', { barcode: OTHER.replace(/9$/, '8') });
  assert.equal((await book(bookA)).isbn, '978-984-93282-7-8');

  await page.setViewportSize({ width: 390, height: 844 });
  await scan(ISBN_NEW);
  await page.waitForSelector('#barcodeBook');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll on a phone');
  await shot('barcode-unknown-phone');
  assert.deepEqual(errors, []);
  console.log('barcode scan: ok');
  await browser.close(); await client.close(); preview.kill('SIGTERM');
  setTimeout(() => process.exit(0), 1500);
})().catch(async (error) => { console.error(error); await browser?.close().catch(() => {}); preview.kill('SIGTERM'); setTimeout(() => process.exit(1), 1500); });
