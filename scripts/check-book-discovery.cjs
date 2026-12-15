const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const ts = require('../api/node_modules/typescript');
const { JSDOM } = require('../api/node_modules/jsdom');
const express = require('../api/node_modules/express');
const installer = require('./install-book-discovery.cjs');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions:{ module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2017, experimentalDecorators:true, emitDecoratorMetadata:true } }).outputText, filename);
const { renderGuide, BookGuidesService } = require('../api/src/pages/book-guides/book-guides.service.ts');
const { bookGuidesRouting } = require('../api/src/pages/book-guides/book-guides.routing.ts');
const root = path.join(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'gtm-snippets/assets/book-discovery.v1.json')));
const template = fs.readFileSync(path.join(root, 'gtm-snippets/book-guide-page.html'), 'utf8');
const next = window => new Promise(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));

async function main() {
  const slugs = [...new Set(data.guides.flatMap(guide => guide.sections.flatMap(section => (section.books || []).map(book => book.slug))))];
  const books = slugs.map(slug => ({ slug, name:'বই <script>alert(1)</script>', author:[{name:'লেখক & সহলেখক'}], publisher:{name:'প্রকাশক'}, quantity:5, salePrice:360, discountType:1, discountAmount:20, images:['https://apisub.amolbooks.com/api/upload/images/test.webp'] }));
  for (const guide of data.guides) {
    const dom = new JSDOM(renderGuide(data, guide, books, template));
    const document = dom.window.document;
    assert.equal(document.querySelectorAll('h1').length, 1);
    assert.equal(document.querySelector('link[rel=canonical]').href, data.business.url + guide.path);
    assert.ok(!document.documentElement.textContent.includes('{{'));
    assert.equal(document.querySelectorAll('script:not([type="application/ld+json"])').length, 0);
    const schemas = [...document.querySelectorAll('script[type="application/ld+json"]')].map(node => JSON.parse(node.textContent));
    assert.equal(schemas[0]['@type'], 'Organization');
    assert.equal(schemas[0].sameAs[0], 'https://www.facebook.com/amolbooksbd');
    assert.equal(schemas[2].itemListElement.length, document.querySelectorAll('.guide-book').length);
    for (const node of document.querySelectorAll('.guide-book-price')) assert.equal(node.textContent, '৳288');
    for (const link of document.querySelectorAll('.guide-book h3 a')) assert.equal(link.textContent, 'বই <script>alert(1)</script>');
    assert.ok([...document.querySelectorAll('a')].every(link => !link.href.startsWith('javascript:')));
    dom.window.close();
  }
  const dangerous = {...books[0], images:['javascript:alert(1)'], quantity:0};
  const safe = renderGuide(data, data.guides[0], [dangerous], template);
  assert.ok(!safe.includes('src="javascript:'));
  assert.ok(safe.includes('বর্তমানে স্টক নেই'));

  let queries = 0;
  const model = {find(filter) { queries++; assert.equal(filter.status, 'publish'); assert.ok(filter.slug.$in.length); return {select(fields) { assert.ok(!fields.includes('purchase')); return {maxTimeMS(value) {assert.equal(value, 5000); return {lean:async () => books};}};}};}};
  const service = new BookGuidesService(model);
  const app = express();
  app.use(bookGuidesRouting((path, res) => service.send(path, res)));
  app.use((req, res) => res.status(418).send('Passed to existing application'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  const request = (route, options = {}) => new Promise((resolve, reject) => {
    const req = require('node:http').request(url + route, {...options, headers:{Host:'www.amolbooks.com', ...options.headers}}, response => {
      let body = ''; response.setEncoding('utf8'); response.on('data', chunk => body += chunk);
      response.on('end', () => resolve({status:response.statusCode, headers:{get:name => response.headers[name.toLowerCase()] || null}, text:async () => body}));
    });
    req.on('error', reject); req.end();
  });
  try {
    let response = await request('/islamic-books');
    assert.equal(response.status, 200); assert.equal(response.headers.get('content-language'), 'bn-BD');
    assert.ok((await response.text()).includes(data.guides[0].title));
    response = await request('/islamic-books', {method:'HEAD'});
    assert.equal(response.status, 200); assert.equal(await response.text(), ''); assert.equal(queries, 1);
    for (const route of ['/islamic-books/', '/islamic-books?utm_source=chatgpt.com']) {
      response = await request(route); assert.equal(response.status, 301); assert.equal(response.headers.get('location'), data.business.url + '/islamic-books');
    }
    response = await request('/guides/seerah-books', {headers:{Host:'apisub.amolbooks.com'}});
    assert.equal(response.status, 301); assert.equal(response.headers.get('location'), data.business.url + '/guides/seerah-books');
    response = await request('/guides/missing'); assert.equal(response.status, 404); assert.equal(response.headers.get('x-robots-tag'), 'noindex');
    const oldKey = process.env.AMOL_INDEXNOW_KEY;
    try {
      process.env.AMOL_INDEXNOW_KEY = 'a'.repeat(32);
      response = await request('/' + 'a'.repeat(32) + '.txt');
      assert.equal(response.status, 200); assert.equal(await response.text(), 'a'.repeat(32)); assert.equal(response.headers.get('x-robots-tag'), 'noindex');
      assert.equal((await request('/' + 'b'.repeat(32) + '.txt')).status, 418);
    } finally { if (oldKey == null) delete process.env.AMOL_INDEXNOW_KEY; else process.env.AMOL_INDEXNOW_KEY = oldKey; }
    for (const route of ['/api/product/get-all', '/cart', '/product-list']) assert.equal((await request(route)).status, 418);
    assert.equal((await request('/islamic-books', {method:'POST'})).status, 418);
    const failing = new BookGuidesService({find() { throw Error('private database detail'); }});
    let body = '', status;
    await failing.send('/islamic-books', {setHeader(){},status(value){status=value;return this;},type(){return this;},send(value){body=value;}});
    assert.equal(status, 503); assert.ok(!body.includes('private database'));
  } finally { await new Promise(resolve => server.close(resolve)); }

  const snippet = fs.readFileSync(path.join(root, 'gtm-snippets/book-guides-discovery.html'), 'utf8');
  const script = snippet.match(/<script>([\s\S]*?)<\/script>/)[1];
  const dom = new JSDOM('<body><app-home><div>Native home</div></app-home></body>', {url:data.business.url, runScripts:'outside-only', pretendToBeVisual:true});
  const observers = [], OriginalObserver = dom.window.MutationObserver;
  dom.window.MutationObserver = class extends OriginalObserver { constructor(callback) {super(callback);observers.push(this);} };
  try {
    const window = dom.window, document = window.document;
    window.eval(script); await next(window);
    assert.equal(document.querySelectorAll('#ab-book-guides a').length, 4);
    const host = document.createElement('main'); host.id = 'ab-homepage-redesign'; host.innerHTML = '<section>First shelf</section><section>Second shelf</section>'; document.body.appendChild(host);
    await next(window);
    assert.equal(document.querySelector('#ab-book-guides').parentElement, host);
    assert.equal(host.children[1].id, 'ab-book-guides');
    window.eval(script); await next(window); assert.equal(document.querySelectorAll('#ab-book-guides').length, 1);
    window.history.pushState({}, '', '/cart'); await next(window); assert.equal(document.querySelector('#ab-book-guides'), null);
    window.history.replaceState({}, '', '/'); await next(window); assert.equal(document.querySelectorAll('#ab-book-guides').length, 1);
  } finally { observers.forEach(observer => observer.disconnect()); await next(dom.window); dom.window.close(); }

  for (const [filename, integrate] of [['api/src/main.ts',installer.integrateMain], ['api/src/app.module.ts',installer.integrateModule], ['api/src/pages/sitemap/sitemap.service.ts',installer.integrateSitemap]]) {
    const source = fs.readFileSync(path.join(root, filename), 'utf8') + '\n// Preserve unrelated local work\n';
    const updated = integrate(source);
    assert.ok(updated.includes('// Preserve unrelated local work')); assert.equal(integrate(updated), updated);
  }
  assert.throws(() => installer.integrateMain('unknown source'), /anchor/);
  const snapshotRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'book-guides-installer-'));
  try {
    const repo = path.join(snapshotRoot, 'repo'), snapshot = path.join(snapshotRoot, 'backup');
    for (const filename of ['api/src/main.ts','api/src/app.module.ts','api/src/pages/sitemap/sitemap.service.ts']) {
      fs.mkdirSync(path.dirname(path.join(repo, filename)), {recursive:true}); fs.copyFileSync(path.join(root, filename), path.join(repo, filename));
    }
    installer.install(repo, '--check', null, root);
    assert.ok(!fs.existsSync(snapshot));
    installer.install(repo, '--apply', snapshot, root);
    assert.ok(fs.existsSync(path.join(snapshot,'api/src/main.ts')));
    assert.ok(fs.readFileSync(path.join(snapshot, 'new-paths.txt'), 'utf8').includes('book-guide-page.html'));
    assert.deepEqual(fs.readFileSync(path.join(repo,'gtm-snippets/assets/book-discovery.v1.json')), fs.readFileSync(path.join(root,'gtm-snippets/assets/book-discovery.v1.json')));
  } finally { fs.rmSync(snapshotRoot, {recursive:true, force:true}); }
  console.log('PASS: four no-JavaScript guides, prices, escaped text/schema, published-only/cache/error behavior, canonical/HEAD/404 routes, preserved application routes, homepage SPA mount/move/cleanup, guarded installer and backups.');
}
main().catch(error => {console.error(error);process.exitCode=1;});
