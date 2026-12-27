// Disposable local service checks. --preview exposes only fixture orders/payments.
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const deps = name => require(path.join(root, 'api/node_modules', name));
deps('reflect-metadata');
const mongoose = deps('mongoose');
const {validate} = deps('class-validator');
const {plainToInstance} = deps('class-transformer');
const {CollectionQuoteDto, CollectionCheckoutDto} = require('../api/dist/dto/collection-checkout.dto');
const {OrderService} = require('../api/dist/pages/sales/order/order.service');
const {PaymentService} = require('../api/dist/pages/payment/payment.service');
const {IncompleteOrderSchema} = require('../api/dist/schema/incomplete-order.schema');
const {OrderSchema} = require('../api/dist/schema/order.schema');
const {ProductSchema} = require('../api/dist/schema/product.schema');
const {ShippingChargeSchema} = require('../api/dist/schema/shipping-charge.schema');
const {DeliveryZoneService} = require('../api/dist/shared/delivery-zone/delivery-zone.service');
const {UtilsService} = require('../api/dist/shared/utils/utils.service');
const book = {_id:'69d4af69f87b62b239b68a0f',slug:'amolbissokosh',name:'আমল বিশ্বকোষ - ৩৬৫ দিনের আমল একসাথে',status:'publish',salePrice:900,discountType:2,discountAmount:270,costPrice:100,weight:700,quantity:19,trackQuantity:true,images:['https://apisub.amolbooks.com/api/upload/images/cover-amol-dbe7.webp'],pdfFile:'https://apisub.amolbooks.com/api/upload/files/amol-bissokosh-compressed-3527.pdf',publisher:{name:'দারুল ফালাহ'},author:[],category:[]};
const productive = {...book,_id:'6a04d8a16272179445d5efb9',slug:'productive muslim',name:'প্রোডাক্টিভ মুসলিম',salePrice:500,discountAmount:185,weight:300,quantity:49,publisher:{name:'আমল বুকস'},images:['https://apisub.amolbooks.com/api/upload/images/productive-muslim-7ca6.webp'],pdfFile:'https://amol-upsell.test/productive-muslim.pdf'};
const legacy = {...productive,_id:'699308290d6f5e6e263353b9',slug:'moner moto salat',name:'মনের মতো সালাত',salePrice:275,discountAmount:63,weight:200};
const shipping = {deliveryInDhaka:60,deliveryOutsideDhaka:75,insideDhakaRules:[{fromGram:0,toGram:1000,cost:60}],outsideDhakaRules:[{fromGram:0,toGram:1000,cost:75}]};
let connection, server;
const database = 'amol_bissokosh_fixture_' + process.pid;
assert.match(database,/^amol_bissokosh_fixture_\d+$/);
const state = {enabled:true,failQuote:false,failOrder:false,loseNextResponse:false};
async function main() {
  connection = await mongoose.createConnection('mongodb://127.0.0.1:27017/'+database,{serverSelectionTimeoutMS:3000}).asPromise();
  const Products = connection.model('Product', ProductSchema.clone().set('autoIndex',false));
  const Incomplete = connection.model('IncompleteOrder', IncompleteOrderSchema);
  const Orders = connection.model('Order', OrderSchema);
  const Shipping = connection.model('ShippingCharge', ShippingChargeSchema);
  const Unique = connection.model('UniqueId', new mongoose.Schema({orderId:Number}));
  await Orders.init();
  await Products.collection.insertOne({...book,_id:new mongoose.Types.ObjectId(book._id)});
  await Products.collection.insertOne({...book,_id:new mongoose.Types.ObjectId('699306ee0d6f5e6e26335390'),slug:'duwa bishhokosh',name:'দুআ বিশ্বকোষ'});
  await Products.collection.insertOne({...productive,_id:new mongoose.Types.ObjectId(productive._id)});
  await Products.collection.insertOne({...legacy,_id:new mongoose.Types.ObjectId(legacy._id)});
  await Shipping.collection.insertOne(shipping);
  const service = Object.assign(Object.create(OrderService.prototype), {
    productModel:Products,orderModel:Orders,incompleteOrderModel:Incomplete,uniqueIdModel:Unique,utilsService:new UtilsService(Products),deliveryZoneService:new DeliveryZoneService(Shipping,Products),collectionCheckouts:new Map(),
    logger:{log(){},warn(){},error(){}},orderOfferModel:{findOne:async()=>({giftEnabled:false})},calculateCouponDiscount:async()=>0,calculateOrderDiscount:async()=>0,runIncompleteOrderFraudCheck:async()=>{},processOrderBackgroundTasks:async()=>{},sendWebsiteOrderToMeta:async()=>{},
  });
  const quote = extra => ({collection:'amol-bissokosh',bookSlugs:[book.slug],shippingAddress:'House 12, Mirpur, Dhaka',deliveryOptions:'1',...extra});
  const order = extra => ({...quote(),name:'Fixture Buyer',phoneNo:'01711123456',paymentType:'cash_on_delivery',requestId:'collection_'+new mongoose.Types.ObjectId(),expectedTotal:690,...extra});
  assert.equal((await validate(plainToInstance(CollectionQuoteDto,quote()))).length,0);
  assert.equal((await validate(plainToInstance(CollectionCheckoutDto,order()))).length,0);
  for (const [deliveryOptions,address,total] of [['1','Mirpur, Dhaka',690],['2','Chattogram',705]]) {
    const data = (await service.quoteCollection(quote({deliveryOptions,shippingAddress:address}))).data;
    assert.equal(data.bookTotal,630);assert.equal(data.grandTotal,total);assert.equal(data.items.length,1);assert.equal(data.items[0].quantity,1);
  }
  for (const bookSlugs of [[],['other'],['duwa bishhokosh'],['amolbissokosh','amolbissokosh'],['amolbissokosh','rukaiyah']]) await assert.rejects(service.quoteCollection(quote({bookSlugs})),/collection/);
  for(const quantity of [2,3,19])for(const deliveryOptions of ['1','2']) {
    const data=(await service.quoteCollection(quote({quantity,deliveryOptions}))).data;
    assert.equal(data.grandTotal,630*quantity);assert.equal(data.deliveryCharge,0);assert.equal(data.items[0].quantity,quantity);
  }
  for(const quantity of [0,1.5,20,101])await assert.rejects(service.quoteCollection(quote({quantity})),/quantity|copies/);
  const incomplete={name:'Fixture Buyer',phoneNo:'+8801711123456',shippingAddress:'Mirpur, Dhaka',paymentType:'cash_on_delivery',orderedItems:[{_id:book._id,slug:book.slug,name:book.name,salePrice:630,quantity:1}],subTotal:630,grandTotal:690,deliveryCharge:60};
  const abandoned=(await service.addIncompleteOrder(incomplete)).data;
  await service.addIncompleteOrder({phoneNo:'01711123456',deliveryCharge:0,subTotal:0,grandTotal:0});
  assert.equal((await Incomplete.findById(abandoned._id).lean()).deliveryCharge,60,'Empty cart snapshots cannot erase paid delivery');
  await service.addIncompleteOrder({...incomplete,phoneNo:'01711123456',shippingAddress:'House 12, Mirpur, Dhaka',orderedItems:[{...incomplete.orderedItems[0],quantity:2}],subTotal:1260,grandTotal:1260,deliveryCharge:0});
  await service.addIncompleteOrder({phoneNo:'01711123456',deliveryCharge:0,subTotal:0,grandTotal:0});
  assert.equal(await Incomplete.countDocuments(),1,'Edited fields merge into one incomplete order');
  const latest=await Incomplete.findById(abandoned._id).lean();assert.equal(latest.phoneNo,'01711123456');assert.equal(latest.deliveryCharge,0);assert.equal(latest.grandTotal,1260);assert.equal(latest.orderedItems[0].quantity,2);assert.equal(latest.shippingAddress,'House 12, Mirpur, Dhaka');
  await assert.rejects(service.checkoutCollection(order({expectedTotal:1})),/price or delivery/);
  assert.equal(await Orders.countDocuments(),0);
  const request = order({quantity:2,expectedTotal:1260});
  const saved = await Promise.all([service.checkoutCollection(request),service.checkoutCollection(request)]);
  assert.equal(String(saved[0].data._id),String(saved[1].data._id));assert.equal(await Orders.countDocuments(),1);
  const persisted = await Orders.findById(saved[0].data._id).lean();
  assert.equal(persisted.grandTotal,1260);assert.equal(persisted.orderedItems[0].slug,book.slug);assert.equal(persisted.orderedItems[0].quantity,2);assert.equal(persisted.orderedItems[0].costPriceAtOrder,100);
  assert.equal(await Incomplete.countDocuments(),0,'Placed customer orders remove abandoned records');
  service.collectionCheckouts.clear();
  assert.equal(String((await service.checkoutCollection(request)).data._id),String(persisted._id),'Reloaded/lost-response retries reuse the saved order');
  await assert.rejects(service.checkoutCollection({...request,name:'Changed buyer'}),/different order/);
  await assert.rejects(service.checkoutCollection({...request,quantity:1,expectedTotal:690}),/different order/);
  const online = (await service.checkoutCollection(order({paymentType:'online_payment'}))).data;
  const onlineSaved = await Orders.findById(online._id).lean();
  for (const outcome of ['paid','failed','cancel','pending']) {
    const target = PaymentService.prototype.epsResultUrl.call({storefrontUrl:()=> 'https://www.amolbooks.com'},onlineSaved,outcome);
    assert.match(target,/collection=amol-bissokosh/);assert.ok(outcome==='paid'?target.includes('/checkout/order-success/'):target.includes('/product-list?'));
  }
  await Products.updateOne({_id:book._id},{$set:{quantity:0}});
  await assert.rejects(service.quoteCollection(quote()),/no longer available/);
  await Products.updateOne({_id:book._id},{$set:{quantity:19}});
  for(const collection of ['amol-bissokosh','dua-bishwokosh']) {
    const bookSlugs=collection==='amol-bissokosh'?['amolbissokosh','duwa bishhokosh']:['duwa bishhokosh','amolbissokosh'];
    const mixed=quote({collection,bookSlugs,quantity:2}),priced=(await service.quoteCollection(mixed)).data;
    assert.equal(priced.bookTotal,1890);assert.equal(priced.deliveryCharge,0);assert.deepEqual(priced.items.map(item=>item.quantity),[2,1]);
    const saved=(await service.checkoutCollection(order({...mixed,expectedTotal:priced.grandTotal,paymentType:'online_payment'}))).data;
    const persisted=await Orders.findById(saved._id).lean();assert.equal(persisted.orderedItems.length,2);assert.equal(persisted.collectionCheckoutCollection,collection);
    for(const outcome of ['paid','failed','cancel','pending'])assert.ok(PaymentService.prototype.epsResultUrl.call({storefrontUrl:()=> 'https://www.amolbooks.com'},{...persisted,orderedItems:[...persisted.orderedItems].reverse()},outcome).includes('collection='+collection));
    const oneEach=(await service.quoteCollection({...mixed,quantity:1})).data;assert.equal(oneEach.bookTotal,1260);assert.ok(oneEach.deliveryCharge>0,'One of each is not the same-book Priyojon offer');
  }
  const upsellSlugs=[book.slug,productive.slug];
  const legacyQuote=quote({bookSlugs:[book.slug,legacy.slug]});
  assert.equal((await validate(plainToInstance(CollectionQuoteDto,legacyQuote))).length,0);
  assert.equal((await service.quoteCollection(legacyQuote)).data.bookTotal,842);
  await assert.rejects(service.quoteCollection(quote({collection:'dua-bishwokosh',bookSlugs:['duwa bishhokosh',productive.slug]})),/collection/);
  assert.equal((await validate(plainToInstance(CollectionQuoteDto,quote({bookSlugs:upsellSlugs})))).length,0);
  for(const quantity of [1,2,3])for(const deliveryOptions of ['1','2']){
    const data=(await service.quoteCollection(quote({bookSlugs:upsellSlugs,quantity,deliveryOptions,shippingAddress:deliveryOptions==='1'?'Mirpur, Dhaka':'Chattogram'}))).data;
    assert.equal(data.bookTotal,630*quantity+315);assert.equal(data.deliveryCharge,quantity>=2?0:deliveryOptions==='1'?60:75);assert.deepEqual(data.items.map(item=>item.quantity),[quantity,1]);
  }
  for(const paymentType of ['cash_on_delivery','online_payment']){
    const body=order({bookSlugs:upsellSlugs,paymentType,expectedTotal:1005});
    const saved=(await service.checkoutCollection(body)).data,persisted=await Orders.findById(saved._id).lean();
    assert.equal(persisted.grandTotal,1005);assert.equal(persisted.orderedItems.length,2);assert.equal(persisted.orderedItems.find(item=>item.slug===productive.slug).salePrice,315);
    assert.equal(String((await service.checkoutCollection(body)).data._id),String(saved._id));
  }
  const allThree=(await service.quoteCollection(quote({bookSlugs:[book.slug,'duwa bishhokosh',productive.slug]}))).data;assert.equal(allThree.bookTotal,1575);assert.equal(allThree.items.length,3);
  await Products.updateOne({slug:productive.slug},{$set:{quantity:0}});await assert.rejects(service.quoteCollection(quote({bookSlugs:upsellSlugs})),/no longer available/);await Products.updateOne({slug:productive.slug},{$set:{quantity:49}});
  console.log('Amol checkout: allowlist, quantities, free-delivery totals, incomplete merge/cleanup, stock, persisted COD/online orders, idempotent retries and EPS routes passed.');
  if (!process.argv.includes('--preview')) {await require('./check-amol-upsell.cjs')({service,Products,Orders,book,productive,shipping});return;}
  await Orders.deleteMany({});await Incomplete.deleteMany({});
  const express = deps('express'), app = express();
  app.use(express.json());
  for (const [suffix,Dto,method] of [['quote',CollectionQuoteDto,'quoteCollection'],['checkout',CollectionCheckoutDto,'checkoutCollection']]) {
    app.post('/api/order/collection-'+suffix,async(req,res)=>{
      try {
        if (state[suffix==='quote'?'failQuote':'failOrder']) return res.status(503).json({success:false,message:'Fixture temporary failure'});
        if ((await validate(plainToInstance(Dto,req.body))).length) return res.status(400).json({success:false,message:'Invalid fixture checkout fields'});
        const result=await service[method](req.body);
        if (suffix==='checkout'&&state.loseNextResponse) {state.loseNextResponse=false;return res.destroy();}
        res.json(result);
      } catch(error) {res.status(error.status||400).json({success:false,message:error.message});}
    });
  }
  app.post('/api/order/add-incomplete-order-by-anonymous',async(req,res)=>{try{res.json(await service.addIncompleteOrder(req.body));}catch(error){res.status(400).json({success:false,message:error.message});}});
  app.get('/api/order/:id',async(req,res)=>res.json({success:true,data:await Orders.findById(req.params.id).lean()}));
  app.get('/api/payment/eps/config',(_req,res)=>res.json({success:true,data:{enabled:state.enabled}}));
  app.get('/api/payment/eps/status/:id',async(req,res)=>res.json({success:true,data:{paymentStatus:(await Orders.findById(req.params.id).lean())?.paymentStatus||'unpaid'}}));
  app.post('/api/payment/init-ssl',(_req,res)=>res.status(503).json({success:false,message:'Fixture gateway failure; no payment is sent.'}));
  app.post('/__fixture/control',(req,res)=>{for(const key of Object.keys(state))if(typeof req.body[key]==='boolean')state[key]=req.body[key];res.json(state);});
  app.get('/__fixture/state',async(_req,res)=>res.json({count:await Orders.countDocuments(),incomplete:await Incomplete.find({}).lean(),orders:await Orders.find({}).select('_id orderId paymentType grandTotal').lean()}));
  // The existing API serves the real Angular app/snippets; only order/payment traffic is replaced.
  app.use((req,res)=>{
    const upstream=http.request({hostname:'127.0.0.1',port:3000,path:req.originalUrl,method:req.method,headers:{...req.headers,host:'localhost:3000'}},response=>{res.writeHead(response.statusCode,response.headers);response.pipe(res);});
    upstream.on('error',()=>{if(!res.headersSent)res.status(502).end('Local storefront is unavailable');else res.end();});
    if (req.body&&Object.keys(req.body).length) upstream.end(JSON.stringify(req.body)); else req.pipe(upstream);
  });
  server = await new Promise(resolve=>{const listening=app.listen(3012,'127.0.0.1',()=>resolve(listening));});
  console.log('Disposable Amol browser preview: http://127.0.0.1:3012/product-list?collection=amol-bissokosh');
  await new Promise(resolve=>{process.once('SIGINT',resolve);process.once('SIGTERM',resolve);});
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{
  if(server)await new Promise(resolve=>server.close(resolve));
  if(connection){await connection.dropDatabase();await connection.close();}
});
