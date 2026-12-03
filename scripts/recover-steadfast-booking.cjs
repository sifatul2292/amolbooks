// Check one locked invoice in Steadfast before releasing its old local claim.
// Dry run: node scripts/recover-steadfast-booking.cjs 17125
// Apply:   node scripts/recover-steadfast-booking.cjs 17125 --apply
// This never creates a consignment or changes books, totals, payment or order status.
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
const lib = createRequire(path.join(root, 'api/package.json'));

async function recoverBooking({ Order, Setting, http, invoice, apply = false, now = new Date() }) {
  const orders = await Order.find({ orderId: invoice }).limit(2).lean();
  if (orders.length !== 1) throw new Error('Expected exactly one order for this invoice. Nothing changed.');
  const order = orders[0];
  const startedAt = new Date(order.courierBookingStartedAt).getTime();
  if (!order.courierBookingStartedAt || !Number.isFinite(startedAt) || now - startedAt < 10 * 60000)
    throw new Error('No old booking lock, or the attempt is less than ten minutes old. Nothing changed.');
  if (order.customerCancelledAt || ![1, 2, 3, 4, 8, 10].includes(order.orderStatus) ||
      order.stockOperationInProgress || order.courierLink || Object.values(order.courierData || {}).some(Boolean))
    throw new Error('Order is cancelled, booked, or processing inventory. Nothing changed.');
  const setting = await Setting.findOne().lean();
  const courier = (setting?.courierMethods || []).find((method) => method.status === 'active');
  if (courier?.providerName !== 'Steadfast Courier' || !courier.apiKey || !courier.secretKey)
    throw new Error('An active Steadfast configuration is required. Nothing changed.');
  let response;
  try {
    response = await http.get('https://portal.packzy.com/api/v1/status_by_invoice/' + encodeURIComponent(invoice), {
      headers: { 'Api-Key': courier.apiKey, 'Secret-Key': courier.secretKey, Accept: 'application/json' },
      timeout: 10000,
    });
  } catch (error) {
    // Axios rejects non-2xx responses, including an explicit missing-invoice HTTP 404.
    if (error.response) response = error.response;
    else {
      const code = /^[A-Z_0-9]{1,40}$/.test(String(error.code || '')) ? error.code : 'network error';
      throw new Error(`Steadfast lookup failed (${code}). Lock retained; check the courier panel.`);
    }
  }
  // A bare HTTP/HTML 404 is insufficient: require the provider's explicit invoice result.
  if (![200, 404].includes(response.status) || response.data?.status !== 404 ||
      !/^(invalid invoice|invoice (not found|does not exist))\.?$/i.test(String(response.data?.message || '').trim()) ||
      response.data?.consignment || response.data?.delivery_status) {
    let message = typeof response.data?.message === 'string' ? response.data.message : 'No JSON message';
    for (const secret of [courier.apiKey, courier.secretKey]) message = message.split(secret).join('[redacted]');
    const apiStatus = typeof response.data?.status === 'number' ? response.data.status : 'unknown';
    throw new Error(`Steadfast lookup returned HTTP ${response.status}; API status ${apiStatus}; ` +
      `message ${JSON.stringify(message.slice(0, 300))}. Lock retained; check the courier panel.`);
  }
  if (!apply) return { invoice, readyToUnlock: true, changed: false };
  const { unbookedOrderFilter } = require('../api/dist/pages/guest-orders/guest-orders.policy');
  const result = await Order.collection.updateOne({
    _id: order._id, ...unbookedOrderFilter(),
    orderStatus: { $in: [1, 2, 3, 4, 8, 10] },
    courierBookingStartedAt: order.courierBookingStartedAt,
  }, { $unset: { courierBookingStartedAt: 1 } });
  if (result.modifiedCount !== 1) throw new Error('Order changed during lookup. Nothing unlocked.');
  return { invoice, changed: true, previousBookingStartedAt: order.courierBookingStartedAt };
}

module.exports = { recoverBooking };
if (require.main === module) {
  const invoice = String(process.argv[2] || '').replace(/^#/, '');
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(invoice) || process.argv.slice(3).some((arg) => arg !== '--apply')) {
    console.error('Usage: node scripts/recover-steadfast-booking.cjs <invoice> [--apply]');
    process.exit(1);
  }
  const mongoose = lib('mongoose');
  mongoose.set('strictQuery', false);
  (async () => {
    const env = {};
    for (const line of fs.readFileSync(path.join(root, 'api/.env'), 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (match) env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
    }
    if (env.PRODUCTION_BUILD !== 'true' || ['DB_USERNAME', 'DB_PASSWORD', 'DB_PORT', 'DB_NAME', 'AUTH_SOURCE'].some((key) => !env[key]))
      throw new Error('Production database configuration is incomplete; refusing to guess.');
    const uri = `mongodb://${encodeURIComponent(env.DB_USERNAME)}:${encodeURIComponent(env.DB_PASSWORD)}@127.0.0.1:${env.DB_PORT}/${encodeURIComponent(env.DB_NAME)}?authSource=${encodeURIComponent(env.AUTH_SOURCE)}`;
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
    const Order = mongoose.model('Order', new mongoose.Schema({ orderId: String }, { strict: false }));
    const Setting = mongoose.model('Setting', new mongoose.Schema({}, { strict: false }));
    console.log(JSON.stringify(await recoverBooking({ Order, Setting, http: lib('axios'), invoice, apply: process.argv.includes('--apply') })));
  })().catch((error) => {
    // Database/HTTP driver errors can contain credentials: print only our controlled messages.
    console.error(/Nothing changed|Lock retained|lock,|required|configuration|Order changed|Steadfast did not/.test(error.message)
      ? error.message : 'Recovery could not finish. Check local database access; no booking was created.');
    process.exitCode = 1;
  }).finally(() => mongoose.disconnect());
}
