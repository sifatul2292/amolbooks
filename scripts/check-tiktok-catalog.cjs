const assert = require('assert/strict');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const sharp = require('../api/node_modules/sharp');
const { CatalogImages, localImageName } = require('../api/dist/pages/tiktok-catalog/tiktok-catalog-images');
const { productFields, renderFeed } = require('../api/dist/pages/tiktok-catalog/tiktok-catalog-data');
const { TiktokCatalogService } = require('../api/dist/pages/tiktok-catalog/tiktok-catalog.service');
const { TiktokCatalogController } = require('../api/dist/pages/tiktok-catalog/tiktok-catalog.controller');

(async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'amol-tiktok-test-'));
  const source = path.join(root, 'source'), output = path.join(root, 'cache');
  await fs.mkdir(source);
  try {
    const images = new CatalogImages(source, output);
    await images.prepare();
    const base = { _id: '1234567890abcdef12345678', status: 'publish', name: 'বই & শিক্ষা 📚', slug: 'বই', description: '<p>বাংলা &amp; অর্থ &lt; ১০</p>', publisher: {name: 'প্রকাশক'}, quantity: 5, stock: 0, salePrice: 500, discountType: 2, discountAmount: 180, afterDiscountPrice: 320, sku: 'SKU-1', isbn: '9780306406157', images: ['https://apisub.amolbooks.com/api/upload/images/book.webp'] };
    const flags = [];
    const item = productFields(base, code => flags.push(code));
    assert.equal(item.id, base._id); assert.equal(item.custom_label_0, 'SKU-1');
    assert.equal(item.sale_price, '320.00 BDT'); assert.equal(item.gtin, '9780306406157');
    assert.equal(item.availability, 'in stock'); assert(flags.includes('manual-stock-differs-from-storefront'));
    assert(!item.title.includes('📚')); assert.equal(item.description, 'বাংলা & অর্থ < ১০');
    assert.equal(productFields({...base, quantity: 0}, ()=>{}).availability, 'out of stock');
    assert.equal(productFields({...base, afterDiscountPrice: 0, discountType: 1, discountAmount: 20}, ()=>{}).sale_price, '400.00 BDT');
    assert.throws(()=>productFields({...base, status: 'draft'}, ()=>{}));
    assert.throws(()=>productFields({...base, salePrice: 0}, ()=>{}));
    for (const invalid of ['http://127.0.0.1/upload/images/a.jpg','https://evil.test/upload/images/a.jpg','https://amolbooks.com/upload/images/%2fetc.jpg','https://amolbooks.com/upload/images/%5cetc.jpg','https://amolbooks.com/upload/files/a.jpg','https://amolbooks.com/upload/images/.hidden.jpg']) assert.throws(()=>localImageName(invalid));
    const create = (file, color, format) => sharp({create:{width:300,height:600,channels:3,background:color}}).toFormat(format).toFile(path.join(source,file));
    await create('book.webp','#223344','webp');
    await create('book.png','#990011','png');
    await create('book.avif','#004422','avif');
    await create('book.jpg','#332266','jpeg');
    const started=Date.now();
    const filename = await images.convert(base.images[0]);
    for (const file of ['book.webp','book.png','book.avif','book.jpg']) {
      const cached=await images.convert('/api/upload/images/'+file);
      const meta=await sharp(images.path(cached)).metadata();
      assert.equal(meta.format,'jpeg'); assert.equal(meta.width,1080); assert.equal(meta.height,1080);
    }
    const cold=Date.now()-started;
    const raw=await sharp(images.path(filename)).raw().toBuffer();
    assert(raw[0]>245 && raw[1]>245 && raw[2]>245); // white padding
    const midpoint=(540*1080+540)*3; assert(raw[midpoint]<100);
    const warmStart=Date.now();
    for (let n=0;n<20;n++) assert.equal(await images.convert(base.images[0]), filename);
    const warm=Date.now()-warmStart;
    const restarted=new CatalogImages(source,output); await restarted.prepare();
    assert.equal(await restarted.convert(base.images[0]),filename);
    await create('book.webp','#119944','webp');
    const changed = await images.convert(base.images[0]); assert.notEqual(changed, filename);
    await fs.symlink(path.join(source,'book.jpg'),path.join(source,'symlink.jpg'));
    await assert.rejects(images.convert('/upload/images/symlink.jpg'));
    await fs.writeFile(path.join(source,'broken.webp'),'not an image');
    await assert.rejects(images.convert('/upload/images/broken.webp'));
    const products=[base,{...base,_id:'2234567890abcdef12345678', images:['/upload/images/broken.webp']},{...base,_id:'3234567890abcdef12345678',quantity:0,images:['/upload/images/book.jpg']}];
    let closed=false;
    const query={select(){return this},sort(){return this},lean(){return this},cursor(){return {async *[Symbol.asyncIterator](){yield*products},async close(){closed=true}}}};
    const service = new TiktokCatalogService({find(filter){assert.deepEqual(filter,{status:'publish'});return query}});
    service.images=images; service.enabled=true;
    await service.refresh();
    assert(closed); assert(service.feed.includes('বাংলা &amp; অর্থ &lt; ১০')); assert(!service.feed.includes(products[1]._id));
    assert(service.feed.includes(products[2]._id)); assert.throws(()=>renderFeed([{...item,image_link:'x'},{...item,image_link:'y'}]));
    const controller=new TiktokCatalogController(service);
    // Sandbox may disallow opening sockets. Exercise the controller directly
    // with an Express-shaped response, and verify the actual cached JPEG bytes.
    const response = () => ({
      headers:{}, status:200, body:null,
      set(k,v){this.headers[k.toLowerCase()]=v;return this},
      type(v){return this.set('Content-Type',v)},
      send(v){this.body=Buffer.from(v);return this},
      sendStatus(v){this.status=v;return this},
      sendFile(file,options,callback){this.file=file;this.options=options;return this},
    });
    const feed=response(); controller.getFeed(feed); assert.equal(feed.status,200); assert.match(feed.headers['content-type'],/xml.*utf-8/i);
    const key=response(); await controller.getImage(changed,key); assert.equal(key.headers['content-type'],'image/jpeg'); assert.equal(key.options.immutable,true); assert.equal((await sharp(await fs.readFile(key.file)).metadata()).format,'jpeg');
    const bad=response(); await controller.getImage('not-a-hash.jpeg',bad); assert.equal(bad.status,404);
    service.enabled=false;const disabled=response();controller.getFeed(disabled);assert.equal(disabled.status,404);service.enabled=true;
    service.snapshot.createdAt=Date.now()-16*60*1000;const expired=response();controller.getFeed(expired);assert.equal(expired.status,503);
    const {spawnSync}=require('child_process');
    const xmlCheck=spawnSync('python3',['-c','import sys,xml.etree.ElementTree as E; a=E.fromstring(sys.stdin.buffer.read()); assert len(a.findall("./channel/item"))==2'],{input:feed.body,encoding:'utf8'});
    assert.equal(xmlCheck.status,0,xmlCheck.stderr);
    console.log('PASS: XML, Bengali, IDs, price/stock, 4 image formats, 1080px, padding, warm/restart cache, invalidation, missing/corrupt/symlink rejection, isolated product errors, controller headers, cache policy; cold '+cold+'ms; 20 warm reads '+warm+'ms');
  } finally { await fs.rm(root,{recursive:true,force:true}); }
})().catch(error=>{console.error(error);process.exitCode=1});
