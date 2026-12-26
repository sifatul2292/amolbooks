import { Request, Response, NextFunction } from 'express';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  renderAdminNav,
  SharedSidebarPage,
  withSharedSidebar,
} from './admin-sidebar';
import { ADMIN_PAGE_SESSION_SCRIPT } from './admin-page-gate';

// Custom admin pages, each served with the one shared sidebar. Tracked sources
// only; runtime uploads and the compiled admin stay untouched.
const PAGES: Record<string, { file: string; sidebar: SharedSidebarPage }> = {
  '/upload/static/customer-manager.html': {
    file: 'gtm-snippets/customer-manager.html',
    sidebar: { active: 'customer-manager.html', asideId: 'navigation', breakpoint: 768, offset: '.main', addMenuButton: false },
  },
  '/upload/static/staff-performance.html': {
    file: 'gtm-snippets/staff-performance.html',
    sidebar: { active: 'staff-performance.html', asideId: 'navigation', breakpoint: 900, offset: '.workspace', addMenuButton: false },
  },
  '/upload/static/team-tasks.html': {
    file: 'gtm-snippets/team-tasks.html',
    sidebar: { active: 'team-tasks.html', asideId: 'navigation', breakpoint: 900, offset: '.workspace', addMenuButton: false },
  },
  '/upload/static/whatsapp-inbox.html': {
    file: 'gtm-snippets/whatsapp-inbox.html',
    sidebar: { active: 'whatsapp-inbox.html', asideId: 'navigation', breakpoint: 900, offset: '.workspace', addMenuButton: false },
  },
  '/upload/static/search-insights.html': {
    file: 'gtm-snippets/search-insights.html',
    sidebar: { active: 'search-insights.html', asideId: 'navigation', breakpoint: 900, offset: '.workspace', addMenuButton: false },
  },
  '/upload/static/review-requests.html': {
    file: 'gtm-snippets/review-requests.html',
    sidebar: { active: 'review-requests.html', asideId: 'navigation', breakpoint: 900, offset: '.workspace', addMenuButton: false },
  },
  '/upload/static/book-gift-offers.html': {
    file: 'gtm-snippets/book-gift-offers.html',
    sidebar: { active: 'book-gift-offers.html', asideId: 'navigation', breakpoint: 768, offset: 'body', addMenuButton: true },
  },
  '/upload/static/publication-costs.html': {
    file: 'gtm-snippets/publication-costs.html',
    sidebar: { active: 'publication-costs.html', asideId: 'navigation', breakpoint: 768, offset: 'body', addMenuButton: true },
  },
  '/upload/static/profit-dashboard.html': {
    file: 'api/upload/static/profit-dashboard.html',
    sidebar: { active: 'profit-dashboard.html', asideId: 'sidebar', breakpoint: 992, offset: '.main', addMenuButton: false },
  },
  '/upload/static/import-woo-orders.html': {
    file: 'api/upload/static/import-woo-orders.html',
    sidebar: { active: 'import-woo-orders.html', asideId: 'sidebar', breakpoint: 700, offset: '.main', addMenuButton: true },
  },
};

export function customerManagerPages(root: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET') return next();
    const config = PAGES[req.path];
    if (config) {
      let page: string;
      try {
        page = readFileSync(join(root, config.file), 'utf8');
      } catch (_error) {
        return config.file.startsWith('api/upload/')
          ? next()
          : res.status(503).send('This page is unavailable.');
      }
      if (req.path === '/upload/static/profit-dashboard.html') {
        page = page.replace(
          "var API = window.location.hostname === 'localhost' ? 'http://localhost:3000' : 'https://apisub.amolbooks.com';",
          String.raw`var API = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname) ? window.location.origin : 'https://apisub.amolbooks.com';`,
        );
        page = page.replace(
          'function loadDashboard() {',
          `function loadDashboard() {
    window.dispatchEvent(new CustomEvent('amol:profit-range', { detail: { startDate: rangeStart, endDate: rangeEnd } }));`,
        );
        page = page.replace(
          "var rows = granularity === 'weekly' ? aggregateWeekly(trendData) : trendData.slice();",
          `var rows = granularity === 'weekly' ? aggregateWeekly(trendData) : trendData.slice();
    window.__amolProfitTrend = { rows: rows, granularity: granularity };
    window.dispatchEvent(new CustomEvent('amol:profit-trend', { detail: window.__amolProfitTrend }));`,
        );
        page = page.replace(
          /<\/body>\s*<\/html>\s*$/i,
          () => readFileSync(join(root, 'gtm-snippets/campaign-products.html'), 'utf8') +
            readFileSync(join(root, 'gtm-snippets/profit-dashboard-design.html'), 'utf8') + '</body></html>',
        );
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.type('html').send(withSharedSidebar(page, config.sidebar));
    }
    if (req.path === '/upload/static/custom-orders.html') {
      try {
        let page = readFileSync(
          join(root, 'api/upload/static/custom-orders.html'),
          'utf8',
        );
        // Keep the page's own sidebar (snapshot widget, view switching) but
        // replace its menu items with the shared menu.
        page = page.replace(
          /<nav class="sidebar-nav">[\s\S]*?<\/nav>/,
          () => `<nav class="sidebar-nav">${renderAdminNav('orders')}</nav>`,
        );
        // Add publication state only to the order-list request, not bundle saves.
        page = page.replace(
          /(function buildRequestBody\(\) \{[\s\S]*?)    return body;/,
          `$1    var publication = document.getElementById('orderPublication');
    if (!isIncompleteView && publication && publication.value) body.publisherId = publication.value;
    window.dispatchEvent(new CustomEvent('amol:order-filters', { detail: body }));
    return body;`,
        );
        page = page.replace(
          /<\/body>\s*<\/html>\s*$/i,
          () => readFileSync(join(root, 'gtm-snippets/order-publication-filter.html'), 'utf8') +
          readFileSync(join(root, 'gtm-snippets/order-publication-report.html'), 'utf8') +
          ADMIN_PAGE_SESSION_SCRIPT + '</body></html>',
        );
        // Gift orders use the same order list, with their saved fulfilment details.
        const giftDetails = readFileSync(join(root, 'gtm-snippets', 'gift-order-admin.html'), 'utf8');
        page = page.replace('</head>', giftDetails + '</head>')
          .replace('orderId:1, name:1, phoneNo:1,', 'isGiftOrder:1, giftWrap:1, giftWrapCharge:1, gift:1, orderId:1, name:1, phoneNo:1,')
          .replace("esc(o.orderId||o._id.slice(-6))+'</a></td>',", "esc(o.orderId||o._id.slice(-6))+'</a>'+window.AmolGiftOrderAdmin.badge(o)+'</td>',")
          .replace("var overlay=document.getElementById('productsModal');", "window.AmolGiftOrderAdmin.render(order);\n      var overlay=document.getElementById('productsModal');");

        // "Sent by" / note-author labels on the order rows.
        try {
          const attribution = readFileSync(
            join(root, 'gtm-snippets', 'staff-attribution.html'),
            'utf8',
          );
          const end = page.lastIndexOf('</body>');
          if (end !== -1 && !page.includes('id="ab-staff-attribution"')) {
            page = page.slice(0, end) + attribution + page.slice(end);
          }
        } catch (_error) {
          // The order page still works without the labels.
        }
        // Today's staff board and "who is calling" (after the labels script).
        try {
          const live = readFileSync(
            join(root, 'gtm-snippets', 'staff-live.html'),
            'utf8',
          );
          const end = page.lastIndexOf('</body>');
          if (end !== -1 && !page.includes('id="ab-staff-live"')) {
            page = page.slice(0, end) + live + page.slice(end);
          }
        } catch (_error) {
          // The order page still works without the board.
        }
        res.setHeader('Cache-Control', 'no-store');
        return res.type('html').send(page);
      } catch (_error) {
        return next();
      }
    }
    return next();
  };
}
