// Requires Node.js 18+ for the fixture HTTP client.
// Real guarded review HTTP + disposable MongoDB; browser writes stay in this fixture.
// Build first. Browser check: NODE_PATH=/tmp/amolbooks-campaign-check/node_modules node scripts/check-review-submission.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const root = path.resolve(__dirname, '..'), deps = root + '/api/node_modules';
require(deps + '/reflect-metadata');
const mongoose = require(deps + '/mongoose');
const { Module } = require(deps + '/@nestjs/common');
const { NestFactory } = require(deps + '/@nestjs/core');
const { PassportModule } = require(deps + '/@nestjs/passport');
const jwt = require(deps + '/jsonwebtoken');
const { ReviewSchema } = require('../api/dist/schema/review.schema');
const { ReviewService } = require('../api/dist/pages/review/review.service');
const { ReviewController } = require('../api/dist/pages/review/review.controller');
const { JwtUserStrategy } = require('../api/dist/pages/user/jwt-user.strategy');

async function main() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'amol-review-fixture-'));
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1'); await once(socket, 'listening');
  const port = socket.address().port; await new Promise(resolve => socket.close(resolve));
  const mongo = spawn('mongod', ['--dbpath', directory, '--bind_ip', '127.0.0.1', '--port', String(port), '--quiet'], { stdio: 'ignore' });
  let mongoError, connection, app, browser;
  mongo.on('error', error => { mongoError = error; });
  try {
    for (let attempt = 0; attempt < 50; attempt++) {
      if (mongoError) throw mongoError;
      if (mongo.exitCode !== null) throw new Error('Fixture MongoDB exited');
      connection = mongoose.createConnection(`mongodb://127.0.0.1:${port}/reviews`, { serverSelectionTimeoutMS: 250 });
      try { await connection.asPromise(); break; }
      catch (_) { await connection.close(); connection = null; }
    }
    assert.ok(connection);
    const Review = connection.model('Review', ReviewSchema);
    const Product = connection.model('Product', new mongoose.Schema({ name: String, slug: String, images: [String], ratingTotal: Number }));
    const User = connection.model('User', new mongoose.Schema({ name: String, profileImg: String }));
    const product = await Product.create({ name: 'Review fixture book', slug: 'review-fixture', images: [], ratingTotal: 0 });
    const user = await User.create({ name: 'Review fixture reader' });
    const secret = 'disposable-review-fixture-secret';
    const service = new ReviewService(Review, Product, User, null, null);
    class FixtureModule {}
    Module({ imports: [PassportModule], controllers: [ReviewController], providers: [
      { provide: ReviewService, useValue: service },
      { provide: JwtUserStrategy, useValue: new JwtUserStrategy({ get: () => secret }) },
    ] })(FixtureModule);
    app = await NestFactory.create(FixtureModule, { logger: false });
    app.setGlobalPrefix('api');
    app.use((req, res, next) => req.headers['x-fixture-delay'] ? setTimeout(next, 100) : next());
    const snippet = fs.readFileSync(root + '/gtm-snippets/review-reliability.html', 'utf8');
    app.getHttpAdapter().get('/product-details/review-fixture', (req, res) => res.type('html').send(`<!doctype html><html><body>
      <app-rating-and-review><form><button type="submit">Submit</button><div id="riu-status"></div></form></app-rating-and-review>${snippet}</body></html>`));
    await app.listen(0, '127.0.0.1'); const url = await app.getUrl();
    const token = jwt.sign({ _id: String(user._id), username: 'fixture' }, secret, { expiresIn: 3600 });
    const expired = jwt.sign({ _id: String(user._id) }, secret, { expiresIn: -1 });
    // Matches the compiled Angular form, including null optional fields.
    const payload = { user: null, product: String(product._id), userName: null, name: 'Reader',
      review: 'A wonderful resource for anyone who wants to understand the Quran beyond just recitation.', rating: 5,
      reviewDate: '2026-12-11', replyDate: null, status: false, like: 0, dislike: 0, images: null };
    async function submit(body, auth = token) {
      const response = await fetch(url + '/api/review/add', { method: 'POST', headers: {
        'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}),
      }, body: JSON.stringify(body) });
      return { status: response.status, body: await response.json() };
    }
    assert.equal((await submit(payload)).status, 201, 'the exact compiled form payload must save');
    const noStatus = { ...payload }; delete noStatus.status;
    const result = await submit(noStatus);
    assert.equal(result.status, 201, 'omitted approval status must still save pending');
    const photos = Array.from({ length: 5 }, (_, i) => 'https://fixture.invalid/photo-' + i + '.webp');
    assert.equal((await submit({ ...payload, images: photos, status: true, reply: 'injected reply', user: String(new mongoose.Types.ObjectId()) })).status, 201);
    const saved = await Review.findOne({ images: { $size: 5 } });
    assert.equal(saved.status, false); assert.equal(String(saved.user._id), String(user._id));
    assert.deepEqual(saved.images.toObject(), photos); assert.equal(saved.reply, undefined);
    assert.equal((await Product.findById(product._id)).ratingTotal, 0, 'pending reviews do not change approved totals');
    const count = await Review.countDocuments();
    for (const body of [{ ...payload, review: '  ' }, { ...payload, rating: 0 }, { ...payload, rating: 6 },
      { ...payload, rating: 1.5 }, { ...payload, product: 'bad' }, { ...payload, product: null },
      { ...payload, images: [...photos, 'sixth.webp'] }]) assert.equal((await submit(body)).status, 400);
    assert.equal((await submit(payload, '')).status, 401);
    assert.equal((await submit(payload, expired)).status, 401);
    assert.equal((await submit(payload, jwt.sign({ _id: String(new mongoose.Types.ObjectId()) }, secret))).status, 401);
    assert.equal((await submit({ ...payload, product: String(new mongoose.Types.ObjectId()) })).status, 404);
    assert.equal(await Review.countDocuments(), count, 'failed submissions create no reviews');
    const { chromium } = require('playwright');
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(url + '/product-details/review-fixture');
    async function browserSubmit(auth, body) {
      return page.evaluate(async ({ auth, body }) => {
        const button = document.querySelector('button[type=submit]');
        const xhr = new XMLHttpRequest(); xhr.open('POST', '/api/review/add');
        xhr.setRequestHeader('Authorization', 'Bearer ' + auth); xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.setRequestHeader('x-fixture-delay', 'yes');
        const result = new Promise(resolve => xhr.addEventListener('loadend', () => resolve({ status: xhr.status,
          disabledAfter: button.disabled, message: document.getElementById('riu-status').textContent,
          toast: !!document.getElementById('arr-review-approved') })));
        xhr.send(JSON.stringify(body)); const disabledDuring = button.disabled;
        return { ...await result, disabledDuring };
      }, { auth, body });
    }
    const failed = await browserSubmit(expired, payload);
    assert.equal(failed.status, 401); assert.equal(failed.disabledDuring, true); assert.equal(failed.disabledAfter, false);
    assert.match(failed.message, /লগইন/); assert.ok(!failed.message.includes('ছবিটি'), 'no false photo-preservation message');
    assert.equal(failed.toast, false);
    const failedWithPhotos = await browserSubmit(expired, { ...payload, images: photos });
    assert.match(failedWithPhotos.message, /ছবিটি সংরক্ষিত/);
    // The legacy uploader clears its selection after sending. Retry must recover
    // the previously uploaded URLs even if Angular now sends null images.
    const success = await browserSubmit(token, { ...payload, review: 'Browser retry with cached photos', images: null });
    assert.equal(success.status, 201); assert.equal(success.disabledDuring, true); assert.equal(success.disabledAfter, false);
    assert.equal(success.message, ''); assert.equal(success.toast, true);
    assert.deepEqual((await Review.findOne({ review: 'Browser retry with cached photos' })).images.toObject(), photos);
    await browserSubmit(token, { ...payload, review: 'Next review has no photos', images: null });
    assert.equal((await Review.findOne({ review: 'Next review has no photos' })).images.length, 0, 'success clears cached photos');
    console.log('Review submission checks passed: real HTTP/auth/database, null/no/five photos, pending approval, validation, expired/deleted users, missing products and browser retry/busy/success.');
  } finally {
    if (browser) await browser.close(); if (app) await app.close(); if (connection) await connection.close();
    const exited = once(mongo, 'exit'); mongo.kill('SIGTERM'); if (mongo.exitCode === null) await exited;
    fs.rmSync(directory, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
