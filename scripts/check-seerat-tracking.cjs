// Real storefront + tracking snippets and disposable OrderService. Every request is routed locally.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {chromium} = require('playwright');
const ts = require('../api/node_modules/typescript');
const root = path.resolve(__dirname,'..'), assets = path.join(root,'ui/dist/angular-ui/browser');
const origin = 'https://seerat.amolbooks.test';
const read = name => fs.readFileSync(path.join(root,name),'utf8');
function runtime(file,key) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(read('api/src/'+file+'.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports});
  return exports[key];
}
module.exports = async function check({service,Orders,Products,config,shipping}) {
  const source=read('ui/dist/angular-ui/browser/index.html');
  const nativeTracking=[...source.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes('var _purchaseFired='))[0];
  const snippets=['meta-match-data','checkout-payment','order-success-summary','seerat-sunnah','commerce-events'].map(n=>read('gtm-snippets/'+n+'.html')).join('\n');
  const bundles=[...source.matchAll(/<script src="((?:runtime|polyfills|main)\.[^"]+)"[^>]*><\/script>/g)].map(m=>m[0]).join('');
  const css=source.match(/<link rel="stylesheet" href="styles[^"]+">/)[0];
  const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="/">'+css+snippets+'</head><body><app-root></app-root>'+bundles+'<script>'+runtime('storefront-product-sections-script','STOREFRONT_PRODUCT_SECTIONS_SCRIPT')+'</script>'+nativeTracking+'<script>'+runtime('storefront-attribution-script','STOREFRONT_ATTRIBUTION_SCRIPT')+'</script></body></html>';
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
    const state={payment:'unpaid',gateway:null,failGateway:false,loseResponse:false,failOrder:false,cartWrites:0};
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
        if(p==='/api/storefront-assets/seerat-sunnah.v1.json')return route.fulfill({contentType:'application/json',body:JSON.stringify(config)});
        if(p==='/api/storefront-assets/delivery-zone-core.js')return route.fulfill({contentType:'application/javascript',body:read('gtm-snippets/delivery-zone-core.js')});
        if(p.startsWith('/api/storefront-assets/')){const f=path.join(root,'gtm-snippets/assets',path.basename(p));return fs.existsSync(f)?route.fulfill({path:f}):route.abort();}
        if(p.startsWith('/api/product/get-by-slug/'))return json(route,await Products.findOne({slug:decodeURIComponent(p.split('/').pop())}).lean());
        if(p==='/api/payment/eps/config')return json(route,{enabled:true});
        if(p.startsWith('/api/payment/eps/status/'))return json(route,{paymentStatus:state.payment,paymentGatewayStatus:state.gateway,amount:2345,paidAmount:state.payment==='paid'?2345:0,paidWith:'Sandbox'});
        if(p==='/api/payment/init-ssl')return state.failGateway?route.fulfill({status:503,contentType:'application/json',body:'{"success":false}'}):json(route,{GatewayPageURL:'https://payment.seerat.test/pay'});
        if(p==='/api/order/collection-quote'||p==='/api/order/collection-checkout') {
          const body=req.postDataJSON();requests.push({path:p,body});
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
      if(u.origin==='https://payment.seerat.test')return route.fulfill({contentType:'text/html',body:'<h1>Sandbox payment</h1>'});
      if(u.origin===origin) {
        if(/^\/(?:product-list|checkout(?:\/order-success\/[a-f0-9]{24})?)$/.test(p))return route.fulfill({contentType:'text/html',body:html});
        const f=path.join(assets,p);if(f.startsWith(assets+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile())return route.fulfill({path:f});
      }
      return route.abort(); // Includes all external analytics, pixels, SMS and gateway traffic.
    });
    const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin+'/product-list?collection=seerat-sunnah&utm_source=fixture&utm_campaign=seerat-test&fbclid=fixture-click');
    await page.locator('.sf-book').last().waitFor();
    await page.waitForFunction(()=>document.querySelector('[data-sf-checkout-total]').textContent.includes('২,৩৪৫'));
    return {page,context,state,errors,requests};
  }
  const events=(page)=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('fixture-events')||'[]').concat((window.dataLayer||[]).filter(e=>e&&e.event)));
  async function fill(page,payment='cash_on_delivery') {
    await page.locator('[data-sf-full-buy]').click();
    await page.locator('#sf-checkout [name=name]').fill('Fixture Buyer');
    await page.locator('#sf-checkout [name=phoneNo]').fill('01711123456');
    await page.locator('#sf-checkout [name=shippingAddress]').fill('House 12, Mirpur, Dhaka');
    await page.locator('#sf-checkout [name=paymentType][value="'+payment+'"]').check();
    await page.locator('#sf-checkout [type=submit]:not([disabled])').waitFor();
  }
  async function thankYou(page) {
    await page.waitForURL(/\/checkout\/order-success\/[a-f0-9]{24}/);
    await page.locator('app-order-success .order-success-card').waitFor();
    await page.locator('.ab-order-summary').waitFor();
  }
  async function release(page) {await page.evaluate(()=>{window.__amolGtmReady=true;window.dispatchEvent(new Event('amol-gtm-ready'));});}
  try {
    let t=await setup();
    // The collection impression must reach the existing GTM view_item_list trigger.
    const impressions=(await events(t.page)).filter(e=>e.event==='view_collection_stape'&&e.ecommerce.collection_id==='seerat-sunnah');
    assert.equal(impressions.length,1,'Collection view is tracked once');
    assert.equal(impressions[0].ecommerce.items.length,4);assert.equal(impressions[0].ecommerce.value,2345);
    assert.deepEqual(impressions[0].ecommerce.items.map(i=>i.item_id),config.books.map(b=>b.id));
    assert.equal((await events(t.page)).filter(e=>e.event==='purchase_stape').length,0);
    await fill(t.page);await t.page.locator('#sf-checkout [type=submit]').click();await thankYou(t.page);
    await t.page.screenshot({path:'/tmp/seerat-tracking-thank-you.png',fullPage:true});
    const pending=await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('_pendingPurchase')));
    assert.equal(pending.ecommerce.value,2345);assert.equal(pending.ecommerce.shipping,0);assert.equal(pending.ecommerce.items.length,4);
    assert.equal(pending.event_id,'order_'+pending.ecommerce.transaction_id);
    assert.match(pending.user_data.phone_number,/^[a-f0-9]{64}$/);assert.match(pending.user_data.first_name,/^[a-f0-9]{64}$/);
    for(const name of ['begin_checkout_stape','add_shipping_info_stape','add_payment_info_stape'])assert.equal((await events(t.page)).filter(e=>e.event===name).length,1,name+' fires once');
    assert.equal((await events(t.page)).filter(e=>e.event==='view_collection_stape').length,1,'Checkout updates do not repeat the impression');
    assert.ok(!JSON.stringify(await events(t.page)).includes('01711123456'),'No raw phone in the data layer');
    const order=await Orders.findById(t.page.url().match(/order-success\/([a-f0-9]{24})/)[1]).lean();
    assert.equal(order.attribution.lastTouch.source,'fixture');assert.equal(order.attribution.lastTouch.campaign,'seerat-test');assert.equal(order.attribution.lastTouch.fbclid,'fixture-click');
    await trackingService.sendWebsiteOrderToMeta(order);await trackingService.sendWebsiteOrderToMeta(order);
    const server=serverPurchases.filter(e=>e.payload.transaction_id===order.orderId);assert.equal(server.length,1);
    assert.equal(server[0].payload.event_id,pending.event_id);assert.equal(server[0].payload.items.length,4);assert.equal(server[0].payload.value,2345);
    assert.equal(server[0].payload.user_data.sha256_phone_number,pending.user_data.phone_number);
    await release(t.page);assert.equal((await events(t.page)).filter(e=>e.event==='purchase_stape').length,1);
    await t.page.reload();await thankYou(t.page);await release(t.page);assert.equal((await events(t.page)).filter(e=>e.event==='purchase_stape').length,1,'No duplicate Purchase on refresh');
    assert.equal(await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('fixture-meta')||'[]').length),1,'Browser Pixel companion is also deduplicated');
    assert.equal(t.state.cartWrites,0);assert.deepEqual(await t.page.evaluate(()=>JSON.parse(localStorage.getItem('Amolbooks_USER_CART_1'))),[{product:'000000000000000000000001',selectedQty:2}]);
    assert.deepEqual(t.errors,[]);await t.context.close();

    // Partial set: paid shipping and selected items must match both order and Purchase.
    t=await setup();await fill(t.page);await t.page.locator('[data-sf-select="'+config.books[0].slug+'"]').uncheck();
    await t.page.waitForFunction(()=>document.querySelector('[data-sf-checkout-total]').textContent.includes('১,৭৯৫'));
    await t.page.locator('#sf-checkout [type=submit]:not([disabled])').click();await thankYou(t.page);
    const partial=await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('_pendingPurchase')));
    assert.equal(partial.ecommerce.items.length,3);assert.ok(partial.ecommerce.shipping>0);assert.equal(partial.ecommerce.value,1795+partial.ecommerce.shipping);
    await t.context.close();

    // Failed/lost order responses do not emit a premature or duplicate conversion.
    t=await setup();await fill(t.page);t.state.failOrder=true;await t.page.locator('#sf-checkout [type=submit]').click();
    await t.page.locator('.sf-checkout-message.is-error').waitFor();assert.equal(await t.page.evaluate(()=>sessionStorage.getItem('_pendingPurchase')),null);
    t.state.failOrder=false;t.state.loseResponse=true;await t.page.locator('#sf-checkout [type=submit]').click();await t.page.locator('.sf-checkout-message.is-error').waitFor();
    const count=await Orders.countDocuments();await t.page.locator('#sf-checkout [type=submit]').click();await thankYou(t.page);
    assert.equal(await Orders.countDocuments(),count);await release(t.page);assert.equal((await events(t.page)).filter(e=>e.event==='purchase_stape').length,1);
    await t.context.close();

    // EPS failure stays unconverted; direct successful return uses the native thank-you page.
    t=await setup();await fill(t.page,'online_payment');t.state.failGateway=true;await t.page.locator('#sf-checkout [type=submit]').click();
    await t.page.locator('.sf-checkout-message.is-error').waitFor();assert.equal(await t.page.evaluate(()=>sessionStorage.getItem('_pendingPurchase')),null);
    const inline=await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('sf-inline-order-v1')));
    const unpaid=await Orders.findById(inline.saved._id).lean(),beforePayment=serverPurchases.length;
    await trackingService.sendWebsiteOrderToMeta(unpaid);
    assert.equal(serverPurchases.length,beforePayment,'Unpaid online collection orders never send a server Purchase');
    t.state.failGateway=false;await t.page.locator('[data-sf-pay]').click();await t.page.waitForURL('https://payment.seerat.test/pay');
    t.state.payment='paid';t.state.gateway='success';await Orders.updateOne({_id:inline.saved._id},{$set:{paymentStatus:'paid'}});
    await t.page.goto(origin+'/checkout/order-success/'+inline.saved._id+'?payment=paid&collection=seerat-sunnah');
    await thankYou(t.page);await t.page.locator('.ab-eps-paid[data-state=paid]').waitFor();
    await t.page.waitForFunction(()=>!!sessionStorage.getItem('_pendingPurchase'));await release(t.page);
    assert.equal((await events(t.page)).filter(e=>e.event==='purchase_stape').length,1);
    await trackingService.sendWebsiteOrderToMeta(await Orders.findById(inline.saved._id).lean());
    const paidServer=serverPurchases.filter(e=>e.payload.transaction_id===inline.saved.orderId);
    assert.equal(paidServer.length,1);assert.equal(paidServer[0].payload.event_id,'order_'+inline.saved.orderId);
    // A process interruption after EPS confirmation is recovered by the existing gap-fill job.
    const paidOrder=await Orders.findById(inline.saved._id).lean();
    const recoveryBase={...paidOrder,_id:undefined,createdAt:new Date(Date.now()-30*60*1000),metaPurchaseStatus:undefined,metaPurchaseEventId:undefined,metaPurchaseSentAt:undefined};
    const recovery=await Orders.create({...recoveryBase,orderId:'TRACK-RECOVER',collectionCheckoutRequestId:'collection_tracking_recover'});
    await Orders.create({...recoveryBase,orderId:'TRACK-UNPAID',collectionCheckoutRequestId:'collection_tracking_unpaid',paymentStatus:'unpaid'});
    await trackingService.fillMissingWebsitePurchases();await trackingService.fillMissingWebsitePurchases();
    assert.equal(serverPurchases.filter(e=>e.payload.transaction_id===recovery.orderId).length,1,'Paid collection recovery fires once');
    assert.equal(serverPurchases.filter(e=>e.payload.transaction_id==='TRACK-UNPAID').length,0,'Recovery ignores unpaid online orders');
    await t.page.reload();await thankYou(t.page);await release(t.page);assert.equal((await events(t.page)).filter(e=>e.event==='purchase_stape').length,1);
    assert.deepEqual(t.errors,[]);await t.context.close();
    console.log('Seerat tracking passed: funnel/attribution/hash matching, native COD/paid thank-you, partial shipping, failed/lost responses, stable browser/server Purchase IDs and refresh deduplication; external sends blocked.');
  }finally{await browser.close();}
};
