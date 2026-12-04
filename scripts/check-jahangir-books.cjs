// Real Angular shell/cart, local API fixtures; no orders, payments or external writes.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {chromium}=require('playwright');
const ts=require('../api/node_modules/typescript');
const root=path.resolve(__dirname,'..'),assets=path.join(root,'ui/dist/angular-ui/browser');
const config=JSON.parse(fs.readFileSync(path.join(root,'gtm-snippets/assets/abdullah-jahangir-books.v2.json')));
const origin='https://collection.amolbooks.test',url=origin+'/product-list?collection=abdullah-jahangir';
const ids=['6af586ca7c9ee7a9c7e699f9','6af586ca7c9ee7a9c7e69a02','6af586ca7c9ee7a9c7e69a05','6af586ca7c9ee7a9c7e69a0b','6af586ca7c9ee7a9c7e69a2c','6af586ca7c9ee7a9c7e69a29'];
const prices=[[550,209],[540,162],[360,136],[550,165],[540,205],[480,139]];
const weights=[820,780,740,850,820,670];
const shipping={deliveryInDhaka:60,deliveryOutsideDhaka:75,insideDhakaRules:[{fromGram:0,toGram:1000,cost:60},{fromGram:1001,toGram:2000,cost:80},{fromGram:2001,toGram:3000,cost:100},{fromGram:3001,toGram:4000,cost:120},{fromGram:4001,toGram:5000,cost:140}],outsideDhakaRules:[{fromGram:0,toGram:1000,cost:75},{fromGram:1001,toGram:2000,cost:95},{fromGram:2001,toGram:3000,cost:115},{fromGram:3001,toGram:4000,cost:135},{fromGram:4001,toGram:5000,cost:155}]};
const books=config.books.map((b,i)=>({...b,weight:weights[i],_id:ids[i],salePrice:prices[i][0],discountType:2,discountAmount:prices[i][1],quantity:20,trackQuantity:true,status:'publish',author:[{name:config.author}],totalPages:720,currentVersion:'হার্ডকভার',publisher:{name:'আস-সুন্নাহ পাবলিকেশন্স'},pdfFile:origin+'/fixture-sample/'+b.slug+'.pdf',images:['/fixture-cover/'+b.slug+'.svg']}));
const addOnBooks=config.addOnSlugs.map((slug,i)=>({_id:['6af586ca7c9ee7a9c7e69a1a','6af586ca7c9ee7a9c7e69a1d','6af586ca7c9ee7a9c7e69a20','6af586ca7c9ee7a9c7e69a23','6af586ca7c9ee7a9c7e69a26'][i],slug,name:'জিজ্ঞাসা ও জবাব ('+(i+1)+' খণ্ড)',salePrice:[200,250,220,220,220][i],discountType:2,discountAmount:[58,71,64,64,64][i],quantity:20,trackQuantity:true,status:'publish',images:['/fixture-cover/'+slug+'.svg']}));
const other={_id:'000000000000000000000001',slug:'other-book',name:'Existing book',salePrice:100,discountAmount:0,quantity:20,status:'publish',images:[]};
function runtime(file,key){const ctx={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,'api/src',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,ctx);return ctx.exports[key];}
const source=fs.readFileSync(path.join(assets,'index.html'),'utf8');
// Include the real legacy checkout overlay: it ignores collection exclusions.
const legacyCheckout=[...source.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes("var PROGRESS_ID = 'ab-co-progress'"));
assert.ok(legacyCheckout,'Legacy checkout widget is included in the regression fixture');
const snippets=['meta-match-data.html','checkout-payment.html','order-success-summary.html','abdullah-jahangir-books.html','gift-checkout.html','package-free-delivery.html','cart-page-navigation.html'].map(f=>fs.readFileSync(path.join(root,'gtm-snippets',f),'utf8')).join('\n');
const purchaseTracking=[...source.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes('var _purchaseFired='));
assert.ok(purchaseTracking,'Use the native purchase/thank-you tracking helper');
const tags=[...source.matchAll(/<script src="((?:runtime|polyfills|main)\.[^"]+)"[^>]*><\/script>/g)].map(m=>m[0]).join('');
const stylesheet=source.match(/<link rel="stylesheet" href="styles[^"]+">/)[0];
const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="/">'+stylesheet+snippets+'</head><body><app-root></app-root>'+tags+'<script>'+runtime('storefront-product-sections-script.ts','STOREFRONT_PRODUCT_SECTIONS_SCRIPT')+'</script><script>'+runtime('storefront-special-package-script.ts','STOREFRONT_SPECIAL_PACKAGE_SCRIPT')+'</script><script>'+runtime('storefront-price-script.ts','STOREFRONT_PRICE_SCRIPT')+'</script>'+legacyCheckout[0]+'</body></html>';
function samplePdf(){
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Contents 4 0 R /Resources << >> >>','<< /Length 0 >>\nstream\n\nendstream'];
 let body='%PDF-1.4\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(body));body+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}const start=Buffer.byteLength(body);body+='xref\n0 5\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF';return Buffer.from(body);
}
async function setup(browser,options={}){
 const context=await browser.newContext({viewport:{width:1440,height:1050}}),errors=[],posts=[];
 let account=(options.existing||[]).map(item=>({_id:'cart-'+item.product,product:books.find(b=>b._id===item.product)||other,selectedQty:item.selectedQty,cartType:0,collectionSource:item.collectionSource}));
 const state={failLoad:!!options.failLoad,failAddAt:options.failAddAt||0,failDelete:!!options.failDelete,attempts:0,stock:options.stock||{},videoRequests:0,failVideo:false,bookRequests:{},transientBookFailures:Object.assign({},options.transientBookFailures)};
 await context.addInitScript(({existing,auth})=>{if(!localStorage.getItem('Amolbooks_USER_CART_1'))localStorage.setItem('Amolbooks_USER_CART_1',JSON.stringify(existing));if(auth)window.__abCartAuthorization='Bearer fixture';},{existing:options.auth?[]:options.existing||[],auth:!!options.auth});
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),p=decodeURIComponent(u.pathname);
  if(p==='/api/storefront-assets/jahangir-book-discussion-poster.v1.jpg')return route.fulfill({contentType:'image/jpeg',path:path.join(root,'gtm-snippets/assets/jahangir-book-discussion-poster.v1.jpg')});
  if(p==='/api/storefront-assets/jahangir-book-discussion.v1.mp4'){state.videoRequests++;return state.failVideo?route.abort():route.fulfill({contentType:'video/mp4',path:path.join(root,'gtm-snippets/assets/jahangir-book-discussion.v1.mp4')});}
  if(p==='/api/storefront-assets/delivery-zone-core.js')return route.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(root,'gtm-snippets/delivery-zone-core.js'),'utf8')});
  if(p==='/api/storefront-assets/abdullah-jahangir-portrait.v1.jpeg')return route.fulfill({contentType:'image/jpeg',path:path.join(root,'gtm-snippets/assets/abdullah-jahangir-portrait.v1.jpeg')});
  if(p==='/api/storefront-assets/abdullah-jahangir-books.v2.json')return route.fulfill({contentType:'application/json',body:JSON.stringify(config)});
  if(options.api&&/^\/api\/(?:order\/(?:collection-(?:quote|checkout)|[a-f0-9]{24}$)|payment\/(?:init-ssl|eps\/(?:config|status\/)))/.test(p))return options.api(route,req,p);
  if(p.startsWith('/api/')){
   let data=[];
   if(p.includes('/product/get-by-slug/')){
    const slug=p.split('/').pop(),book=books.concat(addOnBooks).find(b=>b.slug===slug);
    state.bookRequests[slug]=(state.bookRequests[slug]||0)+1;
    if(state.transientBookFailures[slug]>0){state.transientBookFailures[slug]--;return route.fulfill({status:404,contentType:'application/json',body:JSON.stringify({success:false,message:'Temporary catalogue miss'})});}
    if(state.failLoad&&slug===books[0].slug||options.failAddOnLoad&&config.addOnSlugs.includes(slug))return route.fulfill({status:503,body:'unavailable'});
    data=book?{...book,weight:options.missingWeight&&slug===books[0].slug?null:book.weight,quantity:state.stock[slug]===undefined?20:state.stock[slug]}:other;
   }else if(p.includes('/product/get-products-by-ids')||p.includes('/product/get-all'))data=[...books,other];
   else if(p==='/api/cart/get-local-cart-items')data=req.postDataJSON().map(item=>({...item,product:books.find(book=>book._id===item.product)||other}));
   else if(p==='/api/cart/get-carts-by-user')data=account;
   else if(p==='/api/cart/add-to-cart'){
    state.attempts++;const body=req.postDataJSON();posts.push(body);
    if(state.attempts===state.failAddAt)return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({success:false})});
    const book=books.find(b=>b._id===body.product);assert.ok(book,'Only the selected catalogue books are added');
    const existing=account.find(row=>row.product._id===body.product);if(existing)existing.selectedQty++;else account.push({_id:'cart-'+book._id,product:book,selectedQty:1,cartType:0,collectionSource:body.collectionSource});data={};
   }else if(p.startsWith('/api/cart/delete/')){
    if(state.failDelete)return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({success:false})});
    account=account.filter(row=>row._id!==p.split('/').pop());data={};
   }else if(p.startsWith('/api/cart/update/')){
    const row=account.find(item=>item._id===p.split('/').pop());assert.ok(row);row.collectionSource=req.postDataJSON().collectionSource;data={};
   }else if(p.includes('/setting'))data={incompleteOrder:{isEnableIncompleteOrder:false}};
   else if(p.includes('/shipping-charge')){if(options.failShipping)return route.fulfill({status:503,body:'unavailable'});data=shipping;}
   else if(p.includes('/order-offer'))data={giftEnabled:true,giftMinAmount:799,giftProduct:{_id:'000000000000000000000090',slug:'fixture-notebook',name:'Amol Notebook',image:'/fixture-cover/notebook.svg'},discountType:0,discountAmount:0};
   else if(p.includes('/shop-information'))data={siteName:'Amol Books',phones:[],emails:[],addresses:[]};
   return route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data,count:Array.isArray(data)?data.length:1})});
  }
  if(u.origin===origin||options.local&&u.origin==='http://localhost:3002'){
   if(/^\/(?:product-list|cart|checkout(?:\/order-success\/[a-f0-9]{24})?|product-details\/[^/]+)$/.test(p))return route.fulfill({contentType:'text/html',body:html+(options.tracking?purchaseTracking[0]+'<script>'+runtime('storefront-attribution-script.ts','STOREFRONT_ATTRIBUTION_SCRIPT')+'</script>':'')});
   if(p.startsWith('/fixture-sample/'))return route.fulfill({contentType:'application/pdf',body:samplePdf()});
   if(p.startsWith('/fixture-cover/'))return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="126" height="176"><rect width="126" height="176" fill="#175c36"/></svg>'});
   const file=path.join(assets,p);if(file.startsWith(assets+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
  }
  return route.abort();
 });
 if(options.tracking)await context.addInitScript(()=>{
  window.addEventListener('pagehide',()=>{try{const log=JSON.parse(sessionStorage.getItem('fixture-events')||'[]');sessionStorage.setItem('fixture-events',JSON.stringify(log.concat((window.dataLayer||[]).filter(message=>message&&message.event))));}catch(_){}});
 });
 const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
 await page.goto(options.local?'http://localhost:3002/product-list?collection=abdullah-jahangir':url);
 return {page,context,errors,posts,state,account:()=>account};
}
async function ready(page){await page.locator('.aj-book').last().waitFor();assert.equal(await page.locator('.aj-book').count(),6);}
async function select(page,indices){for(const input of await page.locator('[data-aj-select]').all())if(await input.isChecked())await input.uncheck();for(const i of indices)await page.locator('[data-aj-select="'+books[i].slug+'"]').check();}
async function main(){
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  let t=await setup(browser,{transientBookFailures:{[books[3].slug]:1,[books[5].slug]:1}});
  await t.page.locator('.aj-book').last().waitFor({timeout:3000});
  assert.equal(await t.page.locator('.aj-book').count(),6,'Temporary product 404s recover without a manual retry');
  assert.equal(t.state.bookRequests[books[3].slug],2);assert.equal(t.state.bookRequests[books[5].slug],2);
  assert.equal(t.state.bookRequests[books[0].slug],1,'Successful reads are not repeated');
  assert.equal(t.posts.length,0,'Automatic catalogue retry never changes carts or submits orders');
  assert.deepEqual(t.errors,[]);await t.context.close();
  t=await setup(browser,{existing:ids.map(product=>({product,selectedQty:1,collectionSource:'abdullah-jahangir'}))});
  await t.page.goto(origin+'/checkout');await t.page.locator('#ab-co-progress').waitFor({state:'attached'});
  for(const width of [1186,375]){await t.page.setViewportSize({width,height:1035});assert.equal(await t.page.locator('#ab-co-progress').isVisible(),false,'Legacy notebook message is hidden at '+width);assert.equal(await t.page.locator('#ab-co-giftrow').isVisible(),false,'Legacy gift row is hidden at '+width);assert.equal(await t.page.locator('#ab-checkout-gift').count(),0,'Collection books never earn a notebook');}await t.context.close();
  // Ordinary qualifying items still earn the gift, including in a mixed cart.
  for(const collection of [false,true]){
   const existing=[{product:other._id,selectedQty:8}];if(collection)existing.push({product:ids[0],selectedQty:1,collectionSource:'abdullah-jahangir'});
   t=await setup(browser,{existing});await t.page.goto(origin+'/checkout');await t.page.locator('#ab-checkout-gift').waitFor();
   for(const width of [1186,375,1186]){await t.page.setViewportSize({width,height:1035});await t.page.locator('#ab-checkout-gift').waitFor({state:'visible'});assert.equal(await t.page.locator('#ab-checkout-gift').isVisible(),true,'Qualifying regular books retain their notebook (mixed='+collection+', width='+width+')');assert.equal(await t.page.locator('#ab-co-giftrow').isVisible(),false,'No duplicate legacy gift row');}
   await t.context.close();
  }
  t=await setup(browser,{existing:[{product:other._id,selectedQty:2},{product:ids[0],selectedQty:2}]});await ready(t.page);
  assert.equal(await t.page.locator('app-header').count(),1);assert.equal(await t.page.locator('app-footer').count(),1);
  assert.equal(await t.page.locator('.aj-hero-price,[data-aj-full-delivery]').count(),0,'Hero price and delivery blocks are removed');
  assert.equal(await t.page.locator('#aj-choose .aj-heading h2').innerText(),'আপনার পছন্দ অনুযায়ী বেছে নিন');
  assert.match(await t.page.locator('[data-aj-selected-delivery]').innerText(),/মূল ৬টি বই একসঙ্গে নিলে ডেলিভারি ফ্রি/);
  assert.match(await t.page.locator('[data-aj-full-offer]').innerText(),/মূল ৬টি বই একসঙ্গে নিলে ডেলিভারি ফ্রি/);
  assert.equal(await t.page.locator('.aj-author-profile img').getAttribute('alt'),config.author);
  await t.page.waitForFunction(()=>document.querySelector('.aj-author-profile img').naturalWidth>0);
  assert.equal(await t.page.locator('.aj-receipt [data-aj-buy]').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(179, 73, 32)','Receipt buy button has the requested contrasting background');
  const wa=new URL(await t.page.locator('.aj-whatsapp').getAttribute('href'));assert.equal(wa.origin,'https://wa.me');assert.equal(wa.pathname,'/8801893058682');assert.ok(wa.searchParams.get('text').includes('collection=abdullah-jahangir'));
  await t.page.locator('[data-aj-addon-toggle]').waitFor();
  assert.equal(await t.page.locator('[data-aj-addon-toggle]').getAttribute('aria-pressed'),'false','Five-volume add-on starts unselected');
  assert.equal(await t.page.locator('.aj-selected-list li').count(),6,'Unselected add-on never appears in the order summary');
  assert.equal(await t.page.locator('.aj-addon-check svg').isVisible(),false,'Empty selection box before opt-in');
  assert.match(await t.page.locator('[data-aj-addon-status]').innerText(),/নিজে নির্বাচন করলেই/);
  assert.equal(t.posts.length,0,'Viewing the offer never writes to a cart');
  assert.match(await t.page.locator('.aj-addon-price').innerText(),/৭৮৯/);
  assert.match(await t.page.locator('[data-aj-hero-saving]').innerText(),/৩,০২০.*১,০১৬/s,'Hero saving uses current fixture prices');
  assert.equal(await t.page.locator('.aj-more[open]').count(),0,'Long descriptions start collapsed');
  await t.page.locator('[data-aj-addon-toggle]').focus();await t.page.keyboard.press('Space');
  assert.equal(await t.page.locator('.aj-addon-check svg').isVisible(),true,'Keyboard selection checks the box');
  assert.equal(await t.page.locator('[data-aj-addon-label]').innerText(),'যোগ হয়েছে');
  assert.equal(await t.page.locator('.aj-selected-list li').count(),11);
  assert.equal(await t.page.locator('.aj-receipt [data-aj-total]').innerText(),'৳২,৭৯৩');
  assert.equal(await t.page.locator('[data-aj-select-all]').isChecked(),true,'Select-all describes the original six books');
  assert.match(await t.page.locator('[data-aj-selected-delivery]').innerText(),/ডেলিভারি ফ্রি/);
  await t.page.reload();await ready(t.page);await t.page.locator('[data-aj-addon-toggle][aria-pressed=true]').waitFor();
  assert.equal(await t.page.locator('.aj-selected-list li').count(),11,'The five-volume choice survives reload');
  await select(t.page,[0]);
  assert.equal(await t.page.locator('.aj-selected-list li').count(),6);
  assert.equal(await t.page.locator('[data-aj-mobile-offer]').isVisible(),false,'One original book plus five volumes does not claim free shipping');
  assert.doesNotMatch(await t.page.locator('[data-aj-selected-delivery]').innerText(),/ডেলিভারি ফ্রি/);
  await t.page.locator('[data-aj-addon-toggle]').click();await t.page.locator('[data-aj-select-all]').check();
  assert.equal(await t.page.locator('.aj-receipt [data-aj-total]').innerText(),'৳২,০০৪','Removing the add-on restores the base total');
  assert.equal(t.state.videoRequests,0,'Video transfers no bytes on initial page load');assert.equal(await t.page.locator('.aj-video-frame video').count(),0,'No video source before Play');
  assert.equal(await t.page.locator('.aj-video-play img').getAttribute('loading'),'lazy','Poster loads lazily');
  await t.page.locator('[data-aj-play-video]').click();await t.page.waitForFunction(()=>{const v=document.querySelector('.aj-video-frame video');return v&&v.readyState>=2&&!v.paused;});
  assert.ok(t.state.videoRequests>0,'Video is fetched only after Play');assert.equal(await t.page.locator('.aj-video-frame video').getAttribute('playsinline'),'');
  await t.page.locator('.aj-video-frame video').evaluate(video=>video.pause());
  assert.equal(await t.page.locator('.aj-review').count(),6);
  assert.equal(await t.page.locator('.aj-review-book img').count(),6);
  assert.equal(await t.page.locator('#aj-reviews-title').innerText(),'পাঠকরা কী বলছেন');
  assert.equal(await t.page.locator('.aj-review a').count(),0);
  assert.doesNotMatch(await t.page.locator('.aj-reviews').innerText(),/Wafilife|Rokomari|ওয়াফিলাইফ|রকমারি|উৎসের বইয়ের রেটিং|তথ্য দেখা|উৎসে রিভিউ/);
  assert.deepEqual(await t.page.locator('.aj-review-name').allTextContents(),config.books.map(b=>b.review.author));
  for(const b of config.books){assert.ok(b.review.excerpt.split(/\s+/).length<=25);assert.ok(/^https:\/\/www\.(wafilife|rokomari)\.com\//.test(b.review.url));}

  assert.equal(await t.page.locator('.aj-author-details').evaluate(el=>el.open),false,'Long bio is collapsed');
  assert.equal(await t.page.locator('.aj-preview').count(),6);
  assert.equal(await t.page.locator('.aj-book-meta').count(),6);
  for(let i=0;i<6;i++){await t.page.locator('.aj-preview').nth(i).click();await t.page.locator('#ab-pdf-dialog .ab-pdf-page canvas').first().waitFor();assert.ok((await t.page.locator('.ab-pdf-dialog-title').innerText()).includes(books[i].name));await t.page.locator('.ab-pdf-dialog-close').click();await t.page.locator('#ab-pdf-dialog.is-open').waitFor({state:'hidden'});assert.equal(await t.page.locator('.aj-preview').nth(i).evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');}
  assert.equal(await t.page.locator('[data-aj-select]:checked').count(),6);assert.equal(await t.page.locator('.aj-receipt [data-aj-total]').innerText(),'৳২,০০৪');
  await select(t.page,[]);assert.equal(await t.page.locator('.aj-receipt [data-aj-buy]').isEnabled(),false);
  await select(t.page,[0,5]);assert.equal(await t.page.locator('.aj-receipt [data-aj-total]').innerText(),'৳৬৮২');
  assert.equal(await t.page.locator('[data-aj-select-all]').evaluate(el=>el.indeterminate),true);
  assert.match(await t.page.locator('[data-aj-selected-delivery]').innerText(),/১.৪৯ কেজি/);
  assert.match(await t.page.locator('[data-aj-selected-delivery]').innerText(),/৳৮০.*৳৯৫/);
  await t.page.reload();await ready(t.page);assert.equal(await t.page.locator('[data-aj-select]:checked').count(),2,'Choice survives details/reload');
  assert.equal(await t.page.locator('app-product-list > :not(#ab-jahangir-books):visible').count(),0,'Only the six-book landing content is visible');
  await t.page.locator('[data-aj-custom]').click();assert.equal(await t.page.locator('[data-aj-select]:checked').count(),2,'Custom choice does not reset selected books');
  await t.page.locator('[data-aj-select-all]').check();assert.equal(await t.page.locator('[data-aj-select]:checked').count(),6);
  await t.page.locator('[data-aj-addon-toggle]').click();
  for(const width of [320,375,414,545,768,1024,1440]){
   await t.page.setViewportSize({width,height:1050});await t.page.waitForTimeout(100);
   assert.equal(await t.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'No overflow at '+width);
   assert.equal(await t.page.locator('.aj-book').count(),6);
   assert.equal(await t.page.locator('[data-aj-addon-toggle]').evaluate(el=>{const box=el.getBoundingClientRect(),card=el.closest('.aj-addon').getBoundingClientRect();return box.left>=card.left&&box.right<=card.right&&box.height>=44;}),true,'Selection control fits the offer at '+width);
   assert.equal(await t.page.locator('[data-aj-add]').count(),0,'Landing has no Add to Cart action');
   assert.equal(await t.page.locator('.aj-receipt [data-aj-buy]').isVisible(),true);
   if(width<768){
    assert.equal(await t.page.locator('app-header .bottom-nav').isVisible(),false,'Native bottom nav hidden only on collection');
    const bar=await t.page.locator('.aj-mobile-buy').evaluate(el=>({height:el.getBoundingClientRect().height,bottom:el.getBoundingClientRect().bottom,background:getComputedStyle(el).backgroundColor}));
    assert.ok(bar.height<=100,'Compact bottom bar at '+width);assert.equal(bar.bottom,1050,'Bar meets viewport bottom');assert.equal(bar.background,'rgb(255, 243, 215)','Distinct warm background');
    assert.equal(await t.page.locator('.aj-mobile-offer').innerText(),'মূল ৬টি বই একসঙ্গে নিলে ডেলিভারি ফ্রি');
    const controls=await t.page.locator('.aj-mobile-buy').evaluate(el=>{const b=el.querySelector('button').getBoundingClientRect(),w=el.querySelector('.aj-whatsapp').getBoundingClientRect(),v=el.firstElementChild.getBoundingClientRect();return {gap:w.left-b.right,width:w.width,height:w.height,offerInside:v.left>=0&&v.right<=innerWidth};});
    assert.ok(controls.gap>=0&&controls.width>=44&&controls.height>=44&&controls.offerInside,'WhatsApp and order controls fit '+width);
   }
   if(width<768){assert.equal(await t.page.locator('.aj-content').evaluate(el=>parseFloat(getComputedStyle(el).paddingBottom))<=32,true,'No oversized gap below the receipt');}
   if(width===375){assert.ok(await t.page.locator('.aj-covers img').first().evaluate(el=>el.getBoundingClientRect().width)>92,'Larger mobile hero covers');await t.page.locator('.aj-preview').first().click();await t.page.locator('#ab-pdf-dialog .ab-pdf-page canvas').first().waitFor();assert.equal(await t.page.evaluate(()=>Number(getComputedStyle(document.querySelector('#ab-pdf-dialog')).zIndex)>Number(getComputedStyle(document.querySelector('.aj-mobile-buy')).zIndex)),true,'Reader covers the mobile purchase bar');await t.page.locator('.ab-pdf-dialog-close').click();}
  }
  await t.page.locator('[data-aj-addon-toggle]').click();
  await t.page.evaluate(()=>{window.ajRoot=document.querySelector('#ab-jahangir-books');window.ajGrid=document.querySelector('.aj-grid');});
  for(let y=0;y<2400;y+=350){await t.page.evaluate(y=>window.scrollTo(0,y),y);await t.page.waitForTimeout(60);assert.equal(await t.page.evaluate(()=>window.ajRoot===document.querySelector('#ab-jahangir-books')&&window.ajGrid===document.querySelector('.aj-grid')),true,'Scrolling retains the mounted book cards');}
  await t.page.locator('.aj-receipt [data-aj-buy]').click();assert.equal(t.page.url(),url,'Buy opens the on-page form');assert.equal(t.posts.length,0,'Landing order button never adds cart items');
  assert.equal(await t.page.locator('#aj-checkout-form input[name=name]').evaluate(el=>el===document.activeElement),true);
  assert.deepEqual(t.errors,[]);await t.context.close();
  t=await setup(browser);await ready(t.page);t.state.failVideo=true;await t.page.locator('[data-aj-play-video]').click();await t.page.locator('[data-aj-video-status]').filter({hasText:'ভিডিও লোড হয়নি'}).waitFor();
  assert.equal(await t.page.locator('[data-aj-play-video]').isVisible(),true,'Failed video remains retryable');t.state.failVideo=false;await t.page.locator('[data-aj-play-video]').click();await t.page.waitForFunction(()=>{const v=document.querySelector('.aj-video-frame video');return v&&v.readyState>=2&&!v.paused;});
  await t.page.goto(origin+'/product-list');assert.equal(await t.page.locator('.aj-video-frame').count(),0,'Video is removed outside the collection');await t.context.close();
  t=await setup(browser,{stock:{[books[0].slug]:0}});await ready(t.page);assert.equal(await t.page.locator('[data-aj-full-buy]').isEnabled(),false);assert.equal(await t.page.locator('[data-aj-select="'+books[0].slug+'"]').isEnabled(),false);assert.equal(await t.page.locator('[data-aj-select]:checked').count(),5);await t.context.close();
  t=await setup(browser,{existing:[{product:ids[0],selectedQty:2,collectionSource:'abdullah-jahangir'},{product:ids[5],selectedQty:1,collectionSource:'abdullah-jahangir'}]});await t.page.goto(origin+'/checkout');await t.page.locator('#ab-collection-delivery').waitFor();assert.match(await t.page.locator('#ab-collection-delivery').innerText(),/২.৩১ কেজি/,'Normal checkout still uses cart quantities');await t.context.close();
  t=await setup(browser,{stock:{[addOnBooks[0].slug]:0}});await ready(t.page);await t.page.locator('[data-aj-addon-toggle]').waitFor();assert.equal(await t.page.locator('[data-aj-addon-toggle]').isEnabled(),false);assert.equal(await t.page.locator('[data-aj-full-buy]').isEnabled(),true,'Missing add-on stock never blocks the main collection');await t.context.close();
  t=await setup(browser,{failAddOnLoad:true});await ready(t.page);await t.page.locator('[data-aj-addon-retry]').waitFor();assert.equal(await t.page.locator('[data-aj-full-buy]').isEnabled(),true,'Add-on lookup failure leaves the main offer usable');await t.context.close();
  t=await setup(browser,{missingWeight:true});await ready(t.page);await select(t.page,[0,1]);assert.match(await t.page.locator('[data-aj-selected-delivery]').innerText(),/ওজনের তথ্য সম্পূর্ণ পাওয়া যায়নি/);await t.context.close();
  t=await setup(browser,{failShipping:true});await ready(t.page);assert.equal(await t.page.locator('[data-aj-full-buy]').isEnabled(),true,'Delivery estimate failure does not block purchase');assert.match(await t.page.locator('[data-aj-selected-delivery]').innerText(),/মূল ৬টি বই একসঙ্গে নিলে ডেলিভারি ফ্রি/);await t.context.close();
  t=await setup(browser,{failLoad:true});await t.page.locator('[data-aj-retry]').waitFor();assert.equal(t.state.bookRequests[books[0].slug],3,'Persistent failure stops after three attempts');assert.equal(await t.page.locator('[data-aj-buy]').count(),0);t.state.failLoad=false;await t.page.locator('[data-aj-retry]').click();await ready(t.page);
  await t.page.setViewportSize({width:375,height:900});await t.page.goto(origin+'/product-list');assert.equal(await t.page.locator('#ab-jahangir-books').count(),0,'Ordinary catalogue is untouched');assert.equal(await t.page.locator('app-header .bottom-nav').isVisible(),true,'Bottom nav returns on other routes');await t.page.goBack();await ready(t.page);assert.equal(await t.page.locator('app-header .bottom-nav').isVisible(),false,'Collection return hides nav again');await t.context.close();
  console.log('Six-book collection passed: six catalogue titles, reader quotes/reviewer names without retailer details, simplified hero and revised heading, weight/slab estimates, checkout weight/zone/quantity/fallback, native shell, selection/totals, one/two/all, responsive layouts, all six PDF readers/close controls, click-to-load video/no initial video transfer/retry, single on-page purchase action, no cart detour, native checkout quantities, notebook exclusion, stock, scroll stability, loading and route cleanup.');
 }finally{await browser.close();}
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={setup,ready,select,books,addOnBooks,shipping,origin,url,other};
