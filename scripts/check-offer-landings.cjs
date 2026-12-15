const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('../api/node_modules/jsdom');
const { integrate } = require('./install-offer-landings.cjs');
const source = fs.readFileSync(path.join(__dirname, '../gtm-snippets/offers-landing-pages.html'), 'utf8');
const script = source.match(/<script>([\s\S]*?)<\/script>/)[1];
const next = window => new Promise(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));

async function main() {
  const dom = new JSDOM('<body><app-root><app-offers><app-special-package><a href="/special-package-details/keep">Existing offer</a></app-special-package></app-offers></app-root></body>', {
    url:'https://www.amolbooks.com/offers', runScripts:'outside-only', pretendToBeVisual:true,
  });
  const window = dom.window, document = window.document;
  try {
    window.eval(script);
    await next(window);
    const section = document.getElementById('ab-offer-landings');
    assert.ok(section);
    assert.equal(section.querySelectorAll('.ab-ol-card').length, 6);
    const links = [...section.querySelectorAll('.ab-ol-card')].map(a => a.getAttribute('href'));
    assert.deepEqual(links, ['/product-list?collection=amol-bissokosh', '/product-list?collection=dua-bishwokosh', '/product-list?collection=abdullah-jahangir', '/product-list?collection=poro-series', '/sahabi-series', '/product-list?collection=seerat-sunnah']);
    assert.ok([...section.querySelectorAll('img')].every(image => image.alt && image.loading === 'lazy' || image.alt && image.getAttribute('loading') === 'lazy'));
    assert.equal(document.querySelector('app-special-package a').textContent, 'Existing offer');
    assert.equal(section.nextElementSibling.tagName, 'APP-SPECIAL-PACKAGE');
    window.eval(script);
    document.querySelector('app-offers').appendChild(document.createElement('span'));
    await next(window);
    assert.equal(document.querySelectorAll('#ab-offer-landings').length, 1);
    window.history.pushState({}, '', '/product-list?collection=amol-bissokosh');
    await next(window);
    assert.equal(document.getElementById('ab-offer-landings'), null);
    window.history.replaceState({}, '', '/offers/?utm_source=fixture');
    await next(window);
    assert.equal(document.querySelectorAll('#ab-offer-landings').length, 1);
    // Angular can remove and later recreate the route component.
    document.querySelector('app-offers').remove();
    await next(window);
    document.querySelector('app-root').innerHTML = '<app-offers><app-special-package>Recreated</app-special-package></app-offers>';
    await next(window);
    assert.equal(document.querySelectorAll('#ab-offer-landings').length, 1);
    const before = "local changes\nconst storefrontSnippetFiles = ['existing.html'];\nnewer routes";
    const after = integrate(before);
    assert.ok(after.includes('local changes') && after.includes('newer routes') && after.includes("'existing.html'"));
    assert.equal(integrate(after), after);
    assert.throws(() => integrate('unknown source'), /Missing snippet loader/);
    console.log('PASS: six real destinations, images, preserved packages, duplicate prevention, SPA cleanup/remount and source integration');
  } finally { window.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
