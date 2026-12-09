// Real calculators + real dashboard, backed only by fictional in-memory records.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { createDemo, createApp } = require('./preview-profit-dashboard-demo.cjs');
const demo = createDemo();
let server, browser;
(async () => {
  const expected = await demo.dashboard.getDecisionAnalytics(demo.today, demo.today);
  const data = expected.data;
  assert.ok(data.summary.expectedContribution.amount > 0);
  assert.ok(data.summary.realizedContribution.amount > 0);
  assert.ok(data.summary.expectedContribution.amount > data.summary.realizedContribution.amount);
  assert.equal(data.summary.adSpend.amount, 1200);
  for (const bridge of Object.values(data.profitBridge)) {
    const sum = bridge.revenue.amount - bridge.productCost.amount - bridge.deliveryCost.amount - bridge.packagingCost.amount - bridge.paymentAndLossCost.amount - bridge.adSpend.amount;
    assert.ok(Math.abs(sum - bridge.profit.amount) < .02, 'displayed profit reconciles with its ledger');
  }
  const campaign = (await demo.campaignService.report(demo.today, demo.today)).data;
  assert.equal(campaign.complete, true);
  assert.equal(campaign.summary.totalAdSpend, 1200);
  assert.equal(campaign.summary.pairedAdSpend, 1100);
  assert.equal(campaign.summary.unpairedCampaigns, 1);
  assert.equal(campaign.summary.averageRoas, Math.round(campaign.summary.revenue / 1100 * 100) / 100);
  assert.equal(campaign.results.find((row) => row.productIds.length === 2).campaignIds.length, 1);
  server = await new Promise((resolve) => { const listener = createApp(demo).listen(0, '127.0.0.1', () => resolve(listener)); });
  const origin = 'http://127.0.0.1:' + server.address().port;
  assert.equal((await fetch(origin + '/upload/static/profit-dashboard-tokens.css')).status, 200);
  for (const endpoint of ['/api/meta-ads/sync', '/api/dashboard/manual-sales', '/api/v2/dashboard/order-costs/DEMO']) {
    assert.equal((await fetch(origin + endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 405, 'no live mutation endpoint: ' + endpoint);
  }
  assert.equal((await fetch(origin + '/upload/static/custom-orders.html')).status, 404, 'other admin pages are not exposed by the demo');
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  page.setDefaultTimeout(10000);
  const errors = [], outbound = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('dialog', async (dialog) => { errors.push('Unexpected dialog: ' + dialog.message()); await dialog.dismiss(); });
  await page.route('**/*', (route) => {
    if (new URL(route.request().url()).origin !== origin) {
      if (route.request().resourceType() === 'fetch' || route.request().resourceType() === 'xhr') outbound.push(route.request().url());
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(origin + '/upload/static/profit-dashboard.html');
  await page.locator('[data-open-editor]').waitFor();
  assert.notEqual(await page.locator('.metric').first().evaluate((element) => getComputedStyle(element).borderRadius), '0px', 'dashboard design tokens are loaded');
  await page.waitForFunction(() => document.querySelector('#value-expected').textContent !== '—');
  assert.equal(await page.getByText('DEMO DATA · Fictional sales and advertising', { exact: true }).isVisible(), true);
  assert.equal(await page.locator('[data-range="7d"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('[data-summary] article').first().locator('strong').textContent(), '৳8,400');
  assert.equal(await page.locator('#productRows tr').count(), 4);
  assert.ok(await page.locator('#sourceRows tr').count() >= 5);
  assert.equal(await page.locator('#trendChart svg').count(), 1);
  await page.locator('#ab-readable-trend').waitFor();
  assert.equal(await page.locator('[data-trend-metric="revenue"] strong').textContent(), '৳77,260');
  assert.equal(await page.locator('#ab-profit-details').isVisible(), true, 'desktop retains the full ledger');
  assert.equal(await page.locator('#ab-tracking-details').isVisible(), true);
  assert.equal(await page.locator('#productRows tr').first().locator('td:visible').count(), 11, 'desktop keeps all product columns');
  await page.locator('[data-trend-metric="realizedContribution"]').click();
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await page.locator('[data-trend-metric="realizedContribution"]').evaluate((button) => button === document.activeElement), true, 'metric selection retains keyboard focus after drawing');
  const dailyTotal = await page.locator('[data-trend-metric="realizedContribution"] strong').textContent();
  await page.locator('[data-granularity="weekly"]').click();
  await page.waitForFunction(() => document.querySelector('.ab-trend-caption')?.textContent.includes('Weekly totals'));
  assert.equal(await page.locator('[data-trend-metric="realizedContribution"] strong').textContent(), dailyTotal, 'weekly aggregation preserves the selected daily total');
  assert.equal(await page.locator('.ab-trend-values tbody tr').count(), 2);
  await page.locator('[data-granularity="daily"]').click();
  await page.waitForFunction(() => document.querySelector('.ab-trend-caption')?.textContent.includes('Daily amounts'));
  await page.locator('[data-trend-metric="revenue"]').click();
  for (const width of [320, 375, 390, 414, 438, 768]) {
    await page.setViewportSize({ width, height: 1035 });
    const profitToggle = page.getByRole('button', { name: 'View profit calculation', exact: true });
    assert.equal(await page.locator('#ab-profit-details').isVisible(), false);
    assert.equal(await page.locator('#ab-tracking-details').isVisible(), false);
    assert.equal(await profitToggle.getAttribute('aria-expanded'), 'false');
    await profitToggle.focus(); await page.keyboard.press('Enter');
    assert.equal(await page.locator('#ab-profit-details').isVisible(), true, 'profit expands by keyboard at ' + width);
    await page.getByRole('button', { name: 'Hide profit calculation', exact: true }).click();
    await page.getByRole('button', { name: 'View Meta tracking details', exact: true }).click();
    assert.equal(await page.locator('#ab-tracking-details').isVisible(), true);
    await page.getByRole('button', { name: 'Hide Meta tracking details', exact: true }).click();
    const product = page.locator('#productRows tr').first();
    assert.equal(await product.locator('td:visible').count(), 2, 'phone shows only product and units at ' + width);
    assert.ok((await product.boundingBox()).height < 95, 'compact product row at ' + width);
    const campaignRow = page.locator('.ab-result-table tbody tr').first();
    const campaignValues = (await campaignRow.locator('td').allTextContents()).slice(1);
    assert.equal(await campaignRow.locator('td:visible').count(), 4, 'phone campaign shows its title, spend, orders and ROAS at ' + width);
    assert.ok((await campaignRow.boundingBox()).height < 125, 'compact campaign result at ' + width);
    const details = campaignRow.locator('[data-result-toggle]');
    assert.equal(await details.getAttribute('aria-expanded'), 'false');
    assert.equal(await details.evaluate((button) => button.getAttribute('aria-controls').split(' ').filter((id) => document.getElementById(id)).length), 6);
    await details.press('Enter');
    assert.equal(await details.getAttribute('aria-expanded'), 'true');
    assert.equal(await campaignRow.locator('td:visible').count(), 10, 'all figures can be revealed');
    assert.equal(await page.locator('.ab-result-table tbody tr').nth(1).locator('td:visible').count(), 4, 'other groups stay compact');
    await details.click();
    assert.equal(await campaignRow.locator('td:visible').count(), 4);
    assert.deepEqual((await campaignRow.locator('td').allTextContents()).slice(1), campaignValues, 'expanding and collapsing never changes financial figures');
    assert.ok(await page.locator('#ab-readable-trend').evaluate((svg) => Math.abs(svg.viewBox.baseVal.width - svg.getBoundingClientRect().width) < 2), 'chart uses actual screen width');
    assert.ok((await page.locator('#ab-readable-trend').boundingBox()).height <= 191, 'no wasted chart space');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no phone overflow at ' + width);
  }
  await page.setViewportSize({ width: 1440, height: 1100 });
  assert.equal(await page.locator('#ab-profit-details').isVisible(), true, 'desktop restores details after phone collapse');
  assert.equal(await page.locator('#productRows tr').first().locator('td:visible').count(), 11);
  assert.equal(await page.locator('.ab-result-table tbody tr').first().locator('td:visible').count(), 10, 'desktop campaign retains every column');
  assert.equal(await page.locator('[data-result-toggle]:visible').count(), 0, 'desktop needs no expansion control');
  assert.equal(await page.evaluate(() => localStorage.length), 0, 'demo never creates or replaces admin credentials');
  const out = path.resolve(__dirname, '../tmp/profit-demo'); fs.mkdirSync(out, { recursive: true });
  await page.screenshot({ path: out + '/desktop.png', animations: 'disabled' });
  await page.setViewportSize({ width: 438, height: 1035 });
  await page.locator('[data-results]').screenshot({ path: out + '/mobile-campaigns.png', animations: 'disabled', style: '.topbar { visibility: hidden !important; }' });
  await page.locator('#profit-products').screenshot({ path: out + '/mobile-products.png', animations: 'disabled' });
  await page.locator('#profit-calculation').screenshot({ path: out + '/mobile-profit-collapsed.png', animations: 'disabled' });
  await page.locator('#profit-trend').screenshot({ path: out + '/mobile-trend.png', animations: 'disabled' });
  await page.locator('#profit-tracking').screenshot({ path: out + '/mobile-tracking-collapsed.png', animations: 'disabled' });
  await page.evaluate(() => {
    const rows = window.__amolProfitTrend.rows.map((row, index) => ({ ...row, expectedContribution: index === 2 ? null : -100 }));
    window.dispatchEvent(new CustomEvent('amol:profit-trend', { detail: { rows, granularity: 'daily' } }));
  });
  await page.locator('[data-trend-metric="expectedContribution"]').click();
  await page.waitForFunction(() => document.querySelector('[data-trend-metric="expectedContribution"] strong').textContent === '—');
  assert.equal((await page.locator('.ab-trend-path').getAttribute('d')).match(/M/g).length, 2, 'missing values split the line instead of inventing a connection');
  assert.ok((await page.locator('.ab-trend-values').textContent()).includes('-100'));
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('amol:profit-trend', { detail: { rows: window.__amolProfitTrend.rows.map((row) => ({ ...row, expectedContribution: null })), granularity: 'daily' } }));
  });
  await page.getByText('Expected profit is unavailable for these dates.', { exact: true }).waitFor();
  await page.locator('[data-range="7d"]').click();
  await page.waitForFunction(() => document.querySelector('.ab-trend-chart') !== null);
  await page.locator('[data-open-editor]').click();
  const dialog = page.getByRole('dialog', { name: 'Campaign products' });
  await dialog.locator('[data-campaign-select]').selectOption('10004');
  await dialog.locator('[data-product-search]').fill('অর্থনীতি');
  await dialog.locator('[data-product-add]').click();
  await dialog.getByRole('button', { name: 'Save campaign', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('[data-popup-status]').textContent === 'Campaign saved.');
  assert.equal((await demo.campaignService.report(demo.today, demo.today)).data.summary.pairedAdSpend, 1200, 'Save only changes the sample mapping');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await page.locator('[data-range="today"]').click();
  await page.waitForFunction(() => document.querySelector('[data-summary] article strong')?.textContent === '৳1,200');
  await page.getByText('One day selected. Choose a longer range to see a trend.', { exact: true }).waitFor();
  await page.locator('[data-granularity="weekly"]').click();
  await page.getByText('One week selected. Choose a longer range to see a trend.', { exact: true }).waitFor();
  assert.equal(await page.locator('[data-trend-metric="adSpend"] strong').textContent(), '৳1,200');
  await page.locator('[data-granularity="daily"]').click();
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 1100 });
    await page.waitForFunction(() => document.querySelector('.ab-sb').getBoundingClientRect().right <= 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'demo fits ' + width);
    if (width === 390) await page.screenshot({ path: out + '/mobile.png', animations: 'disabled' });
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(outbound, []);
  console.log('Profit demo checks passed: reconciled real profit/ROAS calculators, 90-day memory fixtures, date filters, campaign edits, no credentials or live API traffic, blocked unrelated writes and responsive UI.');
})().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});
