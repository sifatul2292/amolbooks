// Actual Angular/cart runtime, isolated catalogue and intercepted transports. No live writes or analytics.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),assets=path.join(root,'ui/dist/angular-ui/browser');
const ts=require('../api/node_modules/typescript');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const snippet=read('gtm-snippets/dua-book-landing.html'),script=snippet.match(/<script>([\s\S]*?)<\/script>/)[1];new vm.Script(script);
const product={_id:'699306ee0d6f5e6e26335390',slug:'duwa bishhokosh',name:'দুআ বিশ্বকোষ (আরবি উচ্চারণসহ)',salePrice:900,discountType:2,discountAmount:270,quantity:19,trackQuantity:true,status:'publish',totalPages:672,currentVersion:'হার্ডকভার',weight:700,publisher:{_id:'69a545d0b32e6c3db3730fb2',name:'দারুল ফালাহ'},author:[],category:[],images:['/api/storefront-assets/dua-cover.v1.webp'],pdfFile:'https://dua.amolbooks.test/sample.pdf',videoUrl:'https://youtu.be/DkzXILgLH10',description:'দুআ ও যিকিরের সংকলন',shortDescription:'দুআ ও যিকিরের সংকলন',boughtTogetherProducts:[]};
const other={...product,_id:'000000000000000000000001',slug:'other-book',name:'Existing book',salePrice:100,discountAmount:0};
const origin='https://dua.amolbooks.test',url=origin+'/product-list?collection=dua-bishwokosh';
function runtime(file,key){const exports={};vm.runInNewContext(ts.transpileModule(read('api/src/'+file+'.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports});return exports[key];}
const source=read('ui/dist/angular-ui/browser/index.html');
const bundles=[...source.matchAll(/<script src="((?:runtime|polyfills|main)\.[^"]+)"[^>]*><\/script>/g)].map(m=>m[0]).join(''),css=source.match(/<link rel="stylesheet" href="styles[^"]+">/)[0];
const nativeTracking=[...source.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes('var _purchaseFired='))[0];
const snippets=['meta-match-data','checkout-payment','commerce-events','dua-book-landing'].map(n=>read('gtm-snippets/'+n+'.html')).join('\n');
const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="/">'+css+snippets+'</head><body><app-root></app-root>'+bundles+'<script>'+runtime('storefront-product-sections-script','STOREFRONT_PRODUCT_SECTIONS_SCRIPT')+'</script>'+nativeTracking+'</body></html>';
async function setup(browser,options={}){
 const context=await browser.newContext({viewport:{width:390,height:844}}),errors=[],posts=[],embeds=[];let productReads=0;let account=[{_id:'existing-cart',product:other,selectedQty:2,cartType:0}];
 const book={...product,...options.product};
 await context.addInitScript(({auth,id})=>{if(window.top!==window)return;if(!localStorage.getItem('Amolbooks_USER_CART_1'))localStorage.setItem('Amolbooks_USER_CART_1',JSON.stringify([{product:id,selectedQty:2}]));if(auth)window.__abCartAuthorization='Bearer fixture';window.addEventListener('pagehide',()=>{sessionStorage.setItem('fixture-events',JSON.stringify((window.dataLayer||[]).filter(e=>e&&e.event)));});},{auth:!!options.auth,id:other._id});
 const json=(route,data)=>route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data,count:Array.isArray(data)?data.length:1})});
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),p=decodeURIComponent(u.pathname);if(/youtube(?:-nocookie)?\.com/.test(u.hostname))embeds.push(req.url());
  if(p.startsWith('/api/')){
   if(p.startsWith('/api/storefront-assets/')){const f=path.join(root,'gtm-snippets/assets',path.basename(p));return fs.existsSync(f)?route.fulfill({path:f}):route.abort();}
   if(p.includes('/product/get-by-slug/')){productReads++;if(options.failFirst&&productReads===1)return route.fulfill({status:503,body:'Unavailable'});return json(route,p.endsWith(book.slug)?book:other);}
   if(p.includes('/product/get-products-by-ids')||p.includes('/product/get-all'))return json(route,[book,other]);
   if(p==='/api/cart/get-local-cart-items')return json(route,req.postDataJSON().map(i=>({...i,product:i.product===book._id?book:other})));
   if(p==='/api/cart/get-carts-by-user')return json(route,account);
   if(p==='/api/cart/add-to-cart'){const b=req.postDataJSON();posts.push(b);assert.equal(b.product,book._id);account.push({_id:'new-cart',product:book,selectedQty:1,cartType:0});return json(route,{});}
   if(p.includes('/setting'))return json(route,{incompleteOrder:{isEnableIncompleteOrder:false}});
   if(p.includes('/shipping-charge'))return json(route,{deliveryInDhaka:60,deliveryOutsideDhaka:75});
   if(p.includes('/order-offer'))return json(route,{giftEnabled:false});
   if(p.includes('/shop-information'))return json(route,{siteName:'Amol Books',phones:[],emails:[],addresses:[]});
   return json(route,[]);
  }
  if(u.origin===origin){
   if(/^\/(?:product-details\/[^/]+|product-list|checkout)$/.test(p))return route.fulfill({contentType:'text/html',body:html});
   const f=path.join(assets,p);if(f.startsWith(assets+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile())return route.fulfill({path:f});
  }
  return route.abort();
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(url);await page.locator('#ab-dua-landing').waitFor();if(book.quantity!==0&&!options.failFirst)await page.locator('#ab-dua-landing .du-hero [data-du-buy]:not([disabled])').waitFor();
 return {page,context,errors,posts,embeds,account:()=>account};
}
(async()=>{
 assert.match(read('api/src/main.ts'),/'dua-book-landing.html'/);
 const tokenBlock=snippet.match(/#ab-dua-landing \{([\s\S]*?)\n\}/)[0];assert.ok(read('tokens.css').includes(tokenBlock),'Portable scoped tokens match page');
 const files=['dua-cover.v1.webp','dua-sample-contents.v1.webp','dua-sample-prayer.v1.webp','dua-sample-worry.v1.webp','dua-video-poster.v1.webp'];
 assert.ok(files.reduce((n,f)=>n+fs.statSync(path.join(root,'gtm-snippets/assets',f)).size,0)<400000,'Landing image byte budget');
 const browser=await chromium.launch({channel:'chrome',headless:true,timeout:15000});
 try{
  for(const auth of [false,true]){
   const t=await setup(browser,{auth});assert.equal(await t.page.locator('.du-hero .du-price strong').innerText(),'৳630');
   assert.equal(await t.page.locator('#ab-dua-landing').count(),1);assert.equal(await t.page.locator('.du-gallery img[loading=lazy]').count(),2);
   assert.equal(await t.page.locator('.du-cover img').getAttribute('fetchpriority'),'high');assert.equal(await t.page.locator('#ab-dua-landing iframe, #ab-dua-landing video').count(),0);
   assert.equal(await t.page.locator('.du-hero .ab-book-action--preview').getAttribute('data-ab-pdf-file'),product.pdfFile);
   for(const width of [320,375,414,768,1440,1920]){
    await t.page.setViewportSize({width,height:900});assert.equal(await t.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'No overflow at '+width);
    assert.equal(await t.page.locator('.du-hero .du-button').evaluateAll(buttons=>buttons.every(b=>b.scrollWidth<=b.clientWidth)),true,'Readable CTA at '+width);
   }
   const contrast=await t.page.evaluate(()=>{
    const css=getComputedStyle(document.querySelector('#ab-dua-landing')),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');canvas.width=canvas.height=1;
    function luminance(token){ctx.fillStyle=css.getPropertyValue(token).trim();ctx.fillRect(0,0,1,1);const rgb=[...ctx.getImageData(0,0,1,1).data].slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];}
    const pairs=[['--color-ink','--color-paper'],['--color-muted','--color-paper'],['--color-muted','--color-surface'],['--color-accent-ink','--color-accent'],['--color-accent-ink','--color-accent-hover'],['--color-accent','--color-paper'],['--color-on-dark','--color-hero'],['--color-dark-muted','--color-hero'],['--color-gold','--color-hero']];
    return pairs.map(pair=>{const a=luminance(pair[0]),b=luminance(pair[1]);return {pair,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};});
   });for(const pair of contrast)assert.ok(pair.ratio>=4.5,JSON.stringify(pair));
   await t.page.getByText('প্রায় ১২০০টি কি শুধু দুআ?',{exact:true}).click();assert.match(await t.page.locator('details[open]').innerText(),/দুআ ও যিকির মিলিয়ে/);
   await t.page.evaluate(()=>{
    const native=window.__abCommerceBridge.buyProduct;let resume;const gate=new Promise(resolve=>{resume=resolve;});window.fixtureResume=resume;window.fixtureBuyCalls=0;
    window.__abCommerceBridge.buyProduct=product=>{window.fixtureBuyCalls++;return gate.then(()=>native(product));};
   });
   await t.page.locator('.du-hero [data-du-buy]').click();await t.page.locator('.du-hero [data-du-buy]').evaluate(button=>button.click());assert.equal(await t.page.evaluate(()=>window.fixtureBuyCalls),1);await t.page.evaluate(()=>window.fixtureResume());await t.page.waitForURL(origin+'/checkout');
   const events=await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('fixture-events')||'[]'));assert.equal(events.filter(e=>e.event==='view_item').length,1);const added=events.filter(e=>e.event==='add_to_cart');assert.equal(added.length,1);assert.equal(added[0].ecommerce.value,630);assert.equal(added[0].ecommerce.items[0].item_id,product._id);
   if(auth){assert.equal(t.posts.length,1);assert.equal(t.account().find(r=>r.product._id===other._id).selectedQty,2);}
   else {const rows=await t.page.evaluate(()=>JSON.parse(localStorage.getItem('Amolbooks_USER_CART_1')));assert.equal(rows.find(r=>(r.product&&r.product._id||r.product)===product._id).selectedQty,1);assert.equal(rows.find(r=>(r.product&&r.product._id||r.product)===other._id).selectedQty,2);}
   assert.equal(await t.page.locator('#ab-dua-landing').count(),0);assert.equal(await t.page.evaluate(()=>document.body.classList.contains('ab-dua-page')),false);
   assert.deepEqual(t.embeds,[],'No third-party video before clicking');assert.deepEqual(t.errors,[]);await t.context.close();
  }
  let t=await setup(browser,{product:{discountAmount:350}});assert.equal(await t.page.locator('.du-hero .du-price strong').innerText(),'৳550');
  await t.page.evaluate(()=>{window.__abCommerceBridge.buyProduct=()=>Promise.reject(new Error('fixture'));});await t.page.locator('.du-hero [data-du-buy]').click();await t.page.locator('[data-du-status]').filter({hasText:'আবার চেষ্টা করুন'}).waitFor();assert.equal(await t.page.locator('.du-hero [data-du-buy]').isEnabled(),true);await t.context.close();
  t=await setup(browser,{product:{quantity:0}});assert.equal(await t.page.locator('.du-hero [data-du-buy]').isEnabled(),false);assert.equal(await t.page.locator('.du-hero [data-du-buy]').innerText(),'এখন স্টকে নেই');await t.context.close();
  t=await setup(browser);assert.equal(await t.page.locator('[data-du-video]').count(),1);assert.equal(await t.page.locator('.du-source[href="https://www.youtube.com/watch?v=DkzXILgLH10"]').count(),1);
  await t.page.locator('[data-du-video]').click();assert.equal(await t.page.locator('.du-video-frame iframe').getAttribute('src'),'https://www.youtube-nocookie.com/embed/DkzXILgLH10?autoplay=1');
  await t.page.evaluate(()=>{history.pushState({},'', '/product-details/duwa%20bishhokosh');window.dispatchEvent(new PopStateEvent('popstate'));});await t.page.locator('app-product-details .product-title').waitFor();await t.page.waitForFunction(()=>!document.body.classList.contains('ab-dua-page'));assert.equal(await t.page.locator('#ab-dua-landing').count(),0);assert.equal(await t.page.evaluate(()=>document.body.classList.contains('ab-dua-page')),false);assert.equal(await t.page.locator('app-product-details .product-title').isVisible(),true);await t.context.close();
  t=await setup(browser,{failFirst:true});await t.page.locator('[data-du-retry]').waitFor();await t.page.locator('[data-du-retry]').click();await t.page.locator('.du-hero [data-du-buy]:not([disabled])').waitFor();assert.equal(await t.page.locator('.du-hero .du-price strong').innerText(),'৳630');await t.context.close();
  console.log('Dua landing passed: real Angular guest/auth checkout and cart preservation, one correct add_to_cart event despite repeated clicks, current price/stock, retry feedback, no initial embed, lazy images/byte budget, FAQ, 320–1920px layouts, CTA readability and text contrast and native product page restoration, publisher video click-to-play, load failure/retry. All external transports blocked.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
