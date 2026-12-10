// From /home/amolbooks: node scripts/install-poro-samples.cjs [--apply]
// Dry run by default. The standalone output includes both PDFs and needs only this file.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');
const EMBEDDED = null;
const samples = [
  { id: '69d4d8d9f87b62b239b68dc2', slug: 'poro-2-89', volume: 2, sha256: '86c220231fd3cad626b292ea4ce5ef0da578aac5956d0ebab183aaf33d88416c', legacy: 'https://apisub.amolbooks.com/api/upload/files/-boimate-2391.pdf' },
  { id: '69d4d9ecf87b62b239b68e20', slug: 'poro-4-56', volume: 4, sha256: '7fcdc0e862a2e0be19140b4c3fb6aeb0e6029dcd5e29e7929ab1d37f168ca3d3', legacy: '' },
];
const args = process.argv.slice(2);
const rootIndex = args.indexOf('--root');
if (args.some((arg, index) => arg !== '--apply' && arg !== '--root' && !(rootIndex >= 0 && index === rootIndex + 1)) || (rootIndex >= 0 && !args[rootIndex + 1])) {
  throw new Error('Usage: node install-poro-samples.cjs [--root /home/amolbooks] [--apply]');
}
const root = path.resolve(rootIndex >= 0 ? args[rootIndex + 1] : process.cwd());
const apply = args.includes('--apply');
const req = createRequire(path.join(root, 'api/package.json'));
const mongoose = req('mongoose');
const hash = data => crypto.createHash('sha256').update(data).digest('hex');

function databaseUri() {
  if (process.env.MONGO_URI_OVERRIDE) {
    if (!/^mongodb:\/\/127\.0\.0\.1:\d+\/amol_poro_samples_fixture_[a-z0-9_]+$/.test(process.env.MONGO_URI_OVERRIDE)) {
      throw new Error('MONGO_URI_OVERRIDE is restricted to a disposable local sample fixture.');
    }
    return process.env.MONGO_URI_OVERRIDE;
  }
  const env = {};
  for (const line of fs.readFileSync(path.join(root, 'api/.env'), 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match) env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  if (env.PRODUCTION_BUILD !== 'true') throw new Error('api/.env must have PRODUCTION_BUILD=true; refusing to guess the database.');
  for (const key of ['DB_USERNAME', 'DB_PASSWORD', 'DB_PORT', 'DB_NAME', 'AUTH_SOURCE']) {
    if (!env[key]) throw new Error(`Missing ${key} in api/.env`);
  }
  return `mongodb://${encodeURIComponent(env.DB_USERNAME)}:${encodeURIComponent(env.DB_PASSWORD)}@127.0.0.1:${env.DB_PORT}/${env.DB_NAME}?authSource=${encodeURIComponent(env.AUTH_SOURCE)}`;
}

async function install() {
  // Validate every payload before connecting or writing anything.
  const payloads = samples.map(sample => {
    const bytes = EMBEDDED ? Buffer.from(EMBEDDED[sample.volume], 'base64') : fs.readFileSync(path.join(root, `gtm-snippets/assets/poro-${sample.volume}-sample.v1.pdf`));
    if (bytes.subarray(0, 5).toString() !== '%PDF-' || hash(bytes) !== sample.sha256) throw new Error(`Poro ${sample.volume}: PDF checksum mismatch`);
    return bytes;
  });
  await mongoose.connect(databaseUri(), { serverSelectionTimeoutMS: 8000 });
  const products = mongoose.connection.collection('products');
  const plan = [];
  for (const [index, sample] of samples.entries()) {
    const product = await products.findOne({ _id: new mongoose.Types.ObjectId(sample.id), slug: sample.slug });
    if (!product) throw new Error(`Poro ${sample.volume}: expected product ID/slug not found`);
    const filename = `poro-${sample.volume}-publisher-sample-${sample.sha256.slice(0, 12)}.pdf`;
    const url = `https://apisub.amolbooks.com/api/upload/files/${filename}`;
    if (product.pdfFile && product.pdfFile !== sample.legacy && product.pdfFile !== url) {
      throw new Error(`Poro ${sample.volume}: another sample is already assigned; kept unchanged`);
    }
    const file = path.join(root, 'api/upload/files', filename);
    if (fs.existsSync(file) && hash(fs.readFileSync(file)) !== sample.sha256) throw new Error(`Poro ${sample.volume}: existing upload differs; kept unchanged`);
    plan.push({ sample, product, filename, file, url, bytes: payloads[index] });
    console.log(`${apply ? 'Apply' : 'Preview'}: Poro ${sample.volume}, ${product.slug} -> ${url}${product.pdfFile === url ? ' (already linked)' : ''}`);
  }
  if (!apply) { console.log('No changes. Run again with --apply to attach both samples.'); return; }
  if (plan.every(item => item.product.pdfFile === item.url && fs.existsSync(item.file))) {
    console.log('Both samples are already installed and verified.'); return;
  }
  const backupDir = path.join(root, 'api/backup/db');
  fs.mkdirSync(backupDir, { recursive: true });
  const journalFile = path.join(backupDir, `poro-samples-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.json`);
  const journal = { createdAt: new Date().toISOString(), products: plan.map(item => ({ id: item.sample.id, slug: item.sample.slug, before: Object.hasOwn(item.product, 'pdfFile') ? { pdfFile: item.product.pdfFile } : {}, after: { pdfFile: item.url }, sha256: item.sample.sha256, status: 'pending' })) };
  fs.writeFileSync(journalFile, JSON.stringify(journal, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  console.log('Previous links saved to ' + journalFile);
  fs.mkdirSync(path.join(root, 'api/upload/files'), { recursive: true });
  for (const [index, item] of plan.entries()) {
    try { fs.writeFileSync(item.file, item.bytes, { flag: 'wx' }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    if (hash(fs.readFileSync(item.file)) !== item.sample.sha256) throw new Error('Upload checksum mismatch; no product link written');
    const filter = { _id: item.product._id, slug: item.sample.slug, pdfFile: Object.hasOwn(item.product, 'pdfFile') ? item.product.pdfFile : { $exists: false } };
    // Compare-and-set preserves a sample changed by an editor after our preflight.
    const result = await products.updateOne(filter, { $set: { pdfFile: item.url } });
    if (result.matchedCount !== 1) throw new Error(`Poro ${item.sample.volume}: product changed during installation; see journal before retrying`);
    const saved = await products.findOne({ _id: item.product._id });
    if (saved.pdfFile !== item.url) throw new Error('Product readback failed');
    journal.products[index].status = 'verified';
    fs.writeFileSync(journalFile + '.tmp', JSON.stringify(journal, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(journalFile + '.tmp', journalFile);
  }
  console.log('Both product PDF links and uploaded file checksums verified. Restart amolbooks-api to clear cached catalogue data.');
}

install().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
