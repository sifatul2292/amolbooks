import { optimizeStorefrontHtml } from './storefront-performance';
import { storefrontImages } from './storefront-images';
import { customerManagerPages } from './pages/customer-manager/customer-manager-pages';
import { adminPageGate } from './pages/customer-manager/admin-page-gate';
import { invoiceGate } from './shared/utils/invoice-link';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger, VersioningType } from '@nestjs/common';
import { json, urlencoded } from 'express';
import { join } from 'path';
import { readFileSync, writeFileSync } from 'fs';
import * as express from 'express';
import * as helmet from 'helmet';
import * as compression from 'compression';
import { createHash } from 'crypto';
import { request as httpsRequest } from 'https';
import multer = require('multer');
import * as sharp from 'sharp';
import { RedirectUrlMiddleware } from './middleware/redirect-url.middleware';
import { storefrontSeoHtml, storefrontSeoRouting } from './middleware/storefront-seo-routing';
import { StorefrontDocumentService } from './pages/sitemap/storefront-document.service';
import { STOREFRONT_PRICE_SCRIPT } from './storefront-price-script';
import { STOREFRONT_SPECIAL_PACKAGE_SCRIPT } from './storefront-special-package-script';
import { ADMIN_INCOMPLETE_ORDER_EDITOR_SCRIPT } from './admin-incomplete-order-editor-script';
import { STOREFRONT_ATTRIBUTION_SCRIPT } from './storefront-attribution-script';
import { STOREFRONT_PRODUCT_SECTIONS_SCRIPT } from './storefront-product-sections-script';
import { patchTrackingListPrices, patchViewCartPrices } from './storefront-view-cart-tracking';
import { curatedListRequest } from './storefront-list-sort';
async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule, { cors: true });

  // Security headers
  app.use(
    helmet.default({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      // require-corp blocks third-party tags (Clarity) and images that lack CORP headers.
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      contentSecurityPolicy: false,
    })
  );

  // Gzip compression
  app.use(compression());

  // Allow Cors
  app.enableCors({
    // origin: '*',
    origin: [
      'http://localhost:4200',
      'http://localhost:42002',
      'http://localhost:3001',
      'http://localhost:3002',
      'http://localhost:3007',
      'http://localhost:3005',
      'http://localhost:3004',
      'http://localhost:3003',
      'http://localhost:3006',
      'http://localhost:3008',
      'https://adminsub.amolbooks.com',
      'https://uisub.amolbooks.com',
      'https://apisub.amolbooks.com',
      'https://amolbooks.com',
      'https://www.amolbooks.com',
    ],
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    allowedHeaders: 'Content-Type,Authorization,administrator',
    credentials: true,
  });

  // Lazy reference: populated after app.init(). Safe because server only
  // starts listening after init completes, so the ref is always set on first request.
  let redirectMiddlewareRef: RedirectUrlMiddleware | null = null;

  // Register BEFORE init so this slot is early in the Express stack —
  // before ServeStatic (registered during module init) and NestJS Router.
  app.use(
    (
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (!redirectMiddlewareRef) return next();
      return redirectMiddlewareRef.use(req, res, next);
    }
  );

  // Review page behind the WhatsApp review request (ReviewRequestService, owner 2026-11-13):
  // amolbooks.com/rate/<token> opens /pages/order-review inside the storefront (its own header,
  // footer and login); gtm-snippets/order-review-loader.html takes the token from the #fragment
  // (never sent to a server) and loads the page. If nginx serves index.html for /rate/ itself,
  // the loader does the same from the path. Never indexed.
  app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.method !== 'GET') return next();
    if (req.path === '/pages/order-review') {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      return next();
    }
    const rate = /^\/rate\/([A-Za-z0-9_-]{16})\/?$/.exec(req.path);
    if (!rate) return next();
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    return res.redirect(302, `/pages/order-review#t=${rate[1]}`);
  });

  app.use(storefrontSeoRouting);

  app.use('/api/storefront-images', storefrontImages(join(__dirname, '..', 'upload/images')));
  app.use('/api/storefront-assets/delivery-zone-core.js', (req, res) => {
    if (!['GET', 'HEAD'].includes(req.method)) return res.sendStatus(405);
    return res.type('js').sendFile(join(__dirname, '../..', 'gtm-snippets/delivery-zone-core.js'));
  });
  app.use('/api/storefront-assets', express.static(join(__dirname, '../..', 'gtm-snippets/assets'), { maxAge: '1y', immutable: true }));

  const adminSecret = () => app.get(ConfigService).get<string>('adminJwtSecret');
  app.use(adminPageGate(adminSecret));
  app.use(invoiceGate(adminSecret));
  app.use(customerManagerPages(join(__dirname, '../..')));

  app.use(
    '/upload/static',
    express.static(join(__dirname, '..', 'upload/static'))
  );
  // Serve all upload assets (files/images/invoice) at /upload — front-end and
  // admin reference this prefix without the global 'api' prefix. Registered
  // before init() so it wins over ServeStatic (/api/upload) and the SPA fallback.
  app.use('/upload', express.static(join(__dirname, '..', 'upload')));

  const storefrontIndexPath = join(
    __dirname,
    '..',
    '..',
    'ui',
    'dist',
    'angular-ui',
    'browser',
    'index.html'
  );
  const storefrontPriceScriptFileName = 'storefront-price-english-digits.js';
  const storefrontPriceScriptVersion = createHash('sha256')
    .update(STOREFRONT_PRICE_SCRIPT)
    .digest('hex')
    .slice(0, 12);
  const storefrontPriceScriptTag = `<script src="/${storefrontPriceScriptFileName}?v=${storefrontPriceScriptVersion}" defer></script>`;
  const storefrontSpecialPackageScriptFileName =
    'storefront-special-package.js';
  const storefrontSpecialPackageScriptVersion = createHash('sha256')
    .update(STOREFRONT_SPECIAL_PACKAGE_SCRIPT)
    .digest('hex')
    .slice(0, 12);
  const storefrontSpecialPackageScriptTag = `<script src="/${storefrontSpecialPackageScriptFileName}?v=${storefrontSpecialPackageScriptVersion}" defer></script>`;
  const storefrontAttributionScriptFileName = 'storefront-attribution.js';
  const storefrontAttributionScriptVersion = createHash('sha256')
    .update(STOREFRONT_ATTRIBUTION_SCRIPT)
    .digest('hex')
    .slice(0, 12);
  const storefrontAttributionScriptTag =
    `<script src="/${storefrontAttributionScriptFileName}?v=${storefrontAttributionScriptVersion}" defer></script>`;
  const storefrontProductSectionsScriptFileName =
    'storefront-product-sections.js';
  const storefrontProductSectionsScriptPath = join(
    __dirname,
    '..',
    '..',
    'ui',
    'dist',
    'angular-ui',
    'browser',
    storefrontProductSectionsScriptFileName
  );
  const storefrontProductSectionsScriptVersion = createHash('sha256')
    .update(STOREFRONT_PRODUCT_SECTIONS_SCRIPT)
    .digest('hex')
    .slice(0, 12);
  const storefrontProductSectionsScriptTag = `<script src="/${storefrontProductSectionsScriptFileName}?v=${storefrontProductSectionsScriptVersion}" defer></script>`;
  const storefrontGtmLoaderUrl =
    'https://server.amolbooks.com/tagioo-loader/gtm.js?id=GTM-NNZV54QJ';
  const storefrontGtmNoscriptUrl =
    'https://server.amolbooks.com/tagioo-loader/ns.html?id=GTM-NNZV54QJ';
  const storefrontLocalAnalyticsGuardMarker = 'window.__amolAnalyticsDisabled=';
  const storefrontAnalyticsBlockerMarker =
    'w.__amolTrackingUrlBlocked=blocked;';
  const storefrontLocalAnalyticsGuard = String.raw`<script>(function(w){
    var h=String(w.location.hostname||'').toLowerCase();
    ${storefrontLocalAnalyticsGuardMarker}['localhost','127.0.0.1','::1','[::1]'].indexOf(h)!==-1||h.slice(-18)==='.trycloudflare.com';
    if(!w.__amolAnalyticsDisabled)return;
    function blocked(value){
      try{
        var u=new URL(String(value||''),w.location.href),host=u.hostname.toLowerCase(),path=u.pathname;
        if((u.origin===w.location.origin||host==='apisub.amolbooks.com')&&/^\/api\/(?:gtag|gtm)\//.test(path))return true;
        return /(^|\.)(?:googletagmanager\.com|google-analytics\.com|googleadservices\.com|doubleclick\.net|facebook\.com|facebook\.net|posthog\.com)$/.test(host)||
          host==='server.amolbooks.com'||host==='load.server.amolbooks.com'||host.indexOf('posthog')!==-1||/tagioo-loader/i.test(path);
      }catch(_){return false;}
    }
    w.__amolTrackingUrlBlocked=blocked;
    var noop=function(){};
    w.gtag=noop;
    var fbq=function(){};fbq.callMethod=noop;fbq.queue=[];fbq.loaded=true;fbq.version='2.0';w.fbq=w._fbq=fbq;
    var posthog={__SV:1,init:noop,capture:noop,identify:noop,register:noop,reset:noop,opt_out_capturing:noop};
    w.posthog=typeof Proxy==='function'?new Proxy(posthog,{get:function(target,key){return key in target?target[key]:noop;}}):posthog;
    if(typeof w.fetch==='function'){
      var fetch=w.fetch;
      w.fetch=function(input,init){
        var url=typeof input==='string'?input:input&&input.url;
        if(!blocked(url))return fetch.call(this,input,init);
        var response=typeof w.Response==='function'?new w.Response(null,{status:204}):{ok:true,status:204,json:function(){return Promise.resolve({});},text:function(){return Promise.resolve('');}};
        return Promise.resolve(response);
      };
    }
    if(w.navigator&&typeof w.navigator.sendBeacon==='function'){
      var beacon=w.navigator.sendBeacon.bind(w.navigator);
      w.navigator.sendBeacon=function(url,data){return blocked(url)?true:beacon(url,data);};
    }
    if(w.XMLHttpRequest&&w.XMLHttpRequest.prototype){
      var open=w.XMLHttpRequest.prototype.open;
      w.XMLHttpRequest.prototype.open=function(method,url){
        if(!blocked(url))return open.apply(this,arguments);
        var args=Array.prototype.slice.call(arguments);args[1]='data:application/json,%7B%7D';
        return open.apply(this,args);
      };
    }
    function neutralize(node){
      if(!node||!node.tagName)return node;
      var tag=node.tagName.toLowerCase(),url=node.src||node.href||'';
      if(!blocked(url))return node;
      if(tag==='script')node.src='data:text/javascript,void 0';
      else if(tag==='iframe')node.src='about:blank';
      else if(tag==='img')node.src='data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
      else node.removeAttribute('href');
      return node;
    }
    ['HTMLScriptElement','HTMLIFrameElement','HTMLImageElement'].forEach(function(name){
      var type=w[name],descriptor=type&&Object.getOwnPropertyDescriptor(type.prototype,'src');
      if(!descriptor||!descriptor.get||!descriptor.set)return;
      Object.defineProperty(type.prototype,'src',{configurable:true,enumerable:descriptor.enumerable,get:descriptor.get,set:function(value){
        return descriptor.set.call(this,blocked(value)?(name==='HTMLScriptElement'?'data:text/javascript,void 0':name==='HTMLIFrameElement'?'about:blank':'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='):value);
      }});
    });
    var setAttribute=w.Element&&w.Element.prototype.setAttribute;
    if(setAttribute)w.Element.prototype.setAttribute=function(name,value){
      if((name==='src'||name==='href')&&blocked(value))return setAttribute.call(this,name,this.tagName==='SCRIPT'?'data:text/javascript,void%200':this.tagName==='IFRAME'?'about:blank':'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=');
      return setAttribute.apply(this,arguments);
    };
    var append=w.Node&&w.Node.prototype.appendChild,insert=w.Node&&w.Node.prototype.insertBefore;
    if(append)w.Node.prototype.appendChild=function(node){return append.call(this,neutralize(node));};
    if(insert)w.Node.prototype.insertBefore=function(node,ref){return insert.call(this,neutralize(node),ref);};
  })(window);</script>`;
  const storefrontGtmLocalhostGuardMarker = '/* amol-local-analytics-guard */';
  const legacyStapeGtmLoaderUrlPattern =
    /https:\/\/load\.server\.amolbooks\.com\/2kpblypwe\.js\?8=[^'"\s<]+/g;
  const legacyStapeGtmNoscriptUrlPattern =
    /https:\/\/load\.server\.amolbooks\.com\/ns\.html\?id=GTM-NNZV54QJ/g;
  const legacyStorefrontViewItemMirrorCode =
    'var ec=obj.ecommerce||{},items=toItems(ec),val=cartVal(items);';
  const storefrontViewItemMirrorMarker =
    'var finalViewValue=Number((((ec.detail||{}).custom_data)||{}).value);';
  const storefrontViewItemMirrorCode = `${legacyStorefrontViewItemMirrorCode}
    if(obj.event==='view_item'){
      ${storefrontViewItemMirrorMarker}
      if(isFinite(finalViewValue)&&finalViewValue>=0){
        val=finalViewValue;
        if(items[0])items[0].price=finalViewValue;
      }
    }`;
  const legacyStorefrontStapePushCode = `function _pushStape(obj){
    try{
      var s=stapeOf(obj);s.__stape=true;`;
  const legacyStorefrontStapeDuplicateGuardMarker =
    "var _lastStapeSignature='',_lastStapeAt=0;";
  const legacyStorefrontStapeGuardCode = `${legacyStorefrontStapeDuplicateGuardMarker}
  function _pushStape(obj){
    try{
      var s=stapeOf(obj);s.__stape=true;
      var firstItem=((s.ecommerce||{}).items||[])[0]||{};
      var signature=String(s.event||'')+'|'+String(firstItem.item_id||'')+'|'+String((s.ecommerce||{}).transaction_id||'')+'|'+String((s.ecommerce||{}).value||'');
      var now=Date.now();
      if(signature&&signature===_lastStapeSignature&&now-_lastStapeAt<750)return;
      _lastStapeSignature=signature;
      _lastStapeAt=now;`;
  const storefrontStapeDuplicateGuardMarker =
    'window.__amolStapeDedupWindowMs=5000;';
  const storefrontStapePushCode = `${storefrontStapeDuplicateGuardMarker}
  function _pushStape(obj){
    try{
      var s=stapeOf(obj);s.__stape=true;
      var sec=s.ecommerce||{},mirrorItems=sec.items||[];
      var itemSignature=mirrorItems.map(function(item){return String(item.item_id||'')+':'+String(item.quantity||1);}).join(',');
      var signature=String(s.event||'')+'|'+itemSignature+'|'+String(sec.transaction_id||'')+'|'+String(sec.value||'');
      var now=Date.now();
      var dedupCache=window.__amolStapeDedupCache=window.__amolStapeDedupCache||{};
      if(signature&&dedupCache[signature]&&now-dedupCache[signature]<window.__amolStapeDedupWindowMs)return;
      dedupCache[signature]=now;
      Object.keys(dedupCache).forEach(function(key){if(now-dedupCache[key]>60000)delete dedupCache[key];});
      if(!s.event_id){
        s.event_id=sec.transaction_id
          ?'order_'+String(sec.transaction_id)
          :'amol_'+String(s.event||'event')+'_'+now+'_'+Math.random().toString(36).slice(2,8);
      }`;
  const legacyStorefrontCartValueCode =
    'function cartVal(items){return items.reduce(function(s,i){return s+(i.price||0)*(i.quantity||1);},0);}';
  const storefrontFinalPriceMarker = 'function finalTrackingPrice(p){';
  const storefrontFinalPriceHelpers = `${legacyStorefrontCartValueCode}
  var _trackingPriceById={};
  ${storefrontFinalPriceMarker}
    if(!p)return 0;
    var explicit=Number(p.afterDiscountPrice);
    if(p.afterDiscountPrice!=null&&isFinite(explicit)&&explicit>=0)return explicit;
    var sale=Number(p.salePrice!=null?p.salePrice:p.regularPrice)||0;
    var discount=Number(p.discountAmount)||0;
    var type=Number(p.discountType)||0;
    if(type===1)return Math.max(0,Math.floor(sale-(sale*discount/100)));
    if(type===2)return Math.max(0,Math.floor(sale-discount));
    return Math.max(0,Math.floor(sale));
  }
  function rememberTrackingProduct(p){
    if(!p||p._id==null)return;
    if(p.afterDiscountPrice==null&&p.salePrice==null&&p.regularPrice==null)return;
    _trackingPriceById[String(p._id)]=finalTrackingPrice(p);
  }
  function applyTrackingPrices(items){
    return items.map(function(item){
      var id=String(item.item_id||'');
      if(id&&Object.prototype.hasOwnProperty.call(_trackingPriceById,id)){
        item.price=_trackingPriceById[id];
      }
      return item;
    });
  }`;
  const storefrontCartCheckoutMirrorMarker =
    "if(obj.event==='add_to_cart'||obj.event==='begin_checkout')items=applyTrackingPrices(items);";
  const storefrontCartCheckoutMirrorCode = `var ec=obj.ecommerce||{},items=toItems(ec);${storefrontCartCheckoutMirrorMarker}var val=cartVal(items);`;
  const storefrontProductResponseCacheMarker =
    'if(Array.isArray(d.data))d.data.forEach(rememberTrackingProduct);';
  const legacyStorefrontBeginCheckoutCode = `function pushBeginCheckout(){
    if(_checkoutFired)return;
    var items=getCartItems();
    if(!items.length)return;
    _checkoutFired=true;
    var val=cartVal(items);
    var dl=window.dataLayer;
    dl.push({ecommerce:null});
    dl.push({event:'begin_checkout_stape',ecommerce:{currency:'BDT',value:val,items:items},__stape:true});
  }`;
  const storefrontBeginCheckoutMarker = 'var _checkoutPriceRetryCount=0;';
  const storefrontBeginCheckoutCode = `${storefrontBeginCheckoutMarker}
  function pushBeginCheckout(){
    if(_checkoutFired)return;
    var items=getCartItems();
    if(!items.length)return;
    var val=cartVal(items);
    if(!(val>0)){
      if(_checkoutPriceRetryCount++<40)setTimeout(pushBeginCheckout,150);
      return;
    }
    _checkoutPriceRetryCount=0;
    _checkoutFired=true;
    var dl=window.dataLayer;
    dl.push({ecommerce:null});
    dl.push({event:'begin_checkout_stape',ecommerce:{currency:'BDT',value:val,items:items},__stape:true});
  }`;
  const storefrontBeginCheckoutPushCode =
    "dl.push({event:'begin_checkout_stape',ecommerce:{currency:'BDT',value:val,items:items},__stape:true});";
  const storefrontClarityBeginCheckoutMarker = '/* amol-clarity-begin-checkout */';
  // Clarity's queue stub is safe before its tag loads; queued events replay on start.
  const storefrontClarityBeginCheckoutCode = `${storefrontBeginCheckoutPushCode}
    ${storefrontClarityBeginCheckoutMarker}
    try{window.clarity=window.clarity||function(){(window.clarity.q=window.clarity.q||[]).push(arguments);};window.clarity('event','begin_checkout');}catch(e){}`;
  const storefrontBeginCheckoutCustomerMarker = '/* amol-checkout-customer */';
  // A returning customer's saved hashes ride on begin_checkout (meta-match-data.html).
  const storefrontBeginCheckoutCustomerCode = `var _beginCheckoutMessage={event:'begin_checkout_stape',ecommerce:{currency:'BDT',value:val,items:items},__stape:true};${storefrontBeginCheckoutCustomerMarker}
    if(typeof window.__amolPushWithCustomer==='function')window.__amolPushWithCustomer(_beginCheckoutMessage);else dl.push(_beginCheckoutMessage);`;
  const storefrontSharedCartStateMarker = '/* ── Shared cart state ── */';
  const storefrontTrackingApiMarker = '/* amol-tracking-api */';
  // Read-only cart/price access for gtm-snippets/commerce-events.html; tracking state stays private.
  const storefrontTrackingApiCode = `${storefrontTrackingApiMarker}
  window.__amolTracking={
    cartItems:function(){return getCartItems().map(function(item){return Object.assign({},item);});},
    priceOf:function(id){id=String(id||'');return Object.prototype.hasOwnProperty.call(_trackingPriceById,id)?_trackingPriceById[id]:null;},
    finalPrice:finalTrackingPrice
  };
  ${storefrontSharedCartStateMarker}`;
  const legacyStorefrontSuccessfulResponseCode = 'if(!d||!d.success)return;';
  const storefrontSuccessfulResponseCode = `${legacyStorefrontSuccessfulResponseCode}
        ${storefrontProductResponseCacheMarker}
        else if(d.data&&typeof d.data==='object'){
          rememberTrackingProduct(d.data);
          if(d.data.product&&typeof d.data.product==='object')rememberTrackingProduct(d.data.product);
        }`;
  const legacyStorefrontAddToCartPriceCode =
    'atcItem.price=atcP.salePrice||atcP.regularPrice||0;';
  const storefrontAddToCartPriceCode =
    'rememberTrackingProduct(atcP);atcItem.price=finalTrackingPrice(atcP);';
  const legacyStorefrontCartAddedUiDispatch =
    "if(obj.event==='add_to_cart')try{window.dispatchEvent(new CustomEvent('amol-cart-added'));}catch(e2){}";
  const storefrontCartAddedUiDispatch =
    "if(obj.event==='add_to_cart'&&!window.__amolCartUiEventHandled)try{window.dispatchEvent(new CustomEvent('amol-cart-added'));}catch(e2){}";
  const legacyStorefrontLoggedInCartPriceCode =
    "items.push({item_id:String(p._id||''),item_name:p.name||'',price:p.salePrice||p.regularPrice||0,quantity:i.selectedQty||1});";
  const storefrontLoggedInCartPriceCode =
    "rememberTrackingProduct(p);items.push({item_id:String(p._id||''),item_name:p.name||'',price:finalTrackingPrice(p),quantity:i.selectedQty||1});";
  const legacyStorefrontGuestProductMapCode =
    'd.data.forEach(function(p){if(p&&p._id)prodMap[String(p._id)]=p;});';
  const storefrontGuestProductMapCode =
    'd.data.forEach(function(p){if(p&&p._id){rememberTrackingProduct(p);prodMap[String(p._id)]=p;}});';
  const legacyStorefrontGuestCartPriceCode =
    "items2.push({item_id:id,item_name:p?p.name||'':'',price:p?p.salePrice||p.regularPrice||0:0,quantity:i.selectedQty||1});";
  const storefrontGuestCartPriceCode =
    "items2.push({item_id:id,item_name:p?p.name||'':'',price:p?finalTrackingPrice(p):0,quantity:i.selectedQty||1});";
  const legacyStorefrontViewCartCode = `function pushViewCart(){
    var now=Date.now();
    if(now-_vcLast<2000)return;
    var items=getCartItems();
    if(!items.length)return;
    _vcLast=now;
    var val=cartVal(items);
    var dl=window.dataLayer;
    dl.push({ecommerce:null});
    dl.push({event:'view_cart_stape',ecommerce:{currency:'BDT',value:val,items:items},__stape:true});
  }`;
  const storefrontViewCartCode = `function pushViewCart(){
    if(window.__amolCartViewTracked)return;
    var now=Date.now();
    if(now-_vcLast<2000)return;
    var items=getCartItems();
    if(!items.length)return;
    var val=cartVal(items);
    if(!(val>0))return;
    _vcLast=now;
    window.__amolCartViewTracked=true;
    var dl=window.dataLayer;
    dl.push({ecommerce:null});
    dl.push({event:'view_cart',ecommerce:{currency:'BDT',value:val,items:items}});
  }`;
  const legacyStorefrontGtmBootstrapCode = `window.addEventListener('load', function () { setTimeout(function () {
    function loadGtm() {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({'gtm.start': new Date().getTime(), event: 'gtm.js'});
      var s = document.createElement('script');
      s.async = true;
      s.src = '${storefrontGtmLoaderUrl}';
      document.head.appendChild(s);
    }
    var normalizer = document.createElement('script');
    normalizer.src = 'dl-normalize.js';
    normalizer.defer = true;
    normalizer.onload = loadGtm;
    document.head.appendChild(normalizer);
  }, 10000); });`;
  const storefrontGtmBootstrapMarker =
    'window.__amolGtmBootstrapScheduled=true;';
  const storefrontGtmBootstrapCode = `(function(){
    if(window.__amolGtmBootstrapScheduled)return;
    ${storefrontGtmBootstrapMarker}
    function loadGtm(){
      if(window.__amolGtmLoading||window.__amolGtmReady)return;
      window.__amolGtmLoading=true;
      window.dataLayer=window.dataLayer||[];
      var normalizer=document.createElement('script');
      normalizer.src='dl-normalize.js';
      normalizer.defer=true;
      var containerStarted=false;
      var loadContainer=function(){
        if(containerStarted)return;
        containerStarted=true;
        window.dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});
        var s=document.createElement('script');
        s.async=true;
        s.src='${storefrontGtmLoaderUrl}';
        s.onload=function(){
          window.__amolGtmReady=true;
          window.__amolGtmLoading=false;
          window.dispatchEvent(new CustomEvent('amol-gtm-ready'));
        };
        s.onerror=function(){window.__amolGtmLoading=false;};
        document.head.appendChild(s);
      };
      normalizer.onload=loadContainer;
      // The normalizer improves the data model but must never become a single
      // point of failure for GA4/Meta. A missing or blocked optional asset used
      // to prevent the Tagioo container from loading at all.
      normalizer.onerror=loadContainer;
      document.head.appendChild(normalizer);
      setTimeout(loadContainer,1500);
    }
    if(window.location.pathname.indexOf('order-success')!==-1){
      loadGtm();
    }else{
      // Deferred until after first paint, but no longer on a 10s timer. That
      // timer meant the single DOM-Ready page_view landed on whichever route
      // the visitor had already navigated to, not the page they arrived on —
      // and a visitor who left inside 10s was never counted at all. Load at
      // window load, or at the first interaction if that happens sooner.
      var started=false;
      var start=function(){if(started)return;started=true;loadGtm();};
      if(document.readyState==='complete'){start();}
      else{window.addEventListener('load',start);}
      var wake=['pointerdown','keydown','touchstart'];
      for(var w=0;w<wake.length;w++){
        window.addEventListener(wake[w],start,{once:true,passive:true});
      }
    }
  })();`;
  const storefrontPendingPurchaseHelperMarker =
    'window.__amolFlushPendingPurchase=function(){';
  const legacyStorefrontPendingPurchasePushCode = `var payload=window.__amolEnsurePurchaseExternalId(JSON.parse(raw));
      window.dataLayer=window.dataLayer||[];
      window.dataLayer.push({ecommerce:null});
      window.dataLayer.push(payload);
      sessionStorage.removeItem('_pendingPurchase');`;
  const storefrontServerAuthoritativePurchaseMarker =
    'window.__amolPurchaseDeliveredServerSide=true;';
  const storefrontPendingPurchaseClearCode = `var payload=window.__amolEnsurePurchaseExternalId(JSON.parse(raw));
      ${storefrontServerAuthoritativePurchaseMarker}
      sessionStorage.removeItem('_pendingPurchase');`;
  const storefrontStablePurchaseEventMarker =
    'window.__amolPurchaseUsesStableEventId=true;';
  const storefrontPendingPurchasePushCode = `var payload=window.__amolEnsurePurchaseExternalId(JSON.parse(raw));
      ${storefrontStablePurchaseEventMarker}
      window.dataLayer=window.dataLayer||[];
      window.dataLayer.push({ecommerce:null});
      window.dataLayer.push(payload);
      sessionStorage.removeItem('_pendingPurchase');`;
  // One-word names: the purchase handler copied the first name into last_name,
  // so Meta received ln = fn. Leave last_name unset, as the server event does.
  const legacyStorefrontPurchaseLastNameCode =
    "ud.last_name=(parts.length>1?parts.slice(1).join(' '):parts[0]).toLowerCase();";
  const storefrontPurchaseLastNameCode =
    "if(parts.length>1)ud.last_name=parts.slice(1).join(' ').toLowerCase();";
  // The thank-you script searches the whole page. Its WhatsApp button went
  // beside the first "দেখুন" control, now the header's guest-orders link, and
  // pushed the category menu out of view; its confirmation text replaced the
  // header ticker, which mentions ডেলিভারি. Search only the thank-you card.
  const storefrontThankYouScopeFixes: Array<[string, string]> = [
    [
      "var hs = document.querySelectorAll('h1,h2,h3,h4');",
      "var hs = document.querySelectorAll('app-order-success h1,app-order-success h2,app-order-success h3,app-order-success h4');",
    ],
    [
      "var all = document.querySelectorAll('p,div,span,h5,h6');",
      "var all = document.querySelectorAll('app-order-success p,app-order-success div,app-order-success span,app-order-success h5,app-order-success h6');",
    ],
    [
      "var all = document.querySelectorAll('p,div,span');",
      "var all = document.querySelectorAll('app-order-success p,app-order-success div,app-order-success span');",
    ],
    [
      "var bs = document.querySelectorAll('button,a'), cta = null;",
      "var bs = document.querySelectorAll('app-order-success .action-buttons button'), cta = null;",
    ],
  ];
  const storefrontPurchaseExternalIdHelperMarker =
    'window.__amolEnsurePurchaseExternalId=function(payload){';
  const storefrontPurchaseExternalIdHelper = `
  window.__amolEnsurePurchaseExternalId=function(payload){
    if(!payload||typeof payload!=='object')return payload;
    var transactionId=payload.ecommerce&&payload.ecommerce.transaction_id;
    if(transactionId&&!payload.event_id)payload.event_id='order_'+String(transactionId);
    payload.user_data=payload.user_data||{};
    if(payload.user_data.customer_id)return payload;
    try{
      var key='amol_analytics_anonymous_id';
      var id=localStorage.getItem(key);
      if(!id){
        id=window.crypto&&typeof window.crypto.randomUUID==='function'
          ?window.crypto.randomUUID()
          :'anon-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12);
        localStorage.setItem(key,id);
      }
      payload.user_data.customer_id=id;
    }catch(e){}
    return payload;
  };
`;
  const storefrontPendingPurchaseHelper = `
${storefrontPurchaseExternalIdHelper}
  window.__amolFlushPendingPurchase=function(){
    if(!window.__amolGtmReady)return false;
    var raw;
    try{raw=sessionStorage.getItem('_pendingPurchase');}catch(e){return false;}
    if(!raw)return true;
    try{
      ${storefrontPendingPurchasePushCode}
      return true;
    }catch(e){return false;}
  };
  window.addEventListener('amol-gtm-ready',function(){window.__amolFlushPendingPurchase();});

`;
  const storefrontHistoryPurchaseCode =
    "var _pp=sessionStorage.getItem('_pendingPurchase');\n          if(_pp){try{var _pd=JSON.parse(_pp);window.dataLayer.push({ecommerce:null});window.dataLayer.push(_pd);sessionStorage.removeItem('_pendingPurchase');}catch(e){}}";
  const storefrontDOMContentPurchaseCode =
    "var _pp2=sessionStorage.getItem('_pendingPurchase');\n      if(_pp2){try{var _pd2=JSON.parse(_pp2);window.dataLayer.push({ecommerce:null});window.dataLayer.push(_pd2);sessionStorage.removeItem('_pendingPurchase');}catch(e){}}";
  const storefrontHistoryMarker = '  /* ── history.pushState: SPA nav ── */';
  const adminIncompleteOrderEditorScriptFileName = 'incomplete-order-editor.js';
  const legacyStorefrontPriceScriptTagPattern =
    /\s*<script src="\/storefront-price-english-digits\.js(?:\?v=[^"]*)?" defer><\/script>/g;
  const legacyStorefrontSpecialPackageScriptTagPattern =
    /\s*<script src="\/storefront-special-package\.js(?:\?v=[^"]*)?" defer><\/script>/g;
  const legacyStorefrontAttributionScriptTagPattern =
    /\s*<script src="\/storefront-attribution\.js(?:\?v=[^"]*)?" defer><\/script>/g;
  const legacyStorefrontProductSectionsScriptTagPattern =
    /\s*<script src="\/storefront-product-sections\.js(?:\?v=[^"]*)?" defer><\/script>/g;
  // Old inline script that appended a "শুধুই আপনার জন্য" / "11 হাজার পাঠক ..." book grid
  // (#__shudhui-section) to book pages; when the page was not ready it landed under the footer.
  // Owner, 2026-11-13: "remove this part". Strip it from the page.
  const legacyShudhuiSectionScriptPattern =
    /\s*<script>\s*\(function\(\)\{\s*var TAG_ID='[0-9a-f]+';\s*var API='[^']*';\s*var TAG_API='[^']*';\s*var SECTION_ID='__shudhui-section';[\s\S]*?<\/script>/g;
  const staticAssetPattern =
    /\.(js|css|map|json|xml|txt|ico|svg|png|jpg|jpeg|gif|webp|woff2?|ttf|eot)$/i;
  const storefrontSnippetFiles = [
    // Local preview only: the storefront's live-API calls go to this machine's API (first, before
    // anything calls out). Does nothing on amolbooks.com.
    'local-api-only.html',
    // Author / book addresses with ( or ) open blank in the storefront's router: rewrite them first.
    'bracket-paths.html',
    // Icons drawn inline (generated by scripts/build-storefront-icons.cjs), not after the icon font.
    'storefront-icons.html',
    'meta-match-data.html',
    'header-stability.html',
    // After header-stability.html: restyles the header that one keeps steady.
    'header-redesign.html',
    'password-reset-security.html',
    'google-auth.html',
    'customer-account-mobile.html',
    'review-reliability.html',
    'catalogue-local-requests.html',
    'cart-page-navigation.html',
    'gift-checkout.html',
    'abdullah-jahangir-books.html',
    'collection-jahangir-polish.html',
    'sahabi-series.html',
    'seerat-sunnah.html',
    'product-detail-polish.html',
    'dua-book-landing.html',
    'dua-rukaiyah-offer.html',
    'amol-bissokosh-landing.html',
    'poro-series.html',
    'author-books-grid.html',
    'publisher-banner.html',
    'cart-best-sellers.html',
    'product-review-video.html',
    'product-featured-videos.html',
    'product-orthonity-videos.html',
    'blog-reading.html',
    'book-gift-card.html',
    'homepage-redesign.html',
    'special-package-shelves.html',
    'package-free-delivery.html',
    // After package-free-delivery.html: both hook the app's chunk loading.
    'book-pair-offer.html',
    'guest-orders.html',
    // WhatsApp review link (/rate/<token>) → review page inside the storefront; loads only there.
    'order-review-loader.html',
    // Customer dashboard on /account pages (menu, overview, orders, reviews); loads only there.
    'customer-dashboard-loader.html',
    // "Order updates will come on WhatsApp" at checkout, only while WhatsApp messages are on.
    'checkout-whatsapp-note.html',
    // District picker at checkout: OFF for now (owner, 2026-11-16: the box and the locked delivery
    // choice were friction). The customer picks inside / outside Dhaka as before; the API reads the
    // place from the typed address and sets the order's charge (DeliveryZoneService.forOrder), and
    // the thank-you page shows the final total (order-success-summary.html). To bring the box
    // back, list 'checkout-location-loader.html' here again.
    // Thank-you page: the order's books, delivery charge and total.
    'order-success-summary.html',
    'commerce-events.html',
    'mobile-browsing.html',
    // Tidies autofilled +880 numbers in the checkout phone box (the box used to cut them).
    'checkout-phone.html',
    // Phones: sticky "অর্ডার কনফার্ম করুন" bar on the checkout while scrolling down.
    'checkout-sticky-confirm.html',
    // EPS online payment: checkout label, paid note on the thank-you page, "not paid" page.
    'checkout-payment.html',
    'pagespeed-accessibility.html',
    'pagespeed-runtime.html',
  ];
  const storefrontSnippetsPattern =
    /<!-- amol-storefront-snippets:start -->[\s\S]*?<!-- amol-storefront-snippets:end -->/g;

  function isLocalStorefrontHost(hostname: string) {
    if (process.env.PRODUCTION_BUILD === 'true') return false;
    const host = String(hostname || '').toLowerCase();
    return (
      ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host) ||
      /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host) ||
      host.endsWith('.trycloudflare.com')
    );
  }

  function injectStorefrontSnippets(indexHtml: string) {
    const snippets = storefrontSnippetFiles
      .map((file) =>
        readFileSync(join(__dirname, '..', '..', 'gtm-snippets', file), 'utf8')
      )
      .join('');
    const block = `<!-- amol-storefront-snippets:start -->${snippets}<!-- amol-storefront-snippets:end -->`;
    const cleanedHtml = optimizeStorefrontHtml(indexHtml).replace(storefrontSnippetsPattern, '');
    return cleanedHtml.includes('</head>')
      ? cleanedHtml.replace('</head>', `${block}</head>`)
      : `${block}${cleanedHtml}`;
  }
  function replaceStorefrontTrackingLoader(indexHtml: string) {
    const trackingHtml = indexHtml
      .replace(legacyStapeGtmLoaderUrlPattern, storefrontGtmLoaderUrl)
      .replace(legacyStapeGtmNoscriptUrlPattern, storefrontGtmNoscriptUrl)
      .replace(
        '<!-- GTM/Stape loads after first paint. -->',
        '<!-- GTM/Tagioo loads after first paint. -->'
      );

    // The legacy COD fallback must not interrupt a slower online gateway request.
    let patchedTrackingHtml = trackingHtml.replace(
      "if(successId&&window.location.pathname.indexOf('/checkout')===0",
      "if(req&&req.paymentType==='cash_on_delivery'&&successId&&window.location.pathname.indexOf('/checkout')===0"
    );
    if (!patchedTrackingHtml.includes(storefrontAnalyticsBlockerMarker)) {
      patchedTrackingHtml = patchedTrackingHtml.includes(
        storefrontLocalAnalyticsGuardMarker
      )
        ? patchedTrackingHtml.replace(
            /<script>window\.__amolAnalyticsDisabled=.*?<\/script>/,
            storefrontLocalAnalyticsGuard
          )
        : patchedTrackingHtml.replace(
            '<head>',
            `<head>${storefrontLocalAnalyticsGuard}`
          );
    }
    // Local preview must not send the storefront's Meta calls to the live API either.
    patchedTrackingHtml = patchedTrackingHtml.replace(
      "if(u.origin===w.location.origin&&/^\\/api\\/(?:gtag|gtm)\\//.test(path))return true;",
      "if((u.origin===w.location.origin||host==='apisub.amolbooks.com')&&/^\\/api\\/(?:gtag|gtm)\\//.test(path))return true;"
    );
    if (!patchedTrackingHtml.includes(storefrontGtmLocalhostGuardMarker)) {
      patchedTrackingHtml = patchedTrackingHtml.replace(
        '(function(){\n    if(window.__amolGtmBootstrapScheduled)return;',
        `(function(){\n    if(window.__amolAnalyticsDisabled)return;\n    ${storefrontGtmLocalhostGuardMarker}\n    if(window.__amolGtmBootstrapScheduled)return;`
      );
    }
    if (!patchedTrackingHtml.includes('amol-google-ads-localhost-guard')) {
      patchedTrackingHtml = patchedTrackingHtml.replace(
        "window.addEventListener('load', function () {\n    setTimeout(function () {\n      var s = document.createElement('script');\n      s.async = true;\n      s.src = 'https://www.googletagmanager.com/gtag/js?id=AW-18176858056';",
        "window.addEventListener('load', function () {\n    if (window.__amolAnalyticsDisabled) return;\n    /* amol-google-ads-localhost-guard */\n    setTimeout(function () {\n      var s = document.createElement('script');\n      s.async = true;\n      s.src = 'https://www.googletagmanager.com/gtag/js?id=AW-18176858056';"
      );
    }
    if (!patchedTrackingHtml.includes('amol-posthog-localhost-guard')) {
      patchedTrackingHtml = patchedTrackingHtml.replace(
        "<!-- PostHog Analytics loads after first paint. -->\n  <script>\n  window.addEventListener('load', function () { setTimeout(function () {",
        "<!-- PostHog Analytics loads after first paint. -->\n  <script>\n  window.addEventListener('load', function () {\n    if (window.__amolAnalyticsDisabled) return;\n    /* amol-posthog-localhost-guard */\n    setTimeout(function () {"
      );
    }
    if (!patchedTrackingHtml.includes(storefrontStapeDuplicateGuardMarker)) {
      patchedTrackingHtml = patchedTrackingHtml.includes(
        legacyStorefrontStapeDuplicateGuardMarker
      )
        ? patchedTrackingHtml.replace(
            legacyStorefrontStapeGuardCode,
            storefrontStapePushCode
          )
        : patchedTrackingHtml.replace(
            legacyStorefrontStapePushCode,
            storefrontStapePushCode
          );
    }
    if (!patchedTrackingHtml.includes(storefrontViewItemMirrorMarker)) {
      patchedTrackingHtml = patchedTrackingHtml.replace(
        legacyStorefrontViewItemMirrorCode,
        storefrontViewItemMirrorCode
      );
    }
    if (!patchedTrackingHtml.includes(storefrontFinalPriceMarker)) {
      patchedTrackingHtml = patchedTrackingHtml.replace(
        legacyStorefrontCartValueCode,
        storefrontFinalPriceHelpers
      );
    }
    if (!patchedTrackingHtml.includes(storefrontCartCheckoutMirrorMarker)) {
      patchedTrackingHtml = patchedTrackingHtml.replace(
        legacyStorefrontViewItemMirrorCode,
        storefrontCartCheckoutMirrorCode
      );
    }
    if (!patchedTrackingHtml.includes(storefrontProductResponseCacheMarker)) {
      patchedTrackingHtml = patchedTrackingHtml.replace(
        legacyStorefrontSuccessfulResponseCode,
        storefrontSuccessfulResponseCode
      );
    }
    if (!patchedTrackingHtml.includes(storefrontBeginCheckoutMarker)) {
      patchedTrackingHtml = patchedTrackingHtml.replace(
        legacyStorefrontBeginCheckoutCode,
        storefrontBeginCheckoutCode
      );
    }
    if (!patchedTrackingHtml.includes(storefrontTrackingApiMarker)) {
      patchedTrackingHtml = patchedTrackingHtml.replace(
        storefrontSharedCartStateMarker,
        storefrontTrackingApiCode
      );
    }
    if (!patchedTrackingHtml.includes(storefrontClarityBeginCheckoutMarker)) {
      patchedTrackingHtml = patchedTrackingHtml.replace(
        storefrontBeginCheckoutPushCode,
        storefrontClarityBeginCheckoutCode
      );
    }
    if (!patchedTrackingHtml.includes(storefrontBeginCheckoutCustomerMarker)) {
      patchedTrackingHtml = patchedTrackingHtml.replace(
        storefrontBeginCheckoutPushCode,
        storefrontBeginCheckoutCustomerCode
      );
    }
    patchedTrackingHtml = patchViewCartPrices(patchedTrackingHtml);
    patchedTrackingHtml = patchTrackingListPrices(patchedTrackingHtml);
    patchedTrackingHtml = patchedTrackingHtml
      .replace(legacyStorefrontAddToCartPriceCode, storefrontAddToCartPriceCode)
      .replace(
        legacyStorefrontCartAddedUiDispatch,
        storefrontCartAddedUiDispatch
      )
      .replace(
        legacyStorefrontLoggedInCartPriceCode,
        storefrontLoggedInCartPriceCode
      )
      .replace(
        legacyStorefrontGuestProductMapCode,
        storefrontGuestProductMapCode
      )
      .replace(
        legacyStorefrontGuestCartPriceCode,
        storefrontGuestCartPriceCode
      )
      .replace(legacyStorefrontViewCartCode, storefrontViewCartCode)
      .replace(
        legacyStorefrontPurchaseLastNameCode,
        storefrontPurchaseLastNameCode
      );
    for (const [legacy, scoped] of storefrontThankYouScopeFixes) {
      patchedTrackingHtml = patchedTrackingHtml.replace(legacy, scoped);
    }
    if (!patchedTrackingHtml.includes(storefrontGtmBootstrapMarker)) {
      patchedTrackingHtml = patchedTrackingHtml.replace(
        legacyStorefrontGtmBootstrapCode,
        storefrontGtmBootstrapCode
      );
    }
    if (!patchedTrackingHtml.includes(storefrontPendingPurchaseHelperMarker)) {
      patchedTrackingHtml = patchedTrackingHtml
        .replace(
          storefrontHistoryMarker,
          storefrontPendingPurchaseHelper + storefrontHistoryMarker
        )
        .replace(
          storefrontHistoryPurchaseCode,
          'window.__amolFlushPendingPurchase();'
        )
        .replace(
          storefrontDOMContentPurchaseCode,
          'window.__amolFlushPendingPurchase();'
        );
    }
    if (
      !patchedTrackingHtml.includes(storefrontPurchaseExternalIdHelperMarker)
    ) {
      patchedTrackingHtml = patchedTrackingHtml
        .replace(
          storefrontPendingPurchaseHelperMarker,
          storefrontPurchaseExternalIdHelper +
            storefrontPendingPurchaseHelperMarker
        )
        .replace(
          'var payload=JSON.parse(raw);',
          'var payload=window.__amolEnsurePurchaseExternalId(JSON.parse(raw));'
        );
    }
    if (!patchedTrackingHtml.includes(storefrontStablePurchaseEventMarker)) {
      patchedTrackingHtml = patchedTrackingHtml
        .replace(
          storefrontPendingPurchaseClearCode,
          storefrontPendingPurchasePushCode
        )
        .replace(
          legacyStorefrontPendingPurchasePushCode,
          storefrontPendingPurchasePushCode
        );
    }
    return patchedTrackingHtml;
  }

  function installStaticStorefrontPatch() {
    try {
      const storefrontScriptPath = join(
        __dirname,
        '..',
        '..',
        'ui',
        'dist',
        'angular-ui',
        'browser',
        storefrontPriceScriptFileName
      );
      writeFileSync(storefrontScriptPath, STOREFRONT_PRICE_SCRIPT, 'utf8');
      const storefrontSpecialPackageScriptPath = join(
        __dirname,
        '..',
        '..',
        'ui',
        'dist',
        'angular-ui',
        'browser',
        storefrontSpecialPackageScriptFileName
      );
      writeFileSync(
        storefrontSpecialPackageScriptPath,
        STOREFRONT_SPECIAL_PACKAGE_SCRIPT,
        'utf8'
      );
      const storefrontAttributionScriptPath = join(
        __dirname,
        '..',
        '..',
        'ui',
        'dist',
        'angular-ui',
        'browser',
        storefrontAttributionScriptFileName
      );
      writeFileSync(
        storefrontAttributionScriptPath,
        STOREFRONT_ATTRIBUTION_SCRIPT,
        'utf8'
      );
      writeFileSync(
        storefrontProductSectionsScriptPath,
        STOREFRONT_PRODUCT_SECTIONS_SCRIPT,
        'utf8'
      );

      const indexHtml = readFileSync(storefrontIndexPath, 'utf8');
      const cleanedHtml = injectStorefrontSnippets(
        replaceStorefrontTrackingLoader(indexHtml)
          .replace(legacyStorefrontPriceScriptTagPattern, '')
          .replace(legacyStorefrontSpecialPackageScriptTagPattern, '')
          .replace(legacyStorefrontAttributionScriptTagPattern, '')
          .replace(legacyStorefrontProductSectionsScriptTagPattern, '')
          .replace(legacyShudhuiSectionScriptPattern, '')
      );
      const storefrontPatchScriptTags =
        storefrontAttributionScriptTag +
        storefrontPriceScriptTag +
        storefrontSpecialPackageScriptTag +
        storefrontProductSectionsScriptTag;
      const patchedHtml = cleanedHtml.includes('</body>')
        ? cleanedHtml.replace('</body>', `${storefrontPatchScriptTags}</body>`)
        : `${cleanedHtml}${storefrontPatchScriptTags}`;

      if (patchedHtml !== indexHtml) {
        writeFileSync(storefrontIndexPath, patchedHtml, 'utf8');
      }
      patchStorefrontTranslations();
      logger.log('Static storefront patch installed');
    } catch (error) {
      logger.warn(`Static storefront patch skipped: ${error.message}`);
    }
  }

  // The compiled storefront's Bengali texts call the wishlist "উপহার তালিকা" (gift list); the shop
  // calls it উইশলিস্ট (owner, 2026-11-14: "fix the wishlist wording"). Rewrite those texts in the
  // served translation file, like index.html above. Only wishlist texts change; "ফ্রি উপহার" etc. stay.
  function patchStorefrontTranslations() {
    try {
      rewriteWishlistTexts();
    } catch (error) {
      logger.warn(`Storefront translation patch skipped: ${error.message}`);
    }
  }
  function rewriteWishlistTexts() {
    const bnPath = join(__dirname, '..', '..', 'ui', 'dist', 'angular-ui', 'browser', 'assets', 'i18n', 'bn.json');
    const original = readFileSync(bnPath, 'utf8');
    const data = JSON.parse(original);
    const ln = data && data.ln;
    if (!ln || typeof ln !== 'object') return;
    const byKey: Record<string, string> = {
      WishList: 'উইশলিস্ট',
      Wishlist: 'উইশলিস্ট',
      MyWishlist: 'উইশলিস্ট',
      Wishlist1: 'উইশলিস্টে রাখুন',
      AddtoWish: 'উইশলিস্টে রাখুন',
      wishlistSuccessfully: 'উইশলিস্টে যোগ হয়েছে',
      WishlistSuccessfull: 'উইশলিস্টে যোগ হয়েছে',
      RemovedSuccessfull: 'উইশলিস্ট থেকে সরানো হয়েছে',
      YourWishlist1: 'আপনার উইশলিস্টে',
      YourWishlist2: 'টি বই আছে',
    };
    for (const [key, text] of Object.entries(byKey)) {
      if (typeof ln[key] === 'string') ln[key] = text;
    }
    for (const [key, value] of Object.entries(ln)) {
      if (typeof value === 'string' && value.includes('উপহার তালিকা')) {
        // য় is stored either as one character or as য + nukta; match both.
        ln[key] = value.replace(/উপহার তালিকা(?:\u09DF|\u09AF\u09BC)/g, 'উইশলিস্টে').replace(/উপহার তালিকা/g, 'উইশলিস্ট');
      }
    }
    // Keep the file's own layout (indented or one line, line endings), so only the texts change.
    const indent = /^\{\s*\n( +)"/.exec(original);
    const eol = original.includes('\r\n') ? '\r\n' : '\n';
    const patched = JSON.stringify(data, null, indent ? indent[1].length : undefined).replace(/\n/g, eol) +
      (original.endsWith('\n') ? eol : '');
    if (patched !== original) writeFileSync(bnPath, patched, 'utf8');
  }

  function sendStorefrontIndex(
    req: express.Request,
    res: express.Response
  ) {
    try {
      const indexHtml = readFileSync(storefrontIndexPath, 'utf8');
      const cleanedHtml = injectStorefrontSnippets(
        replaceStorefrontTrackingLoader(indexHtml)
          .replace(legacyStorefrontPriceScriptTagPattern, '')
          .replace(legacyStorefrontSpecialPackageScriptTagPattern, '')
          .replace(legacyStorefrontAttributionScriptTagPattern, '')
          .replace(legacyStorefrontProductSectionsScriptTagPattern, '')
          .replace(legacyShudhuiSectionScriptPattern, '')
      );
      const storefrontPatchScriptTags =
        storefrontAttributionScriptTag +
        storefrontPriceScriptTag +
        storefrontSpecialPackageScriptTag +
        storefrontProductSectionsScriptTag;
      const html = cleanedHtml.includes('</body>')
        ? cleanedHtml.replace('</body>', `${storefrontPatchScriptTags}</body>`)
        : `${cleanedHtml}${storefrontPatchScriptTags}`;
      const responseHtml = isLocalStorefrontHost(req.hostname)
        ? html.replace(
            `<noscript><iframe src="${storefrontGtmNoscriptUrl}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>`,
            ''
          )
        : html;
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.type('html').send(storefrontSeoHtml(req, responseHtml));
    } catch (error) {
      res.sendFile(storefrontIndexPath);
    }
  }

  // Author pages have no nginx route of their own: give them the same SEO document as
  // /api/storefront-document, or the plain storefront when the author is unknown.
  let storefrontDocuments: StorefrontDocumentService | null = null;
  function sendAuthorDocument(
    req: express.Request,
    res: express.Response,
    encodedSlug: string
  ) {
    const fallback = () => {
      if (!res.headersSent) sendStorefrontIndex(req, res);
    };
    try {
      const slug = decodeURIComponent(encodedSlug);
      storefrontDocuments =
        storefrontDocuments || app.get(StorefrontDocumentService);
      storefrontDocuments
        .send(`author-list/author-details/${slug}`, res, {}, fallback)
        .catch(fallback);
    } catch (_error) {
      fallback();
    }
  }

  installStaticStorefrontPatch();

  const httpAdapter = app.getHttpAdapter().getInstance() as express.Express;
  httpAdapter.get(
    `/${storefrontAttributionScriptFileName}`,
    (_req: express.Request, res: express.Response) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.type('application/javascript').send(STOREFRONT_ATTRIBUTION_SCRIPT);
    }
  );
  httpAdapter.get(
    `/${storefrontPriceScriptFileName}`,
    (_req: express.Request, res: express.Response) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.type('application/javascript').send(STOREFRONT_PRICE_SCRIPT);
    }
  );
  httpAdapter.get(
    `/${storefrontSpecialPackageScriptFileName}`,
    (_req: express.Request, res: express.Response) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res
        .type('application/javascript')
        .send(STOREFRONT_SPECIAL_PACKAGE_SCRIPT);
    }
  );
  httpAdapter.get(
    `/${storefrontProductSectionsScriptFileName}`,
    (_req: express.Request, res: express.Response) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      try {
        res
          .type('application/javascript')
          .send(readFileSync(storefrontProductSectionsScriptPath, 'utf8'));
      } catch (_error) {
        res
          .type('application/javascript')
          .send(STOREFRONT_PRODUCT_SECTIONS_SCRIPT);
      }
    }
  );
  httpAdapter.get(
    `/${adminIncompleteOrderEditorScriptFileName}`,
    (_req: express.Request, res: express.Response) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res
        .type('application/javascript')
        .send(ADMIN_INCOMPLETE_ORDER_EDITOR_SCRIPT);
    }
  );

  // Serve injected storefront HTML before ServeStaticModule can serve the SPA.
  // This keeps ui/dist untouched while making the local storefront change apply.
  httpAdapter.use(
    (
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      const accept = String(req.headers.accept || '');
      const path = req.path || '';
      if (
        req.method !== 'GET' ||
        !accept.includes('text/html') ||
        path.startsWith('/api') ||
        path.startsWith('/upload') ||
        path.startsWith('/invoice') ||
        path === '/storefront-price-english-digits.js' ||
        path === '/storefront-special-package.js' ||
        path === '/storefront-attribution.js' ||
        path === '/storefront-product-sections.js' ||
        path === '/incomplete-order-editor.js' ||
        staticAssetPattern.test(path)
      ) {
        return next();
      }
      if (path === '/product-list' && req.query.collection === 'dua-bishwokosh') {
        storefrontDocuments = storefrontDocuments || app.get(StorefrontDocumentService);
        return storefrontDocuments.send('product-list', res, req.query).catch(next);
      }
      if (/^\/sahabi-series\/?$/.test(path)) {
        storefrontDocuments = storefrontDocuments || app.get(StorefrontDocumentService);
        return storefrontDocuments.send('sahabi-series', res, req.query).catch(next);
      }
      const author = path.match(/^\/author-list\/author-details\/([^/]+)\/?$/);
      if (author) return sendAuthorDocument(req, res, author[1]);
      return sendStorefrontIndex(req, res);
    }
  );
  // app.enableCors();
  // Version Control
  app.enableVersioning({
    type: VersioningType.URI,
  });
  // Global Prefix
  // Limit payload size
  const parseReviewImage = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1000 * 1000, files: 1 },
  }).single('image');
  app.use(
    '/storefront-review-upload',
    (req: express.Request, res: express.Response) => {
      const maxUploadBytes = 12 * 1024 * 1024;
      if (!isLocalStorefrontHost(req.hostname)) return res.sendStatus(404);
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return res.sendStatus(405);
      }
      try {
        if (!req.headers.origin) return res.sendStatus(403);
        const origin = new URL(req.headers.origin);
        if (
          origin.hostname.toLowerCase() !== req.hostname.toLowerCase()
        ) {
          return res.sendStatus(403);
        }
      } catch (_error) {
        return res.sendStatus(403);
      }
      const contentType = String(req.headers['content-type'] || '');
      if (!contentType.toLowerCase().startsWith('multipart/form-data;')) {
        return res
          .status(415)
          .json({ success: false, message: 'Multipart form data required' });
      }
      const contentLength = req.headers['content-length']
        ? Number(req.headers['content-length'])
        : null;
      if (
        contentLength !== null &&
        (!Number.isSafeInteger(contentLength) || contentLength < 0)
      ) {
        return res
          .status(400)
          .json({ success: false, message: 'Invalid content length' });
      }
      if (contentLength !== null && contentLength > maxUploadBytes) {
        return res
          .status(413)
          .json({ success: false, message: 'Image upload is too large' });
      }
      parseReviewImage(req, res, async (uploadError: any) => {
        if (uploadError) {
          const status = uploadError.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
          return res
            .status(status)
            .json({ success: false, message: 'Invalid review image upload' });
        }
        if (!req.file) {
          return res
            .status(400)
            .json({ success: false, message: 'Review image required' });
        }

        let normalizedImage: Buffer;
        try {
          normalizedImage = await sharp(req.file.buffer)
            .rotate()
            .resize(300)
            .webp({ effort: 4, quality: 85 })
            .toBuffer();
        } catch (error) {
          logger.warn(`Review image conversion failed: ${error.message}`);
          return res
            .status(400)
            .json({ success: false, message: 'Invalid review image' });
        }

        const boundary = `----amol-review-${Date.now().toString(16)}`;
        const multipartBody = Buffer.concat([
          Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="review.webp"\r\nContent-Type: image/webp\r\n\r\n`
          ),
          normalizedImage,
          Buffer.from(`\r\n--${boundary}--\r\n`),
        ]);
        let settled = false;
        const remoteRequest = httpsRequest(
          'https://apisub.amolbooks.com/api/upload/single-image',
          {
            method: 'POST',
            headers: {
              'Content-Type': `multipart/form-data; boundary=${boundary}`,
              'Content-Length': multipartBody.length,
              Accept: 'application/json',
            },
          },
          (remoteResponse) => {
            if (settled) return remoteResponse.destroy();
            res.status(remoteResponse.statusCode || 502);
            ['content-type', 'content-length'].forEach((name) => {
              const value = remoteResponse.headers[name];
              if (value) res.setHeader(name, value);
            });
            remoteResponse.on('error', (error) => {
              logger.warn(`Review image response failed: ${error.message}`);
              fail(502, 'Image upload unavailable', error);
            });
            remoteResponse.on('end', () => {
              settled = true;
            });
            remoteResponse.pipe(res);
          }
        );

        function fail(status: number, message: string, error?: Error) {
          if (settled) return;
          settled = true;
          if (!remoteRequest.destroyed) remoteRequest.destroy();
          if (res.writableEnded || res.destroyed) return;
          if (!res.headersSent)
            res.status(status).json({ success: false, message });
          else res.destroy(error);
        }

        remoteRequest.setTimeout(60_000, () => {
          logger.warn('Review image upload proxy timed out');
          fail(504, 'Image upload timed out');
        });
        remoteRequest.on('error', (error) => {
          logger.warn(`Review image upload proxy failed: ${error.message}`);
          fail(502, 'Image upload unavailable', error);
        });
        res.on('close', () => {
          if (!res.writableEnded) fail(499, 'Image upload interrupted');
        });
        remoteRequest.end(multipartBody);
      });
    }
  );
  // The WhatsApp webhook checks Meta's signature over the exact bytes it sent.
  app.use(
    json({
      limit: '50mb',
      verify: (req: any, _res, buffer) => {
        if (String(req.originalUrl || req.url || '').startsWith('/api/whatsapp/webhook')) req.rawBody = buffer;
      },
    }),
  );
  app.use(urlencoded({ extended: true, limit: '50mb' }));

  // The local Mongo database intentionally contains only development fixtures,
  // while the compiled storefront previews the published catalogue. Register
  // this after JSON parsing so POST catalogue filters reach the publisher.
  app.use(
    '/api/product/get-by-slug',
    (
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (
        !isLocalStorefrontHost(req.hostname) ||
        !['GET', 'HEAD'].includes(req.method)
      )
        return next();
      const remoteRequest = httpsRequest(
        `https://apisub.amolbooks.com/api/product/get-by-slug${req.url}`,
        {
          method: req.method,
          headers: {
            Accept: 'application/json',
          },
        },
        (remoteResponse) => {
          const chunks: Buffer[] = [];
          remoteResponse.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
          remoteResponse.on('end', () => {
            res.status(remoteResponse.statusCode || 502);
            res.type(
              String(
                remoteResponse.headers['content-type'] || 'application/json'
              )
            );
            res.send(Buffer.concat(chunks));
          });
        }
      );
      remoteRequest.on('error', (error) => {
        logger.warn(
          `Published storefront product proxy failed: ${error.message}`
        );
        return next();
      });
      remoteRequest.end();
    }
  );

  app.use(
    '/api/special-package',
    (
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (!isLocalStorefrontHost(req.hostname)) return next();
      const isSeoPreviewRequest =
        ['GET', 'HEAD'].includes(req.method) &&
        /^\/og\/[a-fA-F0-9]{24}$/.test(req.path);
      if (isSeoPreviewRequest) return next();
      const allowedRequest =
        (req.method === 'POST' && req.path === '/get-all') ||
        (['GET', 'HEAD'].includes(req.method) && /^\/[^/]+$/.test(req.path));
      if (!allowedRequest) return res.sendStatus(404);
      const requestBody = ['GET', 'HEAD'].includes(req.method)
        ? ''
        : JSON.stringify(req.body || {});
      const remoteRequest = httpsRequest(
        `https://apisub.amolbooks.com/api/special-package${req.url}`,
        {
          method: req.method,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...(requestBody
              ? { 'Content-Length': Buffer.byteLength(requestBody) }
              : {}),
          },
        },
        (remoteResponse) => {
          const chunks: Buffer[] = [];
          remoteResponse.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
          remoteResponse.on('end', () => {
            res.status(remoteResponse.statusCode || 502);
            res.type(
              String(
                remoteResponse.headers['content-type'] || 'application/json'
              )
            );
            res.send(Buffer.concat(chunks));
          });
        }
      );
      remoteRequest.on('error', (error) => {
        logger.warn(
          `Published storefront special-package proxy failed: ${error.message}`
        );
        return res.status(502).json({
          success: false,
          message: 'Published special package unavailable',
        });
      });
      if (requestBody) remoteRequest.write(requestBody);
      remoteRequest.end();
    }
  );

  app.use(
    '/storefront-catalog',
    (
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (!['amolbooks.com', 'www.amolbooks.com'].includes(req.hostname) &&
          !isLocalStorefrontHost(req.hostname)) return next();
      const isLibraryRequest = req.method === 'GET' && req.path === '/library';
      const allowedCatalogueRequest =
        isLibraryRequest ||
        (req.method === 'POST' && req.path === '/product/get-all') ||
        (req.method === 'POST' && req.path === '/product/get-products-by-ids') ||
        (req.method === 'GET' && req.path === '/product/get-all-data') ||
        (req.method === 'GET' && req.path.startsWith('/product/get-by-slug/')) ||
        (req.method === 'GET' && /^\/author\/[^/]+$/.test(req.path)) ||
        // Homepage "জনপ্রিয় লেখক" photos (read-only author list).
        (req.method === 'POST' && req.path === '/author/get-all') ||
        (req.method === 'POST' && req.path === '/category/get-all/') ||
        (req.method === 'POST' && req.path === '/publisher/get-all');
      if (!allowedCatalogueRequest) return res.sendStatus(404);
      const requestBody = isLibraryRequest
        ? JSON.stringify({
            filter: { status: 'publish', quantity: { $gt: 0 } },
            pagination: { pageSize: 180, currentPage: 0 },
            sort: { totalSold: -1, priority: -1 },
            select: {
              _id: 1,
              name: 1,
              slug: 1,
              createdAt: 1,
              images: 1,
              salePrice: 1,
              afterDiscountPrice: 1,
              discountAmount: 1,
              discountType: 1,
              totalSold: 1,
              author: 1,
              category: 1,
              publisher: 1,
              ratingCount: 1,
              ratingTotal: 1,
              reviewTotal: 1,
            },
          })
        : ['GET', 'HEAD'].includes(req.method)
        ? ''
        : JSON.stringify(
            req.path === '/product/get-all'
              ? curatedListRequest(req.body || {}, req.query?.q as string)
              : req.body || {}
          );
      const remotePath = isLibraryRequest ? '/product/get-all' : req.url;
      const remoteRequest = httpsRequest(
        `https://apisub.amolbooks.com/api${remotePath}`,
        {
          method: isLibraryRequest ? 'POST' : req.method,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...(requestBody
              ? { 'Content-Length': Buffer.byteLength(requestBody) }
              : {}),
          },
        },
        (remoteResponse) => {
          const chunks: Buffer[] = [];
          remoteResponse.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
          remoteResponse.on('end', () => {
            res.status(remoteResponse.statusCode || 502);
            res.type(
              String(
                remoteResponse.headers['content-type'] || 'application/json'
              )
            );
            res.send(Buffer.concat(chunks));
          });
        }
      );
      remoteRequest.on('error', (error) => {
        logger.warn(
          `Published storefront catalogue proxy failed: ${error.message}`
        );
        return res
          .status(502)
          .json({ success: false, message: 'Published catalogue unavailable' });
      });
      if (requestBody) remoteRequest.write(requestBody);
      remoteRequest.end();
    }
  );
  app.setGlobalPrefix('api');
  const port = process.env.PORT || 3000;

  // init() initializes all modules (ServeStatic registers here, NestJS Router built here)
  await app.init();

  // Wire up the lazy reference now that DI is ready
  redirectMiddlewareRef = app.get(RedirectUrlMiddleware);

  // SPA fallback: serves index.html for any unhandled route
  httpAdapter.use((req: express.Request, res: express.Response) => {
    if (!res.headersSent) {
      sendStorefrontIndex(req, res);
    }
  });

  await app.listen(port);
  logger.log(`Application is running on port ${port}`);
}

bootstrap();
