const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { install, updateApp, releaseFiles } = require('./install-tiktok-catalog.cjs');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'amol-tiktok-scope-'));
const release = path.resolve(__dirname, '..');
const root = path.join(temp, 'live');
const recovery = path.join(temp, 'backup');
function put(relative, value) {
  const dest = path.join(root, relative);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, value);
}
function get(relative) { return fs.readFileSync(path.join(root, relative)); }
try {
  // Model a newer live app containing extra modules and mixed line endings.
  const original = "// live hotfix\nimport { BookGuidesModule } from './pages/book-guides/book-guides.module';\nimport { SitemapModule } from './pages/sitemap/sitemap.module';\r\n\r\n@Module({\r\n  imports: [\r\n    BookGuidesModule,\r\n    SitemapModule,\r\n    CheckoutHotfixModule,\r\n  ],\r\n})\r\n";
  const expected = original.replace("import { SitemapModule } from './pages/sitemap/sitemap.module';\r\n", "import { SitemapModule } from './pages/sitemap/sitemap.module';\r\nimport { TiktokCatalogModule } from './pages/tiktok-catalog/tiktok-catalog.module';\r\n").replace('    SitemapModule,\r\n', '    SitemapModule,\r\n    TiktokCatalogModule,\r\n');
  put('api/src/app.module.ts', original);
  put('.gitignore', 'existing-live-rule\n');
  put('api/upload/images/keep.webp', 'original-upload');
  put('ui/dist/index.html', 'original-storefront');
  put('api/src/pages/sitemap/sitemap.service.ts', 'live-meta-feed');
  put('api/dist/main.js', 'live-backend-build');
  assert.equal(updateApp(original), expected);
  assert.throws(() => updateApp(original.replace('    SitemapModule,', '    UnrelatedModule,')));
  const dry = install(root, release, true);
  assert.equal(dry.length, releaseFiles.length + 2);
  assert.equal(get('api/src/app.module.ts').toString(), original);
  assert(!fs.existsSync(path.join(root, releaseFiles[0])));
  assert(!fs.existsSync(recovery));
  install(root, release, false, recovery);
  assert.equal(get('api/src/app.module.ts').toString(), expected);
  assert.equal(get('api/upload/images/keep.webp').toString(), 'original-upload');
  assert.equal(get('ui/dist/index.html').toString(), 'original-storefront');
  assert.equal(get('api/src/pages/sitemap/sitemap.service.ts').toString(), 'live-meta-feed');
  assert.equal(get('api/dist/main.js').toString(), 'live-backend-build');
  assert.equal(fs.readFileSync(path.join(recovery, 'before/api/src/app.module.ts'), 'utf8'), original);
  assert.equal(fs.readFileSync(path.join(recovery, 'before/.gitignore'), 'utf8'), 'existing-live-rule\n');
  const manifest = JSON.parse(fs.readFileSync(path.join(recovery, 'manifest.json'), 'utf8'));
  assert.equal(manifest.length, releaseFiles.length + 2);
  assert.equal(install(root, release, true).length, 0);
  for (const relative of releaseFiles) assert(get(relative).equals(fs.readFileSync(path.join(release, relative))));
  put(releaseFiles[0], 'unexpected-live-edit');
  assert.throws(() => install(root, release, false, path.join(temp, 'conflict')), /Conflicting existing file/);
  assert.equal(get(releaseFiles[0]).toString(), 'unexpected-live-edit');
  assert(!fs.existsSync(path.join(temp, 'conflict')));
  console.log('PASS: dry-run, exact live registration, idempotence, recovery manifest, conflict refusal, upload/storefront/Meta/build preservation');
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
