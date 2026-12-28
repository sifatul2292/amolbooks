import { NextFunction, Request, Response } from 'express';
import { JwtService } from '@nestjs/jwt';
import { staticRequestPath } from '../../shared/utils/request-path';

// The custom admin pages (/upload/static/*.html) keep the admin token in localStorage, which a
// server never sees. This cookie carries the same token, for these page requests only, so a
// visitor who is not signed in gets the sign-in form and nothing of the page or its menu
// (owner, 2026-12-26). The data routes check the token themselves; they never read this cookie.
const COOKIE = 'ab_admin_page';
const COOKIE_PATH = '/upload/static';

function isAdminPage(requestPath: string): boolean {
  const path = staticRequestPath(requestPath);
  if (path !== COOKIE_PATH && !path.startsWith(COOKIE_PATH + '/')) return false;
  return !/\.(css|js|map|png|jpe?g|webp|svg|gif|ico|woff2?)$/.test(path);
}

function cookieValue(req: Request): string {
  const found = String(req.headers.cookie || '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(COOKIE + '='));
  return found ? found.slice(COOKIE.length + 1) : '';
}

export function adminPageGate(secret: () => string) {
  const jwt = new JwtService({});
  return (req: Request, res: Response, next: NextFunction) => {
    if (!['GET', 'HEAD'].includes(req.method) || !isAdminPage(req.path)) return next();
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    try {
      const key = secret();
      if (key && jwt.verify(cookieValue(req), { secret: key })) return next();
    } catch (_error) {
      // Missing, expired or not ours: ask to sign in.
    }
    return res.type('html').send(SIGN_IN_PAGE);
  };
}

// Shared by the sign-in form and the pages.
const COOKIE_SCRIPT = `
  function readCookie() {
    var match = document.cookie.match(/(?:^|; )${COOKIE}=([^;]*)/);
    return match ? match[1] : '';
  }
  function writeCookie(token) {
    document.cookie = '${COOKIE}=' + token + '; path=${COOKIE_PATH}; max-age=' + (token ? 604800 : 0) +
      '; samesite=lax' + (location.protocol === 'https:' ? '; secure' : '');
  }`;

/**
 * Keeps the cookie in step with the page's own sign-in and sign-out. Signing out opens the
 * sign-in form; an expired login only shows the page's own form, so typed work is not lost.
 */
export const ADMIN_PAGE_SESSION_SCRIPT = `<script id="ab-admin-page-session">
(function () {${COOKIE_SCRIPT}
  function token() {
    try { return localStorage.getItem('co_admin_token') || localStorage.getItem('profit_admin_token') || ''; } catch (_) { return ''; }
  }
  if (!readCookie()) return;
  function sync() {
    var current = token();
    if (current !== readCookie()) writeCookie(current);
  }
  sync();
  setInterval(sync, 1500);
  // Going "back" can bring a page back exactly as it was left; not after signing out.
  window.addEventListener('pageshow', function (event) {
    if (event.persisted && !token()) location.reload();
  });
  document.addEventListener('click', function (event) {
    if (!event.target.closest || !event.target.closest('#logout,[onclick*="doLogout"]')) return;
    setTimeout(function () {
      // The pages share one login but each forgets only its own copy of it.
      if (localStorage.getItem('co_admin_token')) return;
      localStorage.removeItem('profit_admin_token');
      localStorage.removeItem('amol_admin_token');
      writeCookie('');
      location.reload();
    }, 0);
  });
})();
</script>`;

const SIGN_IN_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Sign in | Amolbooks</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;background:#f4f4f8;color:#1e1b2e;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
form{width:100%;max-width:380px;padding:28px;border:1px solid #e4e3ec;border-radius:14px;background:#fff}
h1{margin:0 0 4px;font-size:22px}
p{margin:0 0 18px;color:#5b5870}
label{display:block;margin:0 0 14px;font-size:14px;font-weight:600}
input{display:block;width:100%;height:46px;margin-top:6px;padding:0 12px;border:1px solid #c9c7d6;border-radius:8px;font:inherit}
button{width:100%;height:46px;border:0;border-radius:8px;background:#5b3fd6;color:#fff;font:inherit;font-weight:700;cursor:pointer}
button:hover{background:#4c33b8}
button:disabled{opacity:.65;cursor:default}
input:focus-visible,button:focus-visible{outline:3px solid #b9adf2;outline-offset:1px}
#message{margin:12px 0 0;color:#b42318;font-size:14px}
#message:empty{display:none}
[hidden]{display:none}
</style>
</head>
<body>
<form id="form" hidden>
<h1>Sign in</h1>
<p>Use your admin username and password.</p>
<label>Username<input id="username" name="username" autocomplete="username" autocapitalize="none" required></label>
<label>Password<input id="password" name="password" type="password" autocomplete="current-password" required></label>
<button id="button" type="submit">Sign in</button>
<p id="message" role="alert"></p>
</form>
<noscript>Turn on JavaScript to sign in.</noscript>
<script>
(function () {${COOKIE_SCRIPT}
  var KEYS = ['co_admin_token', 'profit_admin_token', 'amol_admin_token'];
  var form = document.getElementById('form');
  var button = document.getElementById('button');
  var message = document.getElementById('message');
  function open(token) {
    writeCookie(token);
    if (readCookie() !== token) {
      form.hidden = false;
      message.textContent = 'Allow cookies for this site to open the admin pages.';
      return false;
    }
    location.reload();
    return true;
  }
  // Already signed in on another admin page: carry on without asking again. A token this
  // server has just refused is in the cookie, so it is dropped and never tried twice.
  var refused = readCookie();
  var saved = '';
  KEYS.forEach(function (key) {
    try {
      var value = localStorage.getItem(key);
      if (value && value === refused) localStorage.removeItem(key);
      else if (value && !saved) saved = value;
    } catch (_) { /* The form still works. */ }
  });
  if (saved) { open(saved); }
  else { writeCookie(''); form.hidden = false; }
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    button.disabled = true;
    message.textContent = '';
    fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: document.getElementById('username').value.trim(), password: document.getElementById('password').value })
    }).then(function (response) {
      return response.json().catch(function () { return {}; });
    }).then(function (payload) {
      if (!payload.token) {
        button.disabled = false;
        message.textContent = 'Wrong username or password.';
        return;
      }
      KEYS.forEach(function (key) { localStorage.setItem(key, payload.token); });
      if (!open(payload.token)) button.disabled = false;
    }).catch(function () {
      button.disabled = false;
      message.textContent = 'Could not connect. Try again.';
    });
  });
})();
</script>
</body>
</html>`;
