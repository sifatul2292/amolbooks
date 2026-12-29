// One menu, with one look and live numbers, for every custom admin page (orders, customer manager,
// staff performance, WhatsApp inbox, book gift offers, profit dashboard, customer searches,
// WooCommerce import). Add or move a menu item here only; pages receive it when they are served.
import { ADMIN_PAGE_SESSION_SCRIPT } from './admin-page-gate';

const ADMIN_DASHBOARD = 'https://adminsub.amolbooks.com/dashboard';

interface NavItem {
  label: string;
  href: string;
  icon: string;
  id?: string;
  sub?: boolean;
  /** Which live number (GET /api/admin-live) stands beside the item. */
  live?: 'processing' | 'messages' | 'tasks';
  hideForSalesman?: boolean;
}

interface NavSection {
  label: string;
  hideForSalesman?: boolean;
  items: NavItem[];
}

export const ADMIN_NAV: NavSection[] = [
  {
    label: 'Sales',
    items: [
      { label: 'Orders (Angular)', href: ADMIN_DASHBOARD, icon: 'fa-list-ul' },
      { label: 'Amolbooks Orders', href: 'custom-orders.html', icon: 'fa-sliders-h', id: 'navOrders', live: 'processing' },
      { label: 'Incomplete Order', href: 'custom-orders.html?view=incomplete', icon: 'fa-clock', id: 'navIncompleteOrders', sub: true },
      { label: 'Import WooCommerce', href: 'import-woo-orders.html', icon: 'fa-file-import', hideForSalesman: true },
      { label: 'Customer Manager', href: 'customer-manager.html', icon: 'fa-address-book', id: 'navCustomerManager' },
      { label: 'WhatsApp Inbox', href: 'whatsapp-inbox.html', icon: 'fa-comments', id: 'navWhatsappInbox', live: 'messages' },
      { label: 'Staff Performance', href: 'staff-performance.html', icon: 'fa-trophy', id: 'navStaffPerformance' },
      { label: 'Team Tasks', href: 'team-tasks.html', icon: 'fa-list-check', id: 'navTeamTasks', live: 'tasks' },
    ],
  },
  {
    label: 'Inventory',
    items: [
      { label: 'Stock Management', href: 'custom-orders.html?view=stock', icon: 'fa-boxes-stacked', id: 'navStock' },
      { label: 'Book Gift Offers', href: 'book-gift-offers.html', icon: 'fa-gift', id: 'navBookGiftOffers', hideForSalesman: true },
      { label: 'Publication Costs', href: 'publication-costs.html', icon: 'fa-percentage', id: 'navPublicationCosts', hideForSalesman: true },
    ],
  },
  {
    label: 'Analytics',
    hideForSalesman: true,
    items: [
      { label: 'Live Visitors', href: 'live-visitors.html', icon: 'fa-tower-broadcast', id: 'navLiveVisitors', hideForSalesman: true },
      { label: 'Customer Journeys', href: 'customer-journeys.html', icon: 'fa-route', id: 'navCustomerJourneys', hideForSalesman: true },
      { label: 'Customer & Bundle Insights', href: 'custom-orders.html?view=insights', icon: 'fa-users', id: 'navInsights', hideForSalesman: true },
      { label: 'Profit Dashboard', href: 'profit-dashboard.html', icon: 'fa-chart-line', hideForSalesman: true },
      { label: 'Customer Searches', href: 'search-insights.html', icon: 'fa-magnifying-glass', id: 'navCustomerSearches', hideForSalesman: true },
      { label: 'Review Requests', href: 'review-requests.html', icon: 'fa-star', id: 'navReviewRequests', hideForSalesman: true },
    ],
  },
  {
    label: 'Navigation',
    hideForSalesman: true,
    items: [
      { label: 'Back to Admin', href: ADMIN_DASHBOARD, icon: 'fa-arrow-left', hideForSalesman: true },
    ],
  },
];

const LOGO = '/api/storefront-assets/amol-mark.v1.webp';

const html = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** Menu items; `active` is the href of the open page. */
export function renderAdminNav(active = ''): string {
  return ADMIN_NAV.map((section) => {
    const items = section.items.map((item) => {
      const current = item.href === active;
      return (
        `<a href="${html(item.href)}" class="ab-sb-item${item.sub ? ' ab-sb-sub' : ''}${current ? ' active' : ''}"` +
        (item.id ? ` id="${item.id}"` : '') +
        (item.hideForSalesman ? ' data-salesman-hidden' : '') +
        (current ? ' aria-current="page"' : '') +
        (item.live ? ` data-live="${item.live}"` : '') +
        `><i class="fas ${item.icon}"></i> ${html(item.label)}</a>`
      );
    });
    return `<div class="ab-sb-label"${section.hideForSalesman ? ' data-salesman-hidden' : ''}>${section.label}</div>` + items.join('');
  }).join('');
}

export interface SharedSidebarPage {
  /** Menu href to highlight. */
  active: string;
  /** Keeps the page's own menu button working (it toggles `.open` on this id). */
  asideId: string;
  /** Below this width the menu slides in; matches the page's own breakpoint. */
  breakpoint: number;
  /** Selector whose left margin makes room for the menu on wide screens. */
  offset: string;
  /** True when the page has no menu button of its own. */
  addMenuButton: boolean;
}

// Every rule is scoped to .ab-sb so page styles do not leak in either direction.
function sidebarCss(page: SharedSidebarPage): string {
  return `
.ab-sb{position:fixed;top:0;left:0;bottom:0;z-index:300;width:240px;display:flex;flex-direction:column;margin:0;padding:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#c9d4ce transparent;background:#fff;border:0;border-right:1px solid #e1e8e4;transition:transform .22s cubic-bezier(.16,1,.3,1),visibility .22s;font-family:"Anek Bangla",system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased;box-sizing:border-box;text-align:left;line-height:1.4;color:#14231b;view-transition-name:ab-sb}
.ab-sb *{box-sizing:border-box}
.ab-sb-logo{display:flex;align-items:center;gap:11px;margin:0;padding:20px 20px 10px;color:inherit;text-decoration:none}
.ab-sb-logo img{display:block;flex:none;width:46px;height:30px}
.ab-sb-logo strong{display:block;font-size:17px;font-weight:600;color:#14231b;line-height:1.25}
.ab-sb-logo small{display:block;font-size:13px;color:#5f6f66;line-height:1.3}
.ab-sb-nav{display:block;flex:1 0 auto;margin:0;padding:6px 0 14px}
.ab-sb-label{margin:0;padding:12px 22px 5px;font-size:13px;line-height:1.4;color:#5f6f66}
.ab-sb-item{display:flex;align-items:center;gap:11px;min-height:40px;margin:0 10px;padding:8px 12px;font-size:14.5px;font-weight:400;color:#43534a;text-decoration:none;cursor:pointer;border-radius:8px;transition:background-color .12s,color .12s;-webkit-tap-highlight-color:transparent}
.ab-sb-item:hover{background:#eef3f0;color:#14231b}
.ab-sb-item.active{background:#e2f3e8;color:#085a31;font-weight:500}
.ab-sb a:focus-visible,.ab-sb button:focus-visible{outline:2px solid #0c7440;outline-offset:1px}
.ab-sb-item i{flex:none;width:18px;text-align:center;font-size:13px;opacity:.85}
.ab-sb-item.ab-sb-sub{padding-left:32px}
.ab-sb-item[data-count]::after{content:attr(data-count);flex:none;min-width:24px;margin-left:auto;padding:1px 7px;border-radius:12px;background:#0c7440;color:#fff;font-size:12.5px;font-weight:600;line-height:20px;text-align:center;font-variant-numeric:tabular-nums}
.ab-sb-item[data-live="messages"][data-count]::after{background:#c42b1f}
.ab-sb-item[data-live="tasks"][data-count]::after{background:#dfe8e3;color:#14231b}
.ab-sb-item.ab-sb-bump::after{animation:ab-sb-bump .5s ease-out}
@keyframes ab-sb-bump{40%{transform:scale(1.25)}}
.ab-sb-snap{margin:0 14px 12px;border-radius:12px;background:#f5f8f6;font-size:13.5px}
.ab-sb-snap button{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:42px;margin:0;padding:8px 14px;border:0;border-radius:12px;background:none;color:#43534a;font:500 13.5px/1.4 inherit;font-family:inherit;cursor:pointer}
.ab-sb-snap button i{font-size:10px;transition:transform .15s}
.ab-sb-snap button[aria-expanded="true"] i{transform:rotate(180deg)}
.ab-sb-snap dl{margin:0;padding:0 14px 6px}
.ab-sb-snap dl[hidden]{display:none}
.ab-sb-snap dl div{display:flex;justify-content:space-between;gap:10px;padding:5px 0}
.ab-sb-snap dt{color:#5f6f66}
.ab-sb-snap dd{margin:0;font-weight:600;font-variant-numeric:tabular-nums}
.ab-sb-snap dd.loss{color:#c42b1f}
.ab-sb-footer{margin:0;padding:12px 22px 18px;border-top:1px solid #e1e8e4}
.ab-sb-footer a{display:flex;align-items:center;gap:11px;min-height:32px;font-size:14px;color:#43534a;text-decoration:none}
.ab-sb-footer a:hover{color:#14231b}
.ab-sb.ab-sb-salesman [data-salesman-hidden]{display:none!important}
.ab-sb-overlay{display:none;position:fixed;inset:0;z-index:299;background:rgba(12,28,20,.45)}
.ab-sb-fab{display:none;position:fixed;left:12px;bottom:12px;z-index:298;width:46px;height:46px;margin:0;padding:0;border:0;border-radius:50%;background:#0c7440;color:#fff;font-size:17px;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(12,28,20,.25);cursor:pointer}
@media (max-width:${page.breakpoint}px){.ab-sb{width:min(290px,86vw);transform:translateX(-100%);visibility:hidden}.ab-sb.open{transform:none;visibility:visible;box-shadow:12px 0 40px rgba(12,28,20,.2)}.ab-sb.open~.ab-sb-overlay{display:block}.ab-sb-fab{display:flex}.ab-sb-item{min-height:44px}}
@media (min-width:${page.breakpoint + 1}px){${page.offset}{margin-left:240px}}
@media (prefers-reduced-motion:reduce){.ab-sb,.ab-sb *{transition:none!important;animation:none!important}}
/* Moving between the pages: the menu stands still and only the content changes. */
@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}::view-transition-group(*),::view-transition-old(*),::view-transition-new(*){animation-duration:.12s}}
`;
}

// Runs right after the menu is parsed: the last known numbers, the staff member's items and the
// scroll position are there before the first paint, so the menu does not jump between pages.
const SIDEBAR_SCRIPT = `<script>
(function () {
  var sb = document.querySelector('.ab-sb');
  if (!sb || window.AmolMenu) return;
  var API = /^(localhost|127\\.0\\.0\\.1|\\[::1\\])$/.test(location.hostname) ? location.origin : 'https://apisub.amolbooks.com';
  var EVERY = 8000, SLOWEST = 60000, SNAP_KEEP = 180000;
  var WORDS = { processing: 'orders in processing', messages: 'chats to answer', tasks: 'open tasks for you today' };
  var last = null, latest = null, timer = null, asking = null, askAgain = false, failures = 0, snapAsking = false;
  function token() {
    try { return localStorage.getItem('co_admin_token') || localStorage.getItem('profit_admin_token') || ''; } catch (_) { return ''; }
  }
  function read(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (_) { return null; } }
  function save(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {} }
  function claims(value) {
    try { return JSON.parse(atob(value.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (_) { return {}; }
  }
  // Numbers kept from the last page belong to the person who was signed in then.
  function mine() { return String(claims(token())._id || '') + '|' + (localStorage.getItem('ab_task_owner') || ''); }

  function paint(data, quiet) {
    var values = { processing: data.orders && data.orders.processing, messages: data.messages && data.messages.waiting, tasks: data.tasks && data.tasks.open };
    Array.prototype.forEach.call(sb.querySelectorAll('[data-live]'), function (item) {
      var key = item.getAttribute('data-live'), value = Number(values[key]) || 0, before = item.getAttribute('data-count');
      var text = value > 999 ? '999+' : String(value);
      if (!value) { item.removeAttribute('data-count'); item.removeAttribute('title'); return; }
      if (before === text) return;
      item.setAttribute('data-count', text);
      item.title = value.toLocaleString('en-US') + ' ' + WORDS[key];
      if (quiet || Number(before || 0) >= value) return;
      item.classList.remove('ab-sb-bump');
      void item.offsetWidth;
      item.classList.add('ab-sb-bump');
    });
  }
  function tell(name, detail) { window.dispatchEvent(new CustomEvent(name, { detail: detail })); }
  function plan(wait) {
    clearTimeout(timer);
    timer = document.hidden ? null : setTimeout(function () { refresh(); }, wait);
  }
  // Pages call refresh(true) after they change an order: the answer then includes that change.
  function refresh(fresh) {
    if (!token()) { plan(EVERY); return Promise.resolve(null); }
    if (asking) { askAgain = askAgain || !!fresh; return asking; }
    clearTimeout(timer);
    var who = mine(), owner = localStorage.getItem('ab_task_owner') || '';
    var stop = window.AbortController ? new AbortController() : null;
    var limit = setTimeout(function () { if (stop) stop.abort(); }, 15000);
    asking = fetch(API + '/api/admin-live?fresh=' + (fresh ? 1 : 0) + (owner ? '&as=' + encodeURIComponent(owner) : ''), { headers: { administrator: token() }, signal: stop ? stop.signal : undefined })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (body) {
        if (!body || !body.data || !body.data.orders) throw new Error('Not the live numbers');
        failures = 0;
        if (who !== mine()) return null;
        latest = body.data;
        save('ab_live', { who: who, at: Date.now(), data: latest });
        paint(latest);
        tell('amol:live', latest);
        return latest;
      })
      .catch(function () {
        failures++;
        tell('amol:live-lost', { failures: failures });
        return null;
      })
      .then(function (result) {
        clearTimeout(limit);
        asking = null;
        if (askAgain) { askAgain = false; return refresh(true); }
        plan(Math.min(SLOWEST, EVERY * Math.pow(2, Math.max(0, Math.min(failures, 5) - 1))));
        return result;
      });
    return asking;
  }

  /* Today's sales, for everyone but sales staff. */
  var snap = sb.querySelector('.ab-sb-snap');
  function money(value) { return (value < 0 ? '−৳' : '৳') + Math.abs(Math.round(value)).toLocaleString('en-BD'); }
  function drawSnap(data) {
    function put(name, text, loss) { var cell = snap.querySelector('[data-snap="' + name + '"]'); cell.textContent = text; cell.className = loss ? 'loss' : ''; }
    put('revenue', money(data.revenue));
    put('ads', data.ads ? money(data.ads) : '—');
    put('left', data.ads ? money(data.revenue - data.ads) : '—', data.ads && data.revenue < data.ads);
    put('orders', String(data.orders));
  }
  function snapshot(force) {
    if (!snap || !token() || last === 'salesman' || snapAsking || localStorage.getItem('ab_snap_closed') === '1' || getComputedStyle(sb).visibility === 'hidden') return;
    var day = new Date(Date.now() + 21600000).toISOString().slice(0, 10), kept = read('ab_snap');
    if (kept && kept.day === day && kept.who === mine()) {
      drawSnap(kept);
      if (!force && Date.now() - kept.at < SNAP_KEEP) return;
    }
    var get = function (path) {
      return fetch(API + path + '?startDate=' + day + '&endDate=' + day, { headers: { administrator: token() } }).then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      });
    };
    snapAsking = true;
    Promise.all([get('/api/dashboard/profit-analytics'), get('/api/meta-ads/spend').catch(function () { return null; })]).then(function (answers) {
      var totals = answers[0].data.totals || {};
      var data = { day: day, who: mine(), at: Date.now(), revenue: totals.revenue || 0, orders: totals.orderCount || 0, ads: (answers[1] && answers[1].data && answers[1].data.total) || 0 };
      save('ab_snap', data);
      drawSnap(data);
    }).catch(function () {}).then(function () { snapAsking = false; });
  }
  if (snap) {
    var toggle = snap.querySelector('button');
    var showSnap = function () {
      var open = localStorage.getItem('ab_snap_closed') !== '1';
      toggle.setAttribute('aria-expanded', String(open));
      snap.querySelector('dl').hidden = !open;
    };
    toggle.onclick = function () {
      localStorage.setItem('ab_snap_closed', localStorage.getItem('ab_snap_closed') === '1' ? '0' : '1');
      showSnap();
      snapshot();
    };
    showSnap();
  }

  // Pages sign in without reloading, so keep the Sales Man view in step with the token.
  function applyRole() {
    var current = claims(token()).role || '';
    if (current === last) return;
    var first = last === null;
    last = current;
    sb.classList.toggle('ab-sb-salesman', current === 'salesman');
    if (!first) { refresh(true); snapshot(true); }
  }
  applyRole();
  var kept = read('ab_live');
  if (kept && token() && kept.who === mine() && Date.now() - kept.at < 600000) paint(kept.data, true);
  try { sb.scrollTop = Number(sessionStorage.getItem('ab_sb_scroll')) || 0; } catch (_) {}
  window.addEventListener('pagehide', function () { try { sessionStorage.setItem('ab_sb_scroll', sb.scrollTop); } catch (_) {} });

  // The next page is fetched while the pointer rests on its menu item, so it opens at once.
  if (window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules')) {
    var rules = document.createElement('script');
    rules.type = 'speculationrules';
    rules.textContent = JSON.stringify({ prefetch: [{ where: { selector_matches: '.ab-sb-item[href*=".html"]' }, eagerness: 'moderate' }] });
    document.head.appendChild(rules);
  }

  window.AmolMenu = { refresh: refresh, snapshot: snapshot, latest: function () { return latest; } };
  setInterval(applyRole, 1500);
  window.addEventListener('storage', applyRole);
  window.addEventListener('online', function () { refresh(true); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return clearTimeout(timer);
    refresh();
    snapshot();
  });
  document.addEventListener('DOMContentLoaded', function () { refresh(); snapshot(); });
  document.addEventListener('click', function (event) {
    var target = event.target.closest && event.target.closest('[data-ab-sb-open],[data-ab-sb-close]');
    if (target) sb.classList.toggle('open', target.hasAttribute('data-ab-sb-open'));
  });
  // The menu can be opened by a page's own button.
  new MutationObserver(function () { if (sb.classList.contains('open')) snapshot(); }).observe(sb, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') sb.classList.remove('open');
  });
})();
</script>`;

function sharedAside(page: SharedSidebarPage): string {
  const row = (name: string, label: string) => `<div><dt>${label}</dt><dd data-snap="${name}">—</dd></div>`;
  return (
    `<aside class="ab-sb" id="${page.asideId}" aria-label="Admin navigation">` +
    `<a class="ab-sb-logo" href="custom-orders.html"><img src="${LOGO}" width="46" height="30" alt=""><span><strong>Amolbooks</strong><small>Order Management</small></span></a>` +
    `<nav class="ab-sb-nav">${renderAdminNav(page.active)}</nav>` +
    '<div class="ab-sb-snap" data-salesman-hidden><button type="button">Today so far<i class="fas fa-chevron-down"></i></button><dl>' +
    row('revenue', 'Revenue') + row('ads', 'Ad spend') + row('left', 'After ad spend') + row('orders', 'Orders') +
    '</dl></div>' +
    `<div class="ab-sb-footer" data-salesman-hidden><a href="${ADMIN_DASHBOARD}"><i class="fas fa-home"></i> Return to Dashboard</a></div>` +
    '</aside>' + SIDEBAR_SCRIPT + '<div class="ab-sb-overlay" data-ab-sb-close></div>' +
    (page.addMenuButton
      ? '<button type="button" class="ab-sb-fab" aria-label="Open navigation" data-ab-sb-open><i class="fas fa-bars"></i></button>'
      : '')
  );
}

export const SIDEBAR_MARKER = '<!-- AB_ADMIN_SIDEBAR -->';
const FONT_AWESOME =
  '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css">';
const PANEL_FONT =
  '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
  '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anek+Bangla:wght@400..800&display=swap">';

/** Puts the shared sidebar into a page: at the marker, over its old sidebar, or after <body>. */
export function withSharedSidebar(page: string, config: SharedSidebarPage): string {
  const aside = sharedAside(config);
  const oldAside = /<aside\b[^>]*\bclass="sidebar"[^>]*>[\s\S]*?<\/aside>/;
  if (page.includes(SIDEBAR_MARKER)) page = page.replace(SIDEBAR_MARKER, () => aside);
  else if (oldAside.test(page)) page = page.replace(oldAside, () => aside);
  else page = page.replace(/<body\b[^>]*>/, (body) => body + aside);
  const head =
    (page.includes('font-awesome') ? '' : FONT_AWESOME) +
    (page.includes('family=Anek+Bangla') ? '' : PANEL_FONT) +
    `<style id="ab-sb-style">${sidebarCss(config)}</style>`;
  page = page.replace('</head>', () => head + '</head>');
  const end = page.lastIndexOf('</body>');
  return end === -1
    ? page + ADMIN_PAGE_SESSION_SCRIPT
    : page.slice(0, end) + ADMIN_PAGE_SESSION_SCRIPT + page.slice(end);
}
