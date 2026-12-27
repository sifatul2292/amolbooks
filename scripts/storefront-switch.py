#!/usr/bin/env python3
"""Choose which shop www.amolbooks.com shows: the old one (port 3000) or the new one (port 3010).

    python3 scripts/storefront-switch.py status    say what is set, change nothing
    python3 scripts/storefront-switch.py test      try both shops in a separate private nginx, change nothing
    python3 scripts/storefront-switch.py preview   everybody old; a private link shows the new one
    python3 scripts/storefront-switch.py new       everybody new; a private link shows the old one
    python3 scripts/storefront-switch.py old       everybody old again (the way back)
    python3 scripts/storefront-switch.py remove    take these lines out of nginx altogether

Only marked lines in the www server of one nginx file are touched. Every change is checked with
`nginx -t` first; when that or the reload fails, the file is put back as it was.
"""
from datetime import datetime
from pathlib import Path
import os
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request

FILE = Path(os.environ.get('AMOL_NGINX_FILE', '/etc/nginx/sites-enabled/amolbooks.com'))
SNIPPETS = Path(os.environ.get('AMOL_NGINX_ROOT', '/etc/nginx'))
BACKUPS = Path(os.environ.get('AMOL_NGINX_BACKUPS', '/root'))
NGINX = os.environ.get('AMOL_NGINX', 'nginx').split()
RELOAD = os.environ.get('AMOL_NGINX_RELOAD', 'systemctl reload nginx').split()
TEST_PORT = 18443
NEW_SHOP = os.environ.get('AMOL_NEW_SHOP', '127.0.0.1:3010')
BEGIN, END = '# >>> amol shop switch', '# <<< amol shop switch'
BLOCK = re.compile(r'[ \t]*' + re.escape(BEGIN) + r'.*?' + re.escape(END) + r'[^\n]*\n', re.S)

# Always the old side: the API, uploads, product feeds, and the old shop's own files,
# which tabs that are still open keep asking for.
OLD_ONLY = [
    r'~^/(?:api|upload|uploads|invoice|storefront-catalog|assets)(?:/|$)',
    r'~*^/(?!sitemap\.xml$)[^/]+\.(?:xml|csv)$',
    r'~*^/[^/]+\.(?:js|css|ttf|woff2?)$',
]


def maps(default, word):
    old_only = '\n'.join(f'    "{rule}" 1;' for rule in OLD_ONLY)
    return f'''{BEGIN} (scripts/storefront-switch.py writes these lines)
map $uri $amol_old_only {{
    default 0;
{old_only}
}}
# everybody: {default}
map "$amol_old_only:$cookie_amol_shop" $amol_shop {{
    default {default};
    "~^1:" old;
    "0:old-{word}" old;
    "0:new-{word}" new;
}}
{END}
'''


def rules(word):
    link = lambda shop: f'''    location = /shop-{shop}-{word} {{
        add_header Set-Cookie "amol_shop={shop}-{word}; Path=/; Max-Age=172800; Secure; HttpOnly; SameSite=Lax" always;
        add_header Cache-Control "no-store" always;
        return 302 https://www.amolbooks.com/;
    }}
'''
    return f'''    {BEGIN} (scripts/storefront-switch.py writes these lines)
    set $amol_go $amol_shop;
    if ($uri ~ "^/shop-(?:old|new)-{word}$") {{ set $amol_go old; }}
    if ($uri ~ "^/(?:home/?|index\\.html)$") {{ set $amol_go old; }}
    if ($amol_go = new) {{ return 418; }}
    error_page 418 = @amol_new_shop;
    location @amol_new_shop {{
        proxy_pass http://{NEW_SHOP};
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_buffer_size 32k;
        proxy_buffers 8 32k;
        proxy_busy_buffers_size 64k;
        proxy_read_timeout 60s;
    }}
{link('new')}{link('old')}    {END}
'''


def servers(text):
    """(start, position after the opening brace, end) of each server block."""
    for match in re.finditer(r'(?m)^[ \t]*server\s*\{', text):
        depth = 0
        for token in re.finditer(r'''\#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[{}]''', text[match.start():]):
            depth += {'{': 1, '}': -1}.get(token.group(), 0)
            if token.group() == '}' and depth == 0:
                yield match.start(), match.end(), match.start() + token.end()
                break


def clean(text):
    return BLOCK.sub('', text)


def patched(text, default, word):
    text = clean(text)
    www = [s for s in servers(text)
           if re.search(r'(?m)^\s*server_name\s+www\.amolbooks\.com\s*;', text[s[0]:s[2]])
           and re.search(r'(?m)^\s*listen\s+443\b', text[s[0]:s[2]])]
    if len(www) != 1:
        raise SystemExit(f'Expected one www HTTPS server in {FILE}, found {len(www)}. Nothing changed.')
    start, inside, end = www[0]
    # Feeds that live in included files must stay on the old side.
    for name in re.findall(r'(?m)^\s*include\s+(\S*amolbooks\S*)\s*;', text[start:end]):
        path = SNIPPETS / Path(name).relative_to('/etc/nginx') if name.startswith('/etc/nginx/') else Path(name)
        for route in re.findall(r'(?m)^\s*location\s+(?:=\s+|\^~\s+)?(/[^\s{]*)', path.read_text()):
            if not any(re.search(rule.lstrip('~*'), route, re.I) for rule in OLD_ONLY):
                raise SystemExit(f'{path} serves {route}, which this switch does not know. Nothing changed.')
    newline = text.index('\n', inside) + 1
    return maps(default, word) + text[:newline] + rules(word) + text[newline:]


def current(text):
    found = re.search(r'# everybody: (old|new)', text)
    word = re.search(r'"0:new-([a-f0-9]+)"', text)
    return (found and found[1]), (word and word[1])


def shop_answers():
    try:
        with urllib.request.urlopen(f'http://{NEW_SHOP}/', timeout=20) as page:
            return page.status == 200 and b'/_next/' in page.read()
    except OSError:
        return False


def apply(config, before, after):
    backup = BACKUPS / f'nginx-shop-switch-{datetime.now():%Y%m%d-%H%M%S}.bak'
    shutil.copy2(config, backup)
    try:
        config.write_text(after)
        subprocess.run([*NGINX, '-t'], check=True)
        subprocess.run(RELOAD, check=True)
    except BaseException:
        config.write_text(before)
        subprocess.run([*NGINX, '-t'], check=False)
        subprocess.run(RELOAD, check=False)
        print('It did not work, so the nginx file is back as it was.', file=sys.stderr)
        raise
    print('Copy of the file before this change:', backup)


def fetch(path, cookie=''):
    """(status, headers, body) of one page from the private test nginx."""
    done = subprocess.run(
        ['curl', '-sk', '-m', '40', '-i', '--http1.1', '--noproxy', '*', '--resolve', f'www.amolbooks.com:{TEST_PORT}:127.0.0.1',
         '-H', 'Host: www.amolbooks.com', '-A', 'Mozilla/5.0 (shop switch test)',
         *(['-H', f'Cookie: amol_shop={cookie}'] if cookie else []),
         f'https://www.amolbooks.com:{TEST_PORT}{path}'], stdout=subprocess.PIPE)
    head, _, body = done.stdout.decode('utf-8', 'replace').partition('\r\n\r\n')
    status = re.match(r'HTTP/\S+ (\d+)', head)
    return int(status[1]) if status else 0, head, body


def shop_of(answer):
    status, _, body = answer
    if status != 200:
        return f'error {status}'
    return 'new' if '/_next/' in body else 'old' if '<app-root' in body else 'neither shop'


def rehearse(text):
    """Run the changed file in a second nginx that only this server can reach. The live one is not involved."""
    word = secrets.token_hex(6)
    folder = Path(tempfile.mkdtemp(prefix='amol-shop-test-'))
    folder.chmod(0o755)  # its workers need to get in; the settings file itself stays private
    main_conf = SNIPPETS / 'nginx.conf'
    user = re.search(r'(?m)^\s*user\s+[^;]+;', main_conf.read_text()) if main_conf.exists() else None
    temp = '\n'.join(f'    {kind}_temp_path {folder}/{kind};' for kind in ('client_body', 'proxy', 'fastcgi', 'uwsgi', 'scgi'))
    failed = []

    def check(name, right, got=''):
        print(('  ok    ' if right else '  WRONG ') + name + ('' if right else f'  ({got})'))
        if not right:
            failed.append(name)

    def run(default):
        site = patched(text, default, word)
        site = re.sub(r'(?m)^\s*listen\s+\[::\][^\n]*\n', '', site)
        site = re.sub(r'(?m)^(\s*listen\s+)443\b', rf'\g<1>127.0.0.1:{TEST_PORT}', site)
        site = re.sub(r'(?m)^(\s*listen\s+)80\b', rf'\g<1>127.0.0.1:{TEST_PORT + 1}', site)
        if re.search(rf'(?m)^\s*listen\s+(?!127\.0\.0\.1:(?:{TEST_PORT}|{TEST_PORT + 1})\b)', site):
            raise SystemExit('The file listens on an address this test does not know. Nothing changed.')
        conf = folder / 'nginx.conf'
        conf.touch(mode=0o600)
        conf.write_text(f"""{user[0] if user else ''}
include /etc/nginx/modules-enabled/*.conf;
pid {folder}/nginx.pid;
error_log {folder}/error.log;
daemon off;
events {{}}
http {{
    include /etc/nginx/mime.types;
    default_type application/octet-stream;
    access_log off;
{temp}
{site}
}}
""")
        base = [*NGINX, '-c', str(conf)]
        subprocess.run([*base, '-t'], check=True)
        return subprocess.Popen(base)

    def stop(server):
        server.terminate()
        try:
            server.wait(10)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait()

    def ready(server):
        for _ in range(40):
            if server.poll() is not None:
                break
            if fetch('/robots.txt')[0]:
                return
            time.sleep(0.25)
        raise SystemExit('The private test nginx did not start. The live site is unchanged.')

    book, new, old = '/product-details/raber-sathe-alapon', f'new-{word}', f'old-{word}'
    try:
        print('Preview: everybody old, private link new')
        server = run('old')
        try:
            ready(server)
            home_old, home_new = fetch('/'), fetch('/', new)
            for name, answer, want in (
                ('visitor, home', home_old, 'old'), ('visitor, book', fetch(book), 'old'),
                ('visitor, checkout', fetch('/checkout'), 'old'),
                ('you, home', home_new, 'new'), ('you, book', fetch(book, new), 'new'),
                ('you, search', fetch('/product-list?searchQuery=quran', new), 'new'),
                ('you, cart', fetch('/cart', new), 'new'), ('you, checkout', fetch('/checkout', new), 'new'),
            ):
                check(name, shop_of(answer) == want, shop_of(answer))
            status, head, _ = fetch(f'/shop-new-{word}')
            check('private link opens', status == 302 and f'amol_shop={new}' in head, status)
            check('wrong private link does not', fetch('/shop-new-000000000000')[0] == 404)
            for path in ('/api/product/bought-with/x', '/api/tiktok-feed.xml', '/api/fb-feed.xml'):
                status, head, _ = fetch(path, new)
                check(path, status == 200 and not re.search(r'(?im)^content-type:\s*text/html', head), status)
            for name, page, pattern in (('old shop file', home_old, r'main\.[0-9a-z]+\.js'), ('new shop file', home_new, r'/_next/static/[^"\'\\ ]+\.js')):
                found = re.search(pattern, page[2])
                status, head, _ = fetch('/' + found[0].lstrip('/'), new) if found else (0, '', '')
                check(name, status == 200 and 'javascript' in head.lower(), status)
        finally:
            stop(server)
        print('Switched: everybody new, private link old')
        server = run('new')
        try:
            ready(server)
            for name, answer, want in (
                ('visitor, home', fetch('/'), 'new'), ('visitor, book', fetch(book), 'new'),
                ('visitor, checkout', fetch('/checkout'), 'new'), ('you, home', fetch('/', old), 'old'),
                ('you, book', fetch(book, old), 'old'), ('unknown cookie', fetch('/', 'new-nonsense'), 'new'),
            ):
                check(name, shop_of(answer) == want, shop_of(answer))
            for path, target in (('/home', 'https://www.amolbooks.com/'), ('/product/khushu-khuju-96', 'https://www.amolbooks.com/product-details/khushu-khuju-96')):
                status, head, _ = fetch(path)
                check(f'old link {path}', status == 301 and re.search(rf'(?im)^location:\s*{re.escape(target)}\s*$', head), status)
            for path in ('/sitemap.xml', '/robots.txt'):
                check(path, fetch(path)[0] == 200)
            check('page that does not exist', fetch('/no-such-page')[0] == 404)
            check('hidden files stay closed', fetch('/.env')[0] in (403, 404))
        finally:
            stop(server)
        if failed:
            log = folder / 'error.log'
            print(log.read_text()[-1500:] if log.exists() else '')
    finally:
        shutil.rmtree(folder, ignore_errors=True)
    print('Nothing on the live site was changed.')
    if failed:
        raise SystemExit(f'NOT READY: {len(failed)} checks went wrong. Do not switch.')
    print('ALL GOOD: ready for preview.')


def main():
    command = sys.argv[1] if len(sys.argv) == 2 else ''
    if command not in ('status', 'test', 'preview', 'new', 'old', 'remove'):
        raise SystemExit(__doc__)
    config = FILE.resolve()
    before = config.read_text()
    default, word = current(before)
    if command == 'status':
        print('Visitors see:', {'new': 'the NEW shop', 'old': 'the old shop'}.get(default, 'the old shop (switch not installed)'))
        print('New shop is running:', 'yes' if shop_answers() else 'NO')
    elif command == 'test':
        if not shop_answers():
            raise SystemExit(f'The new shop does not answer on {NEW_SHOP}. Nothing changed. Try: pm2 logs amolbooks-storefront')
        rehearse(clean(before))
        return
    elif command == 'remove':
        apply(config, before, clean(before))
        print('Switch removed. Everybody sees the old shop.')
        return
    else:
        if command != 'old' and not shop_answers():
            raise SystemExit(f'The new shop does not answer on {NEW_SHOP}. Nothing changed. Try: pm2 logs amolbooks-storefront')
        word = word or secrets.token_hex(6)
        default = 'new' if command == 'new' else 'old'
        apply(config, before, patched(before, default, word))
        print('Everybody now sees', 'the NEW shop.' if default == 'new' else 'the old shop.')
    if word:
        print(f'Only for you, this browser, two days:\n  new shop: https://www.amolbooks.com/shop-new-{word}\n  old shop: https://www.amolbooks.com/shop-old-{word}')


if __name__ == '__main__':
    main()
