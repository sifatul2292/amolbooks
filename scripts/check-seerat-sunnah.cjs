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
const { hasFreeDeliverySeeratSet, SEERAT_COLLECTION_SLUGS } = require('../api/dist/shared/utils/package-free-delivery.util');
const { JAHANGIR_COLLECTION_SLUGS } = require('../api/dist/shared/utils/package-free-delivery.util');
const config = JSON.parse(fs.readFileSync(path.join(root, 'gtm-snippets/assets/seerat-sunnah.v1.json')));
const ids = config.books.map(b=>b.id);
const prices = [[1100,550],[900,450],[1800,1005],[1100,550]];
const books = config.books.map((b,i) => ({...b,_id:ids[i],salePrice:prices[i][0],discountType:2,discountAmount:prices[i][1],quantity:20,trackQuantity:true,status:'publish',costPrice:100,weight:[1000,800,1100,700][i]}));
const shipping = {deliveryInDhaka:60,deliveryOutsideDhaka:75,insideDhakaRules:[{fromGram:0,toGram:1000,cost:60},{fromGram:1001,toGram:2000,cost:80},{fromGram:2001,toGram:3000,cost:100}],outsideDhakaRules:[{fromGram:0,toGram:1000,cost:75},{fromGram:1001,toGram:2000,cost:95},{fromGram:2001,toGram:3000,cost:115}]};
let connection, child, server;
(async () => {
  assert.deepEqual(config.books.map(b=>b.slug), SEERAT_COLLECTION_SLUGS);
  assert.equal(config.books.reduce((sum,b)=>sum+b.volumes,0),7);
  for (const f of ['seerat-sunnah','package-free-delivery','checkout-payment']) {
    for (const m of fs.readFileSync(path.join(root,'gtm-snippets',f+'.html'),'utf8').matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) new vm.Script(m[1],{filename:f});
  }
  const snippet=fs.readFileSync(path.join(root,'gtm-snippets/seerat-sunnah.html'),'utf8');
  const context={API:'https://apisub.amolbooks.com/api',books:config.books.map(b=>({...b,readerReview:b.review}))};vm.createContext(context);
  vm.runInContext(snippet.slice(snippet.indexOf(' function esc('),snippet.indexOf(' function money('))+snippet.slice(snippet.indexOf(' function ratingHtml('),snippet.indexOf(' function bookHtml(')),context);
  const {JSDOM}=deps('jsdom'),reviews=new JSDOM(context.reviewsHtml()).window.document;
  assert.equal(reviews.querySelectorAll('.sf-review').length,4);
  assert.equal(reviews.querySelectorAll('blockquote').length,4);
  assert.equal(reviews.querySelectorAll('a,.sf-review-source,.sf-review-count').length,0);
  assert.ok(!reviews.querySelector('.sf-source-rating').textContent.includes('রকমারি'));
  const artwork=new JSDOM(context.heroArtworkHtml()).window.document;
  assert.equal(artwork.querySelectorAll('.sf-covers img').length,4);
  assert.equal(artwork.querySelectorAll('.sf-covers a').length,0,'Hero contains no duplicate sample overlays');
  assert.ok(config.books.reduce((sum,b)=>sum+fs.statSync(path.join(root,'gtm-snippets/assets',b.coverImage)).size,0)<400000,'Book artwork stays lightweight');
  const videoMarkup=context.videoHtml(),videoDom=new JSDOM(videoMarkup);
  assert.equal(videoDom.window.document.querySelectorAll('video,source,iframe').length,0,'No media/player is loaded with the page');
  assert.ok(!videoMarkup.includes('.mp4'),'No initial video URL or preload');
  assert.equal(videoDom.window.document.querySelector('img').getAttribute('loading'),'lazy');
  let plays=0;videoDom.window.HTMLMediaElement.prototype.play=function(){plays++;return Promise.resolve();};
  context.document=videoDom.window.document;context.active=()=>true;
  const playButton=context.document.querySelector('[data-sf-play-video]');context.playCollectionVideo(playButton);
  let player=context.document.querySelector('video');assert.equal(plays,1);
  assert.equal(player.preload,'none');assert.equal(player.controls,true);assert.equal(player.playsInline,true);assert.equal(player.autoplay,false);
  assert.equal(player.src,'https://apisub.amolbooks.com/api/storefront-assets/seerat-book-reel.v1.mp4');
  player.dispatchEvent(new videoDom.window.Event('error'));
  assert.equal(context.document.querySelector('video'),null);assert.equal(context.document.querySelector('[data-sf-play-video]'),playButton);
  assert.ok(context.document.querySelector('[data-sf-video-status]').textContent);
  context.playCollectionVideo(playButton);assert.equal(plays,2,'Failed video can be retried');delete context.document;
  const videoFile=fs.readFileSync(path.join(root,'gtm-snippets/assets/seerat-book-reel.v1.mp4'));
  assert.ok(videoFile.length<2.4*1024*1024,'Compressed video size budget');
  const atoms=[];for(let offset=0;offset+8<=videoFile.length;){const size=videoFile.readUInt32BE(offset);atoms.push(videoFile.toString('ascii',offset+4,offset+8));if(size<8)break;offset+=size;}
  assert.ok(atoms.indexOf('moov')>=0&&atoms.indexOf('moov')<atoms.indexOf('mdat'),'MP4 is optimized for progressive playback');
  for(const [i,book] of config.books.entries()) {
    const card=reviews.querySelectorAll('.sf-review')[i];
    assert.equal(card.querySelector('blockquote').textContent,'“'+book.review.excerpt+'”');
    assert.equal(card.querySelector('a'),null,'Removed external review buttons');
    assert.ok(fs.existsSync(path.join(root,'gtm-snippets/assets',book.coverImage)));
    assert.equal(artwork.querySelectorAll('img')[i].src,'https://apisub.amolbooks.com/api/storefront-assets/'+book.coverImage);
    assert.equal(card.querySelector('time').dateTime,book.review.date);
    assert.ok(card.querySelector('figcaption').textContent.includes(book.review.author));
    assert.equal(book.rating.checkedAt,'2026-12-05');
    assert.ok(book.review.excerpt.split(/\s+/).length<=25);
    assert.match(book.rating.url,/^https:\/\/www\.rokomari\.com\/book\/\d+\/[^#]+#reviews$/);
  }
  assert.equal(context.ratingHtml({rating:{...config.books[0].rating,url:'javascript:alert(1)'}}),'');
  assert.equal(context.ratingHtml({rating:{...config.books[0].rating,value:6}}),'');
  const original=context.books;context.books=[{...original[0],readerReview:{...original[0].readerReview,excerpt:'<img src=x onerror=alert(1)>'}}];
  assert.equal(new JSDOM(context.reviewsHtml()).window.document.querySelectorAll('img').length,0,'Review text is escaped');context.books=original;
  assert.ok(snippet.includes('+inlineCheckoutHtml()+reviewsHtml()+'));
  const database='amol_seerat_fixture_'+process.pid;
  assert.match(database,/^amol_seerat_fixture_\d+$/);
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
  const quote=(slugs=SEERAT_COLLECTION_SLUGS,extra={})=>({collection:'seerat-sunnah',bookSlugs:slugs,shippingAddress:'House 12, Mirpur, Dhaka',deliveryOptions:'1',...extra});
  const body=(extra={})=>({...quote(),name:'Sandbox Buyer',phoneNo:'01711123456',paymentType:'cash_on_delivery',requestId:'collection_'+new mongoose.Types.ObjectId(),expectedTotal:2345,...extra});
  const set=books.map(product=>({product,selectedQty:1,cartType:0}));
  assert.equal(hasFreeDeliverySeeratSet(set),true);
  for(const qty of [0,-1,0.5,NaN]) assert.equal(hasFreeDeliverySeeratSet(set.map((r,i)=>({...r,selectedQty:i?1:qty}))),false);
  assert.equal(hasFreeDeliverySeeratSet(set.slice(1)),false);
  assert.equal(hasFreeDeliverySeeratSet(set.map(r=>({...r,cartType:1}))),false);
  const giftConfig={giftEnabled:true,giftMinAmount:799,giftProduct:{_id:'000000000000000000000010'},giftBookOffers:[{enabled:true,bookSlug:SEERAT_COLLECTION_SLUGS[0],quantity:1}]};
  const giftContext={...service,orderOfferModel:{findOne:async()=>giftConfig}};
  assert.equal(await OrderService.prototype.evaluateGiftLine.call(giftContext,books.map(b=>({...b,quantity:1})),set.map(r=>({...r,collectionSource:'seerat-sunnah'}))),null,'Collection orders do not stack with a notebook gift');
  let q=(await service.quoteCollection(quote())).data;
  assert.equal(q.grandTotal,2345);assert.equal(q.bookTotal,2345);assert.equal(q.deliveryCharge,0);assert.equal(q.items.length,4);
  assert.equal(Math.round(q.items.reduce((sum,i)=>sum+i.price,0)*100),234500);
  assert.equal((await service.quoteCollection(quote(undefined,{shippingAddress:'Chattogram',deliveryOptions:'2'}))).data.grandTotal,2345);
  for(let mask=1;mask<15;mask++) {
    const chosen=SEERAT_COLLECTION_SLUGS.filter((_,i)=>mask&(1<<i));
    for(const deliveryOptions of ['1','2']) {
      const partial=(await service.quoteCollection(quote(chosen,{deliveryOptions,shippingAddress:deliveryOptions==='1'?'Mirpur, Dhaka':'Chattogram'}))).data;
      const expected=books.reduce((sum,b,i)=>sum+(mask&(1<<i)?b.salePrice-b.discountAmount:0),0);
      assert.equal(partial.bookTotal,expected);assert.ok(partial.deliveryCharge>0);
      assert.equal(partial.grandTotal,expected+partial.deliveryCharge);
    }
  }
  await assert.rejects(service.quoteCollection(quote(['other-book'])),/collection/);
  await assert.rejects(service.quoteCollection(quote([SEERAT_COLLECTION_SLUGS[0],SEERAT_COLLECTION_SLUGS[0]])),/collection/);
  await assert.rejects(service.quoteCollection(quote([SEERAT_COLLECTION_SLUGS[0],JAHANGIR_COLLECTION_SLUGS[0]])),/collection/);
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
  assert.equal(saved.grandTotal,2345);assert.equal(saved.subTotal,4900);assert.equal(Number(saved.discount),2555);assert.equal(saved.deliveryCharge,0);
  assert.equal(Math.round(saved.orderedItems.reduce((sum,i)=>sum+i.salePrice*i.quantity,0)*100),234500);
  assert.ok(saved.orderedItems.every(i=>i.costPriceAtOrder===100&&i.quantity===1));
  assert.ok(saved.orderedItems.every(i=>Number.isInteger(i.salePrice)), 'Whole-taka confirmation lines add up');
  const { PaymentService } = require('../api/dist/pages/payment/payment.service');
  const payment=Object.create(PaymentService.prototype);payment.storefrontUrl=()=> 'https://www.amolbooks.com';
  for(const outcome of ['failed','pending','cancelled']) assert.match(payment.epsResultUrl(saved,outcome),/\/product-list\?collection=seerat-sunnah&order=/);
  assert.match(payment.epsResultUrl(saved,'paid'),/payment=paid&collection=seerat-sunnah/);
  assert.match(payment.epsResultUrl({...saved,orderedItems:[{slug:JAHANGIR_COLLECTION_SLUGS[0]}]},'paid'),/collection=abdullah-jahangir/);
  const { StorefrontDocumentService } = require('../api/dist/pages/sitemap/storefront-document.service');
  let html='';const capture={setHeader(){},status(){return this;},type(){return this;},send(value){html=value;}};
  await new StorefrontDocumentService({}, {}, {}).send('product-list',capture,{collection:'seerat-sunnah'});
  assert.ok(html.includes('সীরাত, সুন্নাহ ও আদব'));
  assert.ok(html.includes('href="https://www.amolbooks.com/product-list?collection=seerat-sunnah"'));
  assert.ok(html.includes('property="og:image" content="'+config.image+'"'));
  for(const book of books)assert.ok(html.includes('/product-details/'+book.slug));

  assert.equal(saved.orderOrigin,'website');assert.equal(saved.paymentStatus,'unpaid');
  await assert.rejects(service.checkoutCollection({...request,phoneNo:'01811123456'}),/different order/);
  await Products.updateOne({slug:SEERAT_COLLECTION_SLUGS[0]},{$set:{quantity:0}});
  await assert.rejects(service.checkoutCollection(body()),/no longer available/);
  assert.equal((await service.checkoutCollection({...request})).data.orderId,saved.orderId);
  await Products.updateOne({slug:SEERAT_COLLECTION_SLUGS[0]},{$set:{quantity:20}});
  await Products.updateOne({slug:SEERAT_COLLECTION_SLUGS[0]},{$set:{discountAmount:600}});
  assert.equal((await service.quoteCollection(quote())).data.grandTotal,2295,'Current catalogue prices are authoritative');
  await Products.updateOne({slug:SEERAT_COLLECTION_SLUGS[0]},{$set:{discountAmount:550}});
  // The existing collection works without the new optional collection field.
  await Products.collection.insertMany(JAHANGIR_COLLECTION_SLUGS.map((slug,i)=>({_id:new mongoose.Types.ObjectId(),name:'Existing collection '+i,slug,salePrice:100,quantity:20,trackQuantity:true,status:'publish'})));
  const previous=(await service.quoteCollection({...quote(JAHANGIR_COLLECTION_SLUGS),collection:undefined})).data;
  assert.equal(previous.bookTotal,600);assert.equal(previous.deliveryCharge,0);
  console.log('Seerat checkout checks passed: full/partial pricing, free shipping, line totals, stock, validation, retries and existing collection.');
  if(process.argv.includes('--tracking')) await require('./check-seerat-tracking.cjs')({service,Orders,Products,config,shipping});
  if(process.argv.includes('--preview')) {
    for(const item of books) {
      let data;
      for(let attempt=0;attempt<3;attempt++) {
        try {
          const response=await fetch('https://apisub.amolbooks.com/api/product/get-by-slug/'+encodeURIComponent(item.slug));
          data=(await response.json()).data;
          if(response.ok&&data&&String(data._id)===item._id&&data.slug===item.slug)break;
        } catch(_) {}
        data=null;
        if(attempt<2)await new Promise(resolve=>setTimeout(resolve,350*(attempt+1)));
      }
      if(!data)throw Error('Unverified live catalogue book: '+item.slug);
      await Products.collection.replaceOne({_id:new mongoose.Types.ObjectId(item._id)},{...data,_id:new mongoose.Types.ObjectId(item._id)});
    }
    const express=deps('express'),app=express();app.use(express.json());
    app.get('/api/product/get-by-slug/:slug',async(req,res)=>{const data=await Products.findOne({slug:req.params.slug}).lean();res.status(data?200:404).json({success:!!data,data});});
    app.post('/api/order/collection-quote',async(req,res)=>{try{res.json(await service.quoteCollection(req.body));}catch(e){res.status(e.status||500).json({success:false,message:e.message});}});
    app.post('/api/order/collection-checkout',async(req,res)=>{try{res.json(await service.checkoutCollection(req.body));}catch(e){res.status(e.status||500).json({success:false,message:e.message});}});
    app.get('/api/order/:id',async(req,res)=>{const data=await Orders.findById(req.params.id).lean();res.json({success:!!data,data});});
    app.get('/api/payment/eps/config',(_req,res)=>res.json({success:true,data:{enabled:false}}));
    server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
    child=require('node:child_process').spawn(process.execPath,['scripts/dev-storefront.cjs'],{cwd:root,stdio:'inherit',env:{...process.env,PORT:process.env.PORT||'3006',AMOL_DISABLE_TRACKING:'1',COLLECTION_CHECKOUT_PREVIEW_PORT:String(server.address().port)}});
    console.log('Preview: http://localhost:'+(process.env.PORT||'3006')+'/product-list?collection=seerat-sunnah');
    await new Promise(resolve=>{process.once('SIGINT',resolve);process.once('SIGTERM',resolve);child.once('exit',resolve);});
  }
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(child)child.kill('SIGTERM');if(server)server.close();if(connection){await connection.dropDatabase();await connection.close();}});
