const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const {FREE_DELIVERY_PACKAGE_ID:id,hasFreeDeliveryPackage:eligible} = require('../api/dist/shared/utils/package-free-delivery.util');
const html=fs.readFileSync(path.join(root,'gtm-snippets/package-free-delivery.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const freeDeliveryOffer=new Function('PACKAGE_ID',script.slice(script.indexOf('var BOOK_SET_IDS'),script.indexOf('function notice'))+';return freeDeliveryOffer;')(id);
const client=items=>!!freeDeliveryOffer(items);
assert.ok(script.includes("var PACKAGE_ID = '"+id+"'"));
const make=(packageId=id,qty=1,type=1)=>({cartType:type,selectedQty:qty,product:{_id:packageId,salePrice:1000}});
const cases=[[[],false],[[make()],true],[[make(),make('000000000000000000000001',1,0)],true],[[make(id,0)],false],[[make(id,-1)],false],[[make(id,'NaN')],false],[[make(id,1,0)],false],[[make('000000000000000000000001')],false],[[{cartType:1,specialPackage:id,selectedQty:1,freeDelivery:true}],false]];
for(const [items,result] of cases){assert.equal(eligible(items),result);assert.equal(client(items),result);}
const {hasFreeDeliveryDuaSet}=require('../api/dist/shared/utils/package-free-delivery.util');
const duaSlugs=['duwa bishhokosh','rukaiyah','hisnulmuslim'],duaIds=['699306ee0d6f5e6e26335390','699309020d6f5e6e263353ea','69d4b8c8f87b62b239b68b19'];
const dua=duaSlugs.map((slug,i)=>({product:{_id:duaIds[i],slug},selectedQty:1,cartType:0}));
for(const [rows,expected] of [[dua,false],[[{...dua[0],selectedQty:2}],true],[[dua[0],dua[0]],true],[[{...dua[0],selectedQty:3},dua[1]],true],[dua.slice(1),false],[dua.slice(0,2),false],[[{...dua[0],selectedQty:0}],false],[[{...dua[0],selectedQty:1.5}],false],[[{...dua[0],selectedQty:-2}],false],[[{...dua[0],selectedQty:2,cartType:1}],false]]){assert.equal(hasFreeDeliveryDuaSet(rows),expected);assert.equal(freeDeliveryOffer(rows)==='dua',expected);}
const {hasFreeDeliveryAmolSet}=require('../api/dist/shared/utils/package-free-delivery.util');
for(const qty of [0,1,2,3,1.5,-1]){const rows=[{product:{_id:'69d4af69f87b62b239b68a0f',slug:'amolbissokosh'},selectedQty:qty,cartType:0}];assert.equal(hasFreeDeliveryAmolSet(rows),Number.isInteger(qty)&&qty>=2);assert.equal(freeDeliveryOffer(rows)==='amol',Number.isInteger(qty)&&qty>=2);}
const {hasFreeDeliveryPoroSet}=require('../api/dist/shared/utils/package-free-delivery.util');
const poroBundle={product:{_id:'6a200fbcf058f729024a239f',slug:'Poro Collection'},selectedQty:1,cartType:0};
const poroVolumes=['poro','poro-2-89','poro-3-85','poro-4-56','poro-5-97'].map((slug,i)=>({product:{_id:['69d4d8c7f87b62b239b68daa','69d4d8d9f87b62b239b68dc2','69d4d98bf87b62b239b68dfb','69d4d9ecf87b62b239b68e20','69d4da87f87b62b239b68e41'][i],slug},selectedQty:1,cartType:0}));
for(const [rows,expected] of [[[poroBundle],true],[[poroBundle,{product:{_id:'6a2fa8e2417f5dcb771dbc30',slug:'Quran Sonkoloner Itihash'},selectedQty:1,cartType:0}],true],[poroVolumes,true],[poroVolumes.slice(1),false],[[poroVolumes[0]],false],[[{...poroBundle,selectedQty:0}],false],[[{...poroBundle,selectedQty:1.5}],false],[[{...poroBundle,cartType:1}],false],[poroVolumes.map((row,i)=>i?row:{...row,selectedQty:0}),false],[poroVolumes.map((row,i)=>i?row:{...row,cartType:1}),false]]){assert.equal(hasFreeDeliveryPoroSet(rows),expected);assert.equal(freeDeliveryOffer(rows)==='poro',expected);}
const patch=new Function('freeDeliveryOffer','checkoutOffer','schedule','window',script.slice(script.indexOf('function patchCheckout'),script.indexOf('// Production Angular'))+';return patchCheckout;')(freeDeliveryOffer,'',()=>{},{});
const component={carts:[make()],calculateDeliveryCharge(){return 75;}};
patch(component);assert.equal(component.calculateDeliveryCharge(),0);
component.carts=[];assert.equal(component.calculateDeliveryCharge(),75,'Removing bundle restores normal shipping');
component.calculateDeliveryCharge=()=>60;component.carts=[make()];patch(component);assert.equal(component.calculateDeliveryCharge(),0,'Address changes must retain eligibility');
const vm=require('node:vm');
const context={window:{addEventListener(){}},document:{querySelectorAll:()=>[],querySelector:()=>null,documentElement:{}},location:{pathname:'/fixture'},MutationObserver:class{observe(){}},requestAnimationFrame(){}};
vm.runInNewContext(script,context);
const chunks=context.window.webpackChunkangular_ui;
// Webpack replaces push during bootstrap and retains the prior push as a parent.
const parentPush=chunks.push.bind(chunks);
chunks.push=function(chunk){return parentPush(chunk);};
class Checkout{constructor(){this.carts=[make()];}calculateDeliveryCharge(){return 75;}}
function CheckoutModule(){}
CheckoutModule.ɵinj={imports:[{providers:[{useValue:[{component:Checkout}]}]}]};
chunks.push([[583],{1(module){module.exports={CheckoutModule};}}]);
chunks[0][1][1]({exports:{}});
const checkout=new Checkout();assert.equal(checkout.calculateDeliveryCharge(),0,'Patch production lazy checkout before instantiation');
checkout.carts=[];assert.equal(checkout.calculateDeliveryCharge(),75);
const attributes=new Map();
let overlay=null;
const box={classList:{add(){},remove(){}},querySelector:()=>overlay,appendChild(node){overlay=node;}};
const group={parentElement:box,value:'2',getAttribute:name=>attributes.has(name)?attributes.get(name):null,setAttribute:(name,value)=>attributes.set(name,value),removeAttribute:name=>attributes.delete(name)};
const doc={createElement:()=>({appendChild(){},remove(){overlay=null;}})};
const toggle=new Function('document','deliveryChoiceStates',script.slice(script.indexOf('function setDeliveryChoices'),script.indexOf('function update'))+';return setDeliveryChoices;')(doc,new WeakMap());
const host={querySelector:()=>group};
toggle(host,true);toggle(host,true);
assert.equal(group.value,'2','Keep the selected delivery area');
assert.equal(attributes.get('inert'),'');assert.equal(attributes.get('aria-disabled'),'true');assert.ok(overlay);
toggle(host,false);
assert.equal(group.value,'2');assert.equal(attributes.has('inert'),false);assert.equal(attributes.has('aria-disabled'),false);assert.equal(overlay,null);
attributes.set('inert','');attributes.set('aria-disabled','true');
toggle(host,true);toggle(host,false);assert.equal(attributes.get('inert'),'');assert.equal(attributes.get('aria-disabled'),'true','Restore pre-existing disabled state');
const {OrderService}=require('../api/dist/pages/sales/order/order.service');
const service=Object.create(OrderService.prototype);
const book={_id:'000000000000000000000001',salePrice:200};
const bundle={_id:id,salePrice:1000,products:[]};
service.productModel={find:async()=>[book]};
service.specialPackageModel={find:()=>({populate:async()=>[bundle]})};
service.utilsService={transform:(p,field,qty=1)=>field==='discountAmount'?0:Number(p.salePrice)*qty,getDateString:()=> '2026-10-26'};
service.getProductUnitCostSnapshot=()=>0;
service.evaluateGiftLine=async()=>null;
service.calculateCouponDiscount=async()=>20;
service.calculateOrderDiscount=async()=>0;
service.calculateWeightBasedDeliveryCharge=()=>90;
service.normalizeAttribution=()=>undefined;
(async()=>{
 const input={carts:[],cartData:[{cartType:1,specialPackage:id,selectedQty:1},{cartType:0,product:book._id,selectedQty:1}],deliveryCharge:165};
 let order=await service.newOrderMake(input);
 assert.equal(order.deliveryCharge,0,'Server waives all delivery including weight surcharge');
 assert.equal(order.grandTotal,1180,'Keep other books and coupon math intact');
 order=await service.newOrderMake({...input,cartData:input.cartData.slice(1),freeDelivery:true});
 assert.equal(order.deliveryCharge,165,'Client freeDelivery flag cannot grant this offer');
 assert.equal(order.grandTotal,345);
 const loggedCart=[{cartType:1,specialPackage:bundle,selectedQty:1},{cartType:0,product:book,selectedQty:1}];
 const chain={populate(){return this;},then(resolve){return Promise.resolve(loggedCart).then(resolve);}};
 service.cartModel={find:()=>chain};
 order=await service.newOrderMake({...input,user:'000000000000000000000002'});
 assert.equal(order.deliveryCharge,0,'Saved cart also qualifies');assert.equal(order.grandTotal,1180);
 console.log('Free delivery: server totals, guest/saved mixed carts, removal and checkout wrapper checks pass');
})().catch(error=>{console.error(error);process.exitCode=1;});
