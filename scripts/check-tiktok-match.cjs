// What a website order tells TikTok through the tagging server. Needs a built API (api/dist). Sends nothing.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const path = require('node:path');

process.env.NODE_PATH = path.join(__dirname, '../api/dist');
require('node:module').Module._initPaths();
const { of } = require('../api/node_modules/rxjs');
const { AnalyticsService } = require('../api/dist/shared/analytics/analytics.service');
const { OrderService } = require('../api/dist/pages/sales/order/order.service');

const sha = (text) => createHash('sha256').update(text).digest('hex');
const VISITOR = '7b1f0c1e-0000-4000-8000-000000000001';
const CLICK = `E.C.P.${'Ab9_-'.repeat(140)}`;

async function send(details) {
  let request;
  const analyticsService = Object.create(AnalyticsService.prototype);
  Object.defineProperty(analyticsService, 'trackingDisabled', { value: false });
  analyticsService.httpService = { get: (_url, options) => { request = options; return of({ status: 200 }); } };
  const service = Object.assign(Object.create(OrderService.prototype), {
    logger: { log() {}, warn: assert.fail, error: assert.fail }, isGapFillDisabled: () => false, analyticsService,
    settingModel: { findOne: () => ({ select: async () => ({ analytics: { IsManageFbPixelByTagManager: true } }) }) },
  });
  const order = {
    _id: '65a0000000000000000000aa', orderId: '9001', name: 'Test Buyer', phoneNo: '01711111111', grandTotal: 360,
    createdAt: new Date(), orderedItems: [{ _id: '65a000000000000000000001', name: 'Book', unitPrice: 300, quantity: 1 }], ...details,
  };
  order.attribution = service.normalizeAttribution(order.attribution);
  service.orderModel = { findOneAndUpdate: async () => order, updateOne: async () => ({}) };
  await service.sendWebsiteOrderToMeta(order);
  return { event: JSON.parse(Buffer.from(request.params.dtdc, 'base64')), cookie: request.headers?.Cookie };
}

(async () => {
  const touch = { landingPage: 'https://amolbooks.com/', ttclid: CLICK, ttp: '01MB19_.tt.1.1798560586945' };
  const full = await send({ email: ' Buyer@Example.com', attribution: { anonymousId: VISITOR, lastTouch: touch } });
  assert.equal(full.event.tiktok_sha256_phone, sha('+8801711111111'), 'TikTok hashes the number with its +');
  assert.equal(full.event.phone_number, sha('8801711111111'), 'Meta hashes it without');
  assert.equal(full.event.tiktok_sha256_email, sha('buyer@example.com'));
  assert.equal(full.event.tiktok_external_id, sha(VISITOR), 'Same id as the pixel sends');
  assert.equal(full.event.ttclid, CLICK, 'The click id is not cut short');
  assert.equal(full.cookie, `_ttp=${touch.ttp}`, "TikTok's tag reads _ttp only from the cookie");

  const bare = await send({ phoneNo: '12345', attribution: { anonymousId: VISITOR, lastTouch: { ttp: 'x\r\nEvil: 1' } } });
  assert.equal(bare.event.tiktok_sha256_phone, undefined);
  assert.equal(bare.event.tiktok_sha256_email, undefined);
  assert.equal(bare.event.ttclid, undefined);
  assert.equal(bare.cookie, undefined, 'A strange cookie value never becomes a header');
  console.log('TikTok match checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
