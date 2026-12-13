// Run after npm run build in api/. Uses an isolated Nest app without a database.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { createRequire, Module } = require('node:module');
const root = path.resolve(__dirname, '..');
process.env.NODE_PATH = [path.join(root, 'api/dist'), process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
Module._initPaths();
const apiRequire = createRequire(path.join(root, 'api/package.json'));
const { NestFactory } = apiRequire('@nestjs/core');
const { Module: NestModule, VersioningType } = apiRequire('@nestjs/common');
const { SitemapController } = require('../api/dist/pages/sitemap/sitemap.controller');
const { SitemapService } = require('../api/dist/pages/sitemap/sitemap.service');
const { StorefrontDocumentService, STOREFRONT_SEO_NAVIGATION } = require('../api/dist/pages/sitemap/storefront-document.service');
const { renderProductSeo } = require('../api/dist/pages/product/product-seo.utils');
const { AMOL_LANDING_TITLE, AMOL_LANDING_PATH } = require('../api/dist/pages/sitemap/amol-landing-seo.utils');
const { JSDOM } = apiRequire('jsdom');
const seen = [];
const products = {
  findAllPublished: async () => [{name:'Test book', slug:'50% / book'}],
  getAllProducts: async query => {
    assert.equal(query.filter.status, 'publish');
    assert.equal(query.pagination.pageSize, 2);
    return { data: [{ images: ['https://apisub.amolbooks.com/api/upload/images/cover-test.webp'] }] };
  },
  getProductOgHtml: async (slug, res) => {
    seen.push(slug);
    if (slug === 'amolbissokosh') return res.status(200).send(renderProductSeo({slug,name:'আমল বিশ্বকোষ',salePrice:900,discountType:2,discountAmount:210,quantity:10,images:['https://example.com/amol.webp']}));
    res.status(slug === '50% / book' ? 200 : 404).send('<html><head><title>Test</title><meta name="robots" content="noindex"></head><body><h1>Test</h1></body></html>');
  },
};
const lookups = [];
const catalogue = {
  page: async (kind, slug, id) => {
    lookups.push([kind, slug, id]);
    if (slug !== 'সন্দীপন প্রকাশন' && slug !== 'আরিফ-আজাদ') return null;
    return { entity: { name: slug, slug }, books: [{ name: 'Test book', slug: '50% / book' }], total: 1 };
  },
};
class TestModule {}
NestModule({controllers:[SitemapController], providers:[
  {provide:SitemapService, useValue:{}},
  {provide:StorefrontDocumentService, useValue:new StorefrontDocumentService(products,{},catalogue)},
]})(TestModule);
async function main() {
  const app = await NestFactory.create(TestModule, {logger:false});
  try {
    app.setGlobalPrefix('api');
    app.enableVersioning({type:VersioningType.URI});
    await app.listen(0, '127.0.0.1');
    const base = await app.getUrl();
    const collection = await fetch(base+'/api/storefront-document/product-list?collection=abdullah-jahangir');
    assert.equal(collection.status,200);
    const collectionHtml = await collection.text();
    assert.match(collectionHtml,/rel="canonical" href="https:\/\/www.amolbooks.com\/product-list\?collection=abdullah-jahangir"/);
    assert.match(collectionHtml,/ড. খোন্দকার আব্দুল্লাহ জাহাঙ্গীর/);
    const collectionConfig = require('../gtm-snippets/assets/abdullah-jahangir-books.v1.json');
    for (const book of collectionConfig.books) assert.ok(collectionHtml.includes('/product-details/'+book.slug));

    const home = await fetch(base+'/api/storefront-document/');
    assert.equal(home.status, 200);
    const homeHtml = await home.text();
    assert.match(homeHtml, /<app-root><div id="amol-seo-fallback"><main>/);
    assert.match(homeHtml, /rel="preload" as="image"[^>]*storefront-images\/320\/cover-test.webp/);
    products.getAllProducts = async () => { throw new Error('Unavailable'); };
    const withoutHints = await fetch(base+'/api/storefront-document/');
    assert.equal(withoutHints.status, 200, 'Image hints must fail open');
    const book = await fetch(base+'/api/storefront-document/product-details/50%25%20%2F%20book');
    assert.equal(book.status, 200);
    assert.equal(seen[0], '50% / book');
    const missing = await fetch(base+'/api/storefront-document/product-details/missing');
    assert.equal(missing.status, 404);
    assert.equal(missing.headers.get('cache-control'), 'no-store');
    const publisher = await fetch(base+'/api/storefront-document/product-list?publisher='+encodeURIComponent('সন্দীপন প্রকাশন')+'&publisherId=abc');
    assert.equal(publisher.status, 200);
    assert.deepEqual(lookups.pop(), ['publisher', 'সন্দীপন প্রকাশন', 'abc'], 'The query string reaches the document service');
    assert.ok((await publisher.text()).includes('rel="canonical" href="https://www.amolbooks.com/product-list?publisher='+encodeURIComponent('সন্দীপন প্রকাশন')+'"'));
    const author = await fetch(base+'/api/storefront-document/author-list/author-details/'+encodeURIComponent('আরিফ-আজাদ'));
    assert.equal(author.status, 200);
    assert.deepEqual(lookups.pop(), ['author', 'আরিফ-আজাদ', undefined]);
    const unknownAuthor = await fetch(base+'/api/storefront-document/author-list/author-details/nobody');
    assert.equal(unknownAuthor.status, 404);
    assert.match(await unknownAuthor.text(), /noindex/);
    const amol = await fetch(base+'/api/storefront-document'+AMOL_LANDING_PATH+'&utm_source=fixture');
    assert.equal(amol.status,200);
    const dom = new JSDOM(await amol.text(),{url:'https://www.amolbooks.com'+AMOL_LANDING_PATH,runScripts:'outside-only'});
    try {
      const document=dom.window.document;
      const snippet=fs.readFileSync(path.join(root,'gtm-snippets/amol-bissokosh-landing.html'),'utf8');
      const headline=new JSDOM(snippet.match(/<h1>([\s\S]*?)<\/h1>/)[0].replace('<br>',' '));
      assert.equal(AMOL_LANDING_TITLE,headline.window.document.querySelector('h1').textContent);headline.window.close();
      assert.equal(snippet.match(/var TITLE = '([^']+)'/)[1],AMOL_LANDING_TITLE);
      assert.equal(document.title,AMOL_LANDING_TITLE);
      assert.equal(document.querySelector('h1').textContent,AMOL_LANDING_TITLE);
      for(const selector of ['meta[property="og:title"]','meta[name="twitter:title"]'])assert.equal(document.querySelector(selector).content,AMOL_LANDING_TITLE);
      assert.equal(document.querySelector('link[rel=canonical]').href,'https://www.amolbooks.com'+AMOL_LANDING_PATH);
      const schemas=[...document.querySelectorAll('script[type="application/ld+json"]')].map(node=>JSON.parse(node.textContent));
      const product=schemas.find(item=>Array.isArray(item['@type'])&&item['@type'].includes('Product'));
      assert.equal(product.offers.price,'690.00');assert.equal(product.url,'https://www.amolbooks.com'+AMOL_LANDING_PATH);
      dom.window.fetch=url=>fetch(base+url);
      dom.window.eval(STOREFRONT_SEO_NAVIGATION.replace(/^<script>|<\/script>$/g,''));
      document.title='Generic Angular title';document.querySelector('meta[property="og:title"]').content='Generic Angular title';
      await new Promise(setImmediate);
      assert.equal(document.title,AMOL_LANDING_TITLE);assert.equal(document.querySelector('meta[property="og:title"]').content,AMOL_LANDING_TITLE);
      dom.window.history.pushState({},'','/product-list');await dom.window.__amolSeoTitleState.ready;
      assert.equal(document.title,'ইসলামিক বইয়ের সংগ্রহ | Amolbooks');
      dom.window.history.pushState({},'',AMOL_LANDING_PATH);await dom.window.__amolSeoTitleState.ready;
      assert.equal(document.title,AMOL_LANDING_TITLE);
    } finally { dom.window.close(); }
    console.log('PASS: real Nest prefix/versioning, root route, encoded percent/slash, missing-book HTTP status, publisher/author pages and Amol headline/title/social matching with SPA restoration');
  } finally { await app.close(); }
}
main().catch((error)=>{console.error(error);process.exitCode=1;});
