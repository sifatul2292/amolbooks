// Run from /home/amolbooks. The downloadable copy includes the verified assets.
// No flags = read-only preview; --apply writes only missing titles and new files.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');

// The build step replaces this marker in the standalone downloadable copy.
const EMBEDDED_CATALOG = '';

function normalize(value) {
  return String(value || '').normalize('NFKC').toLowerCase()
    .replace(/[০-৯]/g, (digit) => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)))
    .replace(/[\s\p{P}\p{S}\u200b-\u200f]/gu, '');
}

const isbnKey = (value) => String(value || '').replace(/[^0-9Xx]/g, '').toUpperCase();
const digest = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');

function readCatalog() {
  if (!EMBEDDED_CATALOG) throw new Error('Use the standalone file in output/ihdah-import/.');
  const catalog = JSON.parse(zlib.gunzipSync(Buffer.from(EMBEDDED_CATALOG, 'base64')));
  for (const book of catalog.books) {
    if (!book.name || !book.nameEn || !(book.salePrice > 0) || !book.category || !book.authors.length) {
      throw new Error('Incomplete book metadata: ' + book.sourceId);
    }
    for (const asset of [book.cover, book.sample].filter(Boolean)) {
      const bytes = Buffer.from(asset.base64, 'base64');
      if (digest(bytes) !== asset.sha256) throw new Error('Asset integrity check failed: ' + book.name);
      if (asset.extension === 'pdf' && bytes.subarray(0, 5).toString() !== '%PDF-') {
        throw new Error('Invalid sample PDF: ' + book.name);
      }
    }
  }
  return catalog;
}

function existingBook(book, products) {
  const titles = new Set([book.name, book.nameEn, ...book.aliases].map(normalize));
  const byName = products.find((product) => titles.has(normalize(product.name)) || titles.has(normalize(product.nameEn)));
  if (byName) return byName;
  if (book.isbn) {
    const byIsbn = products.find((product) => isbnKey(product.isbn) === isbnKey(book.isbn));
    if (byIsbn) return byIsbn;
  }
  // A separately listed pair of Seerah volumes already covers the combined set.
  if (book.volumeAliases && book.volumeAliases.every((names) => products.some((product) =>
    names.map(normalize).includes(normalize(product.name))))) return { name: 'Both Seerah volumes already exist' };
  // Do not silently duplicate one half of a set when only one volume exists.
  if (book.volumeAliases && book.volumeAliases.some((names) => products.some((product) =>
    names.map(normalize).includes(normalize(product.name))))) throw new Error('One Seerah volume already exists; review the combined set manually.');
  return null;
}

function options(argv) {
  const result = { apply: false, draft: false, quantity: 20 };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === '--apply') result.apply = true;
    else if (arg === '--draft') result.draft = true;
    else if (arg === '--attach-samples') result.attachSamples = true;
    else if (arg === '--quantity') {
      const value = argv[++index];
      if (!/^\d+$/.test(value || '') || !Number.isSafeInteger(Number(value))) throw new Error('--quantity needs a non-negative integer.');
      result.quantity = Number(value);
    } else throw new Error('Unknown argument: ' + arg);
  }
  return result;
}

function findNamed(records, names) {
  const keys = new Set(names.map(normalize));
  const matches = records.filter((record) => keys.has(normalize(record.name)) || keys.has(normalize(record.nameEn)));
  if (matches.length > 1) throw new Error('Ambiguous catalogue reference: ' + names[0]);
  return matches[0];
}

function costPrice(salePrice, publisher) {
  const rate = publisher.wholesaleDiscountPercent;
  if (rate === null || rate === undefined) return undefined;
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0 || rate > 100) throw new Error('Invalid publisher wholesale discount.');
  return Math.round(Math.round(salePrice * 100) * (10000 - Math.round(rate * 100)) / 10000) / 100;
}

function saveAsset(apiDir, sourceId, kind, asset) {
  const folder = asset.extension === 'pdf' ? 'files' : 'images';
  const filename = `ihdah-${sourceId}-${kind}-${asset.sha256.slice(0, 16)}.${asset.extension}`;
  const destination = path.join(apiDir, 'upload', folder, filename);
  const bytes = Buffer.from(asset.base64, 'base64');
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  try { fs.writeFileSync(destination, bytes, { flag: 'wx', mode: 0o644 }); }
  catch (error) {
    if (error.code !== 'EEXIST' || digest(fs.readFileSync(destination)) !== asset.sha256) throw error;
  }
  return { path: destination, url: `https://apisub.amolbooks.com/api/upload/${folder}/${filename}` };
}

async function importBooks({ connection, mongoose, apiDir, catalog, apply = false, draft = false, quantity = 20, log = console.log }) {
  const { ProductSchema } = require(path.join(apiDir, 'dist/schema/product.schema'));
  const { AuthorSchema } = require(path.join(apiDir, 'dist/schema/author.schema'));
  const Products = connection.model('Product', ProductSchema, 'products');
  const Authors = connection.model('Author', AuthorSchema, 'authors');
  const [products, publishers, categories, authors] = await Promise.all([
    Products.find().select('name nameEn slug isbn publisher').lean(),
    connection.db.collection('publishers').find({}).toArray(),
    connection.db.collection('categories').find({}).toArray(),
    Authors.find().lean(),
  ]);
  const publisher = findNamed(publishers, ['Ihdah Publication', 'ইহদা পাবলিকেশন']);
  if (!publisher) throw new Error('Existing Ihdah Publication record was not found. Nothing was written.');
  const plan = catalog.books.map((book) => {
    const existing = existingBook(book, products);
    if (existing) return { book, existing };
    const category = findNamed(categories, [book.category]);
    if (!category || !category.slug) throw new Error('Missing category: ' + book.category);
    if (products.some((product) => product.slug === book.slug)) throw new Error('Conflicting product slug: ' + book.slug);
    for (const author of book.authors) findNamed(authors, [author.name, ...author.aliases]);
    return { book, category, cost: costPrice(book.salePrice, publisher) };
  });
  const missing = plan.filter((row) => !row.existing);
  log(`${apply ? 'APPLY' : 'DRY RUN'}: ${missing.length} missing, ${plan.length - missing.length} already present.`);
  for (const row of plan) {
    const book = row.book;
    log(row.existing ? `SKIP ${book.name} — ${row.existing.name}` :
      `ADD ${book.name} | MRP ${book.salePrice} | price ${book.afterDiscountPrice} | ${draft ? 'draft' : 'publish'} | quantity ${quantity} | PDF ${book.sample ? book.sample.pages + ' pages' : 'unavailable'}`);
  }
  if (missing.some((row) => row.cost === undefined)) log('No publisher wholesale rule: new Cost Price fields will remain unset.');
  if (!apply || !missing.length) return { added: [], skipped: plan.filter((row) => row.existing).map((row) => row.book.name) };

  // A fixed source slug is the final concurrent-run duplicate guard.
  const indexes = await connection.db.collection('products').indexes();
  if (!indexes.some((index) => index.unique && Object.keys(index.key).length === 1 && index.key.slug === 1)) {
    throw new Error('The products collection needs its existing unique slug index before importing. Nothing was written.');
  }
  const journalDir = path.join(apiDir, 'backup', 'ihdah-import');
  fs.mkdirSync(journalDir, { recursive: true });
  const journalPath = path.join(journalDir, `run-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.json`);
  const journal = { createdAt: new Date().toISOString(), source: catalog.sourceSheet, added: [], authors: [], assets: [], skipped: [] };
  const writeJournal = () => fs.writeFileSync(journalPath, JSON.stringify(journal, null, 2), { mode: 0o600 });
  writeJournal();
  for (const row of missing) {
    const book = row.book;
    // Repeat the live check so books added during the preflight are also skipped.
    const latest = await Products.find().select('name nameEn slug isbn publisher').lean();
    if (existingBook(book, latest)) { journal.skipped.push(book.name); writeJournal(); continue; }
    const refs = [];
    for (const spec of book.authors) {
      let author = findNamed(await Authors.find().lean(), [spec.name, ...spec.aliases]);
      if (!author) {
        const occupied = await Authors.findOne({ slug: spec.slug }).lean();
        if (occupied) throw new Error('Author slug belongs to a different name: ' + spec.slug);
        author = (await Authors.create({ name: spec.name, nameEn: spec.nameEn, slug: spec.slug })).toObject();
        journal.authors.push({ _id: String(author._id), name: author.name }); writeJournal();
      }
      refs.push({ _id: author._id, name: author.name, nameEn: author.nameEn, slug: author.slug });
    }
    const cover = saveAsset(apiDir, book.sourceId, 'cover', book.cover);
    const sample = book.sample ? saveAsset(apiDir, book.sourceId, 'sample', book.sample) : null;
    journal.assets.push(cover.path, ...(sample ? [sample.path] : [])); writeJournal();
    const currentPublisher = await connection.db.collection('publishers').findOne({ _id: publisher._id });
    if (!currentPublisher) throw new Error('Publisher was removed during import.');
    const cost = costPrice(book.salePrice, currentPublisher);
    const product = new Products({
      name: book.name, nameEn: book.nameEn, slug: book.slug, sku: `IHD-RK-${book.sourceId}`,
      description: book.description, shortDescription: book.shortDescription,
      salePrice: book.salePrice, discountType: 2, discountAmount: book.salePrice - book.afterDiscountPrice,
      afterDiscountPrice: book.afterDiscountPrice, ...(cost === undefined ? {} : { costPrice: cost }),
      ...(book.isbn ? { isbn: book.isbn } : {}), totalPages: book.totalPages,
      edition: book.edition, language: ['বাংলা'], country: 'বাংলাদেশ',
      translatorName: book.translators, ...(book.weight ? { weight: book.weight } : {}),
      images: [cover.url], ...(sample ? { pdfFile: sample.url } : {}),
      category: [{ _id: row.category._id, name: row.category.name, slug: row.category.slug }],
      publisher: { _id: publisher._id, name: publisher.name, slug: publisher.slug }, author: refs,
      status: draft ? 'draft' : 'publish', quantity,
      trackQuantity: true, stock: null, totalSold: 0, isFacebookCatalog: false,
      seoTitle: book.name + ' | আমল বুকস', seoDescription: book.shortDescription,
    });
    await product.validate();
    try { await product.save(); }
    catch (error) {
      if (error.code === 11000 && await Products.findOne({ slug: book.slug })) {
        journal.skipped.push(book.name); writeJournal(); continue;
      }
      throw error;
    }
    journal.added.push({ _id: String(product._id), name: product.name, slug: product.slug }); writeJournal();
    const saved = await Products.findById(product._id).lean();
    if (!saved || saved.images[0] !== cover.url || saved.salePrice !== book.salePrice || saved.pdfFile !== sample?.url) {
      throw new Error('Saved product verification failed: ' + book.name);
    }
    log('ADDED ' + book.name);
  }
  log(`Finished: ${journal.added.length} added. Receipt: ${journalPath}`);
  log('Restart the API with your usual PM2 command so catalogue caches refresh.');
  return journal;
}

async function attachSamples({ connection, mongoose, apiDir, catalog, apply = false, log = console.log }) {
  const products = connection.db.collection('products');
  const publisher = findNamed(await connection.db.collection('publishers').find({}).toArray(), ['Ihdah Publication', 'ইহদা পাবলিকেশন']);
  if (!publisher) throw new Error('Existing Ihdah Publication record was not found. Nothing was written.');
  const plan = [];
  // These are the two owner-supplied samples, pinned to verified live product IDs.
  for (const sourceId of [571479, 573419]) {
    const book = catalog.books.find((item) => item.sourceId === sourceId);
    const sample = book?.sample;
    if (!sample || !/^[a-f0-9]{24}$/.test(sample.targetProductId || '')) throw new Error('Missing verified sample target: ' + sourceId);
    const _id = new mongoose.Types.ObjectId(sample.targetProductId);
    const product = await products.findOne({ _id, 'publisher._id': publisher._id });
    if (!product || !existingBook(book, [product])) throw new Error('Sample target does not match the expected Ihdah book: ' + book.name);
    const url = `https://apisub.amolbooks.com/api/upload/files/ihdah-${sourceId}-sample-${sample.sha256.slice(0, 16)}.pdf`;
    if (product.pdfFile && product.pdfFile !== url) throw new Error('A different sample is already attached; left untouched: ' + book.name);
    plan.push({ book, product, url });
  }
  const pending = plan.filter((row) => row.product.pdfFile !== row.url);
  for (const row of plan) log(`${row.product.pdfFile === row.url ? 'SKIP' : 'ATTACH'} ${row.book.name} | PDF ${row.book.sample.pages} pages`);
  if (!apply || !pending.length) return { pdfUpdates: [], skipped: plan.filter((row) => row.product.pdfFile === row.url).map((row) => row.book.name) };
  const journalDir = path.join(apiDir, 'backup', 'ihdah-import');
  fs.mkdirSync(journalDir, { recursive: true });
  const journalPath = path.join(journalDir, `samples-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.json`);
  const journal = { createdAt: new Date().toISOString(), pdfUpdates: [], assets: [] };
  const writeJournal = () => fs.writeFileSync(journalPath, JSON.stringify(journal, null, 2), { mode: 0o600 });
  writeJournal();
  for (const { book, product, url } of pending) {
    const file = saveAsset(apiDir, book.sourceId, 'sample', book.sample);
    if (file.url !== url) throw new Error('Unexpected sample asset path.');
    journal.assets.push(file.path); writeJournal();
    const result = await products.updateOne(
      { _id: product._id, 'publisher._id': publisher._id, pdfFile: { $in: [null, ''] } },
      { $set: { pdfFile: url } },
    );
    const saved = await products.findOne({ _id: product._id });
    if (saved?.pdfFile !== url) throw new Error('Sample changed during attachment; existing value was preserved: ' + book.name);
    if (result.modifiedCount) {
      journal.pdfUpdates.push({ _id: String(product._id), name: product.name, previousPdfFile: product.pdfFile ?? null, hadPdfField: Object.prototype.hasOwnProperty.call(product, 'pdfFile'), pdfFile: url });
      writeJournal();
    }
  }
  log(`Finished: ${journal.pdfUpdates.length} PDFs attached. Receipt: ${journalPath}`);
  return journal;
}

async function main() {
  const args = options(process.argv.slice(2));
  const apiDir = path.resolve(process.cwd(), 'api');
  require(path.join(apiDir, 'node_modules/dotenv')).config({ path: path.join(apiDir, '.env') });
  if (process.env.PRODUCTION_BUILD !== 'true') throw new Error('Run from the production project root with PRODUCTION_BUILD=true in api/.env.');
  for (const key of ['DB_USERNAME', 'DB_PASSWORD', 'DB_NAME']) {
    if (!process.env[key]) throw new Error('Missing production database setting: ' + key);
  }
  const mongoose = require(path.join(apiDir, 'node_modules/mongoose'));
  const username = encodeURIComponent(process.env.DB_USERNAME);
  const password = encodeURIComponent(process.env.DB_PASSWORD);
  const port = process.env.DB_PORT || '27017';
  if (!/^\d+$/.test(port)) throw new Error('Invalid DB_PORT.');
  const uri = `mongodb://${username}:${password}@127.0.0.1:${port}/${encodeURIComponent(process.env.DB_NAME)}?authSource=${encodeURIComponent(process.env.AUTH_SOURCE || 'admin')}`;
  const catalog = readCatalog();
  const connection = await mongoose.createConnection(uri, { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 10000 }).asPromise();
  try { await (args.attachSamples ? attachSamples : importBooks)({ connection, mongoose, apiDir, catalog, ...args }); }
  finally { await connection.close(); }
}

module.exports = { normalize, isbnKey, existingBook, options, costPrice, importBooks, attachSamples, readCatalog };
if (require.main === module) main().catch((error) => {
  // Never echo a MongoDB connection string, credentials, or embedded data.
  console.error('Import stopped:', String(error.message).replace(/mongodb(?:\+srv)?:\/\/\S+/g, '[database connection]'));
  process.exitCode = 1;
});
