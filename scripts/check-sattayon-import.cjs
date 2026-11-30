// Exercises the real CLI and schemas in a disposable loopback-only database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const mongoose = require(path.join(root, 'api/node_modules/mongoose'));
const dir = path.join(root, 'data/new-books/sattayon');
const { books, publisher } = JSON.parse(fs.readFileSync(path.join(dir, 'books.json')));
const authors = JSON.parse(fs.readFileSync(path.join(dir, 'authors.json')));
const categories = JSON.parse(fs.readFileSync(path.join(dir, 'categories.json')));
const database = 'amol_sattayon_fixture_' + process.pid;
assert.match(database, /^amol_sattayon_fixture_\d+$/);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), database));
let connection;
const hash = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
function run(flags = [], expected = 0) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['scripts/import-books.cjs', 'sattayon', '--env', path.join(temp, 'env'), '--upload-dir', path.join(temp, 'images'), '--files-dir', path.join(temp, 'files'), ...flags], { cwd: root });
    let log = '';
    child.stdout.on('data', d => { log += d; }); child.stderr.on('data', d => { log += d; });
    child.on('error', reject);
    child.on('close', code => { try { assert.equal(code, expected, log); resolve(log); } catch (e) { reject(e); } });
  });
}
(async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json')));
  assert.equal(books.length, 87);
  assert.equal(manifest.books.length, books.length);
  for (const record of manifest.books) {
    assert.equal(hash(path.join(dir, 'images', record.cover.file)), record.cover.sha256);
    assert.equal(hash(path.join(dir, 'pdfs', record.sample.file)), record.sample.sha256);
    const book = books.find(b => b.sourceId === record.sourceId);
    assert.equal(book.costPrice, record.costPrice);
    assert.equal(book.mrp - book.discountAmount, record.customerPrice);
  }
  assert.equal(new Set(books.map(b => b.sku)).size, books.length);
  assert.ok(!books.some(b => b.sourceId === 449989 || /এক নজরে কুরআন/.test(b.name)));
  for (const book of books) {
    assert.equal(book.costPrice, Math.round(book.mrp * 57) / 100);
    assert.equal(book.quantity, 20);
    assert.ok(book.mrp - book.discountAmount >= book.costPrice);
    assert.ok(book.pages > 0 && book.description && book.authors.length && book.categories.length);
    assert.equal(fs.readFileSync(path.join(dir, 'pdfs', book.pdf)).subarray(0, 5).toString(), '%PDF-');
    assert.ok(fs.statSync(path.join(dir, 'images', book.image)).size < 250000);
  }
  connection = await mongoose.createConnection('mongodb://127.0.0.1:27017/' + database, { serverSelectionTimeoutMS: 3000 }).asPromise();
  const db = connection.db;
  const password = crypto.randomBytes(20).toString('hex');
  await db.command({ createUser: 'import_fixture', pwd: password, roles: [{ role: 'readWrite', db: database }] });
  fs.writeFileSync(path.join(temp, 'env'), `PRODUCTION_BUILD=true\nDB_USERNAME=import_fixture\nDB_PASSWORD=${password}\nDB_PORT=27017\nDB_NAME=${database}\nAUTH_SOURCE=${database}\n`, { mode: 0o600 });
  const { ObjectId } = mongoose.Types;
  const slug = name => name.replace(/\s+/g, '-');
  const pub = { _id: new ObjectId(), name: publisher, slug: 'sottayon-prokashon', description: 'existing publisher: preserve' };
  await db.collection('publishers').insertOne(pub);
  const existingAuthors = [...new Set(books.flatMap(b => b.authors.map(a => a.name)))].filter(name => !authors.some(a => a.name === name)).map(name => ({ name, slug: slug(name), description: 'existing author: preserve' }));
  await db.collection('authors').insertMany(existingAuthors);
  const existingCategories = [...new Set(books.flatMap(b => b.categories))].filter(name => !categories.some(c => c.name === name)).map(name => ({ name, slug: slug(name) }));
  await db.collection('categories').insertMany(existingCategories);
  const sentinel = { name: 'এক নজরে কুরআন', slug: 'excluded-existing', quantity: 7, costPrice: 123, status: 'publish' };
  await db.collection('products').insertOne(sentinel);
  const before = await db.collection('products').find({}).toArray();
  const publisherBefore = await db.collection('publishers').find({}).toArray();
  fs.mkdirSync(path.join(temp, 'images')); fs.writeFileSync(path.join(temp, 'images', 'existing-upload.jpg'), 'preserve uploads');
  assert.match(await run(['--publish']), /87 book\(s\).*dry run/);
  assert.deepEqual(await db.collection('products').find({}).toArray(), before);
  // Conflicting target files stop all writes before categories/authors/products are created.
  const collision = path.join(temp, 'images', books[0].image);
  fs.writeFileSync(collision, 'other artwork');
  assert.match(await run(['--publish', '--apply'], 1), /asset collision/);
  assert.equal(await db.collection('products').countDocuments(), 1);
  assert.equal(await db.collection('authors').countDocuments(), existingAuthors.length);
  fs.unlinkSync(collision);
  assert.match(await run(['--publish', '--apply']), /87 book\(s\).*added \(as publish\)/);
  const imported = await db.collection('products').find({ sku: /^SAT-/ }).toArray();
  assert.equal(imported.length, books.length);
  for (const book of books) {
    const p = imported.find(p => p.sku === book.sku);
    assert.equal(p.status, 'publish'); assert.equal(p.quantity, 20);
    assert.equal(p.salePrice, book.mrp); assert.equal(p.discountAmount, book.discountAmount);
    assert.equal(p.afterDiscountPrice, book.mrp - book.discountAmount); assert.equal(p.costPrice, book.costPrice);
    assert.equal(String(p.publisher._id), String(pub._id));
    assert.equal(p.author.length, book.authors.length); assert.equal(p.category.length, book.categories.length);
    assert.equal(hash(path.join(temp, 'files', book.pdf)), hash(path.join(dir, 'pdfs', book.pdf)));
    assert.equal(hash(path.join(temp, 'images', book.image)), hash(path.join(dir, 'images', book.image)));
  }
  assert.equal(await db.collection('authors').countDocuments(), existingAuthors.length + authors.length);
  assert.equal(await db.collection('categories').countDocuments(), existingCategories.length + categories.length);
  for (const a of authors) {
    const actual = await db.collection('authors').findOne({ name: a.name.normalize('NFC') });
    assert.ok(actual.description); assert.equal(Boolean(actual.image), Boolean(a.image));
  }
  assert.deepEqual(await db.collection('publishers').find({}).toArray(), publisherBefore);
  assert.deepEqual(await db.collection('products').findOne({ slug: sentinel.slug }), before[0]);
  assert.equal(fs.readFileSync(path.join(temp, 'images', 'existing-upload.jpg'), 'utf8'), 'preserve uploads');
  assert.match(await run(['--publish', '--apply']), /0 book\(s\).*87 skipped/);
  assert.equal(await db.collection('products').countDocuments(), books.length + 1);
  // Reuse an existing product even if only its slug, SKU, or normalized name matches.
  await db.collection('products').updateOne({ sku: books[0].sku }, { $set: { name: 'Renamed existing', nameEn: 'Existing other English' } });
  await db.collection('products').updateOne({ sku: books[1].sku }, { $set: { name: 'Other product name', nameEn: 'Other English', slug: 'different-slug' } });
  await db.collection('products').updateOne({ sku: books[2].sku }, { $set: { name: books[2].name.normalize('NFD'), nameEn: null, slug: 'name-only', sku: null } });
  assert.match(await run(['--publish', '--apply']), /0 book\(s\).*87 skipped/);
  const last = books[books.length - 1];
  await db.collection('products').deleteOne({ sku: last.sku });
  assert.match(await run(['--apply']), /1 book\(s\).*added \(as draft\)/);
  assert.equal((await db.collection('products').findOne({ sku: last.sku })).status, 'draft');
  console.log('PASS: 87 published listings; exclusion; exact 43% cost discount; quantity 20; author/category reuse; asset preservation; dry-run; duplicate-safe rerun; default draft preserved. No production writes.');
})().catch(e => { console.error(e.message); process.exitCode = 1; }).finally(async () => {
  if (connection) { await connection.db.command({ dropAllUsersFromDatabase: 1 }); await connection.dropDatabase(); await connection.close(); }
  fs.rmSync(temp, { recursive: true, force: true });
});
