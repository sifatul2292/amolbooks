// Real collection checkout and delivery rules in a disposable local database. No live sends.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),deps=n=>require(path.join(root,'api/node_modules',n));deps('reflect-metadata');
const mongoose=deps('mongoose'),{validate}=deps('class-validator'),{plainToInstance}=deps('class-transformer');
const {OrderService}=require('../api/dist/pages/sales/order/order.service'),{PaymentService}=require('../api/dist/pages/payment/payment.service');
const {OrderSchema}=require('../api/dist/schema/order.schema'),{ProductSchema}=require('../api/dist/schema/product.schema'),{ShippingChargeSchema}=require('../api/dist/schema/shipping-charge.schema');
const {UtilsService}=require('../api/dist/shared/utils/utils.service'),{DeliveryZoneService}=require('../api/dist/shared/delivery-zone/delivery-zone.service'),{CollectionQuoteDto}=require('../api/dist/dto/collection-checkout.dto');
const {DUA_COLLECTION_SLUGS,DUA_UPSELL_SLUG,DUA_LEGACY_UPSELL_SLUG}=require('../api/dist/shared/utils/dua-collection.util');
const {hasFreeDeliveryDuaSet}=require('../api/dist/shared/utils/package-free-delivery.util');
const product={_id:'699306ee0d6f5e6e26335390',slug:'duwa bishhokosh',name:'দুআ বিশ্বকোষ (আরবি উচ্চারণসহ)',salePrice:900,discountType:2,discountAmount:270,quantity:19,trackQuantity:true,status:'publish',totalPages:672,currentVersion:'হার্ডকভার',weight:700,publisher:{_id:'69a545d0b32e6c3db3730fb2',name:'দারুল ফালাহ'},author:[],category:[],images:['/api/storefront-assets/dua-cover.v1.webp'],pdfFile:'https://dua.amolbooks.test/sample.pdf',videoUrl:'https://youtu.be/DkzXILgLH10',description:'দুআ ও যিকিরের সংকলন',shortDescription:'দুআ ও যিকিরের সংকলন',boughtTogetherProducts:[]};
const powerOfDua={...product,weight:400,_id:'699309020d6f5e6e263353eb',name:'দ্য পাওয়ার অব দুআ',slug:DUA_UPSELL_SLUG,salePrice:460,discountAmount:100,images:['/api/storefront-assets/dua-cover.v1.webp'],pdfFile:'https://dua.amolbooks.test/power-of-dua.pdf',author:[{name:'আলিয়া উম্মে রাইয়ান'}],publisher:{name:'আমল বুকস'},totalPages:320};
const legacyBook={...powerOfDua,_id:'699309020d6f5e6e263353ea',name:'রুকইয়াহ',slug:DUA_LEGACY_UPSELL_SLUG,author:[]};
const hisnul={...product,weight:150,_id:'69d4b8c8f87b62b239b68b19',name:'হিসনুল মুসলিম',slug:'hisnulmuslim',salePrice:200,discountAmount:50,images:['/api/storefront-assets/dua-addon-hisnulmuslim.v1.webp'],pdfFile:'https://dua.amolbooks.test/hisnul.pdf'};
const shelf=[
 {...product,_id:'69d4af69f87b62b239b68a0f',slug:'amolbissokosh',name:'আমল বিশ্বকোষ',discountAmount:210,publisher:{name:'দারুল ফালাহ'}},
 {...product,_id:'69a7f0d3b32e6c3db3731c6f',slug:'quran-bojhar-moja',name:'কুরআন বোঝার মজা',salePrice:265,discountAmount:65,weight:150,publisher:{name:'দারুল ফালাহ'}},
 {...product,_id:'699308290d6f5e6e263353b9',slug:'moner moto salat',name:'মনের মতো সালাত',salePrice:275,discountAmount:63,weight:200,publisher:{name:'সন্দীপন প্রকাশন'}}
];
hisnul.publisher={name:'সন্দীপন প্রকাশন'};
const notebook={...product,_id:'6a3c1d665676acb52a082df5',slug:'Amol Notebook',name:'Amol Notebook',salePrice:150,discountAmount:80,totalPages:72,weight:50,costPrice:30,images:['/api/storefront-assets/dua-addon-hisnulmuslim.v1.webp']};
const fixture=[product,powerOfDua,hisnul,...shelf];
const currentSlugs=[product.slug,powerOfDua.slug,hisnul.slug];
const config={books:fixture.map(b=>({...b,id:b._id}))};
const books=fixture.map(b=>({...b,quantity:100,costPrice:100})).concat(legacyBook,{...notebook,quantity:100});
const shipping={deliveryInDhaka:60,deliveryOutsideDhaka:75,insideDhakaRules:[{fromGram:0,toGram:1000,cost:60},{fromGram:1001,toGram:2000,cost:80},{fromGram:2001,toGram:3000,cost:100}],outsideDhakaRules:[{fromGram:0,toGram:1000,cost:75},{fromGram:1001,toGram:2000,cost:95},{fromGram:2001,toGram:3000,cost:115}]};
let connection,server;
(async()=>{
 const snippet=fs.readFileSync(path.join(root,'gtm-snippets/dua-book-landing.html'),'utf8');new vm.Script(snippet.match(/<script>([\s\S]*?)<\/script>/)[1]);
 const database='amol_dua_fixture_'+process.pid;assert.match(database,/^amol_dua_fixture_\d+$/);
 connection=await mongoose.createConnection('mongodb://127.0.0.1:27017/'+database,{serverSelectionTimeoutMS:3000}).asPromise();
 const Products=connection.model('Product',ProductSchema.clone().set('autoIndex',false)),Orders=connection.model('Order',OrderSchema),Shipping=connection.model('ShippingCharge',ShippingChargeSchema),Unique=connection.model('UniqueId',new mongoose.Schema({orderId:Number}));await Orders.init();
 await Products.collection.insertMany(books.map(b=>({...b,_id:new mongoose.Types.ObjectId(b._id)})));await Shipping.collection.insertOne(shipping);
 const giftConfig={giftEnabled:true,giftMinAmount:799,giftProduct:{_id:'000000000000000000000010',slug:'notebook'},giftBuyXProductSlug:DUA_COLLECTION_SLUGS[0],giftBuyXQty:1,giftBookOffers:DUA_COLLECTION_SLUGS.map(bookSlug=>({bookSlug,quantity:1,enabled:true}))};
 const service=Object.assign(Object.create(OrderService.prototype),{productModel:Products,orderModel:Orders,uniqueIdModel:Unique,utilsService:new UtilsService(Products),deliveryZoneService:new DeliveryZoneService(Shipping,Products),collectionCheckouts:new Map(),logger:{log(){},warn(){},error(){}},orderOfferModel:{findOne:async()=>giftConfig},calculateCouponDiscount:async()=>0,calculateOrderDiscount:async()=>0,cleanupIncompleteOrdersForPlacedOrder:async()=>{},processOrderBackgroundTasks:async()=>{},sendWebsiteOrderToMeta:async()=>{}});
 const quote=(slugs=[DUA_COLLECTION_SLUGS[0]],extra={})=>({collection:'dua-bishwokosh',bookSlugs:slugs,shippingAddress:'House 12, Mirpur, Dhaka',deliveryOptions:'1',...extra});
 const request=extra=>({...quote(),name:'Fixture Buyer',phoneNo:'01711123456',paymentType:'cash_on_delivery',requestId:'collection_'+new mongoose.Types.ObjectId(),expectedTotal:690,...extra});
 assert.equal((await validate(plainToInstance(CollectionQuoteDto,quote()))).length,0);
 const legacyQuote=quote([product.slug,legacyBook.slug]);
 assert.equal((await validate(plainToInstance(CollectionQuoteDto,legacyQuote))).length,0);
 assert.equal((await service.quoteCollection(legacyQuote)).data.items.filter(i=>i.isGift).length,1);
 const bundleRows=[product,powerOfDua].map(product=>({product,selectedQty:1,cartType:0}));
 assert.equal(hasFreeDeliveryDuaSet(bundleRows),false,'Ordinary carts do not qualify for the landing-page bundle');
 assert.equal(hasFreeDeliveryDuaSet(bundleRows.map(row=>({...row,collectionSource:'dua-bishwokosh'}))),true);
 for(const [slugs,total] of [[[product.slug],630],[[product.slug,hisnul.slug],780],[[product.slug,powerOfDua.slug],990],[currentSlugs,1140]]){
  for(const [area,address] of [['1','Mirpur, Dhaka'],['2','Chattogram']]){
   const data=(await service.quoteCollection(quote(slugs,{deliveryOptions:area,shippingAddress:address}))).data;
   assert.equal(data.bookTotal,total);
   assert.equal(data.deliveryCharge,slugs.includes(powerOfDua.slug)?0:area==='1'?60:75);
   assert.equal(data.items.length,slugs.length);
   assert.ok(data.items.every(i=>!i.isGift&&i.price>0));
  }
 }
 for(const quantity of [1,2,3])for(const deliveryOptions of ['1','2']){const result=(await service.quoteCollection(quote(undefined,{quantity,deliveryOptions,shippingAddress:deliveryOptions==='1'?'House 12, Mirpur, Dhaka':'Chattogram'}))).data;assert.equal(result.bookTotal,630*quantity);assert.equal(result.items.length,1);assert.equal(result.items[0].quantity,quantity);assert.equal(result.deliveryCharge,quantity>=2?0:deliveryOptions==='1'?60:75);}
 for(const quantity of [0,-1,1.5,101,'2',null]){await assert.rejects(service.quoteCollection(quote(undefined,{quantity})),/quantity/);if(quantity!==null)assert.ok((await validate(plainToInstance(CollectionQuoteDto,quote(undefined,{quantity})))).length>0);}
 await assert.rejects(service.quoteCollection({...quote(),collection:'poro-series',bookSlugs:['Poro Collection'],quantity:2}),/quantity/);
 await Products.updateOne({_id:product._id},{$set:{quantity:1}});await assert.rejects(service.quoteCollection(quote(undefined,{quantity:2})),/stock/);await Products.updateOne({_id:product._id},{$set:{quantity:100}});
 for(const bad of [[],['rukaiyah'],[DUA_COLLECTION_SLUGS[1]],[DUA_COLLECTION_SLUGS[0],DUA_COLLECTION_SLUGS[0]],[DUA_COLLECTION_SLUGS[0],'other-book']])await assert.rejects(service.quoteCollection(quote(bad)),/collection/);
 await assert.rejects(service.checkoutCollection(request({expectedTotal:1})),/price or delivery/);assert.equal(await Orders.countDocuments(),0);
 const body=request(),results=await Promise.all([service.checkoutCollection(body),service.checkoutCollection(body)]);assert.equal(String(results[0].data._id),String(results[1].data._id));assert.equal(await Orders.countDocuments(),1);
 const saved=await Orders.findById(results[0].data._id).lean();assert.equal(saved.orderedItems.length,1);assert.equal(saved.grandTotal,690);assert.ok(saved.orderedItems.every(i=>!i.isGift&&i.orderType!=='gift'));assert.equal(saved.orderedItems[0].costPriceAtOrder,100);
 assert.equal(String((await service.checkoutCollection({...body,quantity:1})).data._id),String(saved._id),'Explicit one-copy retry retains the legacy fingerprint');
 await assert.rejects(service.checkoutCollection({...body,quantity:2,expectedTotal:1260}),/different order/);
 const copyRequest=request({quantity:3,expectedTotal:1890}),copyResults=await Promise.all([service.checkoutCollection(copyRequest),service.checkoutCollection(copyRequest)]);assert.equal(String(copyResults[0].data._id),String(copyResults[1].data._id));const copySaved=await Orders.findById(copyResults[0].data._id).lean();assert.equal(copySaved.deliveryCharge,0);assert.equal(copySaved.grandTotal,1890);assert.equal(copySaved.orderedItems.length,1);assert.equal(copySaved.orderedItems[0].quantity,3);assert.equal(copySaved.orderedItems[0].costPriceAtOrder,100);assert.ok(!copySaved.orderedItems.some(i=>i.isGift));
 const q=(await service.quoteCollection(quote(currentSlugs))).data;const full=(await service.checkoutCollection(request({bookSlugs:currentSlugs,expectedTotal:q.grandTotal,paymentType:'online_payment'}))).data;const fullSaved=await Orders.findById(full._id).lean();assert.equal(fullSaved.deliveryCharge,0);assert.equal(fullSaved.grandTotal,1140);assert.equal(fullSaved.orderedItems.length,3);assert.ok(fullSaved.orderedItems.every(i=>!i.isGift));
 for(const outcome of ['paid','failed','cancel','pending']){const url=PaymentService.prototype.epsResultUrl.call({storefrontUrl:()=> 'https://www.amolbooks.com'},fullSaved,outcome);assert.match(url,/collection=dua-bishwokosh/);assert.ok(outcome==='paid'?url.includes('/checkout/order-success/'):url.includes('/product-list?'));}
 await Products.updateOne({slug:DUA_COLLECTION_SLUGS[0]},{$set:{quantity:0}});await assert.rejects(service.quoteCollection(quote()),/no longer available/);await Products.updateOne({slug:DUA_COLLECTION_SLUGS[0]},{$set:{quantity:100}});
 const newSlugs=fixture.map(book=>book.slug);
 assert.equal((await validate(plainToInstance(CollectionQuoteDto,quote(newSlugs)))).length,0,'DTO accepts every reviewed shelf title');
 for(const zone of ['1','2']){
  const data=(await service.quoteCollection(quote(newSlugs,{deliveryOptions:zone,shippingAddress:zone==='1'?'Mirpur, Dhaka':'Chattogram'}))).data;
  assert.equal(data.bookTotal,2242);assert.equal(data.deliveryCharge,0);assert.equal(data.items.length,6);assert.ok(data.items.every(i=>!i.isGift));
 }
 const mixed=(await service.quoteCollection(quote(newSlugs))).data;
 const mixedOrder=(await service.checkoutCollection(request({bookSlugs:newSlugs,expectedTotal:mixed.grandTotal}))).data;
 const mixedSaved=await Orders.findById(mixedOrder._id).lean();
 assert.equal(mixedSaved.orderedItems.length,6);
 assert.equal(mixedSaved.deliveryCharge,0);
 assert.ok(mixedSaved.orderedItems.every(i=>!i.isGift),'The free-delivery offer adds no notebook');
 const pairSlugs=[product.slug,powerOfDua.slug];
 for(const quantity of [1,2,3]){
  const data=(await service.quoteCollection(quote(pairSlugs,{quantity}))).data;
  assert.equal(data.bookTotal,630*quantity+360);assert.equal(data.deliveryCharge,0);assert.equal(data.items.length,2);
 }
 await Products.updateOne({slug:notebook.slug},{$set:{quantity:0}});
 assert.equal((await service.quoteCollection(quote(pairSlugs))).data.deliveryCharge,0);
 assert.equal((await service.quoteCollection(quote())).data.items.length,1);
 await assert.rejects(service.quoteCollection(legacyQuote),/Notebook/);
 await Products.updateOne({slug:notebook.slug},{$set:{quantity:100}});
 await Products.updateOne({slug:'quran-bojhar-moja'},{$set:{quantity:0}});await assert.rejects(service.quoteCollection(quote(newSlugs)),/no longer available/);await Products.updateOne({slug:'quran-bojhar-moja'},{$set:{quantity:100}});
 await assert.rejects(service.quoteCollection({...quote(newSlugs),collection:'amol-bissokosh'}),/collection/,'Dua companions do not widen other collection checkout lists');
 console.log('Dua server passed: validated main-book quantities, legacy companions, conditional free delivery, current totals, free delivery with The Power of Dua; legacy Rukaiyah gift preserved, stock validation, persisted orders, idempotent retries and EPS return URLs.');
 if(process.argv.includes('--preview')){
  const express=deps('express'),app=express();app.use(express.json());
  const {StorefrontDocumentService}=require('../api/dist/pages/sitemap/storefront-document.service'),{renderProductSeo}=require('../api/dist/pages/product/product-seo.utils');
  const documents=new StorefrontDocumentService({getProductOgHtml:async(slug,res)=>{const book=await Products.findOne({slug}).lean();return book?res.status(200).send(renderProductSeo(book)):res.status(404).send('<html><head><meta name="robots" content="noindex"></head><body>Missing</body></html>');}},{},{page:async()=>null});
  app.get('/api/storefront-document/product-list',async(req,res)=>documents.send('product-list',res,req.query));
  app.get('/storefront-catalog/product/get-by-slug/:slug',async(req,res)=>res.json({success:true,data:await Products.findOne({slug:req.params.slug}).lean()}));
  app.post('/api/order/collection-quote',async(req,res)=>{try{res.json(await service.quoteCollection(req.body));}catch(e){res.status(e.status||400).json({success:false,message:e.message});}});
  app.post('/api/order/collection-checkout',async(req,res)=>{try{res.json(await service.checkoutCollection(req.body));}catch(e){res.status(e.status||400).json({success:false,message:e.message});}});
  app.get('/api/order/:id',async(req,res)=>res.json({success:true,data:await Orders.findById(req.params.id).lean()}));
  app.get('/api/payment/eps/config',(_req,res)=>res.json({success:true,data:{enabled:true}}));
  app.get('/api/payment/eps/status/:id',async(req,res)=>res.json({success:true,data:{paymentStatus:(await Orders.findById(req.params.id).lean())?.paymentStatus||'unpaid'}}));
  app.post('/api/payment/init-ssl',(_req,res)=>res.status(503).json({success:false,message:'Online payment is simulated only in the browser tests; no real charge in local preview.'}));
  server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});fs.writeFileSync('/tmp/amol-dua-inline-api-port',String(server.address().port));console.log('Dua disposable order API ready on '+server.address().port);await new Promise(resolve=>{process.once('SIGINT',resolve);process.once('SIGTERM',resolve);});return;
 }
 await require('./check-dua-tracking.cjs')({service,Orders,Products,config,shipping});
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(server)await new Promise(resolve=>server.close(resolve));if(connection){await connection.dropDatabase();await connection.close();}});
