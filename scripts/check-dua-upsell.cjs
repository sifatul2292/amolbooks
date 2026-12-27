const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

module.exports = async function check({ setup, fill, thankYou, Orders, Products, release, events }) {
  const directory = path.join(__dirname, '../tmp/dua-upsell-release');
  fs.mkdirSync(directory, { recursive: true });
  const ready = async (page) => {
    await page.locator('#du-rukaiyah-offer').waitFor();
    await page.waitForFunction(() => document.querySelector('[data-rk-price]')?.textContent === '৳360');
  };
  const allBooks = async (page) => {
    await ready(page);
    await page.locator('[data-rk-select]').check();
    await page.locator('.rk-shelf').scrollIntoViewIfNeeded();
    await page.locator('[data-rk-extra]').last().waitFor();
    for (const button of await page.locator('[data-rk-extra]').all()) {
      if (await button.getAttribute('aria-pressed') !== 'true') await button.click();
    }
    await page.waitForFunction(() => window.AmolDuaCheckout.state().quote?.items.length === 6);
    await page.locator('[data-rk-delivery-line]:not([hidden])').waitFor();
  };
  let t = await setup({ upsell: true });
  await ready(t.page);
  assert.equal(await t.page.locator('#du-checkout-form').count(), 1);
  assert.equal(await t.page.locator('#du-rukaiyah-offer #du-checkout-form').count(), 1);
  assert.equal(await t.page.locator('#du-order').isVisible(), false);
  assert.equal(await t.page.locator('#du-companion').isVisible(), false);
  assert.equal(await t.page.locator('#du-addons').isVisible(), false);
  assert.equal(await t.page.locator('#rk-shelf-title').textContent(), 'আরও কিছু জনপ্রিয় বই');
  assert.equal(await t.page.locator('[data-rk-select]').isChecked(), false);
  assert.equal(await t.page.locator('[data-rk-name]').innerText(), 'দ্য পাওয়ার অব দুআ');
  assert.equal(await t.page.locator('[data-rk-name]').getAttribute('href'), '/product-details/the-power-of-dua');
  assert.equal(await t.page.locator('[data-rk-sample]').getAttribute('data-ab-pdf-file'), 'https://dua.amolbooks.test/power-of-dua.pdf');
  assert.equal(await t.page.locator('#rk-title').innerText(),'দ্য পাওয়ার অব দুআ যোগ করলেই ডেলিভারি ফ্রি!');
  assert((await t.page.locator('[data-rk-select-label]').innerText()).includes('ফ্রি ডেলিভারি পাব'));
  await t.page.locator('.du-hero [data-du-buy]').click();
  await t.page.waitForFunction(()=>Math.abs(document.querySelector('#du-rukaiyah-offer').getBoundingClientRect().top)<100);
  assert.equal(await t.page.locator('.du-band:has([data-du-video])').isVisible(), false);
  assert.equal(await t.page.locator('.du-arabic').first().evaluate((element) => getComputedStyle(element).color), 'rgb(22, 89, 184)');
  assert(!(await t.page.locator('#du-rukaiyah-offer').innerText()).includes('খসড়া'));
  await fill(t.page);
  await t.page.locator('[data-rk-select]').check();
  await t.page.waitForFunction(()=>window.AmolDuaCheckout.state().quote?.deliveryCharge===0);
  const pair=await t.page.evaluate(()=>window.AmolDuaCheckout.state().quote);
  assert.equal(pair.bookTotal,990);assert.equal(pair.deliveryCharge,0);assert.equal(pair.items.length,2);assert.ok(pair.items.every(item=>!item.isGift));
  await t.page.locator('[data-rk-select]').uncheck();
  await t.page.waitForFunction(()=>window.AmolDuaCheckout.state().quote?.items.length===1 && window.AmolDuaCheckout.state().quote.deliveryCharge===60);
  assert.equal(await t.page.locator('[data-du-gift]').count(),0);
  assert.equal(await t.page.locator('[data-rk-delivery-line]').isVisible(),false);
  await allBooks(t.page);
  assert.equal(await t.page.locator('[name=name]').inputValue(), 'Fixture Buyer');
  assert.equal(await t.page.locator('[data-du-selection] li').count(), 6);
  assert.equal(await t.page.locator('[data-du-gift]').count(),0);
  assert.equal((await t.page.evaluate(() => window.AmolDuaCheckout.state().quote)).grandTotal, 2242);
  await t.page.locator('[name=deliveryOptions][value="2"]').check();
  await t.page.locator('[name=shippingAddress]').fill('House 10, Chattogram');
  await t.page.waitForFunction(() => window.AmolDuaCheckout.state().quote?.grandTotal === 2242);
  await t.page.locator('[name=shippingAddress]').fill('House 12, Mirpur, Dhaka');
  await t.page.waitForFunction(() => window.AmolDuaCheckout.state().quote?.grandTotal === 2242);
  for (const width of [320, 390, 414, 768, 1440]) {
    await t.page.setViewportSize({ width, height: 1000 });
    assert(await t.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No overflow at ' + width);
    assert.equal(await t.page.locator('.rk-summary').evaluate((element) => getComputedStyle(element).backgroundColor), 'rgb(23, 60, 85)');
    if (width === 390 || width === 1440) {
      await t.page.locator('.rk-offer').screenshot({ path: path.join(directory, 'offer-delivery-' + width + '.png') });
      await t.page.locator('#du-checkout').screenshot({ path: path.join(directory, 'checkout-' + width + '.png') });
      await t.page.locator('.rk-shelf').screenshot({ path: path.join(directory, 'shelf-' + width + '.png') });
    }
  }
  await t.page.locator('#du-checkout [type=submit]').click();
  await thankYou(t.page);
  let order = await Orders.findById(t.page.url().match(/order-success\/([a-f0-9]{24})/)[1]).lean();
  assert.equal(order.orderedItems.length, 6);
  assert(order.orderedItems.some(item => item.slug === 'the-power-of-dua'));
  assert(!order.orderedItems.some(item => item.slug === 'rukaiyah'));
  assert.equal(order.grandTotal, 2242);
  assert.equal(order.deliveryCharge, 0);
  assert(order.orderedItems.every((item) => item.quantity === 1));
  assert.equal(order.orderedItems.filter((item) => item.isGift).length,0);
  await release(t.page);
  let purchases = (await events(t.page)).filter((event) => event.event === 'purchase_stape');
  assert.equal(purchases.length, 1);
  assert.equal(purchases[0].ecommerce.items.length, 6);
  assert.equal(purchases[0].ecommerce.value, 2242);
  assert.equal(t.state.cartWrites, 0);
  assert.deepEqual(t.errors, []);
  await t.context.close();

  // An accepted order with a lost response uses exactly the same saved request after reload.
  t = await setup({ upsell: true });
  await fill(t.page); await allBooks(t.page);
  const before = await Orders.countDocuments();
  t.state.loseResponse = true;
  await t.page.locator('#du-checkout [type=submit]').click();
  await t.page.locator('.du-checkout-message.is-error').waitFor();
  const token = t.requests.filter((request) => request.path.endsWith('collection-checkout'))[0].body.requestId;
  assert.equal(await Orders.countDocuments(), before + 1);
  await t.page.reload(); await ready(t.page);
  await t.page.locator('#du-checkout [type=submit]:not([disabled])').waitFor();
  assert.equal(await t.page.locator('[data-rk-select]').isChecked(), true);
  await t.page.locator('#du-checkout [type=submit]').click(); await thankYou(t.page);
  assert.equal(await Orders.countDocuments(), before + 1);
  assert(t.requests.filter((request) => request.path.endsWith('collection-checkout')).every((request) => request.body.requestId === token));
  assert.deepEqual(t.errors, []); await t.context.close();

  // Current server stock and price validation still govern the reviewed shelf selection.
  t = await setup({ upsell: true }); await fill(t.page); await allBooks(t.page);
  await Products.updateOne({ slug: 'quran-bojhar-moja' }, { $set: { quantity: 0 } });
  await t.page.locator('#du-checkout [type=submit]').click();
  await t.page.locator('.du-checkout-message.is-error').waitFor();
  assert((await t.page.locator('[data-du-checkout-message]').textContent()).includes('no longer available'));
  await Products.updateOne({ slug: 'quran-bojhar-moja' }, { $set: { quantity: 100 } });
  await t.context.close();

  // Online order, failed gateway, safe retry and verified paid return retain all six books.
  t = await setup({ upsell: true }); await fill(t.page, 'online_payment'); await allBooks(t.page);
  t.state.failGateway = true;
  await t.page.locator('#du-checkout [type=submit]').click();
  await t.page.locator('.du-checkout-message.is-error').waitFor();
  const saved = await t.page.evaluate(() => JSON.parse(sessionStorage.getItem('du-inline-order-v1')));
  assert.equal(saved.quote.items.length, 6);
  assert.equal(await t.page.evaluate(() => sessionStorage.getItem('_pendingPurchase')), null);
  assert.equal(await t.page.locator('[data-rk-select]').isEnabled(), false);
  t.state.failGateway = false;
  await t.page.locator('[data-du-pay]').click();
  await t.page.waitForURL('https://payment.dua.test/pay');
  t.state.payment = 'paid'; t.state.gateway = 'success';
  await Orders.updateOne({ _id: saved.saved._id }, { $set: { paymentStatus: 'paid' } });
  await t.page.goto('https://dua.amolbooks.test/checkout/order-success/' + saved.saved._id + '?payment=paid&collection=dua-bishwokosh');
  await thankYou(t.page);
  await t.page.waitForFunction(() => !!sessionStorage.getItem('_pendingPurchase'));
  await release(t.page);
  purchases = (await events(t.page)).filter((event) => event.event === 'purchase_stape');
  assert.equal(purchases.length, 1); assert.equal(purchases[0].ecommerce.items.length, 6);
  assert.deepEqual(t.errors, []); await t.context.close();

  // Stock of the retired gift no longer gates the new offer.
  await Products.updateOne({slug:'Amol Notebook'},{$set:{quantity:0}});
  t=await setup({upsell:true});await ready(t.page);
  await t.page.locator('[data-rk-select]').check();
  await t.page.waitForFunction(()=>window.AmolDuaCheckout.state().quote?.deliveryCharge===0);
  assert.equal(await t.page.locator('[data-du-gift]').count(),0);
  await t.context.close();await Products.updateOne({slug:'Amol Notebook'},{$set:{quantity:100}});

  t = await setup({ upsell: true, enabled: false }); await ready(t.page); await fill(t.page);
  assert.equal(await t.page.locator('[data-du-online-payment] input').isEnabled(), false);
  assert.equal(await t.page.locator('#du-checkout [type=submit]').isEnabled(), true);
  await t.context.close();
  console.log('Dua upsell release passed: six paid books with free delivery in quote/COD/EPS flows, stock guard, persisted selection, safe lost-response retry, Purchase deduplication, no cart writes and 320–1440px reviewed layout. All transports are local fixtures.');
};
