// Checks the curated book-list sort (api/src/storefront-list-sort.ts, used by the /storefront-catalog
// proxy in main.ts) and the curation data. Needs a built api/dist: node scripts/check-storefront-list-sort.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const { curatedListRequest, CURATED_LIST_SORT } = require(path.join(root, 'api/dist/storefront-list-sort'));
const list = (extra = {}) => ({ filter: { status: 'publish' }, select: { name: 1 }, sort: { createdAt: -1 }, pagination: { pageSize: 24, currentPage: 0 }, ...extra });

// Shop lists (all books, category/publisher/author filters) get the curated order.
assert.deepEqual(curatedListRequest(list()).sort, { __amolBooksFirst: -1, __amolBooksNewest: -1, priority: -1, createdAt: -1 });
assert.deepEqual(curatedListRequest(list({ filter: { status: 'publish', 'publisher.slug': 'x' } })).sort, CURATED_LIST_SORT);
// The request body is not changed in place.
const original = list(); curatedListRequest(original); assert.deepEqual(original.sort, { createdAt: -1 });
// Left alone: searches, best-selling tag view, other sorts, non-published filters, odd bodies.
assert.deepEqual(curatedListRequest(list(), 'রাহে').sort, { createdAt: -1 });
assert.deepEqual(curatedListRequest(list({ sort: { totalSold: -1 } })).sort, { totalSold: -1 });
assert.deepEqual(curatedListRequest(list({ sort: { createdAt: 1 } })).sort, { createdAt: 1 });
assert.deepEqual(curatedListRequest(list({ sort: { createdAt: -1, salePrice: 1 } })).sort, { createdAt: -1, salePrice: 1 });
assert.deepEqual(curatedListRequest(list({ filter: {} })).sort, { createdAt: -1 });
assert.deepEqual(curatedListRequest(list({ filter: null })).sort, { createdAt: -1 });
assert.equal(curatedListRequest(null), null);
assert.deepEqual(curatedListRequest({}), {});
assert.equal(curatedListRequest(list(), '   ').sort.priority, -1, 'blank search is not a search');

// main.ts sends the rewritten body upstream only for /product/get-all.
const main = fs.readFileSync(path.join(root, 'api/src/main.ts'), 'utf8');
assert.match(main, /req\.path === '\/product\/get-all'\s*\?\s*curatedListRequest\(req\.body \|\| \{\}, req\.query\?\.q as string\)/);

// Curation data: unique slugs, a reason for each position.
const { books } = JSON.parse(fs.readFileSync(path.join(root, 'data/curation/all-books-order.json'), 'utf8'));
assert.ok(books.length > 0);
assert.equal(new Set(books.map((b) => b.slug)).size, books.length, 'slugs are unique');
for (const b of books) assert.ok(b.slug && b.name && (b.amolbooksSold > 0 || b.rokomariRank > 0), `${b.name}: has a sales signal`);

const script = fs.readFileSync(path.join(root, 'scripts/curate-product-order.cjs'), 'utf8');
assert.match(script, /const APPLY = args\.includes\('--apply'\)/, 'dry run unless --apply');
assert.match(script, /product-priority-\$\{stamp\}\.json/, 'old priorities are backed up');
// The owner's own priorities (1 or more) are never changed; curation writes values between 0 and 1 only.
assert.match(script, /const isPin = \(value\) => typeof value === 'number' && value >= 1;/);
assert.match(script, /if \(!RESTORE && isPin\(current\)\) continue;/, 'pins are skipped');
assert.match(script, /\(listed\.length - i\) \/ \(listed\.length \+ 1\)/, 'curated values stay below 1');
assert.match(script, /isCurated\(p\.priority\) \? null : p\.priority/, 'only earlier curation values are cleared');
console.log(`storefront list sort: ok (${books.length} curated books)`);

// Exercise the real service before pagination, so a newly added own title cannot be
// stranded on a later page behind other publishers' priorities or sales.
async function checkPublisherPriority() {
  const mongoose = require(path.join(root, 'api/node_modules/mongoose'));
  const { Module } = require('node:module');
  process.env.NODE_PATH = [path.join(root, 'api/dist'), process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
  Module._initPaths();
  const { ProductService } = require(path.join(root, 'api/dist/pages/product/product.service'));
  const { UtilsService } = require(path.join(root, 'api/dist/shared/utils/utils.service'));
  const database = 'amol_list_sort_fixture_' + process.pid;
  assert.match(database, /^amol_list_sort_fixture_\d+$/);
  const connection = await mongoose.createConnection('mongodb://127.0.0.1:27017/' + database, { serverSelectionTimeoutMS: 3000 }).asPromise();
  try {
    const Product = connection.model('Product', new mongoose.Schema({}, { strict: false }));
    const category = new mongoose.Types.ObjectId();
    const otherCategory = new mongoose.Types.ObjectId();
    const own = { name: 'আমল বুকস', slug: 'আমল-বুকস' };
    const docs = [
      { name: 'Raber Sathe Alapon', slug: 'raber-sathe-alapon', publisher: own, createdAt: new Date('2026-12-01'), salePrice: 800 },
      { name: 'Older own book', slug: 'old-own', publisher: own, priority: 500, createdAt: new Date('2026-11-01'), salePrice: 200 },
      { name: 'English publisher name', slug: 'own-alias', publisher: { name: 'Amol Books' }, createdAt: new Date('2026-10-01'), salePrice: 300 },
      { name: 'Other pinned book', slug: 'other-pin', publisher: { name: 'Other' }, priority: 9999, createdAt: new Date('2026-12-02'), salePrice: 100 },
      { name: 'Other regular book', slug: 'other-new', publisher: { name: 'Other' }, createdAt: new Date('2026-12-03'), salePrice: 50 },
    ].map(doc => ({ ...doc, status: 'publish', quantity: 20, category: [{ _id: category }] }));
    await Product.collection.insertMany(docs.concat([
      { name: 'Own draft', slug: 'draft', publisher: own, status: 'draft', category: [{ _id: category }] },
      { name: 'Own different topic', slug: 'off-topic', publisher: own, status: 'publish', createdAt: new Date('2026-12-04'), category: [{ _id: otherCategory }] },
    ]));
    const before = await Product.find({}).lean();
    const service = Object.create(ProductService.prototype);
    Object.assign(service, { productModel: Product, utilsService: new UtilsService(Product), cacheManager: { get: async () => null, set: async () => {} }, logger: { log() {}, warn() {}, error() {} } });
    const request = (sort, page = 0, size = 2) => curatedListRequest({ filter: { status: 'publish', 'category._id': String(category) }, sort, pagination: { pageSize: size, currentPage: page }, select: { name: 1, slug: 1 } });
    const first = await service.getAllProducts(request({ createdAt: -1 }));
    const second = await service.getAllProducts(request({ createdAt: -1 }, 1));
    assert.deepEqual(first.data.map(p => p.slug), ['raber-sathe-alapon', 'old-own']);
    assert.deepEqual(second.data.map(p => p.slug), ['own-alias', 'other-pin']);
    assert.equal(first.count, 5);
    assert.ok(first.data.every(p => !('__amolBooksFirst' in p) && !('__amolBooksNewest' in p)));
    const byPrice = await service.getAllProducts(request({ salePrice: 1 }, 0, 5));
    assert.deepEqual(byPrice.data.map(p => p.slug), ['other-new', 'other-pin', 'old-own', 'own-alias', 'raber-sathe-alapon']);
    assert.deepEqual(await Product.find({}).lean(), before, 'Sorting never rewrites priorities, stock or other product data');
    console.log('PASS: real category service puts new/older Amol titles before other publishers, before pagination; retains other priorities, category/draft filters and explicit price sorts; no database edits.');
  } finally { await connection.dropDatabase(); await connection.close(); }
}
checkPublisherPriority().catch(error => { console.error(error); process.exitCode = 1; });
