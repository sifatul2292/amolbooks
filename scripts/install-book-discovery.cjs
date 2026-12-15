const fs = require('node:fs');
const path = require('node:path');

const files = [
  'api/src/pages/book-guides/book-guides.module.ts',
  'api/src/pages/book-guides/book-guides.service.ts',
  'api/src/pages/book-guides/book-guides.routing.ts',
  'gtm-snippets/assets/book-discovery.v1.json',
  'gtm-snippets/book-guide-page.html',
  'gtm-snippets/book-guides-discovery.html',
  'scripts/report-ai-discovery.py',
  'scripts/notify-indexnow.py',
  'scripts/install-book-discovery.cjs',
];
function once(source, anchor, replacement) {
  if (source.split(anchor).length !== 2) throw Error('Missing or ambiguous integration anchor: ' + anchor);
  return source.replace(anchor, replacement);
}
function integrateMain(source) {
  if (!source.includes("import { BookGuidesService }")) {
    source = "import { BookGuidesService } from './pages/book-guides/book-guides.service';\nimport { bookGuidesRouting } from './pages/book-guides/book-guides.routing';\n" + source;
  }
  if (!source.includes('app.use(bookGuidesRouting(')) {
    const anchor = source.includes('  app.use(storefrontSeoRouting);') ? '  app.use(storefrontSeoRouting);' : '  app.use(customerManagerPages(join(__dirname, \'../..\')));';
    source = once(source, anchor, '  app.use(bookGuidesRouting((path, res) => app.get(BookGuidesService).send(path, res)));\n\n' + anchor);
  }
  const match = /const storefrontSnippetFiles = \[([\s\S]*?)\];/.exec(source);
  if (!match) throw Error('Missing snippet loader.');
  if (!match[1].includes("'book-guides-discovery.html'")) source = source.replace(match[0], match[0].replace('[', "[\n    'book-guides-discovery.html',"));
  return source;
}
function integrateModule(source) {
  if (!source.includes("import { BookGuidesModule }")) source = "import { BookGuidesModule } from './pages/book-guides/book-guides.module';\n" + source;
  if (!/\n\s*BookGuidesModule,/.test(source)) source = once(source, '    SitemapModule,', '    BookGuidesModule,\n    SitemapModule,');
  return source;
}
function integrateSitemap(source) {
  if (!source.includes('book-discovery sitemap')) {
    source = "import { readFileSync } from 'fs';\nimport { join } from 'path';\n" + source;
    source = once(source, '    smStream.end();', `    // book-discovery sitemap: dates describe editorial changes, not request time.
    const guides = JSON.parse(readFileSync(join(__dirname, '../../../..', 'gtm-snippets/assets/book-discovery.v1.json'), 'utf8'));
    guides.guides.forEach((guide) => smStream.write({ url: guide.path, lastmod: guides.updatedAt, changefreq: 'monthly', priority: 0.7 }));

    smStream.end();`);
  }
  return source;
}
function integrateStorefront(source) {
  if (!source.includes('>পাঠ-সহায়িকা</a>')) source = once(source, '<a href="${ORIGIN}/offers">অফার</a>', '<a href="${ORIGIN}/offers">অফার</a> <a href="${ORIGIN}/islamic-books">পাঠ-সহায়িকা</a>');
  if (!source.includes('const bookDiscoveryIdentity =')) {
    source = "import { publicOrganization } from '../book-guides/book-guides.service';\n" + source;
    source = once(source, '    const imagePreloads = await this.homepageImagePreloads(path);', `    const business = JSON.parse(readFileSync(join(__dirname, '../../../..', 'gtm-snippets/assets/book-discovery.v1.json'), 'utf8')).business;
    const bookDiscoveryIdentity = '<script type="application/ld+json">' + JSON.stringify(publicOrganization(business)).replace(/</g, '\\\\u003c') + '</script>';
    const imagePreloads = await this.homepageImagePreloads(path);`);
    source = once(source, '${head}${STOREFRONT_SEO_NAVIGATION}', '${head}${bookDiscoveryIdentity}${STOREFRONT_SEO_NAVIGATION}');
  }
  return source;
}
const patches = { 'api/src/main.ts':integrateMain, 'api/src/app.module.ts':integrateModule, 'api/src/pages/sitemap/sitemap.service.ts':integrateSitemap };
function install(repo, mode, snapshot, release) {
  const transforms = { ...patches };
  const storefront = 'api/src/pages/sitemap/storefront-document.service.ts';
  if (fs.existsSync(path.join(repo, storefront))) transforms[storefront] = integrateStorefront;
  const edits = Object.entries(transforms).map(([name, transform]) => ({ name, source:fs.readFileSync(path.join(repo, name), 'utf8'), transform }));
  edits.forEach(edit => edit.output = edit.transform(edit.source));
  if (release) files.forEach(name => { if (!fs.statSync(path.join(release, name)).isFile()) throw Error('Missing release file: ' + name); });
  if (mode === '--check') { console.log('Book discovery integration preflight passed; no writes.'); return; }
  if (!snapshot) throw Error('Applying requires a snapshot directory.');
  const targets = [...edits.map(edit => edit.name), ...(release ? files : [])];
  // Back up ALL targets before the first write. New paths are recorded for rollback.
  for (const name of targets) {
    const source = path.join(repo, name), backup = path.join(snapshot, name);
    if (fs.existsSync(source)) { fs.mkdirSync(path.dirname(backup), { recursive:true }); fs.copyFileSync(source, backup, fs.constants.COPYFILE_EXCL); }
    else { fs.mkdirSync(snapshot, { recursive:true }); fs.appendFileSync(path.join(snapshot, 'new-paths.txt'), name + '\n'); }
  }
  function write(name, value) {
    const target = path.join(repo, name), temporary = target + '.book-discovery-' + process.pid + '.tmp';
    fs.mkdirSync(path.dirname(target), { recursive:true });
    try { fs.writeFileSync(temporary, value, { flag:'wx' }); fs.renameSync(temporary, target); }
    finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
  }
  if (release) files.forEach(name => write(name, fs.readFileSync(path.join(release, name))));
  edits.filter(edit => edit.source !== edit.output).forEach(edit => write(edit.name, edit.output));
  console.log('Book discovery installed; recovery: ' + snapshot);
}
if (require.main === module) {
  try {
    const [repo, mode, snapshot, release] = process.argv.slice(2);
    if (!repo || !['--check', '--apply'].includes(mode)) throw Error('Usage: node install-book-discovery.cjs REPO --check|--apply [SNAPSHOT] [RELEASE]');
    install(repo, mode, snapshot, release);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { files, install, integrateMain, integrateModule, integrateSitemap, integrateStorefront };
