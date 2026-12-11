// Run with Node 18 or newer (uses the built-in fetch API).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const { JSDOM } = require(root + '/api/node_modules/jsdom');
const snippet = fs.readFileSync(root + '/gtm-snippets/product-featured-videos.html','utf8');
const script = snippet.match(/<script>([\s\S]*?)<\/script>/)[1];
const native = '<app-product-details><div><app-product-details-area><h1>দ্য স্টোরি অব মুহাম্মাদ (সা.)</h1><p>Existing product details, price and purchase controls remain here.</p><button id="native-buy">Buy Now</button></app-product-details-area><app-description>Existing description and reviews</app-description></div></app-product-details>';
function fixture({ reduced=false, saver=false, pathname='/product-details/the-story-of-muhammad', hostname='localhost:3123' }={}) {
  const dom = new JSDOM(native,{ url:'http://' + hostname + pathname, runScripts:'outside-only', pretendToBeVisual:true });
  const w = dom.window, d = w.document; let observer, interval;
  const preference = { matches:reduced, addEventListener(){} };
  w.matchMedia = () => preference;
  Object.defineProperty(w.navigator,'connection',{ value:{ saveData:saver, addEventListener(){} } });
  w.IntersectionObserver = class {
    constructor(callback){ observer=this; this.callback=callback; this.disconnected=false; }
    observe(){} disconnect(){ this.disconnected=true; }
    emit(ratios){ this.callback(Array.from(d.querySelectorAll('video')).map((target,i)=>({ target, intersectionRatio:ratios[i] || 0 }))); }
  };
  w.setInterval = callback => { interval=callback; return 1; };
  Object.defineProperty(w.HTMLMediaElement.prototype,'paused',{ get(){ return !this.fixturePlaying; } });
  w.HTMLMediaElement.prototype.play = function(){ this.fixturePlaying=true; this.dispatchEvent(new w.Event('play')); return Promise.resolve(); };
  w.HTMLMediaElement.prototype.pause = function(){ this.fixturePlaying=false; this.dispatchEvent(new w.Event('pause')); };
  w.HTMLMediaElement.prototype.load = function(){};
  w.eval(script); d.dispatchEvent(new w.Event('DOMContentLoaded')); interval();
  return { w,d,dom,preference, tick:()=>interval(), observer:()=>observer };
}
async function check() {
  const f=fixture(), {w,d}=f, originals=Array.from(d.querySelector('app-product-details > div').children).filter(n=>n.id!=='ab-product-videos');
  assert.equal(d.querySelectorAll('#ab-product-videos').length,1);
  assert.equal(d.querySelector('app-product-details-area').nextElementSibling.id,'ab-product-videos');
  assert.equal(d.querySelector('app-description').previousElementSibling.id,'ab-product-videos');
  const videos=Array.from(d.querySelectorAll('video'));
  assert.equal(videos.length,3);
  assert.ok(videos.every(v=>v.muted && v.defaultMuted && v.loop && v.hasAttribute('playsinline') && !v.getAttribute('src')));
  f.observer().emit([1,1,1]);
  assert.equal(videos.filter(v=>!v.paused).length,1,'only one clip autoplays');
  assert.match(videos[0].src,/localhost:3123\/api\/storefront-assets\/story-of-muhammad\/book-preview.mp4$/);
  f.observer().emit([0,0.9,0.5]);
  assert.ok(videos[0].paused && !videos[1].paused,'swiping/scrolling switches the active clip');
  const figures=Array.from(d.querySelectorAll('figure'));
  figures[1].querySelector('[data-video-sound]').click();
  assert.equal(videos[1].muted,false,'sound needs an explicit customer action');
  figures[1].querySelector('[data-video-play]').click();
  assert.equal(videos[1].paused,true);
  f.observer().emit([0,0.9,0]);
  assert.equal(videos[1].paused,true,'manual pause survives visibility callbacks');
  figures[1].querySelector('[data-video-play]').click();
  Object.defineProperty(d,'hidden',{ configurable:true, value:true }); d.dispatchEvent(new w.Event('visibilitychange'));
  assert.ok(videos.every(v=>v.paused),'background tabs pause');
  Object.defineProperty(d,'hidden',{ configurable:true, value:false }); d.dispatchEvent(new w.Event('visibilitychange'));
  assert.equal(videos[1].paused,false,'returning to the page resumes the active clip');
  videos[1].dispatchEvent(new w.Event('error'));
  assert.equal(figures[1].querySelector('.ab-video-error').hidden,false);
  figures[1].querySelector('[data-video-retry]').click();
  assert.equal(figures[1].querySelector('.ab-video-error').hidden,true);
  w.eval(script); f.tick(); assert.equal(d.querySelectorAll('#ab-product-videos').length,1,'GTM refires are idempotent');
  w.history.pushState({},'', '/product-details/another-book'); f.tick();
  assert.equal(d.getElementById('ab-product-videos'),null);
  assert.ok(videos.every(v=>v.paused && !v.getAttribute('src')),'route exit releases media');
  assert.ok(f.observer().disconnected);
  assert.deepEqual(Array.from(d.querySelector('app-product-details > div').children),originals,'native nodes are preserved');
  w.history.pushState({},'', '/product-details/the-story-of-muhammad'); f.tick();
  assert.equal(d.querySelectorAll('#ab-product-videos').length,1,'returning via SPA navigation remounts');
  f.dom.window.close();
  for(const options of [{ reduced:true },{ saver:true }]) {
    const a=fixture(options); a.observer().emit([1,1,1]);
    assert.ok(Array.from(a.d.querySelectorAll('video')).every(v=>!v.getAttribute('src')),'motion/data preferences prevent automatic downloads');
    a.d.querySelector('[data-video-play]').click();
    assert.equal(a.d.querySelector('video').paused,false,'manual play remains available');
    a.dom.window.close();
  }
  const other=fixture({ pathname:'/product-details/another-book' }); assert.equal(other.d.querySelectorAll('video').length,0); other.dom.window.close();
  const production=fixture({ hostname:'www.amolbooks.com' }); production.observer().emit([1,0,0]);
  assert.match(production.d.querySelector('video').src,/^https:\/\/apisub.amolbooks.com\/api\/storefront-assets\//); production.dom.window.close();
  const express=require(root + '/api/node_modules/express'), app=express();
  app.use('/api/storefront-assets',express.static(root+'/gtm-snippets/assets',{maxAge:'1d',index:false}));
  const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  try {
    const url='http://127.0.0.1:'+server.address().port+'/api/storefront-assets/story-of-muhammad/';
    for(const name of ['book-preview','inside-the-book','reading-preview']) {
      const result=await fetch(url+name+'.mp4',{headers:{Range:'bytes=0-1023'}});
      assert.equal(result.status,206); assert.match(result.headers.get('content-type'),/video\/mp4/);
      assert.equal((await result.arrayBuffer()).byteLength,1024);
      assert.equal((await fetch(url+name+'.jpg',{method:'HEAD'})).status,200);
    }
  } finally { await new Promise(resolve=>server.close(resolve)); }
  console.log('Featured-video checks passed: native content preservation, exact-route scope, GTM idempotency, lazy muted autoplay, one-at-a-time playback, sound/pause, visibility resume, error retry, SPA cleanup, motion/data preferences, production media host and real MP4 range streaming.');
}
function serve() {
  const express=require(root+'/api/node_modules/express'), app=express();
  app.get('/api/storefront-assets/preview-font.ttf',(req,res)=>res.sendFile(root+'/ui/dist/angular-ui/browser/assets/fonts/HindSiliguri-Regular.ttf'));
  app.use('/api/storefront-assets',express.static(root+'/gtm-snippets/assets'));
  app.get('*',(req,res)=>res.type('html').send('<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Product video preview</title><style>@font-face{font-family:hind-siliguri;src:url(/api/storefront-assets/preview-font.ttf)}body{margin:0;font-family:hind-siliguri,sans-serif}app-product-details-area,app-description{display:block;padding:24px;max-width:1108px;margin:auto}h1{font-size:24px}button{padding:10px}</style>'+snippet+'</head><body>'+native+'</body></html>'));
  // Use the existing font; no compiled files are modified.
  app.listen(3123,'127.0.0.1',()=>console.log('Video preview: http://localhost:3123/product-details/the-story-of-muhammad'));
}
if(process.argv.includes('--serve')) serve(); else check().catch(error=>{console.error(error);process.exitCode=1;});
