const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('../api/node_modules/typescript');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'gtm-snippets/amol-bissokosh-landing.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(script);
const listeners = {};
const context = {
  URL, URLSearchParams, Promise,
  location: { hostname: 'localhost', origin: 'http://localhost:3000', pathname: '/unrelated', search: '?collection=amol-bissokosh' },
  navigator: {connection:{saveData:false}},
  matchMedia:()=>({matches:false,addEventListener(){}}),
  sessionStorage:{getItem:()=>null},
  clearTimeout, setTimeout,
  window: { addEventListener() {} },
  document: { readyState: 'loading',getElementById:()=>null,addEventListener(name, callback) { listeners[name] = callback; } },
  setInterval() {},
};
vm.createContext(context);
vm.runInContext(script.replace(/\}\)\(\);\s*$/, `window.test = {
  active, esc, safeUrl, price, preview, available, inlineQuoteBody, inlineCheckoutHtml, topicsHtml, clipsHtml, playReel, reelAuto, inlineRequest, incompleteBody, captureIncomplete, localPhone, giftOfferHtml,
  fields: function (value) { inlineFields = function(){return value;}; },
  selection: function (value) { selectedQuantity = value; },
  quote: function (value) { inlineQuote = value; },
  order: function (value) { inlineOrder = value; },
  product: function (value) { product = value; },
  api: API_BASE, assets: ASSETS, catalogue: CATALOG
};})();`), context);
const test = context.window.test;
context.location.pathname='/product-list';
assert.equal(test.api, 'http://localhost:3000/api');
assert.equal(test.catalogue, 'http://localhost:3000/storefront-catalog');
assert.equal(test.active(), true);
context.location.search = '?collection=dua-bishwokosh';
assert.equal(test.active(), false, 'Existing Dua collection is untouched');
context.location.search = '?collection=amol-bissokosh';
context.location.pathname = '/product-details/amolbissokosh';
assert.equal(test.active(), false, 'The ordinary product page is untouched');
assert.equal(test.safeUrl('javascript:alert(1)'), '');
assert.equal(test.safeUrl('data:text/html,test'), '');
assert.equal(test.esc('<img onerror="x">'), '&lt;img onerror=&quot;x&quot;&gt;');
for (const [book, expected] of [
  [{ salePrice: 900, afterDiscountPrice: 630 }, 630],
  [{ salePrice: 900, discountType: 1, discountAmount: 30 }, 630],
  [{ salePrice: 900, discountType: 2, discountAmount: 270 }, 630],
  [{ salePrice: 900, discountType: 2, discountAmount: 2000 }, 0],
]) { test.product(book); assert.equal(test.price(), expected); }
test.product({status:'publish', trackQuantity:true, quantity:0});
assert.equal(test.available(), false);
test.product({status:'publish', trackQuantity:true, quantity:19, pdfFile:null});
assert.equal(test.available(), true);
assert.equal(test.preview('Read'), '', 'Missing samples are not dead buttons');
test.product({pdfFile:'https://example.com/sample.pdf', name:'<script>'});
assert.match(test.preview('Read'), /data-ab-pdf-title="&lt;script&gt;"/);

const main = fs.readFileSync(path.join(root, 'api/src/main.ts'), 'utf8');
assert.match(main, /'amol-bissokosh-landing\.html'/);
assert.match(main, /'\/api\/storefront-assets'[\s\S]*?gtm-snippets\/assets/);
const tokens = html.match(/#ab-amol-landing \{\n([\s\S]*?)\n  color:/)[1];
assert.ok(fs.readFileSync(path.join(root, 'tokens.css'), 'utf8').includes(tokens), 'Portable tokens match the deployed inline stylesheet');
for (const file of ['cover.v1.mp4','inside.v1.mp4','pages.v1.mp4','cover-poster.v1.webp','inside-poster.v1.webp','pages-poster.v1.webp','syllabus.v1.webp','reading.v1.webp','tracker.v1.webp']) {
  assert.ok(fs.statSync(path.join(root, 'gtm-snippets/assets/amol-bissokosh', file)).size > 1000, file);
}

async function checkInteractions() {
  test.product({_id:'69d4af69f87b62b239b68a0f',slug:'amolbissokosh',salePrice:900});
  const quote=test.inlineQuoteBody();
  assert.equal(quote.collection,'amol-bissokosh');
  assert.deepEqual(Array.from(quote.bookSlugs),['amolbissokosh']);
  assert.equal(quote.quantity,1);
  test.selection(2);assert.equal(test.inlineQuoteBody().quantity,2);test.selection(1);
  test.product({_id:'69d4af69f87b62b239b68a0f',slug:'amolbissokosh',salePrice:900,images:['https://example.com/cover.webp']});
  assert.match(test.giftOfferHtml(),/প্রিয়জন অফার/);assert.match(test.giftOfferHtml(),/example.com\/cover.webp/);
  assert.ok(html.indexOf('id="am-order"')<html.indexOf('<h2>আপনার প্রশ্নের উত্তর'));
  context.location.pathname='/product-list';
  test.fields({name:'Buyer',phoneNo:'০১৭১১১২৩৪৫৬',shippingAddress:'Dhaka',paymentType:'cash_on_delivery'});
  test.quote({bookTotal:1260,grandTotal:1260,deliveryCharge:0});test.selection(2);
  assert.equal(test.localPhone('+8801711123456'),'01711123456');assert.equal(test.localPhone('123'),'');
  const body=test.incompleteBody();assert.equal(body.phoneNo,'01711123456');assert.equal(body.orderedItems[0].quantity,2);assert.equal(body.deliveryCharge,0);
  let captures=0;context.fetch=async(url,options)=>{captures++;assert.match(url,/add-incomplete-order-by-anonymous$/);assert.equal(JSON.parse(options.body).name,'Buyer');return {ok:true};};
  await test.captureIncomplete(false);await test.captureIncomplete(false);assert.equal(captures,1,'Unchanged fields are not reposted');
  context.window.dataLayer=[];listeners.focusout({target:{name:'name',value:'Private customer name',closest:()=>true,checkValidity:()=>true}});
  assert.equal(context.window.dataLayer[0].event,'checkout_field_completed');assert.equal(context.window.dataLayer[0].field_name,'name');assert.ok(!JSON.stringify(context.window.dataLayer).includes('Private customer name'),'Field tracking excludes raw personal details');
  test.fields({phoneNo:'invalid'});assert.equal(test.incompleteBody(),null);
  test.order({saved:{}});assert.equal(test.incompleteBody(),null);test.order(null);
  test.fields({});test.selection(1);
  assert.match(test.inlineCheckoutHtml(), /id="am-checkout-form"/);
  assert.match(test.inlineCheckoutHtml(), /autocomplete="tel"/);
  assert.equal((test.topicsHtml().match(/<svg/g)||[]).length,8);
  assert.match(html, /<span>৩৬৫ দিনের আমল একসাথে<\/span>/);
  assert.match(test.clipsHtml(), /muted loop playsinline preload="none"/);
  assert.doesNotMatch(script,/__abCommerceBridge|buyProduct/,'Ordering stays in the embedded form');
  context.fetch=async()=>({ok:false,status:409,json:async()=>({success:false,message:'changed price or delivery'})});
  await assert.rejects(test.inlineRequest('/order/collection-checkout',{}),error=>error.status===409);
  let calls=0,reduced=false;
  context.matchMedia=()=>({matches:reduced});
  const button={setAttribute(){}};
  const caption={textContent:''};
  const figure={setAttribute(){},querySelector:selector=>selector.includes('toggle')?button:caption};
  const video={isConnected:true,dataset:{duVisible:'true'},paused:true,muted:false,closest:()=>figure,getAttribute:name=>name==='data-src'?'video.mp4':null,play:()=>{calls++;return Promise.resolve();},load(){}};
  test.playReel(video,false);assert.equal(calls,1);assert.equal(video.muted,true);
  video.dataset.duVisible='false';test.playReel(video,false);assert.equal(calls,1);
  video.dataset.duVisible='true';video.dataset.duPaused='true';test.playReel(video,false);assert.equal(calls,1);
  video.dataset.duPaused='false';context.navigator.connection.saveData=true;test.playReel(video,false);assert.equal(calls,1);
  context.navigator.connection.saveData=false;reduced=true;test.playReel(video,false);assert.equal(calls,1);
  test.playReel(video,true);assert.equal(calls,2,'Explicit play works when autoplay is reduced');
  context.document.hidden=true;test.playReel(video,true);assert.equal(calls,2,'Background tabs never play');
  await checkLifecycle();
  console.log('Amol landing: headline, illustrated topics, autoplay controls, inline form and lifecycle checks passed');
}
async function checkLifecycle() {
  const events = {}, routeEvents = {}, roots = [];
  const classes = new Set();
  const classList = {add:value=>classes.add(value), remove:value=>classes.delete(value)};
  let fail = true, resolveRequest;
  const fixture = {
    URL, URLSearchParams, Promise, clearTimeout, setTimeout,
    matchMedia:()=>({matches:false,addEventListener(){}}),navigator:{connection:{}},sessionStorage:{getItem:()=>null},
    location:{hostname:'localhost',origin:'http://localhost:3000',pathname:'/product-list',search:'?collection=amol-bissokosh'},
    window:{addEventListener:(name,callback)=>{routeEvents[name]=callback;}},
    document:{
      getElementById:()=>null,title:'Storefront',readyState:'loading',documentElement:{classList},body:{classList},
      addEventListener:(name,callback)=>{const prior=events[name];events[name]=prior?event=>{prior(event);callback(event);}:callback;},
      querySelector:()=>({prepend:element=>{element.isConnected=true;}}),
      createElement:()=>{const element={innerHTML:'',isConnected:false,querySelectorAll:()=>[],remove(){this.isConnected=false;}};roots.push(element);return element;},
    },
    setInterval(){},
    fetch:()=> fail ? Promise.reject(Error('offline')) : new Promise(resolve=>{resolveRequest=resolve;}),
  };
  vm.runInNewContext(script, fixture);
  events.DOMContentLoaded();
  await new Promise(setImmediate);
  assert.match(roots.at(-1).innerHTML, /তথ্য আনা যায়নি/);
  assert.match(roots.at(-1).innerHTML, /data-am-retry/);
  fail = false;
  events.click({target:{closest:()=>({hasAttribute:name=>name==='data-am-retry'})}});
  assert.equal(roots.length, 2, 'Retry creates a new request without duplicating the landing');
  fixture.location.search='?collection=dua-bishwokosh';
  routeEvents.popstate();
  resolveRequest({ok:true,json:async()=>({data:{_id:'amol',slug:'amolbissokosh',images:['https://example.com/book.webp'],salePrice:900}})});
  await new Promise(setImmediate);
  assert.equal(roots.filter(element=>element.isConnected).length, 0, 'A late response cannot reinsert the page after navigation');
  assert.equal(classes.has('ab-amol-page'), false, 'Native collection visibility is restored');
  assert.equal(fixture.document.title, 'Storefront');
}
checkInteractions().catch(error => { console.error(error); process.exitCode = 1; });
