const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
for(const [file,primary,other] of [['amol-bissokosh-landing.html','amolbissokosh','duwa bishhokosh'],['dua-book-landing.html','duwa bishhokosh','amolbissokosh']]){
 const html=fs.readFileSync('gtm-snippets/'+file,'utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 const context={MutationObserver:class{observe(){}},requestAnimationFrame(){},URL,URLSearchParams,location:{hostname:'localhost',origin:'http://localhost:3000',pathname:'/fixture',search:''},window:{addEventListener(){}},document:{readyState:'loading',addEventListener(){}},sessionStorage:{getItem:()=>null},matchMedia:()=>({matches:false,addEventListener(){}}),setInterval(){}};
 vm.runInNewContext(script.replace(/\}\)\(\);\s*$/,`window.test={chosen,selectedBookTotal,companionUrl,inlineQuoteBody,inlineFields,companionSection,renderCompanion,root:function(value){root=value;},set:function(main,other,selected,qty){product=main;companionProduct=other;companionSelected=selected;selectedQuantity=qty;},lock:function(value){inlineOrder=value;}};})();`),context);
 const t=context.window.test,main={slug:primary,status:'publish',salePrice:900,discountType:2,discountAmount:270},companion={slug:other,status:'publish',salePrice:700,discountType:2,discountAmount:100,trackQuantity:true,quantity:9};
 context.document.getElementById=()=>null;
 t.set(main,companion,false,2);assert.deepEqual(Array.from(t.chosen(),x=>x.slug),[primary]);assert.equal(t.selectedBookTotal(),1260);
 t.set(main,companion,true,2);assert.deepEqual(Array.from(t.chosen(),x=>x.slug),[primary,other]);assert.equal(t.selectedBookTotal(),1860);assert.equal(t.inlineQuoteBody().quantity,2);assert.equal(t.inlineFields().companion,'1');
 t.set(main,{...companion,quantity:0},true,2);assert.equal(t.chosen().length,0,'Unavailable selected companion blocks checkout');
 assert.equal(t.companionUrl('javascript:alert(1)'),'');assert.match(t.companionUrl('https://example.com/sample.pdf'),/^https:/);
 const section={innerHTML:''};t.root({querySelector:()=>section});t.set(main,{...companion,images:['https://example.com/cover.webp'],name:'Companion book',pdfFile:'https://example.com/sample.pdf'},false,1);t.renderCompanion();
 assert.match(section.innerHTML,/class="ab-book-action--preview"/);assert.match(section.innerHTML,/data-ab-pdf-file="https:\/\/example.com\/sample.pdf"/);assert.match(section.innerHTML,/কিছু পৃষ্ঠা পড়ে দেখুন/);assert.equal((section.innerHTML.match(/href="\/product-list\?collection=/g)||[]).length,3);
 assert.match(html,/inlineCheckoutHtml\(\)\s*\+\s*'<\/section>'\s*\+\s*companionSection\(\)/);
 assert.match(html,/companionSection\(\)\s*\+/);assert.match(html,/loadCompanion\(\)/);assert.match(html,/একই ফর্মে দুই বইয়ের মোট মূল্য দেখুন/);
}
console.log('Both reciprocal offers: opt-in, exact selected books, main-only quantity, live-price totals, stock blocking, safe links and draft state passed.');
