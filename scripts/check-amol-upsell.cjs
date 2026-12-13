// Uses the real landing snippet and OrderService with local-only browser transports.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),read=name=>fs.readFileSync(path.join(root,name),'utf8');
module.exports=async function({service,Products,Orders,book,salat,shipping}){
  const source=read('ui/dist/angular-ui/browser/index.html');
  const bundles=[...source.matchAll(/<script src="((?:runtime|polyfills|main)\.[^"]+)"[^>]*><\/script>/g)].map(match=>match[0]).join('');
  const css=source.match(/<link rel="stylesheet" href="styles[^"]+">/)[0];
  const tracking=[...source.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(match=>match[1].includes('var _purchaseFired='))[0];
  const {renderProductSeo}=require('../api/dist/pages/product/product-seo.utils'),{renderAmolLandingSeo,AMOL_LANDING_TITLE}=require('../api/dist/pages/sitemap/amol-landing-seo.utils');
  const {STOREFRONT_SEO_NAVIGATION}=require('../api/dist/pages/sitemap/storefront-document.service');
  const snippets=['meta-match-data','checkout-payment','order-success-summary','amol-bissokosh-landing'].map(name=>read('gtm-snippets/'+name+'.html')).join('');
  const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="/">'+css+renderAmolLandingSeo(renderProductSeo(book)).match(/<head>([\s\S]*?)<\/head>/)[1]+STOREFRONT_SEO_NAVIGATION+snippets+'</head><body><app-root></app-root>'+bundles+tracking+'</body></html>';
  const origin='https://amol-upsell.test',browser=await chromium.launch({channel:'chrome',headless:true});
  const directory=path.join(root,'tmp/amol-salat-upsell');fs.mkdirSync(directory,{recursive:true});
  async function setup(options={}){
    const context=await browser.newContext({viewport:{width:390,height:1000}}),requests=[],errors=[],state={lose:false,gatewayFail:true,failSalat:!!options.failed};
    await context.addInitScript(()=>{localStorage.setItem('Amolbooks_USER_CART_1',JSON.stringify([{product:'000000000000000000000001',selectedQty:2}]));});
    const json=(route,data)=>route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data})});
    await context.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url()),pathname=url.pathname;
      if(pathname.startsWith('/storefront-catalog/product/get-by-slug/')||pathname.startsWith('/api/product/get-by-slug/')){const slug=decodeURIComponent(pathname.split('/').pop());if(slug===salat.slug&&state.failSalat)return route.fulfill({status:503,body:'Unavailable'});return json(route,await Products.findOne({slug}).lean());}
      if(pathname.startsWith('/api/storefront-assets/')){const file=path.join(root,'gtm-snippets/assets',decodeURIComponent(pathname.slice('/api/storefront-assets/'.length)));return fs.existsSync(file)?route.fulfill({path:file}):route.abort();}
      if(pathname==='/api/payment/eps/config')return json(route,{enabled:true});
      if(pathname==='/api/payment/init-ssl')return state.gatewayFail?route.fulfill({status:503,body:'{"success":false}'}):json(route,{GatewayPageURL:'https://amol-upsell-payment.test/pay'});
      if(pathname==='/api/order/collection-quote'||pathname==='/api/order/collection-checkout'){
        const body=req.postDataJSON();requests.push({pathname,body});
        try{const result=await service[pathname.endsWith('quote')?'quoteCollection':'checkoutCollection'](body);if(pathname.endsWith('checkout')&&state.lose){state.lose=false;return route.abort();}return route.fulfill({contentType:'application/json',body:JSON.stringify(result)});}catch(error){return route.fulfill({status:error.status||400,contentType:'application/json',body:JSON.stringify({success:false,message:error.message})});}
      }
      if(/^\/api\/order\/[a-f0-9]{24}$/.test(pathname))return json(route,await Orders.findById(pathname.split('/').pop()).lean());
      if(pathname==='/api/order/add-incomplete-order-by-anonymous')return json(route,(await service.addIncompleteOrder(req.postDataJSON())).data);
      if(pathname.includes('/shop-information'))return json(route,{siteName:'Amol Books',phones:[],emails:[],addresses:[]});
      if(pathname.includes('/setting'))return json(route,{incompleteOrder:{isEnableIncompleteOrder:false}});
      if(pathname.includes('/shipping-charge'))return json(route,shipping);
      if(pathname.startsWith('/api/')||pathname.startsWith('/storefront-catalog/'))return json(route,[]);
      if(url.origin===origin){if(pathname==='/product-list'||pathname.startsWith('/checkout/order-success/'))return route.fulfill({contentType:'text/html',body:html});const file=path.join(root,'ui/dist/angular-ui/browser',pathname);if(fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});}
      if(url.origin==='https://amol-upsell-payment.test')return route.fulfill({body:'Fixture payment only'});
      return route.abort();
    });
    const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));await page.goto(origin+'/product-list?collection=amol-bissokosh');await page.locator(options.failed?'[data-am-salat-retry]':options.unavailable?'[data-am-salat]':'[data-am-salat]:not([disabled])').waitFor();await page.locator('#am-checkout [type=submit]:not([disabled])').waitFor();
    return {page,context,requests,errors,state};
  }
  async function fill(page,payment='cash_on_delivery'){
    await page.locator('#am-checkout [name=name]').fill('Fixture Buyer');await page.locator('#am-checkout [name=phoneNo]').fill('01711123456');await page.locator('#am-checkout [name=shippingAddress]').fill('House 12, Mirpur, Dhaka');await page.locator('#am-checkout [name=paymentType][value='+payment+']').check();await page.locator('#am-checkout [type=submit]:not([disabled])').waitFor();
  }
  async function select(t){await t.page.locator('[data-am-salat]').check();await t.page.waitForFunction(()=>document.querySelectorAll('[data-am-selection] li').length===2&&!document.querySelector('#am-checkout [type=submit]').disabled);}
  try{
    let t=await setup();assert.equal(await t.page.title(),AMOL_LANDING_TITLE);assert.equal(await t.page.locator('[data-am-salat]').isChecked(),false);assert((await t.page.locator('#am-salat').innerText()).includes('212 টাকা'));
    await fill(t.page);await select(t);assert.equal(await t.page.locator('[name=name]').inputValue(),'Fixture Buyer');
    let quote=t.requests.filter(request=>request.pathname.endsWith('quote')).at(-1);assert.deepEqual(quote.body.bookSlugs,[book.slug,salat.slug]);
    await t.page.locator('[data-am-companion]').check();await t.page.waitForFunction(()=>document.querySelectorAll('[data-am-selection] li').length===3&&!document.querySelector('#am-checkout [type=submit]').disabled);assert.deepEqual(t.requests.filter(request=>request.pathname.endsWith('quote')).at(-1).body.bookSlugs,[book.slug,'duwa bishhokosh',salat.slug]);await t.page.locator('[data-am-companion]').uncheck();await t.page.waitForFunction(()=>document.querySelectorAll('[data-am-selection] li').length===2);
    await t.page.locator('[data-am-salat]').uncheck();await t.page.waitForFunction(()=>document.querySelectorAll('[data-am-selection] li').length===1);await select(t);
    await t.page.reload();await t.page.locator('[data-am-salat]:checked').waitFor();await t.page.locator('#am-checkout [type=submit]:not([disabled])').waitFor();assert.equal(await t.page.locator('[name=name]').inputValue(),'Fixture Buyer');
    for(const width of [320,390,414,768,1440]){await t.page.setViewportSize({width,height:1000});assert(await t.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No overflow at '+width);if(width===390||width===1440)await t.page.locator('#am-checkout').screenshot({path:path.join(directory,'checkout-'+width+'.png')});}
    await t.page.locator('#am-checkout [type=submit]').click();await t.page.waitForURL(/\/checkout\/order-success\//);await t.page.locator('.ab-order-summary').waitFor();
    let order=await Orders.findById(t.page.url().match(/order-success\/([a-f0-9]{24})/)[1]).lean();assert.equal(order.grandTotal,902);assert.equal(order.orderedItems.find(item=>item.slug===salat.slug).salePrice,212);assert.deepEqual(await t.page.evaluate(()=>JSON.parse(localStorage.getItem('Amolbooks_USER_CART_1'))),[{product:'000000000000000000000001',selectedQty:2}]);assert.deepEqual(t.errors,[]);await t.context.close();
    t=await setup();await fill(t.page);await select(t);t.state.lose=true;const before=await Orders.countDocuments();await t.page.locator('#am-checkout [type=submit]').click();await t.page.locator('[data-am-checkout-message].is-error').waitFor();const token=t.requests.filter(request=>request.pathname.endsWith('checkout'))[0].body.requestId;
    await t.page.reload();await t.page.locator('[data-am-salat]:checked').waitFor();await t.page.locator('#am-checkout [type=submit]:not([disabled])').click();await t.page.waitForURL(/\/checkout\/order-success\//);assert.equal(await Orders.countDocuments(),before+1);assert(t.requests.filter(request=>request.pathname.endsWith('checkout')).every(request=>request.body.requestId===token));await t.context.close();
    t=await setup();await fill(t.page,'online_payment');await select(t);await t.page.locator('#am-checkout [type=submit]').click();await t.page.locator('[data-am-checkout-message].is-error').waitFor();const saved=await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('am-inline-order-v1')));assert(saved.body.bookSlugs.includes(salat.slug));assert.equal(await t.page.locator('[data-am-salat]').isEnabled(),false);t.state.gatewayFail=false;await t.page.locator('[data-am-pay]').click();await t.page.waitForURL('https://amol-upsell-payment.test/pay');assert.equal((await Orders.findById(saved.saved._id).lean()).orderedItems.length,2);await t.context.close();
    await Products.updateOne({slug:salat.slug},{$set:{quantity:0}});t=await setup({unavailable:true});assert.equal(await t.page.locator('[data-am-salat]').isEnabled(),false);await t.context.close();await Products.updateOne({slug:salat.slug},{$set:{quantity:49}});
    t=await setup();await fill(t.page);await select(t);await Products.updateOne({slug:salat.slug},{$set:{quantity:0}});await t.page.locator('#am-checkout [type=submit]').click();await t.page.locator('[data-am-checkout-message].is-error').waitFor();assert((await t.page.locator('[data-am-checkout-message]').innerText()).includes('no longer available'));await t.context.close();await Products.updateOne({slug:salat.slug},{$set:{quantity:49}});
    t=await setup({failed:true});t.state.failSalat=false;await t.page.locator('[data-am-salat-retry]').click();await t.page.locator('[data-am-salat]:not([disabled])').waitFor();assert.equal(await t.page.locator('[data-am-salat]').isChecked(),false);await t.context.close();
    console.log('Amol Salat upsell: optional selection/removal, live quote, preserved fields/reload, COD, online retry, lost-response idempotency, stock and 320–1440px layout passed. External writes blocked.');
  }finally{await browser.close();}
};
