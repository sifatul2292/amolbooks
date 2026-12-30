#!/usr/bin/env python3
"""Keep the old test shop (uisub.amolbooks.com) out of search engines. Run as root on the server.

    python3 scripts/hide-test-shop.py          show what would change, change nothing
    python3 scripts/hide-test-shop.py apply    change it; nginx -t first, file put back if that fails

The test shop keeps working. Its pages only gain a "noindex" header, and its robots.txt lets
search engines in, because they have to open a page to see that header.
"""
from datetime import datetime
from pathlib import Path
import difflib
import os
import runpy
import shutil
import subprocess
import sys

HOST = 'uisub.amolbooks.com'
MARKER = '# AMOL private HTML indexing policy'
SITES = Path(os.environ.get('AMOL_NGINX_SITES', '/etc/nginx/sites-enabled'))
BACKUPS = Path(os.environ.get('AMOL_NGINX_BACKUPS', '/root'))
NGINX = os.environ.get('AMOL_NGINX', 'nginx').split()
RELOAD = os.environ.get('AMOL_NGINX_RELOAD', 'systemctl reload nginx').split()
helpers = runpy.run_path(str(Path(__file__).with_name('install-storefront-seo.py')))


def hide(text):
    """The marker is looked for in this host's own server only: other hosts may share the file."""
    start, end = server_of(text)
    if MARKER in text[start:end]:
        return text
    server = helpers['patch_private'](text[start:end], HOST)
    return text[:start] + server.replace('$amol_private_seo_robots', '"noindex"') + text[end:]


def server_of(text):
    import re
    found = []
    for match in re.finditer(r'(?m)^\s*server\s*\{', text):
        end = helpers['block_end'](text, match.start())
        body = text[match.start():end]
        if re.search(r'server_name\s+' + re.escape(HOST) + r'\s*;', body) and re.search(r'listen\s+443\b', body):
            found.append((match.start(), end))
    if len(found) != 1:
        raise ValueError(f'Expected one HTTPS server for {HOST}, found {len(found)}')
    return found[0]


def main():
    files = []
    for path in sorted({p.resolve() for p in SITES.iterdir() if p.is_file()}):
        try:
            server_of(path.read_text())
            files.append(path)
        except ValueError:
            continue
    if len(files) != 1:
        sys.exit(f'Nothing changed: expected one nginx file for {HOST}, found {len(files)}.')
    config = files[0]
    original = config.read_text()
    updated = hide(original)
    if updated == original:
        print('Already hidden; nothing to do.')
        return
    print(''.join(difflib.unified_diff(original.splitlines(True), updated.splitlines(True), str(config), 'new', n=1)))
    if sys.argv[1:] != ['apply']:
        print('Nothing changed yet. Run again with "apply" to change it.')
        return
    backup = BACKUPS / f'nginx-{config.name}-{datetime.now():%Y%m%d-%H%M%S}.bak'
    shutil.copy2(config, backup)
    print('Backup:', backup)
    try:
        config.write_text(updated)
        subprocess.run([*NGINX, '-t'], check=True)
        subprocess.run(RELOAD, check=True)
    except BaseException:
        config.write_text(original)
        subprocess.run([*NGINX, '-t'], check=False)
        subprocess.run(RELOAD, check=False)
        print('Put back as it was.')
        raise
    print('Test shop hidden from search engines.')


if __name__ == '__main__':
    main()
