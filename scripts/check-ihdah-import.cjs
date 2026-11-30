// Proves additive imports, duplicate checks, asset persistence, and reruns in disposable MongoDB.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const apiDir = path.resolve(process.env.AMOL_IHDAH_TEST_API_DIR || path.join(root, 'api'));
const mongoose = require(path.join(apiDir, 'node_modules/mongoose'));
const importer = require('../output/ihdah-import/import-ihdah-books.cjs');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ihdah-import-check-'));
const dbPath = path.join(work, 'mongo');
fs.mkdirSync(dbPath);
const mongo = spawn('mongod', ['--dbpath', dbPath, '--port', '27046', '--bind_ip', '127.0.0.1'], { stdio: ['ignore', 'pipe', 'pipe'] });
let connection, draftConnection, sampleConnection;

(async () => {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Fixture MongoDB timed out')), 15000);
    mongo.once('error', reject);
    mongo.once('exit', (code) => { clearTimeout(timeout); reject(new Error('Fixture MongoDB exited: ' + code)); });
    mongo.stdout.on('data', (data) => {
      if (String(data).includes('Waiting for connections')) { clearTimeout(timeout); resolve(); }
    });
  });
  connection = await mongoose.createConnection('mongodb://127.0.0.1:27046/ihdah_fixture', { autoIndex: false, autoCreate: false }).asPromise();
  const catalog = importer.readCatalog();
  assert.equal(catalog.books.length, 9);
  assert.equal(catalog.books.filter((book) => book.sample).length, 8);
  for (const sourceId of [571479, 573419]) assert.equal(catalog.books.find((book) => book.sourceId === sourceId).sample.pages, 13);
  assert.equal(catalog.books.find((book) => book.sourceId === 512495).totalPages, 124);
  assert.equal(catalog.books.find((book) => book.sourceId === 511432).totalPages, 238);
  assert.equal(catalog.books.find((book) => book.sourceId === 571170).totalPages, 562);
  assert.equal(catalog.books.find((book) => book.sourceId === 571170).sample.pages, 46);
  assert.equal(importer.costPrice(850, { wholesaleDiscountPercent: 55.55 }), 377.83);
  assert.equal(importer.costPrice(850, {}), undefined);
  assert.equal(importer.costPrice(850, { wholesaleDiscountPercent: 100 }), 0);
  assert.throws(() => importer.costPrice(850, { wholesaleDiscountPercent: 101 }));
  assert.throws(() => importer.options(['--quantity', '-1']));
  assert.throws(() => importer.options(['--quantity', 'NaN']));
  assert.throws(() => importer.options(['--unknown']));
  assert.deepEqual(importer.options([]), { apply: false, draft: false, quantity: 20 });
  assert.equal(importer.options(['--quantity', '0']).quantity, 0);
  assert.equal(importer.options(['--quantity', '30']).quantity, 30);
  assert.equal(importer.options(['--attach-samples']).attachSamples, true);

  const publishers = connection.db.collection('publishers');
  const publisherId = new mongoose.Types.ObjectId();
  await publishers.insertOne({ _id: publisherId, name: 'Ihdah Publication', slug: 'ihdah-publication', wholesaleDiscountPercent: 55 });
  const categories = connection.db.collection('categories');
  await categories.insertMany([...new Set(catalog.books.map((book) => book.category))].map((name, i) => ({ name, slug: 'category-' + i })));
  const products = connection.db.collection('products');
  const authors = connection.db.collection('authors');
  await products.createIndex({ slug: 1 }, { unique: true });
  await authors.createIndex({ slug: 1 }, { unique: true });
  // One existing Ihdah book plus an unrelated product must remain byte-for-byte unchanged.
  await products.insertMany([
    { name: 'ঝরে যাওয়ার আগে', nameEn: 'Existing name', slug: 'keep-this-slug', salePrice: 1, costPrice: 7, quantity: 77, status: 'draft', customUserField: 'preserve' },
    { name: 'Unrelated user work', slug: 'unrelated', quantity: 91, status: 'publish' },
  ]);
  await authors.insertOne({ name: 'মাওলানা আসলাম শেখোপুরী', slug: 'existing-aslam' });
  const before = await products.find().sort({ _id: 1 }).toArray();
  const beforeAuthors = await authors.countDocuments();
  const args = { connection, mongoose, apiDir, catalog, log() {} };
  const preview = await importer.importBooks(args);
  assert.equal(preview.added.length, 0);
  assert.equal(preview.skipped.length, 1);
  assert.deepEqual(await products.find().sort({ _id: 1 }).toArray(), before);
  assert.equal(await authors.countDocuments(), beforeAuthors);

  // Write into fixture upload/backup directories; reuse only the actual compiled schemas.
  const fixtureApi = path.join(work, 'api');
  fs.mkdirSync(fixtureApi);
  fs.symlinkSync(path.join(apiDir, 'dist'), path.join(fixtureApi, 'dist'));
  fs.mkdirSync(path.join(fixtureApi, 'upload/images'), { recursive: true });
  const sentinel = path.join(fixtureApi, 'upload/images/existing-user-upload.jpg');
  fs.writeFileSync(sentinel, 'leave me alone');
  const result = await importer.importBooks({ ...args, apiDir: fixtureApi, apply: true });
  assert.equal(result.added.length, 8);
  assert.equal(await products.countDocuments(), before.length + 8);
  for (const original of before) assert.deepEqual(await products.findOne({ _id: original._id }), original);
  assert.equal(fs.readFileSync(sentinel, 'utf8'), 'leave me alone');
  assert.equal(await authors.countDocuments({ name: /আসলাম/ }), 1, 'author spelling variants reuse the existing record');
  const added = await products.find({ sku: /^IHD-RK-/ }).toArray();
  for (const book of added) {
    const source = catalog.books.find((item) => item.slug === book.slug);
    assert.equal(book.costPrice, Math.round(book.salePrice * 45) / 100);
    assert.equal(book.quantity, 20);
    assert.equal(book.salePrice - book.discountAmount, book.afterDiscountPrice);
    assert.equal(book.publisher._id.toString(), publisherId.toString());
    assert.equal(book.status, 'publish');
    assert.ok(book.author.every((author) => author._id));
    for (const url of [...book.images, ...(book.pdfFile ? [book.pdfFile] : [])]) {
      const filename = url.split('/').pop();
      const file = path.join(fixtureApi, 'upload', url.includes('/files/') ? 'files' : 'images', filename);
      const expected = url.includes('/files/') ? source.sample : source.cover;
      assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), expected.sha256);
    }
  }
  assert.equal(added.filter((book) => book.pdfFile).length, 7, 'the skipped book never receives an overwrite');
  assert.equal(added.find((book) => book.name === 'পুরুষের ফরজ ইলম').quantity, 20, 'owner stock takes precedence over retailer availability');
  const filesBeforeRerun = fs.readdirSync(path.join(fixtureApi, 'upload/images')).sort();
  const rerun = await importer.importBooks({ ...args, apiDir: fixtureApi, apply: true, quantity: 999 });
  assert.equal(rerun.added.length, 0);
  assert.equal(await products.countDocuments(), before.length + 8);
  assert.deepEqual(fs.readdirSync(path.join(fixtureApi, 'upload/images')).sort(), filesBeforeRerun);
  assert.equal((await products.findOne({ name: 'পুরুষের ফরজ ইলম' })).quantity, 20);

  const one = catalog.books.find((book) => book.sourceId === 469837);
  assert.ok(importer.existingBook(one, [{ name: 'Different title', isbn: one.isbn.replaceAll('-', '') }]));
  const seerah = catalog.books.find((book) => book.sourceId === 571170);
  assert.ok(importer.existingBook(seerah, [{ name: 'নবিজির সীরাহ ১ম ও ২য় খন্ড' }]));
  assert.ok(importer.existingBook(seerah, seerah.volumeAliases.map((names) => ({ name: names[0] }))));
  assert.throws(() => importer.existingBook(seerah, [{ name: seerah.volumeAliases[0][0] }]), /One Seerah volume/);
  // A bad category must stop before any uploads, authors, or products are written.
  const invalid = { ...catalog, books: [{ ...one, name: 'New title', nameEn: 'New title', isbn: null, aliases: [], slug: 'new-title', category: 'Does not exist' }] };
  const count = await products.countDocuments();
  await assert.rejects(importer.importBooks({ ...args, catalog: invalid, apiDir: fixtureApi, apply: true }), /Missing category/);
  assert.equal(await products.countDocuments(), count);

  draftConnection = await mongoose.createConnection('mongodb://127.0.0.1:27046/ihdah_draft_fixture', { autoIndex: false, autoCreate: false }).asPromise();
  await draftConnection.db.collection('publishers').insertOne({ _id: publisherId, name: 'Ihdah Publication', slug: 'ihdah-publication' });
  await draftConnection.db.collection('categories').insertMany(await categories.find().toArray());
  await draftConnection.db.collection('products').createIndex({ slug: 1 }, { unique: true });
  await draftConnection.db.collection('authors').createIndex({ slug: 1 }, { unique: true });
  const allNine = await importer.importBooks({ ...args, connection: draftConnection, apiDir: fixtureApi, apply: true, draft: true });
  assert.equal(allNine.added.length, 9, 'all prepared products pass the real schema');
  const drafts = await draftConnection.db.collection('products').find().toArray();
  assert.ok(drafts.every((book) => book.status === 'draft' && book.quantity === 20));
  assert.ok(drafts.every((book) => book.costPrice === undefined), 'missing wholesale rules never become fabricated costs');
  assert.equal(drafts.filter((book) => book.pdfFile).length, 8);

  sampleConnection = await mongoose.createConnection('mongodb://127.0.0.1:27046/ihdah_samples_fixture', { autoIndex: false, autoCreate: false }).asPromise();
  await sampleConnection.db.collection('publishers').insertOne({ _id: publisherId, name: 'Ihdah Publication', slug: 'ihdah-publication' });
  const samples = sampleConnection.db.collection('products');
  const targets = catalog.books.filter((book) => [571479, 573419].includes(book.sourceId));
  const targetRows = targets.map((book) => ({
    _id: new mongoose.Types.ObjectId(book.sample.targetProductId), name: book.name, nameEn: book.nameEn, slug: book.slug,
    publisher: { _id: publisherId }, quantity: 20, stock: 7, salePrice: 999, description: 'Owner description', customField: 'keep',
  }));
  const decoy = { _id: new mongoose.Types.ObjectId(), name: targets[0].name, publisher: { _id: new mongoose.Types.ObjectId() }, quantity: 37, pdfFile: 'keep-this.pdf' };
  await samples.insertMany([...targetRows, decoy]);
  const sampleArgs = { connection: sampleConnection, mongoose, apiDir: fixtureApi, catalog, log() {} };
  const snapshot = await samples.find().sort({ _id: 1 }).toArray();
  const previewSamples = await importer.attachSamples(sampleArgs);
  assert.equal(previewSamples.pdfUpdates.length, 0);
  assert.deepEqual(await samples.find().sort({ _id: 1 }).toArray(), snapshot);
  const attached = await importer.attachSamples({ ...sampleArgs, apply: true });
  assert.equal(attached.pdfUpdates.length, 2);
  for (const original of targetRows) {
    const saved = await samples.findOne({ _id: original._id });
    assert.match(saved.pdfFile, /ihdah-\d+-sample-[a-f0-9]+\.pdf$/);
    const { pdfFile, ...otherFields } = saved;
    assert.deepEqual(otherFields, original, 'only pdfFile may change on an existing product');
    const book = targets.find((item) => item.name === original.name);
    const bytes = fs.readFileSync(path.join(fixtureApi, 'upload/files', pdfFile.split('/').pop()));
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), book.sample.sha256);
  }
  assert.deepEqual(await samples.findOne({ _id: decoy._id }), decoy);
  assert.equal((await importer.attachSamples({ ...sampleArgs, apply: true })).pdfUpdates.length, 0);
  const preserveOther = targetRows[1];
  await samples.updateOne({ _id: targetRows[0]._id }, { $set: { pdfFile: 'owner-added-sample.pdf' } });
  await samples.updateOne({ _id: preserveOther._id }, { $unset: { pdfFile: '' } });
  await assert.rejects(importer.attachSamples({ ...sampleArgs, apply: true }), /different sample/);
  assert.equal((await samples.findOne({ _id: preserveOther._id })).pdfFile, undefined, 'a conflict prevents every PDF update before writes');
  console.log('Ihdah checks passed: all 9 imports, 8 PDFs, preserved data/uploads, quantity 20, two PDF-only attachments, conflict guards, and idempotent reruns.');
})().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (connection) await connection.close();
  if (draftConnection) await draftConnection.close();
  if (sampleConnection) await sampleConnection.close();
  if (mongo.exitCode === null) await new Promise((resolve) => { mongo.once('exit', resolve); mongo.kill('SIGTERM'); });
  fs.rmSync(work, { recursive: true, force: true });
});
