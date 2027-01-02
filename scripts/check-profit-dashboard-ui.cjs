// Profit & Growth in a real browser, with the sample data of preview-profit-dashboard.cjs.
// Two independent halves; run them side by side:
//   NODE_PATH=<folder that has playwright> node scripts/check-profit-dashboard-ui.cjs behaviour
//   NODE_PATH=<folder that has playwright> node scripts/check-profit-dashboard-ui.cjs layout
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const part = process.argv[2];
assert.ok(['behaviour', 'layout'].includes(part), 'Say which half to run: behaviour or layout');
const port = part === 'layout' ? 3062 : 3061, origin = 'http://localhost:' + port;
const out = root + '/tmp/profit-dashboard';
const server = spawn(process.execPath, [root + '/scripts/preview-profit-dashboard.cjs'], { env: { ...process.env, PREVIEW_PEOPLE: 0, PORT: String(port), PREVIEW_ORDER_S: '0', PREVIEW_MONGO_PORT: part === 'layout' ? '27062' : '27061' }, stdio: ['ignore', 'pipe', 'inherit'] });
let browser;

(async () => {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Preview did not start')), 40000);
    server.once('exit', (code) => reject(new Error('Preview stopped: ' + code)));
    server.stdout.on('data', (data) => { if (String(data).includes('Sample data')) { clearTimeout(timer); resolve(); } });
  });
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  page.setDefaultTimeout(8000);
  const errors = [], analytics = [], tracking = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (request.url().includes('/decision-analytics')) analytics.push(request.url());
    if (request.url().includes('/meta-tracking-health')) tracking.push(request.url());
  });
  const ready = () => page.waitForFunction(() => !document.querySelector('#main').classList.contains('is-busy') && !document.querySelector('#report').hidden);
  const text = (selector) => page.locator(selector).innerText();
  const digits = (value) => Number(String(value).replace(/−/g, '-').replace(/[^\d.-]/g, ''));

  if (part === 'behaviour') {
  // 1. Opens on today, shows what the API returned, asks for tracking health only when needed.
  await page.goto(origin + '/preview#profit-dashboard.html'); await page.waitForURL('**/profit-dashboard.html*'); await ready();
  assert.equal(await page.locator('[data-range="today"]').getAttribute('aria-pressed'), 'true');
  assert.equal(tracking.length, 0, 'tracking health waits for its own section');
  // The API's own answer for the period on screen, to compare the page with.
  const api = (route) => page.evaluate(async (route) => (await (await fetch(route + '?startDate=' + document.querySelector('#customFrom').value + '&endDate=' + document.querySelector('#customTo').value, { headers: { administrator: localStorage.getItem('co_admin_token') } })).json()).data, route);
  await page.locator('[data-range="month"]').click(); await ready();
  const month = await api('/api/v2/dashboard/decision-analytics');
  assert.equal(digits(await text('#heroExpected .hero-value')), Math.round(month.summary.expectedContribution.amount));
  assert.equal(digits(await text('#heroRealized .hero-value')), Math.round(month.summary.realizedContribution.amount));
  const steps = (await page.locator('#profitBridge .amount').allInnerTexts()).map(digits);
  assert.equal(steps.length, 7);
  assert.ok(Math.abs(steps.slice(0, 6).reduce((sum, value) => sum + value, 0) - steps[6]) <= 4, 'the money rows add up to the profit');

  // 2. A period seen a moment ago opens at once, without another request.
  let before = analytics.length;
  await page.locator('[data-range="today"]').click(); await page.locator('[data-range="month"]').click(); await ready();
  assert.equal(analytics.length, before);
  assert.equal(digits(await text('#heroExpected .hero-value')), Math.round(month.summary.expectedContribution.amount));

  // 3. A slow old answer can never replace the newer period; old numbers fade meanwhile.
  let release; const held = new Promise((resolve) => { release = resolve; });
  await page.route('**/decision-analytics**', async (route) => { await held; await route.continue(); }, { times: 1 });
  await page.locator('[data-range="lastmonth"]').click();
  assert.ok(await page.locator('#report.is-stale').count(), 'numbers of another period are faded while loading');
  await page.locator('[data-range="yesterday"]').click(); await ready();
  const caption = await text('#periodCaption'), value = await text('#heroExpected .hero-value');
  release(); await page.waitForTimeout(700);
  assert.equal(await text('#periodCaption'), caption);
  assert.equal(await text('#heroExpected .hero-value'), value);

  // 4. A failed period shows an error, not the previous period's profit. Try again works.
  await page.route('**/decision-analytics**', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Sample failure"}' }), { times: 1 });
  await page.locator('[data-range="7d"]').click(); await page.locator('#errorBanner').waitFor();
  assert.ok((await text('#errorBanner')).includes('Sample failure'));
  assert.equal(await page.locator('#report').isVisible(), false);
  await page.locator('#retryBtn').click(); await ready();
  assert.equal(await page.locator('#errorBanner').isVisible(), false);

  // 5. The period and the section survive a reload.
  await page.locator('[data-range="month"]').click(); await page.locator('#tab-products').click(); await page.reload(); await ready();
  assert.equal(await page.locator('[data-range="month"]').getAttribute('aria-pressed'), 'true');
  assert.ok(await page.locator('#pane-products').isVisible());

  // 6. Products: search, sort, filters, details.
  const names = () => page.locator('.product-row .product-name').allInnerTexts();
  const column = async (index) => (await page.locator('.product-row td:nth-child(' + index + ')').allInnerTexts()).map(digits);
  const all = (await names()).length;
  assert.equal(all, month.productPerformance.totalProducts);
  await page.locator('#productHead button', { hasText: 'Net sales' }).click();
  let sales = await column(3); assert.deepEqual(sales, [...sales].sort((a, b) => b - a));
  await page.locator('#productHead button', { hasText: 'Net sales' }).click();
  sales = await column(3); assert.deepEqual(sales, [...sales].sort((a, b) => a - b));
  await page.locator('#productChips button', { hasText: 'Losing money' }).click();
  assert.ok((await column(4)).every((profit) => profit < 0) && (await names()).length > 0);
  await page.locator('#productChips button', { hasText: 'All' }).click();
  await page.locator('#productSearch').fill('সন্দীপন');
  assert.ok((await names()).length < all && (await names()).every((name) => name.includes('সন্দীপন')));
  await page.locator('#productSearch').fill('no such book');
  await page.locator('#productRows button', { hasText: 'Clear filters' }).click();
  assert.equal((await names()).length, all);
  await page.locator('.expand').first().focus(); await page.keyboard.press('Enter');
  assert.ok((await text('.product-more')).includes('Units by source'));
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-expanded')), 'true', 'focus stays on the opened row');

  // 7. Chart: hover, keys, hidden lines, table.
  await page.locator('#tab-overview').click();
  await page.locator('.trend-chart').scrollIntoViewIfNeeded();
  // The tab may still be settling: point at where the chart is now, as a person would.
  for (let turn = 0; turn < 20 && !(await page.locator('#trendTip').isVisible()); turn++) {
    const box = await page.locator('.trend-chart').boundingBox();
    await page.mouse.move(box.x + box.width / 2 + turn, box.y + 100);
    await page.waitForTimeout(50);
  }
  assert.ok((await text('#trendTip')).includes('Expected profit'));
  await page.mouse.move(5, 5); await page.locator('.trend-chart').focus();
  await page.keyboard.press('ArrowRight'); const first = await text('#trendTip');
  await page.keyboard.press('ArrowRight'); assert.notEqual(await text('#trendTip'), first);
  await page.locator('[data-series="revenue"]').click(); assert.equal(await page.locator('.chart-line').count(), 3);
  await page.locator('#trendTableBtn').click();
  assert.equal(await page.locator('#trendTable tbody tr').count(), Number((await text('#trendTable tbody tr:first-child td:first-child')).match(/\d+/)[0]), 'one row for every day so far this month');
  await page.locator('#trendTableBtn').click(); await page.locator('[data-series="revenue"]').click();

  // 8. Last 30 days: thirty days, ending today.
  await page.locator('[data-range="30d"]').click(); await ready();
  const from = await page.locator('#customFrom').inputValue(), to = await page.locator('#customTo').inputValue();
  assert.equal((new Date(to) - new Date(from)) / 86400000 + 1, 30);
  assert.equal(to, await page.evaluate(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' })));

  // 9. Books sold and ad cost match the two reports they come from.
  const sold = (await api('/api/v2/dashboard/decision-analytics')).productPerformance.rows, ads = await api('/api/meta-ads/campaign-products');
  const bookCells = async (row) => (await page.locator('#bookRows tr').nth(row).locator('td').allInnerTexts());
  await page.waitForFunction(() => !document.querySelector('#bookRows').textContent.includes('…'));
  let line = await bookCells(0);
  assert.ok(line[0].includes(sold[0].name)); assert.equal(digits(line[1]), sold[0].units); assert.equal(digits(line[2]), sold[0].netSales.amount);
  const single = ads.results.find((group) => group.productIds.length === 1), pair = ads.results.find((group) => group.productIds.length === 2);
  assert.equal(digits(line[3]), Math.round(single.spend)); assert.equal(digits(line[4]), Math.round(single.spend / single.units)); assert.equal(digits(line[5].replace('×', '')), single.roas);
  assert.equal(await page.locator('#bookRows small', { hasText: 'shared by 2 books' }).count(), 2);
  assert.ok((await text('#bookRows')).includes('No paired ad'));
  assert.ok((await text('#bookNote')).includes(Math.round(ads.summary.totalAdSpend - ads.summary.pairedAdSpend).toLocaleString('en-BD')));
  assert.equal(await page.locator('#bookRows tr').count(), sold.length, 'every sold book is listed');
  assert.ok((await text('#bookCount')).startsWith(sold.length + ' books sold, ' + sold.reduce((sum, row) => sum + row.units, 0).toLocaleString('en-BD')));
  // Covers: only those near the screen are loaded, and a lost one leaves a quiet box.
  assert.equal(await page.locator('#bookRows img.book-cover[loading="lazy"]').count(), sold.filter((row) => row.image).length);
  assert.equal(await page.locator('#bookRows .book-cover').count(), sold.length, 'a book without a cover keeps its place');
  await page.locator('#bookRows img.book-cover').first().evaluate((image) => new Promise((resolve) => { image.addEventListener('error', () => setTimeout(resolve)); image.src = '/no-such-cover.webp'; }));
  assert.equal(await page.locator('#bookRows tr').first().locator('div.book-cover').count(), 1);
  await page.locator('#bookFind').fill(sold[1].name); assert.equal(await page.locator('#bookRows tr').count(), 1);
  await page.locator('#bookFind').fill('nothing like this'); assert.ok((await text('#bookRows')).includes('No sold book matches'));
  await page.locator('#bookFind').fill('');
  await page.locator('[data-books="spend"]').click();
  assert.equal(digits((await bookCells(0))[3].split('\n')[0]), Math.round(Math.max(single.spend, pair.spend)));
  await page.locator('[data-books="units"]').click();
  await page.route('**/campaign-products**', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Sample ad failure"}' }), { times: 1 });
  await page.locator('[data-range="yesterday"]').click(); await ready();
  await page.waitForFunction(() => document.querySelector('#bookNote').textContent.includes('Sample ad failure'));
  assert.ok(digits((await bookCells(0))[1]) > 0, 'copies stay readable when ad cost fails');

  // 10. Calendar: every day so far, adding up to the month; browsing keeps the period.
  await page.locator('#calendarPanel').scrollIntoViewIfNeeded(); await page.locator('[data-day]').first().waitFor();
  const today = Number(to.slice(8)), cells = (selector) => page.locator(selector).allTextContents();
  assert.equal(await page.locator('[data-day]').count(), today);
  assert.equal((await cells('.cal-line:not(.profit) .wide')).map(digits).reduce((sum, value) => sum + value, 0), Math.round(month.summary.netRevenue.amount));
  assert.ok(Math.abs((await cells('.cal-line.profit .wide')).map(digits).reduce((sum, value) => sum + value, 0) - month.summary.expectedContribution.amount) <= today / 2 + 1);
  const best = month.trend.filter((row) => row.copies > 0).sort((a, b) => b.copies - a.copies || b.revenue - a.revenue);
  assert.equal(month.trend.reduce((sum, row) => sum + row.copies, 0), month.productPerformance.rows.reduce((sum, row) => sum + row.units, 0), 'copies by day and by book are the same copies');
  const marked = async () => page.locator('.cal-day.best').evaluateAll((all) => all.map((one) => one.dataset.day + one.querySelector('.cal-best').textContent));
  assert.deepEqual(await marked(), (best.length < 2 ? [] : best.slice(0, Math.min(3, Math.ceil(best.length / 4)))).sort((a, b) => a.date.localeCompare(b.date)).map((row) => row.date + '★ ' + row.copies.toLocaleString('en-BD')));
  assert.ok(await page.locator('#calNext').isDisabled());
  const kept = await text('#periodCaption');
  await page.route('**/decision-analytics**', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Sample month failure"}' }), { times: 1 });
  await page.locator('#calPrev').click();
  await page.locator('#calBody button', { hasText: 'Try again' }).click(); await page.locator('[data-day]').first().waitFor();
  assert.equal(await text('#periodCaption'), kept);
  assert.equal((await marked()).length, 3, 'a whole month has three best days');
  assert.notEqual((await page.locator('[data-day]').first().getAttribute('data-day')).slice(0, 7), to.slice(0, 7)); await page.locator('#calNext').click(); await page.locator('[data-day]').first().waitFor();
  const day = page.locator('[data-day]').first(), date = await day.getAttribute('data-day');
  await day.focus(); await page.keyboard.press('Enter');
  const profit = digits(await page.locator('#calDay .fact dd').nth(1).innerText());
  assert.equal(profit, digits(await day.locator('.profit .wide').textContent()));
  await page.locator('#calDay button', { hasText: 'Show books and ads' }).click(); await ready();
  assert.equal(await page.locator('#customFrom').inputValue(), date); assert.equal(await page.locator('#customTo').inputValue(), date);
  assert.equal(digits(await text('#heroExpected .hero-value')), profit, 'the day and the headline agree');
  await page.locator('[data-range="month"]').click(); await ready();

  // 11. Deleting a phone sale asks first.
  await page.getByRole('button', { name: 'Add data' }).click();
  const list = page.locator('#manualSalesList .recent-row'), count = await list.count();
  assert.ok(count > 0);
  await list.first().getByRole('button', { name: 'Delete' }).click(); await list.first().getByRole('button', { name: 'Keep' }).click();
  assert.equal(await list.count(), count);
  await list.first().getByRole('button', { name: 'Delete' }).click(); await list.first().locator('[data-delete]').click();
  await page.waitForFunction((n) => document.querySelectorAll('#manualSalesList .recent-row').length === n - 1, count);
  // Saving ad spend refreshes the numbers even though this period was just loaded.
  before = analytics.length;
  await page.locator('[data-drawer="spend"]').click(); await page.locator('#spendAmount').fill('9000'); await page.locator('#spendSave').click();
  await page.waitForFunction(() => document.querySelector('#spendStatus').textContent === 'Ad spend saved.');
  assert.ok(analytics.length > before);
  await page.keyboard.press('Escape'); await ready();

  } else {
  // 12. Every section fits every width.
  await page.goto(origin + '/preview#profit-dashboard.html'); await page.waitForURL('**/profit-dashboard.html*'); await ready();
  await page.locator('[data-range="month"]').click(); await ready();
  await page.locator('#calendarPanel').scrollIntoViewIfNeeded(); await page.locator('[data-day]').first().click();
  fs.mkdirSync(out, { recursive: true });
  for (const width of [320, 390, 768, 1100, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const tab of ['overview', 'products', 'ads', 'orders', 'health']) {
      await page.locator('#tab-' + tab).click();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), tab + ' overflows at ' + width);
      if (tab === 'ads') {
        const open = page.locator('#ab-campaign-products [data-open-editor]'); await open.waitFor();
        const at = await open.boundingBox(); assert.ok(at.x >= 0 && at.x + at.width <= width - 16, 'campaign button is cut off at ' + width);
        if (width <= 768) assert.ok(await page.locator('.ab-result-table').evaluate((table) => table.scrollWidth <= table.clientWidth + 1 && table.getBoundingClientRect().right <= innerWidth), 'campaign results fit at ' + width);
      }
      if (width === 390 || width === 1440) { await page.waitForTimeout(150); await page.screenshot({ path: out + '/' + tab + '-' + width + '.png', fullPage: true }); }
    }
    await page.locator('#tab-overview').click();
    assert.ok(await page.locator('.cal-day, .cal-line').evaluateAll((items) => items.every((item) => item.scrollWidth <= item.clientWidth + 1)), 'calendar numbers fit their day at ' + width);
    assert.ok(await page.locator('.calendar').evaluate((table) => table.getBoundingClientRect().right <= innerWidth), 'calendar fits at ' + width);
    assert.ok(await page.locator('.cal-day.best').evaluateAll((all) => all.every((day) => {
      const box = (node) => { const range = document.createRange(); range.selectNodeContents(node); return range.getBoundingClientRect(); };
      const date = box(day.querySelector('.cal-date')), star = day.querySelector('.cal-best').getBoundingClientRect(), own = day.getBoundingClientRect();
      return star.left >= own.left && star.right <= own.right && (star.left >= date.right || star.top >= date.bottom - 4);
    })), 'the star never covers the date at ' + width);
    const svg = await page.locator('.trend-chart').boundingBox(), panel = await page.locator('#trendChart').boundingBox();
    assert.ok(Math.abs(svg.width - panel.width) <= 1, 'chart follows the width at ' + width);
  }
  assert.equal(tracking.length, 1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#rangeSelect').selectOption('yesterday'); await ready();
  assert.ok((await text('#periodCaption')).length > 0);
  await page.locator('#menuBtn').click(); assert.ok(await page.locator('#sidebar').isVisible());
  await page.keyboard.press('Escape'); await page.locator('#sidebar').waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Add data' }).click(); await page.waitForTimeout(400);
  const drawer = await page.locator('#dataDrawer').boundingBox();
  assert.ok(drawer.x >= 0 && drawer.x + drawer.width <= 390.5, 'the form fits the phone');
  await page.keyboard.press('Escape');

  // 13. An ended session asks to sign in, then carries on.
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => { localStorage.setItem('profit_admin_token', 'ended'); localStorage.setItem('co_admin_token', 'ended'); });
  await page.reload(); await page.locator('#signIn').waitFor();
  await page.locator('#signInUser').fill('sample'); await page.locator('#signInPass').fill('sample'); await page.locator('#signInBtn').click();
  await ready(); assert.equal(await page.locator('#signIn').isVisible(), false);

  }
  assert.deepEqual(errors, []);
  console.log('Profit dashboard ' + part + ' checks passed.');
})().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close();
  server.removeAllListeners('exit');
  if (server.exitCode === null) await new Promise((resolve) => { server.once('exit', resolve); server.kill('SIGTERM'); });
});
