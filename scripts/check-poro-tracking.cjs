// Real storefront + tracking snippets and disposable OrderService. Every request is routed locally.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {chromium} = require('playwright');
const ts = require('../api/node_modules/typescript');
const root = path.resolve(__dirname,'..'), assets = path.join(root,'ui/dist/angular-ui/browser');
const origin = 'https://poro.amolbooks.test';
const read = name => fs.readFileSync(path.join(root,name),'utf8');
function runtime(file,key) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(read('api/src/'+file+'.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports});
  return exports[key];
}
module.exports = async function check({service,Orders,Products,config,shipping}) {
  const source=read('ui/dist/angular-ui/browser/index.html');
  const nativeTracking=[...source.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes('var _purchaseFired='))[0];
  const snippets=['meta-match-data','checkout-payment','order-success-summary','poro-series','commerce-events','homepage-redesign'].map(n=>read('gtm-snippets/'+n+'.html')).join('\n');
  const bundles=[...source.matchAll(/<script src="((?:runtime|polyfills|main)\.[^"]+)"[^>]*><\/script>/g)].map(m=>m[0]).join('');
  const css=source.match(/<link rel="stylesheet" href="styles[^"]+">/)[0];
  const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="/">'+css+snippets+'</head><body><app-root></app-root>'+bundles+'<script>'+runtime('storefront-product-sections-script','STOREFRONT_PRODUCT_SECTIONS_SCRIPT')+'</script>'+'<script>'+runtime('storefront-special-package-script','STOREFRONT_SPECIAL_PACKAGE_SCRIPT')+'</script>'+nativeTracking+'<script>'+runtime('storefront-attribution-script','STOREFRONT_ATTRIBUTION_SCRIPT')+'</script></body></html>';
  const browser=await chromium.launch({channel:'chrome',headless:true,timeout:15000});
  const serverPurchases=[];
  const {OrderService}=require('../api/dist/pages/sales/order/order.service');
  const trackingService=Object.assign(Object.create(OrderService.prototype),{
    orderModel:Orders,logger:{log(){},warn(){},error(){}},isGapFillDisabled:()=>false,
    settingModel:{findOne:()=>({select:async()=>({analytics:{IsManageFbPixelByTagManager:true}})})},
    analyticsService:{trackServerContainerEvent:async(event,payload)=>{serverPurchases.push({event,payload});return {accepted:true};}},
  });
  async function setup(options={}) {
    const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:options.reducedMotion?'reduce':'no-preference'}), errors=[], requests=[];
    const state={payment:'unpaid',gateway:null,failGateway:false,loseResponse:false,failOrder:false,failQuote:false,enabled:options.enabled!==false,cartWrites:0};
    if(options.saveData)await context.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true},configurable:true}));
    await context.addInitScript(() => {
      localStorage.setItem('Amolbooks_USER_CART_1',JSON.stringify([{product:'000000000000000000000001',selectedQty:2}]));
      window.fbq=(...args)=>{if(args[2]==='Purchase'){const a=JSON.parse(sessionStorage.getItem('fixture-meta')||'[]');a.push(args);sessionStorage.setItem('fixture-meta',JSON.stringify(a));}};
      window.addEventListener('pagehide',()=>{const a=JSON.parse(sessionStorage.getItem('fixture-events')||'[]');sessionStorage.setItem('fixture-events',JSON.stringify(a.concat((window.dataLayer||[]).filter(e=>e&&e.event))));});
    });
    const json=(route,data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify({success:true,data,count:Array.isArray(data)?data.length:1})});
    await context.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url()),p=u.pathname;
      if(p.startsWith('/api/')) {
        if(/\/gtag\/|\/gtm\//.test(p))return json(route,{});
        if(p==='/api/storefront-assets/poro-series.v1.json')return route.fulfill({contentType:'application/json',body:JSON.stringify(config)});
        if(p==='/api/storefront-assets/delivery-zone-core.js')return route.fulfill({contentType:'application/javascript',body:read('gtm-snippets/delivery-zone-core.js')});
        if(p.startsWith('/api/storefront-assets/')){const f=path.join(root,'gtm-snippets/assets',path.basename(p));return fs.existsSync(f)?route.fulfill({path:f}):route.abort();}
        if(p.startsWith('/api/product/get-by-slug/'))return json(route,await Products.findOne({slug:decodeURIComponent(p.split('/').pop())}).lean());
        if(p==='/api/payment/eps/config')return json(route,{enabled:state.enabled});
        if(p.startsWith('/api/payment/eps/status/'))return json(route,{paymentStatus:state.payment,paymentGatewayStatus:state.gateway,amount:2345,paidAmount:state.payment==='paid'?2345:0,paidWith:'Sandbox'});
        if(p==='/api/payment/init-ssl')return state.failGateway?route.fulfill({status:503,contentType:'application/json',body:'{"success":false}'}):json(route,{GatewayPageURL:'https://payment.poro.test/pay'});
        if(p==='/api/order/collection-quote'||p==='/api/order/collection-checkout') {
          const body=req.postDataJSON();requests.push({path:p,body});
          if(p.endsWith('quote')&&state.failQuote)return route.fulfill({status:503,contentType:'application/json',body:'{"success":false}'});
          if(p.endsWith('checkout')&&state.failOrder)return route.fulfill({status:503,contentType:'application/json',body:'{"success":false}'});
          try {
            const result=p.endsWith('quote')?await service.quoteCollection(body):await service.checkoutCollection(body);
            if(p.endsWith('checkout')&&state.loseResponse){state.loseResponse=false;return route.abort();}
            return route.fulfill({contentType:'application/json',body:JSON.stringify(result)});
          }catch(e){return route.fulfill({status:e.status||500,contentType:'application/json',body:JSON.stringify({success:false,message:e.message})});}
        }
        if(/^\/api\/order\/[a-f0-9]{24}$/.test(p))return json(route,await Orders.findById(p.split('/').pop()).lean());
        if(p.includes('/cart/add')||p.includes('/cart/delete')||p.includes('/cart/update'))state.cartWrites++;
        if(p.includes('/setting'))return json(route,{incompleteOrder:{isEnableIncompleteOrder:false}});
        if(p.includes('/shipping-charge'))return json(route,shipping);
        if(p.includes('/shop-information'))return json(route,{siteName:'Amol Books',phones:[],emails:[],addresses:[]});
        if(p.includes('/order-offer'))return json(route,{giftEnabled:false});
        if(p.includes('get-products-by-ids')||p.includes('/product/get-all'))return json(route,await Products.find({slug:{$in:config.books.map(b=>b.slug)}}).lean());
        return json(route,[]);
      }
      if(u.origin==='https://payment.poro.test')return route.fulfill({contentType:'text/html',body:'<h1>Sandbox payment</h1>'});
      if(u.origin===origin) {
        if(/^\/(?:product-list|checkout(?:\/order-success\/[a-f0-9]{24})?)$/.test(p))return route.fulfill({contentType:'text/html',body:html});
        const f=path.join(assets,p);if(f.startsWith(assets+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile())return route.fulfill({path:f});
      }
      return route.abort(); // Includes all external analytics, pixels, SMS and gateway traffic.
    });
    const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin+'/product-list?collection=poro-series&utm_source=fixture&utm_campaign=poro-test&fbclid=fixture-click');
    await page.locator('.pr-hero [data-pr-buy]:not([disabled])').waitFor();
    await page.waitForFunction(()=>document.querySelector('[data-pr-checkout-total]').textContent.includes('1,280'));
    return {page,context,state,errors,requests};
  }
  const events=(page)=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('fixture-events')||'[]').concat((window.dataLayer||[]).filter(e=>e&&e.event)));
  async function fill(page,payment='cash_on_delivery') {
    await page.locator('.pr-hero [data-pr-buy]').click();
    await page.locator('#pr-checkout [name=name]').fill('Fixture Buyer');
    await page.locator('#pr-checkout [name=phoneNo]').fill('01711123456');
    await page.locator('#pr-checkout [name=shippingAddress]').fill('House 12, Mirpur, Dhaka');
    await page.locator('#pr-checkout [name=paymentType][value="'+payment+'"]').check();
    await page.locator('#pr-checkout [type=submit]:not([disabled])').waitFor();
  }
  async function thankYou(page) {
    await page.waitForURL(/\/checkout\/order-success\/[a-f0-9]{24}/);
    await page.locator('app-order-success .order-success-card').waitFor();
    await page.locator('.ab-order-summary').waitFor();
  }
  async function release(page) {await page.evaluate(()=>{window.__amolGtmReady=true;window.dispatchEvent(new Event('amol-gtm-ready'));});}
  try {
    let t=await setup({reducedMotion:true});
    assert.equal(await t.page.locator('.pr-free-delivery').isVisible(),true);
    assert.equal(await t.page.locator('[data-pr-delivery-options]').isVisible(),false,'free delivery removes the unnecessary zone chooser');
    assert.ok((await t.page.locator('[data-pr-checkout-total]').textContent()).includes('ফ্রি'));
    assert.equal(await t.page.locator('[data-pr-author-video]').count(),0,'author video has no media element/source until play');
    await t.page.locator('[data-pr-play-author-video]').click();
    await t.page.waitForFunction(()=>document.querySelector('[data-pr-author-video]')?.currentTime>.2);
    const authorVideo=t.page.locator('[data-pr-author-video]');
    assert.equal(await authorVideo.evaluate(v=>v.videoWidth),960);
    assert.equal(await authorVideo.evaluate(v=>v.muted),false,'author speech is audible after explicit play');
    assert.ok(await authorVideo.evaluate(v=>v.duration>75&&v.duration<76));
    await t.page.evaluate(()=>{const video=document.querySelector('[data-pr-author-video]');Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
    assert.equal(await authorVideo.evaluate(v=>v.paused),true,'background tabs pause the discussion');
    await t.page.evaluate(()=>{delete document.hidden;});
    await t.page.locator('.pr-photo-grid img').first().waitFor();
    assert.equal(await t.page.locator('.pr-photo-grid img').count(),6);
    assert.equal(await t.page.locator('.pr-reviews img').count(),6);
    assert.equal(await t.page.locator('[data-pr-reel]').count(),3);
    await t.page.locator('.pr-clips').scrollIntoViewIfNeeded();
    assert.equal(await t.page.locator('[data-pr-reel][src]').count(),0,'Reduced motion waits for explicit play');
    await t.page.locator('[data-pr-reel-toggle]').first().click();
    await t.page.waitForFunction(()=>document.querySelector('[data-pr-reel]').currentTime>.1);
    assert.equal(await t.page.locator('[data-pr-reel]').first().evaluate(v=>v.videoWidth),360);
    await t.page.locator('[data-pr-reel-toggle]').first().click();
    assert.equal(await t.page.locator('[data-pr-reel]').first().evaluate(v=>v.paused),true);
    for(const width of [320,390,768,1440]){await t.page.setViewportSize({width,height:900});assert.equal(await t.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Media fits '+width);}
    await t.page.locator('.pr-photo-grid').scrollIntoViewIfNeeded();
    await t.page.waitForFunction(()=>[...document.querySelectorAll('.pr-photo-grid img')].every(i=>i.complete&&i.naturalWidth>0));
    await t.page.locator('.pr-reviews').scrollIntoViewIfNeeded();
    assert.equal(await t.page.locator('.pr-reviews a').first().getAttribute('target'),'_blank');
    await t.page.waitForFunction(()=>document.querySelector('.pr-reviews img').naturalWidth===650);
    const photo=t.page.locator('.pr-photo-grid a').first();const opened=t.page.waitForEvent('popup');await photo.click();const imageTab=await opened;await imageTab.waitForLoadState();assert.match(imageTab.url(),/poro-photo-1.v1.webp$/);await imageTab.close();
    await t.context.close();
    t=await setup({saveData:true});await t.page.locator('.pr-clips').scrollIntoViewIfNeeded();assert.equal(await t.page.locator('[data-pr-reel][src]').count(),0,'Save-Data waits for explicit play');await t.context.close();
    t=await setup();await t.page.locator('.pr-clips').scrollIntoViewIfNeeded();await t.page.waitForFunction(()=>document.querySelector('[data-pr-reel]').currentTime>.1);await t.page.locator('.pr-hero').scrollIntoViewIfNeeded();await t.page.waitForFunction(()=>[...document.querySelectorAll('[data-pr-reel]')].every(v=>v.paused));await t.context.close();
    t=await setup();
    const initial=(await events(t.page)).filter(e=>e.event==='view_item');assert.equal(initial.length,1);assert.equal(initial[0].ecommerce.value,1280);assert.deepEqual(initial[0].ecommerce.items.map(item=>item.item_id),config.books.slice(1,6).map(book=>book.id));
    assert.equal(await t.page.locator('.pr-fan img').count(),5);assert.equal(await t.page.locator('.pr-author img').getAttribute('width'),'145');assert.equal(await t.page.locator('[data-pr-online-payment] input').isEnabled(),true);
    await t.page.locator('.pr-nav a').click();await t.page.locator('.pr-book-sample').last().waitFor();
    assert.equal(await t.page.locator('.pr-book-sample').count(),3);assert.equal(await t.page.locator('button.pr-book-cover').count(),3);assert.equal(await t.page.locator('.pr-book .pr-sample-badge').count(),3);assert.equal(await t.page.locator('.pr-sample-unavailable').count(),2,'Unavailable and incorrect samples stay unadvertised');
    assert.equal(await t.page.locator('[data-pr-extras] .pr-addon-sample').count(),2);assert.equal(await t.page.locator('.pr-addon .pr-sample-badge').count(),2);assert.equal(await t.page.locator('#pr-order .pr-heading h2').innerText(),'পাঠকেরা একসাথে নিয়ে থাকেন');
    const sample=t.page.locator('.pr-book-sample').first();assert.equal(await sample.innerText(),'একটু পড়ে দেখুন');assert.equal(await sample.getAttribute('data-ab-pdf-file'),config.books[1].pdfFile);
    for(const target of [t.page.locator('button.pr-book-cover').first(),sample,t.page.locator('button.pr-addon-cover').first(),t.page.locator('.pr-addon-sample').first(),t.page.locator('.pr-addon-sample').last()]){await target.click();await t.page.locator('#ab-pdf-dialog.is-open').waitFor();assert.match(await t.page.locator('#ab-pdf-dialog-title').innerText(),/নমুনা পৃষ্ঠা/);await t.page.locator('.ab-pdf-dialog-close').click();}
    assert.equal(await t.page.locator('[data-pr-addon]:checked').count(),0,'Reading samples never selects companion books');
    await fill(t.page);await t.page.locator('#pr-checkout [type=submit]').click();await thankYou(t.page);
    const pending=await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('_pendingPurchase')));assert.equal(pending.ecommerce.value,1280);assert.equal(pending.ecommerce.shipping,0);assert.equal(pending.ecommerce.items.length,5);assert.equal(pending.event_id,'order_'+pending.ecommerce.transaction_id);
    assert.match(pending.user_data.phone_number,/^[a-f0-9]{64}$/);assert.match(pending.user_data.first_name,/^[a-f0-9]{64}$/);
    for(const name of ['begin_checkout_stape','add_shipping_info_stape','add_payment_info_stape'])assert.equal((await events(t.page)).filter(e=>e.event===name).length,1,name+' fires once');assert.ok(!JSON.stringify(await events(t.page)).includes('01711123456'));
    const order=await Orders.findById(t.page.url().match(/order-success\/([a-f0-9]{24})/)[1]).lean();assert.equal(order.attribution.lastTouch.source,'fixture');assert.equal(order.attribution.lastTouch.campaign,'poro-test');assert.equal(order.orderedItems.length,5);assert.ok(!order.orderedItems.some(i=>i.isGift));
    await trackingService.sendWebsiteOrderToMeta(order);await trackingService.sendWebsiteOrderToMeta(order);const server=serverPurchases.filter(e=>e.payload.transaction_id===order.orderId);assert.equal(server.length,1);assert.equal(server[0].payload.event_id,pending.event_id);assert.equal(server[0].payload.value,1280);assert.equal(server[0].payload.user_data.sha256_phone_number,pending.user_data.phone_number);
    await release(t.page);assert.equal((await events(t.page)).filter(e=>e.event==='purchase_stape').length,1);await t.page.reload();await thankYou(t.page);await release(t.page);assert.equal((await events(t.page)).filter(e=>e.event==='purchase_stape').length,1,'Purchase is deduplicated after refresh');assert.equal(t.state.cartWrites,0);assert.deepEqual(await t.page.evaluate(()=>JSON.parse(localStorage.getItem('Amolbooks_USER_CART_1'))),[{product:'000000000000000000000001',selectedQty:2}]);assert.deepEqual(t.errors,[]);await t.context.close();
    // Product-specific installed samples enable both formerly unavailable volumes.
    for(const [id,volume] of [[config.books[2].id,2],[config.books[4].id,4]])await Products.updateOne({_id:id},{$set:{pdfFile:origin+'/api/storefront-assets/poro-'+volume+'-sample.v1.pdf'}});
    t=await setup();await t.page.locator('.pr-nav a').click();await t.page.locator('.pr-book-sample').last().waitFor();
    assert.equal(await t.page.locator('.pr-book-sample').count(),5);assert.equal(await t.page.locator('.pr-sample-unavailable').count(),0);
    for(const volume of [2,4]){const button=t.page.locator('.pr-book').nth(volume-1).locator('.pr-book-sample');assert.equal(await button.getAttribute('data-ab-pdf-file'),origin+'/api/storefront-assets/poro-'+volume+'-sample.v1.pdf');await button.click();await t.page.locator('#ab-pdf-dialog.is-open').waitFor();assert.equal(await t.page.locator('#ab-pdf-dialog-title').innerText(),'পড়ো '+(volume===2?'২':'৪')+' — নমুনা পৃষ্ঠা');await t.page.locator('#ab-pdf-dialog .ab-pdf-page canvas').first().waitFor();assert.equal(await t.page.locator('#ab-pdf-dialog .ab-pdf-page').count(),volume===2?13:16);await t.page.locator('.ab-pdf-dialog-close').click();}
    assert.equal(await t.page.locator('[data-pr-addon]:checked').count(),0);await t.context.close();
    // Four combinations retain the five selected titles and use the quote's real selected items and delivery.
    for(const wanted of [[0],[1],[0,1]]){
      t=await setup();await fill(t.page);await t.page.locator('[data-pr-addon]:not([disabled])').last().waitFor();for(const i of wanted)await t.page.locator('[data-pr-addon="'+config.books[i+6].id+'"]').check();
      const bookTotal=1280+wanted.reduce((n,i)=>n+(i===0?495:337),0);await t.page.waitForFunction(value=>document.querySelector('[data-pr-checkout-total]').textContent.includes(value.toLocaleString('en-US')),bookTotal);await t.page.locator('#pr-checkout [type=submit]:not([disabled])').click();await thankYou(t.page);const purchase=await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('_pendingPurchase')));assert.equal(purchase.ecommerce.items.length,5+wanted.length);assert.equal(purchase.ecommerce.shipping,0);assert.equal(purchase.ecommerce.value,bookTotal);const saved=await Orders.findById(t.page.url().match(/order-success\/([a-f0-9]{24})/)[1]).lean();assert.equal(saved.orderedItems.length,5+wanted.length);assert.ok(saved.orderedItems.every(i=>!i.isGift&&i.orderType!=='gift'));await t.context.close();
    }
    t=await setup();
    assert.equal(await t.page.locator('[data-pr-volume]:checked').count(),5,'all five titles start selected');
    await t.page.locator('.pr-nav a').click();
    await t.page.locator('[data-pr-volume]').last().uncheck();
    await t.page.waitForFunction(()=>document.querySelector('[data-pr-checkout-total]').textContent.includes('1,107'));
    assert.equal(await t.page.locator('[data-pr-delivery-options]').isVisible(),true,'partial selection restores delivery choices');
    assert.ok(!(await t.page.locator('[data-pr-checkout-total]').textContent()).includes('ফ্রি'));
    await t.page.reload();
    await t.page.locator('[data-pr-volume]:checked').last().waitFor();
    assert.equal(await t.page.locator('[data-pr-volume]:checked').count(),4,'partial selections survive reload');
    await fill(t.page);
    await t.page.waitForFunction(()=>document.querySelector('[data-pr-checkout-total]').textContent.includes('1,092'));
    await t.page.locator('#pr-checkout [type=submit]').click();await thankYou(t.page);
    const partialOrder=await Orders.findById(t.page.url().match(/order-success\/([a-f0-9]{24})/)[1]).lean();
    assert.equal(partialOrder.orderedItems.length,4);assert.equal(partialOrder.deliveryCharge,60);assert.equal(partialOrder.grandTotal,1092);
    const partialPurchase=await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('_pendingPurchase')));
    assert.equal(partialPurchase.ecommerce.items.length,4);assert.equal(partialPurchase.ecommerce.shipping,60);assert.equal(partialPurchase.ecommerce.value,1092);
    await t.context.close();
    t=await setup();await t.page.locator('.pr-nav a').click();
    for(const choice of await t.page.locator('[data-pr-volume]').all())await choice.uncheck();
    assert.equal(await t.page.locator('#pr-checkout [type=submit]').isEnabled(),false,'empty Poro selection cannot order');
    assert.equal(await t.page.locator('.pr-hero [data-pr-buy]').isEnabled(),false);
    await t.page.reload();await t.page.locator('[data-pr-volume]').last().waitFor();
    assert.equal(await t.page.locator('[data-pr-volume]:checked').count(),0,'an intentionally empty selection stays empty on reload');
    await t.page.locator('[data-pr-select-all]').click();
    await t.page.waitForFunction(()=>document.querySelector('[data-pr-checkout-total]').textContent.includes('ফ্রি'));
    assert.equal(await t.page.locator('[data-pr-volume]:checked').count(),5,'select-all restores the free-delivery offer');
    assert.equal(await t.page.locator('[data-pr-delivery-options]').isVisible(),false);
    await t.context.close();
    t=await setup();await fill(t.page);for(const width of [320,375,414,768,1440,1920]){await t.page.setViewportSize({width,height:900});await t.page.evaluate(()=>document.fonts.ready);assert.equal(await t.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'No overflow at '+width);assert.equal(await t.page.locator('#ab-poro-landing :is(.pr-button,.pr-link,.pr-summary,.pr-addon,.pr-book)').evaluateAll(es=>es.every(e=>!e.clientWidth||e.scrollWidth<=e.clientWidth)),true,'Actions and form fit '+width);}
    const contrast=await t.page.evaluate(()=>{const css=getComputedStyle(document.querySelector('#ab-poro-landing')),ctx=document.createElement('canvas').getContext('2d');function lum(t){ctx.fillStyle=css.getPropertyValue(t).trim();ctx.fillRect(0,0,1,1);const rgb=[...ctx.getImageData(0,0,1,1).data].slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];}return [['--color-ink','--color-paper'],['--color-muted','--color-surface'],['--color-muted','--color-paper'],['--color-accent-ink','--color-accent'],['--color-accent-ink','--color-accent-hover']].map(([a,b])=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05));});assert.ok(contrast.every(r=>r>=4.5));
    const checkoutContrast=await t.page.locator('.pr-checkout').evaluate(el=>{const css=getComputedStyle(el),ctx=document.createElement('canvas').getContext('2d');function lum(token){ctx.fillStyle=css.getPropertyValue(token).trim();ctx.fillRect(0,0,1,1);const rgb=[...ctx.getImageData(0,0,1,1).data].slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];}return [['--color-ink','--color-paper'],['--color-muted','--color-surface'],['--color-muted','--color-white'],['--color-accent-ink','--color-accent'],['--color-header-muted','--color-accent']].map(([a,b])=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05));});assert.ok(checkoutContrast.every(r=>r>=4.5),'Checkout text contrast');
    assert.notEqual(await t.page.locator('.pr-checkout>header').evaluate(e=>getComputedStyle(e).backgroundColor),await t.page.locator('.pr-checkout').evaluate(e=>getComputedStyle(e).backgroundColor),'Distinct checkout header');
    await t.page.emulateMedia({reducedMotion:'reduce'});assert.equal(await t.page.locator('.pr-checkout').evaluate(e=>getComputedStyle(e).animationName),'none');await t.page.setViewportSize({width:390,height:844});await t.page.screenshot({path:'/tmp/poro-checkout-mobile.png',fullPage:true});await t.page.setViewportSize({width:1440,height:1000});await t.page.screenshot({path:'/tmp/poro-checkout-desktop.png',fullPage:true});
    await t.page.locator('#pr-checkout [name=phoneNo]').fill('123');await t.page.locator('#pr-checkout [type=submit]').click();await t.page.locator('.pr-checkout-message.is-error').waitFor();assert.equal(t.requests.filter(r=>r.path.endsWith('collection-checkout')).length,0);await t.context.close();
    // A quote failure can be retried without losing the delivery address.
    t=await setup();await fill(t.page);t.state.failQuote=true;await t.page.locator('#pr-checkout [name=shippingAddress]').fill('House 15, Mirpur, Dhaka');await t.page.locator('[data-pr-requote]').waitFor();assert.equal(await t.page.locator('#pr-checkout [type=submit]').isEnabled(),false);t.state.failQuote=false;await t.page.locator('[data-pr-requote]').click();await t.page.locator('#pr-checkout [type=submit]:not([disabled])').waitFor();assert.equal(await t.page.locator('#pr-checkout [name=shippingAddress]').inputValue(),'House 15, Mirpur, Dhaka');await t.context.close();
    // Lost order responses preserve the same retry token, including across reload.
    t=await setup();await fill(t.page);t.state.failOrder=true;await t.page.locator('#pr-checkout [type=submit]').click();await t.page.locator('.pr-checkout-message.is-error').waitFor();assert.equal(await t.page.evaluate(()=>sessionStorage.getItem('_pendingPurchase')),null);t.state.failOrder=false;t.state.loseResponse=true;await t.page.locator('.pr-mobile [data-pr-submit-inline]').click();await t.page.locator('.pr-checkout-message.is-error').waitFor();const count=await Orders.countDocuments(),token=t.requests.filter(r=>r.path.endsWith('collection-checkout'))[0].body.requestId;await t.page.reload();await t.page.locator('#pr-checkout [type=submit]:not([disabled])').waitFor();await t.page.locator('#pr-checkout [type=submit]').click();await thankYou(t.page);assert.equal(await Orders.countDocuments(),count);assert.ok(t.requests.filter(r=>r.path.endsWith('collection-checkout')).every(r=>r.body.requestId===token));await release(t.page);assert.equal((await events(t.page)).filter(e=>e.event==='purchase_stape').length,1);await t.context.close();
    // An unpaid online order remains unconverted; verified payment returns to thank-you.
    t=await setup();await fill(t.page,'online_payment');t.state.failGateway=true;await t.page.locator('#pr-checkout [type=submit]').click();await t.page.locator('.pr-checkout-message.is-error').waitFor();assert.equal(await t.page.evaluate(()=>sessionStorage.getItem('_pendingPurchase')),null);const inline=await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('pr-inline-order-v1')));const unpaid=await Orders.findById(inline.saved._id).lean(),before=serverPurchases.length;await trackingService.sendWebsiteOrderToMeta(unpaid);assert.equal(serverPurchases.length,before);
    t.state.failGateway=false;await t.page.locator('[data-pr-pay]').click();await t.page.waitForURL('https://payment.poro.test/pay');t.state.payment='paid';t.state.gateway='success';await Orders.updateOne({_id:inline.saved._id},{$set:{paymentStatus:'paid'}});await t.page.goto(origin+'/checkout/order-success/'+inline.saved._id+'?payment=paid&collection=poro-series');await thankYou(t.page);await t.page.locator('.ab-eps-paid[data-state=paid]').waitFor();await t.page.waitForFunction(()=>!!sessionStorage.getItem('_pendingPurchase'));await release(t.page);assert.equal((await events(t.page)).filter(e=>e.event==='purchase_stape').length,1);await trackingService.sendWebsiteOrderToMeta(await Orders.findById(inline.saved._id).lean());assert.equal(serverPurchases.filter(e=>e.payload.transaction_id===inline.saved.orderId).length,1);assert.deepEqual(await t.page.evaluate(()=>JSON.parse(localStorage.getItem('Amolbooks_USER_CART_1'))),[{product:'000000000000000000000001',selectedQty:2}]);await t.page.reload();await thankYou(t.page);await release(t.page);assert.equal((await events(t.page)).filter(e=>e.event==='purchase_stape').length,1);assert.deepEqual(t.errors,[]);await t.context.close();
    t=await setup({enabled:false});await fill(t.page);assert.equal(await t.page.locator('[data-pr-online-payment] input').isEnabled(),false);assert.equal(await t.page.locator('#pr-checkout [type=submit]').isEnabled(),true);await t.context.close();
    console.log('Poro browser passed: five default choices, deselect/reselect fees, empty/reloaded selections, responsive author/book design, inline COD/online checkout, all companion combinations, delivery quotes, field validation, preserved cart, hashed matching/attribution, stable browser/server Purchase IDs, safe failed/lost-response retries and native thank-you. External transports blocked.');
  }finally{await browser.close();}
};
