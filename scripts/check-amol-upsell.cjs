// Uses the real landing snippet and OrderService with local-only browser transports.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),read=name=>fs.readFileSync(path.join(root,name),'utf8');
module.exports=async function({service,Products,Orders,book,productive,shipping}){
  const source=read('ui/dist/angular-ui/browser/index.html');
  const bundles=[...source.matchAll(/<script src="((?:runtime|polyfills|main)\.[^"]+)"[^>]*><\/script>/g)].map(match=>match[0]).join('');
  const css=source.match(/<link rel="stylesheet" href="styles[^"]+">/)[0];
  const tracking=[...source.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(match=>match[1].includes('var _purchaseFired='))[0];
  const {renderProductSeo}=require('../api/dist/pages/product/product-seo.utils'),{renderAmolLandingSeo,AMOL_LANDING_TITLE}=require('../api/dist/pages/sitemap/amol-landing-seo.utils');
  const {STOREFRONT_SEO_NAVIGATION}=require('../api/dist/pages/sitemap/storefront-document.service');
  const snippets=['meta-match-data','checkout-payment','order-success-summary','amol-bissokosh-landing'].map(name=>read('gtm-snippets/'+name+'.html')).join('');
  const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="/">'+css+renderAmolLandingSeo(renderProductSeo(book)).match(/<head>([\s\S]*?)<\/head>/)[1]+STOREFRONT_SEO_NAVIGATION+snippets+'</head><body><app-root></app-root>'+bundles+tracking+'</body></html>';
  const origin='https://amol-upsell.test',browser=await chromium.launch({channel:'chrome',headless:true});
  const notebook={...book,_id:'6a3c1d665676acb52a082df5',slug:'Amol Notebook',name:'Amol Notebook',salePrice:150,discountAmount:80,totalPages:72,images:['https://amol-upsell.test/notebook.webp']};
  const giftConfig={giftEnabled:true,giftMinAmount:750,giftProduct:{_id:notebook._id,slug:notebook.slug,image:'https://amol-upsell.test/retired-notebook.webp'},giftBookOffers:[{bookSlug:productive.slug,enabled:true,quantity:1}]};
  const directory=path.join(root,'tmp/amol-productive-muslim-upsell');fs.mkdirSync(directory,{recursive:true});
  async function setup(options={}){
    const context=await browser.newContext({viewport:{width:390,height:1000}}),requests=[],errors=[],state={lose:false,gatewayFail:true,failUpsell:!!options.failed};
    await context.addInitScript(({ legacyDraft })=>{
      localStorage.setItem('Amolbooks_USER_CART_1',JSON.stringify([{product:'000000000000000000000001',selectedQty:2}]));
      if(legacyDraft&&!sessionStorage.getItem('am-inline-draft-v1'))sessionStorage.setItem('am-inline-draft-v1',JSON.stringify({salat:'1'}));
    },{legacyDraft:!!options.legacyDraft});
    const json=(route,data)=>route.fulfill({contentType:'application/json',body:JSON.stringify({success:true,data})});
    await context.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url()),pathname=url.pathname;
      if(pathname.startsWith('/storefront-catalog/product/get-by-slug/')||pathname.startsWith('/api/product/get-by-slug/')){const slug=decodeURIComponent(pathname.split('/').pop());if(slug===productive.slug&&state.failUpsell)return route.fulfill({status:503,body:'Unavailable'});return json(route,await Products.findOne({slug}).lean());}
      if(pathname.startsWith('/api/storefront-assets/')){const file=path.join(root,'gtm-snippets/assets',decodeURIComponent(pathname.slice('/api/storefront-assets/'.length)));return fs.existsSync(file)?route.fulfill({path:file}):route.abort();}
      if(pathname==='/api/order-offer/get')return json(route,options.gift?giftConfig:{giftEnabled:false});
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
    const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));await page.goto(origin+'/product-list?collection=amol-bissokosh');await page.locator(options.failed?'[data-am-upsell-retry]':options.unavailable?'[data-am-upsell]':'[data-am-upsell]:not([disabled])').waitFor();await page.locator('#am-checkout [type=submit]:not([disabled])').waitFor();
    return {page,context,requests,errors,state};
  }
  async function fill(page,payment='cash_on_delivery'){
    await page.locator('#am-checkout [name=name]').fill('Fixture Buyer');await page.locator('#am-checkout [name=phoneNo]').fill('01711123456');await page.locator('#am-checkout [name=shippingAddress]').fill('House 12, Mirpur, Dhaka');await page.locator('#am-checkout [name=paymentType][value='+payment+']').check();await page.locator('#am-checkout [type=submit]:not([disabled])').waitFor();
  }
  async function select(t){await t.page.locator('[data-am-upsell]').check();await t.page.waitForFunction(()=>document.querySelectorAll('[data-am-selection] li').length===2&&!document.querySelector('#am-checkout [type=submit]').disabled);}
  try{
    let t=await setup({legacyDraft:true});assert.equal(await t.page.title(),AMOL_LANDING_TITLE);assert.equal(await t.page.locator('[data-am-upsell]').isChecked(),false);assert((await t.page.locator('#am-upsell').innerText()).includes('৳315'));
    assert.equal(await t.page.locator('#am-upsell h3 a').getAttribute('href'),'/product-details/productive%20muslim');
    assert.equal(await t.page.locator('#am-upsell [data-ab-pdf-file]').getAttribute('data-ab-pdf-file'),'https://amol-upsell.test/productive-muslim.pdf');
    assert.equal(await t.page.locator('[data-am-upsell-total]').innerText(),'৳630');
    await t.page.locator('[data-am-upsell-continue]').click();
    assert.equal(await t.page.locator('[name=name]').evaluate(input=>input===document.activeElement),true);
    await fill(t.page);await select(t);assert.equal(await t.page.locator('[name=name]').inputValue(),'Fixture Buyer');
    assert.equal(await t.page.locator('[data-am-upsell-total]').innerText(),'৳945');
    assert.equal(await t.page.locator('[data-am-upsell-regular]').innerText(),'৳1,400');
    const displayedPrices=await t.page.locator('#ab-amol-landing').innerText();
    assert.doesNotMatch(displayedPrices,/৳[০-৯]/);
    let quote=t.requests.filter(request=>request.pathname.endsWith('quote')).at(-1);assert.deepEqual(quote.body.bookSlugs,[book.slug,productive.slug]);
    await t.page.locator('[data-am-companion]').check();await t.page.waitForFunction(()=>document.querySelectorAll('[data-am-selection] li').length===3&&!document.querySelector('#am-checkout [type=submit]').disabled);assert.deepEqual(t.requests.filter(request=>request.pathname.endsWith('quote')).at(-1).body.bookSlugs,[book.slug,'duwa bishhokosh',productive.slug]);await t.page.locator('[data-am-companion]').uncheck();await t.page.waitForFunction(()=>document.querySelectorAll('[data-am-selection] li').length===2);
    await t.page.locator('[data-am-upsell]').uncheck();await t.page.waitForFunction(()=>document.querySelectorAll('[data-am-selection] li').length===1);await select(t);
    await t.page.reload();await t.page.locator('[data-am-upsell]:checked').waitFor();await t.page.locator('#am-checkout [type=submit]:not([disabled])').waitFor();assert.equal(await t.page.locator('[name=name]').inputValue(),'Fixture Buyer');
    for(const width of [320,390,414,768,1440]){await t.page.setViewportSize({width,height:1000});assert(await t.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No overflow at '+width);if(width===390||width===1440)await t.page.locator('#am-checkout').screenshot({path:path.join(directory,'checkout-'+width+'.png')});}
    await t.page.locator('#am-checkout [type=submit]').click();await t.page.waitForURL(/\/checkout\/order-success\//);await t.page.locator('.ab-order-summary').waitFor();
    let order=await Orders.findById(t.page.url().match(/order-success\/([a-f0-9]{24})/)[1]).lean();assert.equal(order.grandTotal,1005);assert.equal(order.orderedItems.find(item=>item.slug===productive.slug).salePrice,315);assert.deepEqual(await t.page.evaluate(()=>JSON.parse(localStorage.getItem('Amolbooks_USER_CART_1'))),[{product:'000000000000000000000001',selectedQty:2}]);assert.deepEqual(t.errors,[]);await t.context.close();
    t=await setup();await fill(t.page);await select(t);t.state.lose=true;const before=await Orders.countDocuments();await t.page.locator('#am-checkout [type=submit]').click();await t.page.locator('[data-am-checkout-message].is-error').waitFor();const token=t.requests.filter(request=>request.pathname.endsWith('checkout'))[0].body.requestId;
    await t.page.reload();await t.page.locator('[data-am-upsell]:checked').waitFor();await t.page.locator('#am-checkout [type=submit]:not([disabled])').click();await t.page.waitForURL(/\/checkout\/order-success\//);assert.equal(await Orders.countDocuments(),before+1);assert(t.requests.filter(request=>request.pathname.endsWith('checkout')).every(request=>request.body.requestId===token));await t.context.close();
    t=await setup();await fill(t.page,'online_payment');await select(t);await t.page.locator('#am-checkout [type=submit]').click();await t.page.locator('[data-am-checkout-message].is-error').waitFor();const saved=await t.page.evaluate(()=>JSON.parse(sessionStorage.getItem('am-inline-order-v1')));assert(saved.body.bookSlugs.includes(productive.slug));assert.equal(await t.page.locator('[data-am-upsell]').isEnabled(),false);t.state.gatewayFail=false;await t.page.locator('[data-am-pay]').click();await t.page.waitForURL('https://amol-upsell-payment.test/pay');assert.equal((await Orders.findById(saved.saved._id).lean()).orderedItems.length,2);await t.context.close();
    await Products.updateOne({slug:productive.slug},{$set:{quantity:0}});t=await setup({unavailable:true});assert.equal(await t.page.locator('[data-am-upsell]').isEnabled(),false);await t.context.close();await Products.updateOne({slug:productive.slug},{$set:{quantity:49}});
    t=await setup();await fill(t.page);await select(t);await Products.updateOne({slug:productive.slug},{$set:{quantity:0}});await t.page.locator('#am-checkout [type=submit]').click();await t.page.locator('[data-am-checkout-message].is-error').waitFor();assert((await t.page.locator('[data-am-checkout-message]').innerText()).includes('no longer available'));await t.context.close();await Products.updateOne({slug:productive.slug},{$set:{quantity:49}});
    t=await setup({failed:true});t.state.failUpsell=false;await t.page.locator('[data-am-upsell-retry]').click();await t.page.locator('[data-am-upsell]:not([disabled])').waitFor();assert.equal(await t.page.locator('[data-am-upsell]').isChecked(),false);await t.context.close();
    const priorOffer=service.orderOfferModel;
    await Products.collection.insertOne({...notebook,_id:new Products.base.Types.ObjectId(notebook._id)});
    service.orderOfferModel={findOne:async()=>giftConfig};
    try {
      t=await setup({gift:true});
      await t.page.locator('[data-am-upsell-gift]:not([hidden])').waitFor();
      assert.equal(await t.page.locator('[data-am-upsell-gift] img').getAttribute('src'),notebook.images[0]);
      assert.match(await t.page.locator('#am-upsell-title').innerText(),/70 টাকার নোটবুক ফ্রি/);
      await t.page.locator('[data-am-upsell]').check();
      await t.page.locator('[data-am-upsell-lines] [data-am-gift-line]').waitFor();
      assert.match(await t.page.locator('[data-am-upsell-gift]').innerText(),/ফ্রি যোগ হয়েছে/);
      assert.equal(await t.page.locator('[data-am-upsell-total]').innerText(),'৳945');
      await t.page.locator('[data-am-upsell]').uncheck();
      await t.page.locator('[data-am-upsell-lines] [data-am-gift-line]').waitFor({state:'detached'});
      for(const width of [320,390,768,1440]){
        await t.page.setViewportSize({width,height:1000});
        assert(await t.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No overflow at '+width);
        if(width===390||width===1440)await t.page.locator('.am-upsell-panel').screenshot({path:path.join(directory,'offer-'+width+'.png')});
      }
      assert.deepEqual(t.errors,[]); await t.context.close();
    } finally {service.orderOfferModel=priorOffer;}
    console.log('Amol Productive Muslim upsell: optional selection/removal, live quote, preserved fields/reload, COD, online retry, lost-response idempotency, stock and 320–1440px layout passed. External writes blocked.');
  }finally{await browser.close();}
};
