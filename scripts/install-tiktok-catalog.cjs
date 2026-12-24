// Scoped installer: never replace the live AppModule with a branch copy.
// Usage: node install-tiktok-catalog.cjs REPO --check RELEASE
//        node install-tiktok-catalog.cjs REPO --apply RELEASE SNAPSHOT
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const moduleFiles = [
  'tiktok-catalog-data.ts', 'tiktok-catalog-images.ts',
  'tiktok-catalog.controller.ts', 'tiktok-catalog.module.ts',
  'tiktok-catalog.service.ts',
].map(name => 'api/src/pages/tiktok-catalog/' + name);
const releaseFiles = [...moduleFiles, 'scripts/validate-tiktok-catalog.py', 'scripts/check-tiktok-catalog.cjs', 'scripts/nginx-tiktok-catalog.conf.example'];
const appFile = 'api/src/app.module.ts';
const ignoreFile = '.gitignore';
const anchorImport = "import { SitemapModule } from './pages/sitemap/sitemap.module';";
const addedImport = "import { TiktokCatalogModule } from './pages/tiktok-catalog/tiktok-catalog.module';";
const anchorRegistration = '    SitemapModule,';
const addedRegistration = '    TiktokCatalogModule,';
const cacheIgnore = 'api/.tiktok-catalog-cache/';

function updateApp(source) {
  const lines = source.split(/\r?\n/);
  const counts = [anchorImport, anchorRegistration, addedImport, addedRegistration].map(line => lines.filter(item => item === line).length);
  if (counts[0] !== 1 || counts[1] !== 1 || counts[2] !== counts[3] || counts[2] > 1) throw new Error('Unexpected AppModule integration anchors; stop and inspect live source');
  if (counts[2] === 1) return source;
  // Replace exact line+EOL only; preserve all other bytes, including mixed EOLs.
  let result = source;
  for (const [anchor, addition] of [[anchorImport, addedImport], [anchorRegistration, addedRegistration]]) {
    const pattern = new RegExp('^' + anchor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\r?\\n)', 'm');
    if (!pattern.test(result)) throw new Error('Missing AppModule line ending');
    result = result.replace(pattern, (matched, lineEnding) => matched + addition + lineEnding);
  }
  return result;
}

function readFile(root, relative, required = false) {
  const parts = relative.split('/');
  let current = root;
  for (let i = 0; i < parts.length; i++) {
    current = path.join(current, parts[i]);
    try {
      const stat = fs.lstatSync(current);
      if (stat.isSymbolicLink() || (i < parts.length - 1 ? !stat.isDirectory() : !stat.isFile())) throw new Error('Unexpected filesystem entry: ' + relative);
    } catch (err) {
      if (err.code === 'ENOENT' && !required) return null;
      throw err;
    }
  }
  return { bytes: fs.readFileSync(current), mode: fs.statSync(current).mode & 0o777 };
}

function makePlan(root, release) {
  const app = readFile(root, appFile, true);
  const ignore = readFile(root, ignoreFile, true);
  const plan = [];
  for (const name of releaseFiles) {
    const incoming = readFile(release, name, true);
    if (!incoming.bytes.length) throw new Error('Empty release file: ' + name);
    const old = readFile(root, name);
    if (old && !old.bytes.equals(incoming.bytes)) throw new Error('Conflicting existing file; refusing replacement: ' + name);
    if (!old) plan.push({ name, old, bytes: incoming.bytes, mode: 0o644 });
  }
  const oldIgnore = ignore.bytes.toString('utf8');
  const newIgnore = oldIgnore.split(/\r?\n/).includes(cacheIgnore) ? oldIgnore : oldIgnore + (oldIgnore.endsWith('\n') ? '' : '\n') + '\n# Generated TikTok catalog cache\n' + cacheIgnore + '\n';
  if (newIgnore !== oldIgnore) plan.push({ name: ignoreFile, old: ignore, bytes: Buffer.from(newIgnore), mode: ignore.mode });
  const oldApp = app.bytes.toString('utf8');
  const newApp = updateApp(oldApp);
  if (newApp !== oldApp) plan.push({ name: appFile, old: app, bytes: Buffer.from(newApp), mode: app.mode }); // registration last
  return plan;
}

function atomicWrite(file, bytes, mode) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = file + '.tiktok-' + crypto.randomBytes(8).toString('hex') + '.tmp';
  try {
    fs.writeFileSync(temp, bytes, { flag: 'wx', mode });
    fs.chmodSync(temp, mode);
    fs.renameSync(temp, file);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}

function install(root, release, check, snapshot) {
  const plan = makePlan(root, release);
  console.log('[tiktok-catalog] exact file plan:\n' + (plan.map(entry => '  ' + entry.name).join('\n') || '  already installed'));
  if (check || !plan.length) return plan;
  if (!snapshot) throw new Error('Missing recovery directory');
  // Save every prior byte before writing the first destination.
  const manifest = plan.map(({ name, old, bytes }) => ({
    path: name, existed: !!old,
    beforeSha256: old ? crypto.createHash('sha256').update(old.bytes).digest('hex') : null,
    afterSha256: crypto.createHash('sha256').update(bytes).digest('hex'),
  }));
  for (const entry of plan) {
    if (entry.old) atomicWrite(path.join(snapshot, 'before', entry.name), entry.old.bytes, entry.old.mode);
  }
  atomicWrite(path.join(snapshot, 'manifest.json'), Buffer.from(JSON.stringify(manifest, null, 2) + '\n'), 0o600);
  // Refuse a concurrent edit between preflight and installation.
  for (const entry of plan) {
    const actual = readFile(root, entry.name);
    if (!!actual !== !!entry.old || (actual && !actual.bytes.equals(entry.old.bytes))) throw new Error('File changed during preflight: ' + entry.name);
  }
  for (const entry of plan) atomicWrite(path.join(root, entry.name), entry.bytes, entry.mode);
  return plan;
}

module.exports = { releaseFiles, makePlan, install, updateApp };
if (require.main === module) {
  const [root, command, release, snapshot] = process.argv.slice(2);
  if (!root || !release || !['--check', '--apply'].includes(command)) throw new Error('Expected REPO --check|--apply RELEASE [SNAPSHOT]');
  install(fs.realpathSync(root), fs.realpathSync(release), command === '--check', snapshot);
}
