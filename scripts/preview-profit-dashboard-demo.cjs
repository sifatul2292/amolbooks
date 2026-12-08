// Local, memory-only demo using the real dashboard and campaign calculators.
// Run after an API build: node scripts/preview-profit-dashboard-demo.cjs
const path = require('node:path');
const root = path.resolve(__dirname, '..');
require(root + '/api/node_modules/reflect-metadata');
const express = require(root + '/api/node_modules/express');
const moment = require(root + '/api/node_modules/moment-timezone');
const { DecisionDashboardService } = require(root + '/api/dist/pages/dashboard/decision-dashboard.service');
const { CampaignProductService } = require(root + '/api/dist/pages/meta-ads/campaign-product.service');
const { customerManagerPages } = require(root + '/api/dist/pages/customer-manager/customer-manager-pages');

function createDemo(today = moment.tz('Asia/Dhaka').format('YYYY-MM-DD')) {
  const products = [
    { name: 'প্রোডাক্টিভ মুসলিম', price: 450, costPrice: 240, stock: 180, publisher: { name: 'Demo • Sandipon' } },
    { name: '৫০০ শব্দে কুরআনের ৭৫%', price: 350, costPrice: 170, stock: 12, publisher: { name: 'Demo • Sandipon' } },
    { name: 'The Barakah Effect', price: 550, costPrice: 290, stock: 95, publisher: { name: 'Demo • Library' } },
    { name: 'ইসলামী অর্থনীতি', price: 400, costPrice: 320, stock: 70, publisher: { name: 'Demo • Library' } },
  ].map((product, index) => ({ ...product, _id: String(index + 1).padStart(24, '0') }));
  const campaigns = [
    { campaignId: '10001', campaignName: 'Demo • Productive Muslim + Quran', spend: 550 },
    { campaignId: '10002', campaignName: 'Demo • Barakah readers', spend: 300 },
    { campaignId: '10003', campaignName: 'Demo • Economics launch', spend: 250 },
    { campaignId: '10004', campaignName: 'Demo • Unpaired awareness', spend: 100 },
  ];
  let mappings = campaigns.slice(0, 3).map((campaign, index) => ({ campaignId: campaign.campaignId,
    products: (index === 0 ? products.slice(0, 2) : [products[index + 1]]).map((product) => ({ productId: product._id, productName: product.name, kind: 'product' })),
  }));
  const orders = [], spend = [];
  // Include the previous month and comparison periods, with gradually growing demand.
  for (let offset = 89; offset >= 0; offset--) {
    const date = moment.tz(today, 'Asia/Dhaka').subtract(offset, 'days').format('YYYY-MM-DD');
    const breakdown = campaigns.map((campaign) => ({ ...campaign, metaPurchases: 4, metaPurchaseValue: 2200 }));
    spend.push({ date, spend: 1200, source: 'api', currency: 'BDT', breakdown });
    const count = offset < 7 ? 18 + offset % 4 : 13 + offset % 4;
    for (let index = 0; index < count; index++) {
      const product = products[index % products.length];
      const selected = [product];
      if (index === 0) selected.push(products[1]);
      const delivered = index < count - 5;
      const status = index === count - 1 ? 6 : index === count - 2 ? 9 : delivered ? 5 : 3;
      const source = ['facebook', 'facebook', 'instagram', 'google', 'direct', 'website'][index % 6];
      const campaign = campaigns[index % products.length === 0 || index % products.length === 1 ? 0 : index % products.length - 1];
      const lines = selected.map((item) => ({ _id: item._id, name: item.name, quantity: index % 5 === 0 ? 2 : 1, salePrice: item.price, costPriceAtOrder: item.costPrice }));
      orders.push({
        _id: 'demo-' + date + '-' + index, orderId: 'DEMO-' + date + '-' + index,
        createdAt: new Date(date + 'T06:00:00Z'), orderStatus: status,
        orderedItems: lines, grandTotal: lines.reduce((sum, line) => sum + line.salePrice * line.quantity, 0) + 60,
        deliveryCharge: 60, actualCourierCost: status === 9 ? 120 : 60, packagingCost: 5,
        paymentFee: 5, refundAmount: 0, returnLoss: status === 9 ? 30 : 0,
        paymentType: 'cash_on_delivery', paymentStatus: delivered ? 'paid' : 'unpaid',
        orderOrigin: index % 9 === 0 ? 'admin' : 'website', orderFrom: 'website',
        city: index % 2 ? 'Dhaka' : 'Chattogram',
        attribution: { lastTouch: { source, campaignId: campaign.campaignId, campaign: campaign.campaignName } },
      });
    }
  }
  const query = (rows) => ({ select() { return this; }, sort() { return this; }, populate() { return this; }, lean: async () => rows });
  const catalog = { find: (filter) => query(filter?._id?.$in ? products.filter((product) => filter._id.$in.map(String).includes(product._id)) : products) };
  const packages = { find: () => query([]) };
  const orderRows = (start, end, exclusive = false) => orders.filter((order) => order.createdAt >= new Date(start) && (exclusive ? order.createdAt < new Date(end) : order.createdAt <= new Date(end)));
  const spendRows = (start, end) => spend.filter((day) => day.date >= start && day.date <= end);
  const mappingModel = {
    find: () => query(mappings),
    findOne: ({ campaignId }) => query(mappings.find((mapping) => mapping.campaignId === campaignId)),
    deleteOne: async ({ campaignId }) => { mappings = mappings.filter((mapping) => mapping.campaignId !== campaignId); },
    findOneAndUpdate: async ({ campaignId }, update) => {
      mappings = mappings.filter((mapping) => mapping.campaignId !== campaignId);
      mappings.push({ campaignId, ...update.$set });
    },
  };
  const campaignService = new CampaignProductService(mappingModel, {
    find: ({ date }) => query(spendRows(date.$gte, date.$lte)),
    exists: async (filter) => campaigns.some((campaign) => campaign.campaignId === filter['breakdown.campaignId']),
  }, { find: ({ createdAt }) => query(orderRows(createdAt.$gte, createdAt.$lt, true)) }, catalog, packages);
  const dashboard = Object.create(DecisionDashboardService.prototype);
  dashboard.getOrders = async (start, end) => orderRows(start, end);
  dashboard.getSpendRows = async (start, end) => spendRows(start, end);
  dashboard.getManualSales = async () => [];
  dashboard.getCustomerHistory = async () => new Map();
  dashboard.productModel = catalog; dashboard.specialPackageModel = packages;
  dashboard.attachExperimentState = async () => {};
  dashboard.getGa4Analytics = async (start, end) => {
    const days = moment(end).diff(moment(start), 'days') + 1;
    return { available: true,
      funnel: { page_view: 900 * days, view_item: 600 * days, add_to_cart: 100 * days, begin_checkout: 35 * days },
      products: Object.fromEntries(products.map((product, index) => [product._id, { views: (index === 3 ? 800 : 160) * days, carts: 25 * days }])),
    };
  };
  function tracking(days) {
    const start = moment.tz(today, 'Asia/Dhaka').subtract(days - 1, 'days').format('YYYY-MM-DD');
    const rows = spendRows(start, today).map(({ date }) => {
      const selected = orders.filter((order) => order.createdAt.toISOString().startsWith(date));
      const manual = selected.filter((order) => order.orderOrigin === 'admin').length;
      const website = selected.length - manual;
      return { date, orders: selected.length, units: selected.reduce((sum, order) => sum + order.orderedItems.reduce((sum, item) => sum + item.quantity, 0), 0), websiteOrders: website, browserFired: website - 1, serverSent: website, untrackedWebsite: 0, manualSent: manual, failed: 0, coverage: 100 };
    });
    const totals = Object.fromEntries(['orders', 'units', 'websiteOrders', 'browserFired', 'serverSent', 'untrackedWebsite', 'manualSent', 'failed'].map((key) => [key, rows.reduce((sum, row) => sum + row[key], 0)]));
    return { rangeDays: days, totals: { ...totals, coverage: 100 }, days: rows.reverse(), failures: [] };
  }
  return { today, products, orders, spend, dashboard, campaignService, tracking };
}

function demoPage(page) {
  return page.replace('  initAuth();\n})();', '  init();\n})();')
    .replace('rangeStart = rangeEnd = dhakaToday();', `rangeEnd = dhakaToday();
    rangeStart = ymd(new Date(localDate(rangeEnd).setDate(localDate(rangeEnd).getDate() - 6)));
    document.querySelectorAll('.date-tab').forEach(function (tab) { tab.classList.toggle('active', tab.dataset.range === '7d'); });`)
    .replace('<div class="content">', `<div class="content"><aside class="panel" style="padding:12px;margin-bottom:12px;border-color:var(--color-accent)"><strong>DEMO DATA · Fictional sales and advertising</strong><p style="margin:6px 0;font-size:.8125rem">Explore date filters, profit, products and order sources. Customize campaigns to try product pairings; changes affect this demo only. Sample data covers the last 90 days.</p><a href="http://localhost:3000/upload/static/profit-dashboard.html">Return to live dashboard</a></aside>`)
    .replace('</head>', '<style>#syncBtn,#adAccountBtn,#metaBtn,.topbar-actions [onclick],.action-tag{display:none!important}</style></head>');
}

function createApp(demo = createDemo()) {
  const app = express();
  app.use(express.json({ limit: '16kb' }));
  app.get('/', (_req, res) => res.redirect('/upload/static/profit-dashboard.html'));
  app.get('/upload/static/profit-dashboard.html', (_req, res, next) => {
    const send = res.send;
    res.send = function (body) { res.send = send; return send.call(this, demoPage(body)); };
    next();
  });
  app.get('/upload/static/profit-dashboard.html', customerManagerPages(root));
  app.get('/upload/static/profit-dashboard-tokens.css', (_req, res) => res.sendFile(root + '/api/upload/static/profit-dashboard-tokens.css'));
  app.get('/api/v2/dashboard/decision-analytics', async (req, res, next) => {
    try { res.json(await demo.dashboard.getDecisionAnalytics(req.query.startDate, req.query.endDate)); } catch (error) { next(error); }
  });
  app.get('/api/meta-ads/campaign-products', async (req, res, next) => {
    try { res.json(await demo.campaignService.report(req.query.startDate, req.query.endDate)); } catch (error) { next(error); }
  });
  app.post('/api/meta-ads/campaign-products', async (req, res, next) => {
    try { res.json(await demo.campaignService.pair(req.body)); } catch (error) { next(error); }
  });
  app.get('/api/meta-ads/status', (_req, res) => res.json({ connected: false }));
  app.get('/api/dashboard/manual-sales', (_req, res) => res.json({ success: true, data: [] }));
  app.get('/api/dashboard/meta-tracking-health', (_req, res) => res.json({ success: true, data: demo.tracking(14) }));
  app.use('/api', (_req, res) => res.status(405).json({ success: false, message: 'Only sample campaign pairings can be changed in this demo.' }));
  app.use((error, _req, res, _next) => res.status(error.getStatus ? error.getStatus() : 500).json({ success: false, message: error.message }));
  return app;
}

module.exports = { createDemo, createApp };
if (require.main === module) {
  const port = Number(process.env.PROFIT_DEMO_PORT || 3008);
  createApp().listen(port, '127.0.0.1', () => console.log('Memory-only profit demo: http://localhost:' + port + '/upload/static/profit-dashboard.html'));
}
