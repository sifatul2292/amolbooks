// Real storefront + tracking snippets and disposable OrderService. Every request is routed locally.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {chromium} = require('playwright');
const ts = require('../api/node_modules/typescript');
const root = path.resolve(__dirname,'..'), assets = path.join(root,'ui/dist/angular-ui/browser');
const origin = 'https://dua.amolbooks.test';
const read = name => fs.readFileSync(path.join(root,name),'utf8');
function runtime(file,key) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(read('api/src/'+file+'.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports});
  return exports[key];
}
module.exports = async function check({service,Orders,Products,config,shipping}) {
  const source=read('ui/dist/angular-ui/browser/index.html');
  const nativeTracking=[...source.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes('var _purchaseFired='))[0];
  const snippets=['meta-match-data','checkout-payment','order-success-summary','dua-book-landing','commerce-events','homepage-redesign'].map(n=>read('gtm-snippets/'+n+'.html')).join('\n');
  const bundles=[...source.matchAll(/<script src="((?:runtime|polyfills|main)\.[^"]+)"[^>]*><\/script>/g)].map(m=>m[0]).join('');
  const css=source.match(/<link rel="stylesheet" href="styles[^"]+">/)[0];
  const {renderProductSeo}=require('../api/dist/pages/product/product-seo.utils'),{renderDuaLandingSeo,DUA_LANDING_TITLE,DUA_LANDING_DESCRIPTION}=require('../api/dist/pages/sitemap/dua-landing-seo.utils');
  const seo=renderDuaLandingSeo(renderProductSeo(config.books[0])).match(/<head>([\s\S]*?)<\/head>/)[1];
  const {STOREFRONT_SEO_NAVIGATION}=require('../api/dist/pages/sitemap/storefront-document.service');
  const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="/">'+css+seo+STOREFRONT_SEO_NAVIGATION+snippets+'</head><body><app-root></app-root>'+bundles+'<script>'+runtime('storefront-product-sections-script','STOREFRONT_PRODUCT_SECTIONS_SCRIPT')+'</script>'+'<script>'+runtime('storefront-special-package-script','STOREFRONT_SPECIAL_PACKAGE_SCRIPT')+'</script>'+nativeTracking+'<script>'+runtime('storefront-attribution-script','STOREFRONT_ATTRIBUTION_SCRIPT')+'</script></body></html>';
  const browser=await chromium.launch({channel:'chrome',headless:true,timeout:15000});
  const serverPurchases=[];
  const {OrderService}=require('../api/dist/pages/sales/order/order.service');
  const trackingService=Object.assign(Object.create(OrderService.prototype),{
    orderModel:Orders,logger:{log(){},warn(){},error(){}},isGapFillDisabled:()=>false,
    settingModel:{findOne:()=>({select:async()=>({analytics:{IsManageFbPixelByTagManager:true}})})},
    analyticsService:{trackServerContainerEvent:async(event,payload)=>{serverPurchases.push({event,payload});return {accepted:true};}},
  });
  async function setup(options={}) {
    const context=await browser.newContext({viewport:{width:390,height:844}}), errors=[], requests=[];
    const state={payment:'unpaid',gateway:null,failGateway:false,loseResponse:false,failOrder:false,failQuote:false,enabled:options.enabled!==false,cartWrites:0,previewLoads:0};
    if(options.saveData)await context.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true},configurable:true}));
    await context.addInitScript(() => {
      if(window!==window.top)return;
      localStorage.setItem('Amolbooks_USER_CART_1',JSON.stringify([{product:'000000000000000000000001',selectedQty:2}]));
      window.fbq=(...args)=>{if(args[2]==='Purchase'){const a=JSON.parse(sessionStorage.getItem('fixture-meta')||'[]');a.push(args);sessionStorage.setItem('fixture-meta',JSON.stringify(a));}};
      window.addEventListener('pagehide',()=>{const a=JSON.parse(sessionStorage.getItem('fixture-events')||'[]');sessionStorage.setItem('fixture-events',JSON.stringify(a.concat((window.dataLayer||[]).filter(e=>e&&e.event))));});
    });
    const json=(route,data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify({success:true,data,count:Array.isArray(data)?data.length:1})});
    await context.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url()),p=u.pathname;
      if(p.startsWith('/api/')) {
        if(/\/gtag\/|\/gtm\//.test(p))return json(route,{});
        if(p==='/api/storefront-assets/delivery-zone-core.js')return route.fulfill({contentType:'application/javascript',body:read('gtm-snippets/delivery-zone-core.js')});
        if(/\/dua-book-(preview|contents|pages)\.v1\.mp4$/.test(p)){state.previewLoads++;if(options.failPreview)return route.abort();}
        if(p.startsWith('/api/storefront-assets/')){const f=path.join(root,'gtm-snippets/assets',decodeURIComponent(p.slice('/api/storefront-assets/'.length)));return fs.existsSync(f)?route.fulfill({path:f,headers:{'Access-Control-Allow-Origin':'*'}}):route.abort();}
        if(p.startsWith('/api/product/get-by-slug/'))return json(route,await Products.findOne({slug:decodeURIComponent(p.split('/').pop())}).lean());
        if(p==='/api/payment/eps/config')return json(route,{enabled:state.enabled});
        if(p.startsWith('/api/payment/eps/status/'))return json(route,{paymentStatus:state.payment,paymentGatewayStatus:state.gateway,amount:1200,paidAmount:state.payment==='paid'?1200:0,paidWith:'Sandbox'});
        if(p==='/api/payment/init-ssl')return state.failGateway?route.fulfill({status:503,contentType:'application/json',body:'{"success":false}'}):json(route,{GatewayPageURL:'https://payment.dua.test/pay'});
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
      if(u.origin==='https://payment.dua.test')return route.fulfill({contentType:'text/html',body:'<h1>Sandbox payment</h1>'});
      if(u.origin===origin) {
        if(/^\/(?:product-list|checkout(?:\/order-success\/[a-f0-9]{24})?)$/.test(p))return route.fulfill({contentType:'text/html',body:options.upsell?html.replace('</head>',read('gtm-snippets/dua-rukaiyah-offer.html')+'</head>'):html});
        const f=path.join(assets,p);if(f.startsWith(assets+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile())return route.fulfill({path:f});
      }
      return route.abort(); // Includes all external analytics, pixels, SMS and gateway traffic.
    });
    const page=await context.newPage();if(options.reducedMotion)await page.emulateMedia({reducedMotion:'reduce'});page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin+'/product-list?collection=dua-bishwokosh&utm_source=fixture&utm_campaign=dua-test&fbclid=fixture-click');
    await page.locator('.du-hero [data-du-buy]:not([disabled])').waitFor();
    await page.waitForFunction(()=>document.querySelector('[data-du-checkout-total]').textContent.includes('705'));
    return {page,context,state,errors,requests};
  }
  const events=(page)=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('fixture-events')||'[]').concat((window.dataLayer||[]).filter(e=>e&&e.event)));
  async function fill(page,payment='cash_on_delivery') {
    await page.locator('.du-hero [data-du-buy]').click();
    await page.locator('#du-checkout [name=name]').fill('Fixture Buyer');
    await page.locator('#du-checkout [name=phoneNo]').fill('01711112006');
    await page.locator('#du-checkout [name=shippingAddress]').fill('House 12, Mirpur, Dhaka');
    await page.locator('#du-checkout [name=paymentType][value="'+payment+'"]').check();
    await page.locator('#du-checkout [type=submit]:not([disabled])').waitFor();
  }
  async function thankYou(page) {
    await page.waitForURL(/\/checkout\/order-success\/[a-f0-9]{24}/);
    await page.locator('app-order-success .order-success-card').waitFor();
    await page.locator('.ab-order-summary').waitFor();
  }
  async function release(page) {await page.evaluate(()=>{window.__amolGtmReady=true;window.dispatchEvent(new Event('amol-gtm-ready'));});}

  try {
    let t=await setup();assert.equal(await t.page.title(),DUA_LANDING_TITLE);assert.equal(await t.page.locator('meta[name=description]').getAttribute('content'),DUA_LANDING_DESCRIPTION);assert.equal(await t.page.locator('link[rel=canonical]').getAttribute('href'),'https://www.amolbooks.com/product-list?collection=dua-bishwokosh');assert.match(await t.page.locator('.du-hero h1').innerText(),/দুআ বিশ্বকোষ/);
    const initial=(await events(t.page)).filter(e=>e.event==='view_item');assert.equal(initial.length,1);assert.equal(initial[0].ecommerce.value,630);assert.equal(initial[0].ecommerce.items[0].item_id,config.books[0].id);
    assert.equal(await t.page.locator('.du-dua-card').count(),4);assert.equal(await t.page.locator('.du-dua-card [lang=ar][dir=rtl]').count(),4);assert.equal(await t.page.locator('.du-hero-subtitle').innerText(),'১২০০ দুআ এক সাথে একই বইতে');assert.equal(await t.page.locator('.du-gallery img[loading=lazy]').count(),3);assert.equal(await t.page.locator('#ab-dua-landing iframe').count(),0);assert.equal(await t.page.locator('.du-hero video').count(),0);assert.equal(await t.page.locator('.du-cover img').getAttribute('fetchpriority'),'high');assert.equal(await t.page.locator('.du-hero+section#du-clips').count(),1);assert.equal(await t.page.locator('[data-du-reel]').count(),3);assert.equal(await t.page.locator('[data-du-reel]').first().getAttribute('preload'),'none');assert.equal(await t.page.locator('[data-du-online-payment] input').isEnabled(),true);
    assert.equal(await t.page.locator('#du-addons h2').innerText(),'প্রিয়জন অফার');assert.ok(!(await t.page.locator('#ab-dua-landing').innerText()).includes('তিনটি বই একসঙ্গে নিলে ফ্রি ডেলিভারি'));assert.equal(await t.page.locator('[data-du-addon]').count(),0);assert.equal(await t.page.locator('[data-du-qty-input]').inputValue(),'1');assert.equal(await t.page.locator('.du-gift-message strong').count(),3);assert.equal(await t.page.locator('.du-gift-note').innerText(),'আপনার উপহারকৃত বইটি পড়ে যে আমল করবে, আপনার জন্য সেটি সাদাকায়ে জারিয়া হয়ে যাবে, ইনশাআল্লাহ');
    for(const target of [t.page.locator('.du-hero .ab-book-action--preview'),t.page.locator('.du-gift-book .ab-book-action--preview')]){await target.click();await t.page.locator('#ab-pdf-dialog.is-open').waitFor();await t.page.locator('.ab-pdf-dialog-close').click();}
    assert.equal(await t.page.locator('[data-du-qty-input]').inputValue(),'1','Reading a sample never adds copies');
    const readingColors=await t.page.locator('.du-dua-card').evaluateAll(cards=>cards.map(card=>{const selectors=['.du-arabic','.du-pronunciation dd','.du-meaning dd'];const ctx=document.createElement('canvas').getContext('2d');function lum(color){ctx.fillStyle=color;ctx.fillRect(0,0,1,1);const c=[...ctx.getImageData(0,0,1,1).data].slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*c[0]+.7152*c[1]+.0722*c[2];}const colors=selectors.map(selector=>getComputedStyle(card.querySelector(selector)).color),background=getComputedStyle(card).backgroundColor;return {distinct:new Set(colors).size,ratios:colors.map(color=>(Math.max(lum(color),lum(background))+.05)/(Math.min(lum(color),lum(background))+.05))};}));assert.ok(readingColors.every(c=>c.distinct===3&&c.ratios.every(r=>r>=4.5)),'All four duas use three distinct accessible reading colors');
    await t.page.locator('[data-du-video]').click();assert.equal(await t.page.locator('.du-video-frame iframe').getAttribute('src'),'https://www.youtube-nocookie.com/embed/DkzXILgLH10?autoplay=1');
    await fill(t.page);await t.page.locator('#du-checkout [type=submit]').click();await thankYou(t.page);
    const pending=await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('_pendingPurchase')));assert.equal(pending.ecommerce.value,690);assert.equal(pending.ecommerce.shipping,60);assert.equal(pending.ecommerce.items.length,1);assert.equal(pending.event_id,'order_'+pending.ecommerce.transaction_id);
    assert.match(pending.user_data.phone_number,/^[a-f0-9]{64}$/);assert.match(pending.user_data.first_name,/^[a-f0-9]{64}$/);
    for(const name of ['begin_checkout_stape','add_shipping_info_stape','add_payment_info_stape'])assert.equal((await events(t.page)).filter(e=>e.event===name).length,1,name+' fires once');assert.ok(!JSON.stringify(await events(t.page)).includes('01711112006'));
    const order=await Orders.findById(t.page.url().match(/order-success\/([a-f0-9]{24})/)[1]).lean();assert.equal(order.attribution.lastTouch.source,'fixture');assert.equal(order.attribution.lastTouch.campaign,'dua-test');assert.equal(order.orderedItems.length,1);assert.ok(!order.orderedItems.some(i=>i.isGift));
    await trackingService.sendWebsiteOrderToMeta(order);await trackingService.sendWebsiteOrderToMeta(order);const server=serverPurchases.filter(e=>e.payload.transaction_id===order.orderId);assert.equal(server.length,1);assert.equal(server[0].payload.event_id,pending.event_id);assert.equal(server[0].payload.value,690);assert.equal(server[0].payload.user_data.sha256_phone_number,pending.user_data.phone_number);
    await release(t.page);assert.equal((await events(t.page)).filter(e=>e.event==='purchase_stape').length,1);await t.page.reload();await thankYou(t.page);await release(t.page);assert.equal((await events(t.page)).filter(e=>e.event==='purchase_stape').length,1,'Purchase is deduplicated after refresh');assert.equal(t.state.cartWrites,0);assert.deepEqual(await t.page.evaluate(()=>JSON.parse(localStorage.getItem('Amolbooks_USER_CART_1'))),[{product:'000000000000000000000001',selectedQty:2}]);assert.deepEqual(t.errors,[]);await t.context.close();
    // Copy changes update the authoritative quote, order line and Purchase quantity.
    for(const quantity of [2,3]){
      t=await setup();await t.page.locator('[data-du-qty-step="1"]').click();await t.page.waitForFunction(()=>document.querySelector('[data-du-checkout-total]').textContent.includes('ফ্রি'));
      await t.page.locator('[data-du-qty-step="-1"]').click();await t.page.waitForFunction(()=>!document.querySelector('[data-du-checkout-total]').textContent.includes('ফ্রি')&&!document.querySelector('#du-checkout [type=submit]').disabled);
      await t.page.locator('[data-du-qty-input]').fill(String(quantity));await fill(t.page);const bookTotal=630*quantity;await t.page.waitForFunction(value=>document.querySelector('[data-du-checkout-total]').textContent.includes(value.toLocaleString('en-US'))&&!document.querySelector('#du-checkout [type=submit]').disabled,bookTotal);await t.page.locator('#du-checkout [type=submit]').click();await thankYou(t.page);
      const purchase=await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('_pendingPurchase')));assert.equal(purchase.ecommerce.items.length,1);assert.equal(purchase.ecommerce.items[0].quantity,quantity);assert.equal(purchase.ecommerce.shipping,0);assert.equal(purchase.ecommerce.value,bookTotal);
      const saved=await Orders.findById(t.page.url().match(/order-success\/([a-f0-9]{24})/)[1]).lean();assert.equal(saved.deliveryCharge,0);assert.equal(saved.orderedItems.length,1);assert.equal(saved.orderedItems[0].quantity,quantity);assert.ok(!saved.orderedItems.some(i=>i.isGift));await trackingService.sendWebsiteOrderToMeta(saved);const server=serverPurchases.find(e=>e.payload.transaction_id===saved.orderId);assert.equal(server.payload.value,bookTotal);assert.equal(server.payload.items[0].quantity,quantity);await t.context.close();
    }
    t=await setup();for(const value of ['', '0','1.5','101']){await t.page.locator('[data-du-qty-input]').fill(value);assert.equal(await t.page.locator('[data-du-qty-input]').getAttribute('aria-invalid'),'true');assert.equal(await t.page.locator('#du-checkout [type=submit]').isEnabled(),false);}await t.page.locator('[data-du-qty-input]').fill('2');await t.page.waitForFunction(()=>document.querySelector('[data-du-checkout-total]').textContent.includes('ফ্রি'));await t.page.reload();await t.page.locator('[data-du-qty-input]').waitFor();assert.equal(await t.page.locator('[data-du-qty-input]').inputValue(),'2');await t.page.waitForFunction(()=>document.querySelector('[data-du-checkout-total]').textContent.includes('ফ্রি'));await t.context.close();
    await Products.updateOne({_id:config.books[0].id},{$set:{quantity:1}});t=await setup();assert.equal(await t.page.locator('[data-du-qty-input]').getAttribute('max'),'1');assert.equal(await t.page.locator('[data-du-qty-step="1"]').isEnabled(),false);await t.page.locator('[data-du-qty-input]').fill('2');assert.equal(await t.page.locator('#du-checkout [type=submit]').isEnabled(),false);assert.equal(await t.page.locator('[data-du-qty-input]').getAttribute('aria-invalid'),'true');await t.context.close();await Products.updateOne({_id:config.books[0].id},{$set:{quantity:100}});
    // Every independent clip plays for four seconds; leaving the strip pauses all clips.
    t=await setup();await t.page.locator('[data-du-reel]').first().scrollIntoViewIfNeeded();await t.page.waitForFunction(()=>{const v=document.querySelector('[data-du-reel]');return !v.paused&&v.currentTime>0;});await t.page.locator('[data-du-reel-toggle]').first().click();assert.equal(await t.page.locator('[data-du-reel]').first().evaluate(v=>v.paused),true);await t.page.locator('.du-hero [data-du-buy]').click();await t.page.waitForFunction(()=>[...document.querySelectorAll('[data-du-reel]')].every(v=>v.paused));await t.context.close();
    for(const options of [{reducedMotion:true},{saveData:true}]){t=await setup(options);await t.page.locator('#du-clips').scrollIntoViewIfNeeded();assert.equal(t.state.previewLoads,0);assert.equal(await t.page.locator('[data-du-reel][src]').count(),0);for(let i=0;i<3;i++){const video=t.page.locator('[data-du-reel]').nth(i),button=t.page.locator('[data-du-reel-toggle]').nth(i);await button.click();await t.page.waitForFunction(index=>document.querySelectorAll('[data-du-reel]')[index].currentTime>0,i);assert.equal(await video.evaluate(v=>v.duration),4);assert.equal(await video.evaluate(v=>v.muted&&v.loop&&v.playsInline),true);await button.click();assert.equal(await video.evaluate(v=>v.paused),true);}assert.ok(t.state.previewLoads>=3);await t.context.close();}
    t=await setup({failPreview:true});await t.page.locator('[data-du-reel-toggle]').first().click();await t.page.locator('.du-reel[data-state=error]').first().waitFor();assert.match(await t.page.locator('[data-du-reel-caption]').first().innerText(),/PDF/);assert.equal(await t.page.locator('.du-sample-cta').isEnabled(),true);await t.context.close();
    t=await setup();await fill(t.page);for(const width of [320,375,414,768,1440,1920]){await t.page.setViewportSize({width,height:900});await t.page.evaluate(()=>document.fonts.ready);assert.equal(await t.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'No overflow at '+width);assert.equal(await t.page.locator('#ab-dua-landing :is(.du-button,.du-link,.du-summary,.du-gift-book,.du-dua-card,.du-gift-offer,.du-quantity,.du-reel)').evaluateAll(es=>es.every(e=>!e.clientWidth||e.scrollWidth<=e.clientWidth)),true,'Actions and form fit '+width);assert.equal(await t.page.locator('.du-clip-grid').evaluate((e,width)=>getComputedStyle(e).overflowX===(width<768?'auto':'visible'),width),true,'Responsive clip strip at '+width);}

    const contrast=await t.page.evaluate(()=>{const css=getComputedStyle(document.querySelector('.du-checkout')),ctx=document.createElement('canvas').getContext('2d');function lum(t){ctx.fillStyle=css.getPropertyValue(t).trim();ctx.fillRect(0,0,1,1);const rgb=[...ctx.getImageData(0,0,1,1).data].slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];}return [['--color-hero','--color-gold'],['--color-ink','--color-paper'],['--color-muted','--color-surface'],['--color-muted','--color-paper'],['--color-accent-ink','--color-accent'],['--color-accent-ink','--color-accent-hover']].map(([a,b])=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05));});assert.ok(contrast.every(r=>r>=4.5));const theme=await t.page.locator('.du-checkout').evaluate(e=>({paper:getComputedStyle(e).getPropertyValue('--color-paper'),outside:getComputedStyle(document.querySelector('#ab-dua-landing')).getPropertyValue('--color-paper')}));assert.notEqual(theme.paper,theme.outside);
    await t.page.emulateMedia({reducedMotion:'reduce'});assert.equal(await t.page.locator('.du-checkout').evaluate(e=>getComputedStyle(e).animationName),'none');await t.page.setViewportSize({width:390,height:844});await t.page.screenshot({path:'/tmp/dua-checkout-mobile.png',fullPage:true});await t.page.setViewportSize({width:1440,height:1000});await t.page.screenshot({path:'/tmp/dua-checkout-desktop.png',fullPage:true});
    await t.page.locator('#du-checkout [name=phoneNo]').fill('123');await t.page.locator('#du-checkout [type=submit]').click();await t.page.locator('.du-checkout-message.is-error').waitFor();assert.equal(t.requests.filter(r=>r.path.endsWith('collection-checkout')).length,0);await t.context.close();
    // A quote failure can be retried without losing the delivery address.
    t=await setup();await fill(t.page);t.state.failQuote=true;await t.page.locator('#du-checkout [name=shippingAddress]').fill('House 15, Mirpur, Dhaka');await t.page.locator('[data-du-requote]').waitFor();assert.equal(await t.page.locator('#du-checkout [type=submit]').isEnabled(),false);t.state.failQuote=false;await t.page.locator('[data-du-requote]').click();await t.page.locator('#du-checkout [type=submit]:not([disabled])').waitFor();assert.equal(await t.page.locator('#du-checkout [name=shippingAddress]').inputValue(),'House 15, Mirpur, Dhaka');await t.context.close();
    // Lost order responses preserve the same retry token, including across reload.
    t=await setup();await t.page.locator('[data-du-qty-input]').fill('2');await fill(t.page);t.state.failOrder=true;await t.page.locator('#du-checkout [type=submit]').click();await t.page.locator('.du-checkout-message.is-error').waitFor();assert.equal(await t.page.evaluate(()=>sessionStorage.getItem('_pendingPurchase')),null);t.state.failOrder=false;t.state.loseResponse=true;await t.page.locator('.du-mobile [data-du-submit-inline]').click();await t.page.locator('.du-checkout-message.is-error').waitFor();const count=await Orders.countDocuments(),token=t.requests.filter(r=>r.path.endsWith('collection-checkout'))[0].body.requestId;await t.page.reload();await t.page.locator('#du-checkout [type=submit]:not([disabled])').waitFor();await t.page.locator('#du-checkout [type=submit]').click();await thankYou(t.page);assert.equal(await Orders.countDocuments(),count);assert.ok(t.requests.filter(r=>r.path.endsWith('collection-checkout')).every(r=>r.body.requestId===token&&r.body.quantity===2));await release(t.page);assert.equal((await events(t.page)).filter(e=>e.event==='purchase_stape').length,1);await t.context.close();
    // An unpaid online order remains unconverted; verified payment returns to thank-you.
    t=await setup();await t.page.locator('[data-du-qty-input]').fill('2');await fill(t.page,'online_payment');t.state.failGateway=true;await t.page.locator('#du-checkout [type=submit]').click();await t.page.locator('.du-checkout-message.is-error').waitFor();assert.equal(await t.page.evaluate(()=>sessionStorage.getItem('_pendingPurchase')),null);const inline=await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('du-inline-order-v1')));const unpaid=await Orders.findById(inline.saved._id).lean(),before=serverPurchases.length;await trackingService.sendWebsiteOrderToMeta(unpaid);assert.equal(serverPurchases.length,before);
    t.state.failGateway=false;await t.page.locator('[data-du-pay]').click();await t.page.waitForURL('https://payment.dua.test/pay');t.state.payment='paid';t.state.gateway='success';await Orders.updateOne({_id:inline.saved._id},{$set:{paymentStatus:'paid'}});await t.page.goto(origin+'/checkout/order-success/'+inline.saved._id+'?payment=paid&collection=dua-bishwokosh');await thankYou(t.page);await t.page.locator('.ab-eps-paid[data-state=paid]').waitFor();await t.page.waitForFunction(()=>!!sessionStorage.getItem('_pendingPurchase'));await release(t.page);assert.equal((await events(t.page)).filter(e=>e.event==='purchase_stape').length,1);await trackingService.sendWebsiteOrderToMeta(await Orders.findById(inline.saved._id).lean());assert.equal(serverPurchases.filter(e=>e.payload.transaction_id===inline.saved.orderId).length,1);assert.deepEqual(await t.page.evaluate(()=>JSON.parse(localStorage.getItem('Amolbooks_USER_CART_1'))),[{product:'000000000000000000000001',selectedQty:2}]);await t.page.reload();await thankYou(t.page);await release(t.page);assert.equal((await events(t.page)).filter(e=>e.event==='purchase_stape').length,1);assert.deepEqual(t.errors,[]);await t.context.close();
    t=await setup({enabled:false});await fill(t.page);assert.equal(await t.page.locator('[data-du-online-payment] input').isEnabled(),false);assert.equal(await t.page.locator('#du-checkout [type=submit]').isEnabled(),true);await t.context.close();
    await require('./check-dua-upsell.cjs')({setup,fill,thankYou,Orders,Products,release,events,service});
    console.log('Dua browser passed: restored hero cover and three independent four-second clips below it, motion/data guards, highlighted sample CTA, Priyojon quantity offer with server-enforced free delivery and distinct teal checkout, three reading colors across all four duas and responsive copy controls, inline COD/online checkout, one/two/three-copy orders, delivery quotes, field validation, preserved cart, hashed matching/attribution, stable browser/server Purchase IDs, safe failed/lost-response retries and native thank-you. External transports blocked.');
  }finally{await browser.close();}
};
