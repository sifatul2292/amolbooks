// Exercise the real installer in a disposable database; never calls production.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const mongoose = require(path.join(root, 'api/node_modules/mongoose'));
const uri = `mongodb://127.0.0.1:27017/amol_poro_samples_fixture_${process.pid}`;
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'poro-samples-check-'));
const script = path.join(root, 'scripts/install-poro-samples.cjs');
const provenance = require('../gtm-snippets/assets/poro-sample-provenance.v1.json');
const legacy = 'https://apisub.amolbooks.com/api/upload/files/-boimate-2391.pdf';
const initial = [
  { _id: new mongoose.Types.ObjectId(provenance[0].productId), slug: 'poro-2-89', pdfFile: legacy, name: 'পড়ো ২', quantity: 23, salePrice: 330 },
  { _id: new mongoose.Types.ObjectId(provenance[1].productId), slug: 'poro-4-56', name: 'পড়ো ৪', quantity: 7, salePrice: 310 },
  { _id: new mongoose.Types.ObjectId(), slug: 'unrelated', pdfFile: legacy, quantity: 99 },
];
const run = (file, args = []) => new Promise(resolve => {
  const child = spawn(process.execPath, [file, '--root', temp, ...args], { env: { ...process.env, MONGO_URI_OVERRIDE: uri } });
  let output = ''; child.stdout.on('data', b => output += b); child.stderr.on('data', b => output += b);
  child.on('close', code => resolve({ code, output }));
});
(async () => {
  fs.mkdirSync(path.join(temp, 'api'), { recursive: true });
  fs.writeFileSync(path.join(temp, 'api/package.json'), '{}');
  fs.symlinkSync(path.join(root, 'api/node_modules'), path.join(temp, 'api/node_modules'));
  fs.mkdirSync(path.join(temp, 'gtm-snippets/assets'), { recursive: true });
  for (const v of [2, 4]) fs.copyFileSync(path.join(root, `gtm-snippets/assets/poro-${v}-sample.v1.pdf`), path.join(temp, `gtm-snippets/assets/poro-${v}-sample.v1.pdf`));
  await mongoose.connect(uri);
  const products = mongoose.connection.collection('products');
  await products.insertMany(initial);
  const baseline = await products.find().sort({ slug: 1 }).toArray();
  let result = await run(script); assert.equal(result.code, 0, result.output);
  assert.deepEqual(await products.find().sort({ slug: 1 }).toArray(), baseline);
  assert.equal(fs.existsSync(path.join(temp, 'api/upload')), false);
  assert.equal(fs.existsSync(path.join(temp, 'api/backup')), false);
  // Refuse to clobber a different manually assigned sample, before creating files.
  await products.updateOne({ slug: 'poro-4-56' }, { $set: { pdfFile: 'https://example.test/editor.pdf' } });
  result = await run(script, ['--apply']); assert.equal(result.code, 1); assert.match(result.output, /already assigned/);
  assert.equal(fs.existsSync(path.join(temp, 'api/upload')), false);
  await products.updateOne({ slug: 'poro-4-56' }, { $unset: { pdfFile: '' } });
  // Preserve an unrelated uploaded file and check every non-PDF product field.
  const upload = path.join(temp, 'api/upload/files'); fs.mkdirSync(upload, { recursive: true });
  fs.writeFileSync(path.join(upload, 'keep.txt'), 'existing user upload');
  result = await run(script, ['--apply']); assert.equal(result.code, 0, result.output);
  const after = await products.find().sort({ slug: 1 }).toArray();
  for (let i = 0; i < baseline.length; i++) {
    const { pdfFile: oldPdf, ...beforeRest } = baseline[i]; const { pdfFile: newPdf, ...afterRest } = after[i];
    assert.deepEqual(afterRest, beforeRest);
    if (baseline[i].slug === 'unrelated') assert.equal(newPdf, oldPdf);
    else assert.match(newPdf, /https:\/\/apisub.amolbooks.com\/api\/upload\/files\/poro-[24]-publisher-sample-[a-f0-9]{12}\.pdf$/);
  }
  assert.equal(fs.readFileSync(path.join(upload, 'keep.txt'), 'utf8'), 'existing user upload');
  const backups = fs.readdirSync(path.join(temp, 'api/backup/db'));
  assert.equal(backups.length, 1);
  const journal = JSON.parse(fs.readFileSync(path.join(temp, 'api/backup/db', backups[0])));
  assert.deepEqual(journal.products.map(p => p.before), [{ pdfFile: legacy }, {}]);
  assert.ok(journal.products.every(p => p.status === 'verified'));
  for (const sample of provenance) {
    const product = after.find(p => p._id.toString() === sample.productId);
    assert.equal(createHash('sha256').update(fs.readFileSync(path.join(upload, product.pdfFile.split('/').pop()))).digest('hex'), sample.sha256);
  }
  result = await run(script, ['--apply']); assert.equal(result.code, 0, result.output);
  assert.equal(fs.readdirSync(path.join(temp, 'api/backup/db')).length, 1, 'Idempotent rerun creates no redundant journal');
  // A damaged existing content-addressed upload must never be overwritten.
  const filename = after.find(p => p.slug === 'poro-2-89').pdfFile.split('/').pop();
  fs.writeFileSync(path.join(upload, filename), 'corrupt');
  result = await run(script, ['--apply']); assert.equal(result.code, 1); assert.match(result.output, /existing upload differs/);
  assert.equal(fs.readFileSync(path.join(upload, filename), 'utf8'), 'corrupt');
  // The owner can run the packaged single file without any source PDF assets.
  for (const p of baseline) await products.replaceOne({ _id: p._id }, p);
  fs.rmSync(path.join(temp, 'gtm-snippets'), { recursive: true });
  fs.rmSync(path.join(upload, filename));
  const embedded = Object.fromEntries([2,4].map(v => [v, fs.readFileSync(path.join(root, `gtm-snippets/assets/poro-${v}-sample.v1.pdf`)).toString('base64')]));
  const standalone = path.join(temp, 'install-poro-samples.cjs');
  fs.writeFileSync(standalone, fs.readFileSync(script, 'utf8').replace('const EMBEDDED = null;', `const EMBEDDED = ${JSON.stringify(embedded)};`));
  result = await run(standalone, ['--apply']); assert.equal(result.code, 0, result.output);
  assert.ok((await products.find({ slug: { $in: ['poro-2-89', 'poro-4-56'] } }).toArray()).every(p => p.pdfFile.includes('publisher-sample')));
  console.log('Poro PDF installer passed: dry run, exact products, upload preservation, checksums, backups, idempotency, conflict refusal and standalone payload.');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (mongoose.connection.readyState) await mongoose.connection.dropDatabase();
  await mongoose.disconnect(); fs.rmSync(temp, { recursive: true, force: true });
});
