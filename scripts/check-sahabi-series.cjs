// Real checkout service and schemas, disposable local DB; no live writes or transports.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const deps = name => require(path.join(root, 'api/node_modules', name));
deps('reflect-metadata');
const mongoose = deps('mongoose');
const { validate } = deps('class-validator');
const { plainToInstance } = deps('class-transformer');
const { OrderService } = require('../api/dist/pages/sales/order/order.service');
const { OrderSchema } = require('../api/dist/schema/order.schema');
const { ProductSchema } = require('../api/dist/schema/product.schema');
const { ShippingChargeSchema } = require('../api/dist/schema/shipping-charge.schema');
const { UtilsService } = require('../api/dist/shared/utils/utils.service');
const { DeliveryZoneService } = require('../api/dist/shared/delivery-zone/delivery-zone.service');
const { CollectionQuoteDto } = require('../api/dist/dto/collection-checkout.dto');
const { hasFreeDeliverySahabiSet, SAHABI_COLLECTION_SLUGS, applySahabiBundlePrice } = require('../api/dist/shared/utils/sahabi-collection.util');
const { JAHANGIR_COLLECTION_SLUGS } = require('../api/dist/shared/utils/package-free-delivery.util');
const config = JSON.parse(fs.readFileSync(path.join(root, 'gtm-snippets/assets/sahabi-series.v1.json')));
const ids = ['6b0d2e2170784f8d468d6302', '6a2296a3f058f729024bce05', '6b0d2e2170784f8d468d630a', '6a229797f058f729024bcfa0', '6b0d2e2170784f8d468d6320'];
const prices = [[240,60],[240,60],[560,140],[250,62],[440,110]];
const books = config.books.map((b,i) => ({...b,_id:ids[i],salePrice:prices[i][0],discountType:2,discountAmount:prices[i][1],quantity:20,trackQuantity:true,status:'publish',costPrice:100,weight:600}));
const shipping = {deliveryInDhaka:60,deliveryOutsideDhaka:75,insideDhakaRules:[{fromGram:0,toGram:1000,cost:60},{fromGram:1001,toGram:2000,cost:80},{fromGram:2001,toGram:3000,cost:100}],outsideDhakaRules:[{fromGram:0,toGram:1000,cost:75},{fromGram:1001,toGram:2000,cost:95},{fromGram:2001,toGram:3000,cost:115}]};
let connection, child, server;
(async () => {
  assert.deepEqual(config.books.map(b=>b.slug), SAHABI_COLLECTION_SLUGS);
  assert.equal(config.bundlePrice,1250);
  assert.deepEqual(config.books.map(b=>[b.rating.value,b.rating.ratingCount,b.rating.reviewCount]),[[5,31,7],[5,33,6],[5,29,4],[4.97,31,4],[5,22,0]]);
  const snippet=fs.readFileSync(path.join(root,'gtm-snippets/sahabi-series.html'),'utf8');
  const { JSDOM: RouteDOM } = deps('jsdom');
  const adapter=snippet.slice(snippet.indexOf(' if(window.__amolSahabiBooks)'),snippet.indexOf(' var local='));
  const routeScript='(function(){'+adapter+'window.routeTest={prepare:prepareNativeRoute,restore:restorePublicRoute};}())';
  for (const entry of ['/sahabi-series','/sahabi-series/','/product-list?collection=sahabi-series']) {
    const separator=entry.includes('?')?'&':'?';
    const dom=new RouteDOM('<body></body>',{url:'https://www.amolbooks.com'+entry+separator+'utm_source=campaign&order=abc&payment=failed#sc-checkout',runScripts:'outside-only'});
    const w=dom.window;w.history.replaceState({navigationId:9},'',w.location.href);w.eval(routeScript);
    assert.equal(w.location.pathname,'/product-list','Angular boots on its existing native route');
    assert.equal(new w.URLSearchParams(w.location.search).get('collection'),'sahabi-series');
    w.routeTest.restore();assert.equal(w.location.pathname,'/product-list','Wait for the native host');
    w.document.body.innerHTML='<app-product-list></app-product-list>';w.routeTest.restore();
    assert.equal(w.location.pathname,'/sahabi-series');
    assert.equal(new w.URLSearchParams(w.location.search).has('collection'),false);
    assert.equal(new w.URLSearchParams(w.location.search).get('utm_source'),'campaign');
    assert.equal(new w.URLSearchParams(w.location.search).get('order'),'abc');
    assert.equal(new w.URLSearchParams(w.location.search).get('payment'),'failed');
    assert.equal(w.location.hash,'#sc-checkout');assert.equal(w.history.state.navigationId,9);
    let observed='';w.addEventListener('popstate',()=>{observed=w.location.pathname;});
    w.dispatchEvent(new w.PopStateEvent('popstate'));assert.equal(observed,'/product-list','Back navigation reaches Angular as a known route');
    w.routeTest.restore();assert.equal(w.location.pathname,'/sahabi-series');
    w.history.replaceState({},'','/product-list?publisher=other');w.routeTest.prepare();w.routeTest.restore();
    assert.equal(w.location.pathname+w.location.search,'/product-list?publisher=other','Ordinary lists are unchanged');
    dom.window.close();
  }
  const rendering=snippet.slice(snippet.indexOf(' function ratingHtml('),snippet.indexOf(' function bookHtml('));
  const context={books:config.books.map(b=>({...b,readerReview:b.review})),bn:String,esc:v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))};
  vm.createContext(context);vm.runInContext(rendering,context);
  const { JSDOM } = deps('jsdom');
  const ratingsDom=new JSDOM(context.reviewsHtml()).window.document;
  assert.equal(ratingsDom.querySelectorAll('.sc-review').length,5);
  assert.equal(ratingsDom.querySelectorAll('blockquote').length,4);
  assert.equal(ratingsDom.querySelectorAll('.sc-no-review').length,1,'No invented written review for a rating-only book');
  assert.ok(ratingsDom.body.textContent.includes('4.97/৫'));
  assert.ok(snippet.includes('+inlineCheckoutHtml()+reviewsHtml()+'));
  for(const book of config.books) {
    assert.equal(book.rating.checkedAt,'2026-11-30');
    const link=new URL(book.rating.url);assert.equal(link.hostname,'www.rokomari.com');
    assert.ok(book.review===undefined||book.review.excerpt.split(/\s+/).length<=25);
  }
  assert.equal(context.ratingHtml({rating:{...config.books[0].rating,url:'javascript:alert(1)'}}),'');
  assert.equal(context.ratingHtml({rating:{...config.books[0].rating,value:6}}),'');
  for (const f of ['sahabi-series','package-free-delivery','checkout-payment']) {
    for (const m of fs.readFileSync(path.join(root,'gtm-snippets',f+'.html'),'utf8').matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) new vm.Script(m[1],{filename:f});
  }
  const database='amol_sahabi_fixture_'+process.pid;
  assert.match(database,/^amol_sahabi_fixture_\d+$/);
  connection=await mongoose.createConnection('mongodb://127.0.0.1:27017/'+database,{serverSelectionTimeoutMS:3000}).asPromise();
  const Products=connection.model('Product',ProductSchema.clone().set('autoIndex',false));
  const Orders=connection.model('Order',OrderSchema);
  const Shipping=connection.model('ShippingCharge',ShippingChargeSchema);
  const Unique=connection.model('UniqueId',new mongoose.Schema({orderId:Number}));
  await Orders.init();
  await Products.collection.insertMany(books.map(b=>({...b,_id:new mongoose.Types.ObjectId(b._id)})));
  await Shipping.collection.insertOne(shipping);
  let backgrounds=0,purchases=0;
  const service=Object.create(OrderService.prototype);
  Object.assign(service,{productModel:Products,orderModel:Orders,uniqueIdModel:Unique,
    utilsService:new UtilsService(Products),deliveryZoneService:new DeliveryZoneService(Shipping,Products),collectionCheckouts:new Map(),
    logger:{log(){},warn(){},error(){}},evaluateGiftLine:async()=>null,
    calculateCouponDiscount:async()=>0,calculateOrderDiscount:async()=>0,
    cleanupIncompleteOrdersForPlacedOrder:async()=>{},processOrderBackgroundTasks:async()=>{backgrounds++;},sendWebsiteOrderToMeta:async()=>{purchases++;}});
  const quote=(slugs=SAHABI_COLLECTION_SLUGS,extra={})=>({collection:'sahabi-series',bookSlugs:slugs,shippingAddress:'House 12, Mirpur, Dhaka',deliveryOptions:'1',...extra});
  const body=(extra={})=>({...quote(),name:'Sandbox Buyer',phoneNo:'01711123456',paymentType:'cash_on_delivery',requestId:'collection_'+new mongoose.Types.ObjectId(),expectedTotal:1250,...extra});
  const set=books.map(product=>({product,selectedQty:1,cartType:0}));
  assert.equal(hasFreeDeliverySahabiSet(set),true);
  for(const qty of [0,-1,0.5,NaN]) assert.equal(hasFreeDeliverySahabiSet(set.map((r,i)=>({...r,selectedQty:i?1:qty}))),false);
  assert.equal(hasFreeDeliverySahabiSet(set.slice(1)),false);
  assert.equal(hasFreeDeliverySahabiSet(set.map(r=>({...r,cartType:1}))),false);
  const giftConfig={giftEnabled:true,giftMinAmount:799,giftProduct:{_id:'000000000000000000000010'},giftBookOffers:[{enabled:true,bookSlug:SAHABI_COLLECTION_SLUGS[0],quantity:1}]};
  const giftContext={...service,orderOfferModel:{findOne:async()=>giftConfig}};
  assert.equal(await OrderService.prototype.evaluateGiftLine.call(giftContext,books.map(b=>({...b,quantity:1})),set.map(r=>({...r,collectionSource:'sahabi-series'}))),null,'Collection discount does not stack with a notebook gift');
  let q=(await service.quoteCollection(quote())).data;
  assert.equal(q.grandTotal,1250);assert.equal(q.bookTotal,1250);assert.equal(q.deliveryCharge,0);assert.equal(q.items.length,5);
  assert.equal(Math.round(q.items.reduce((sum,i)=>sum+i.price,0)*100),125000);
  assert.equal((await service.quoteCollection(quote(undefined,{shippingAddress:'Chattogram',deliveryOptions:'2'}))).data.grandTotal,1250);
  for(let i=0;i<5;i++) {
    const chosen=SAHABI_COLLECTION_SLUGS.filter((_,j)=>i!==j);
    const p=(await service.quoteCollection(quote(chosen))).data;
    const expected=1298-(books[i].salePrice-books[i].discountAmount);
    assert.equal(p.bookTotal,expected);assert.ok(p.deliveryCharge>0);
  }
  await assert.rejects(service.quoteCollection(quote(['other-book'])),/collection/);
  await assert.rejects(service.quoteCollection(quote([SAHABI_COLLECTION_SLUGS[0],SAHABI_COLLECTION_SLUGS[0]])),/collection/);
  await assert.rejects(service.quoteCollection(quote([SAHABI_COLLECTION_SLUGS[0],JAHANGIR_COLLECTION_SLUGS[0]])),/collection/);
  await assert.rejects(service.quoteCollection(quote(undefined,{collection:'unknown'})),/collection/);
  await assert.rejects(service.quoteCollection(quote(undefined,{collection:undefined})),/collection/);
  assert.equal((await validate(plainToInstance(CollectionQuoteDto,quote()))).length,0);
  assert.ok((await validate(plainToInstance(CollectionQuoteDto,quote(undefined,{collection:'unknown'})))).length);
  await assert.rejects(service.checkoutCollection(body({expectedTotal:1})),/price or delivery/);
  assert.equal(await Orders.countDocuments(),0);
  const request=body();const results=await Promise.all(Array.from({length:4},()=>service.checkoutCollection({...request})));
  assert.equal(new Set(results.map(r=>String(r.data._id))).size,1);
  assert.equal(await Orders.countDocuments(),1);assert.equal(backgrounds,1);assert.equal(purchases,1);
  const saved=await Orders.findById(results[0].data._id).lean();
  assert.equal(saved.grandTotal,1250);assert.equal(saved.subTotal,1730);assert.equal(Number(saved.discount),480);assert.equal(saved.deliveryCharge,0);
  assert.equal(Math.round(saved.orderedItems.reduce((sum,i)=>sum+i.salePrice*i.quantity,0)*100),125000);
  assert.ok(saved.orderedItems.every(i=>i.costPriceAtOrder===100&&i.quantity===1));
  assert.ok(saved.orderedItems.every(i=>Number.isInteger(i.salePrice)), 'Whole-taka confirmation lines add up');
  const { PaymentService } = require('../api/dist/pages/payment/payment.service');
  const payment=Object.create(PaymentService.prototype);payment.storefrontUrl=()=> 'https://www.amolbooks.com';
  for(const outcome of ['failed','pending','cancelled']) assert.match(payment.epsResultUrl(saved,outcome),/\/sahabi-series\?order=/);
  assert.match(payment.epsResultUrl(saved,'paid'),/payment=paid&collection=sahabi-series/);
  assert.match(payment.epsResultUrl({...saved,orderedItems:[{slug:JAHANGIR_COLLECTION_SLUGS[0]}]},'paid'),/collection=abdullah-jahangir/);
  const { StorefrontDocumentService } = require('../api/dist/pages/sitemap/storefront-document.service');
  let html='';const capture={setHeader(){},status(){return this;},type(){return this;},send(value){html=value;}};
  await new StorefrontDocumentService({}, {}, {}).send('product-list',capture,{collection:'sahabi-series'});
  assert.match(html,/<title>সাহাবি সিরিজ/);
  assert.ok(html.includes('href="https://www.amolbooks.com/sahabi-series"'));
  assert.ok(html.includes('/product-details/Majlum%20Nari%20Sahabi'));
  for(const path of ['sahabi-series','sahabi-series/']) {
    await new StorefrontDocumentService({}, {}, {}).send(path,capture,{utm_source:'campaign'});
    assert.match(html,/<title>সাহাবি সিরিজ/);
    assert.ok(html.includes('href="https://www.amolbooks.com/sahabi-series"'));
    assert.ok(html.includes('property="og:url" content="https://www.amolbooks.com/sahabi-series"'));
  }

  assert.equal(saved.orderOrigin,'website');assert.equal(saved.paymentStatus,'unpaid');
  await assert.rejects(service.checkoutCollection({...request,phoneNo:'01811123456'}),/different order/);
  await Products.updateOne({slug:SAHABI_COLLECTION_SLUGS[0]},{$set:{quantity:0}});
  await assert.rejects(service.checkoutCollection(body()),/no longer available/);
  assert.equal((await service.checkoutCollection({...request})).data.orderId,saved.orderId);
  await Products.updateOne({slug:SAHABI_COLLECTION_SLUGS[0]},{$set:{quantity:20}});
  // Future cheaper catalogue prices never become a bundle surcharge.
  const lower=structuredClone({...saved,orderedItems:saved.orderedItems.map(i=>({...i,salePrice:100,unitPrice:100}))});applySahabiBundlePrice(lower);assert.equal(lower.grandTotal,500);
  // The existing collection works without the new optional collection field.
  await Products.collection.insertMany(JAHANGIR_COLLECTION_SLUGS.map((slug,i)=>({_id:new mongoose.Types.ObjectId(),name:'Existing collection '+i,slug,salePrice:100,quantity:20,trackQuantity:true,status:'publish'})));
  const previous=(await service.quoteCollection({...quote(JAHANGIR_COLLECTION_SLUGS),collection:undefined})).data;
  assert.equal(previous.bookTotal,600);assert.equal(previous.deliveryCharge,0);
  console.log('Sahabi checkout checks passed: full/partial pricing, free shipping, line totals, stock, validation, retries and existing collection.');
  if(process.argv.includes('--preview')) {
    for(const item of books) {
      const response=await fetch('https://apisub.amolbooks.com/api/product/get-by-slug/'+encodeURIComponent(item.slug));
      const data=(await response.json()).data;if(!response.ok||!data||String(data._id)!==item._id)throw Error('Unverified live catalogue book');
      await Products.collection.replaceOne({_id:new mongoose.Types.ObjectId(item._id)},{...data,_id:new mongoose.Types.ObjectId(item._id)});
    }
    const express=deps('express'),app=express();app.use(express.json());
    app.get('/api/product/get-by-slug/:slug',async(req,res)=>{const data=await Products.findOne({slug:req.params.slug}).lean();res.status(data?200:404).json({success:!!data,data});});
    app.post('/api/order/collection-quote',async(req,res)=>{try{res.json(await service.quoteCollection(req.body));}catch(e){res.status(e.status||500).json({success:false,message:e.message});}});
    app.post('/api/order/collection-checkout',async(req,res)=>{try{res.json(await service.checkoutCollection(req.body));}catch(e){res.status(e.status||500).json({success:false,message:e.message});}});
    app.get('/api/order/:id',async(req,res)=>{const data=await Orders.findById(req.params.id).lean();res.json({success:!!data,data});});
    app.get('/api/payment/eps/config',(_req,res)=>res.json({success:true,data:{enabled:false}}));
    server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
    child=require('node:child_process').spawn(process.execPath,['scripts/dev-storefront.cjs'],{cwd:root,stdio:'inherit',env:{...process.env,PORT:process.env.PORT||'3004',AMOL_DISABLE_TRACKING:'1',COLLECTION_CHECKOUT_PREVIEW_PORT:String(server.address().port)}});
    console.log('Preview: http://localhost:'+(process.env.PORT||'3004')+'/sahabi-series');
    await new Promise(resolve=>{process.once('SIGINT',resolve);process.once('SIGTERM',resolve);child.once('exit',resolve);});
  }
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(child)child.kill('SIGTERM');if(server)server.close();if(connection){await connection.dropDatabase();await connection.close();}});
