"""Checks hide-test-shop.py on a made-up nginx folder; needs no nginx."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile

script = Path(__file__).with_name('hide-test-shop.py')
fixture = '''map $sent_http_content_type $amol_private_seo_robots { default ""; }
server {
    listen 443 ssl;
    server_name apisub.amolbooks.com;
    # AMOL private HTML indexing policy
    location / { proxy_pass http://127.0.0.1:3000; }
}
server {
    listen 80;
    server_name uisub.amolbooks.com;
    return 301 https://$host$request_uri;
}
server {
    listen 443 ssl;
    server_name uisub.amolbooks.com;
    root /srv/ui;
    location / {
        add_header Cache-Control "no-cache";
        try_files $uri /index.html;
    }
    location /assets/ { expires 6M; }
}
'''


def run(root, *args, nginx='true'):
    env = {**os.environ, 'AMOL_NGINX_SITES': f'{root}/sites', 'AMOL_NGINX_BACKUPS': str(root), 'AMOL_NGINX': nginx, 'AMOL_NGINX_RELOAD': 'true'}
    return subprocess.run([sys.executable, str(script), *args], env=env, capture_output=True, text=True)


with tempfile.TemporaryDirectory() as root:
    site = Path(root, 'sites', 'shop')
    site.parent.mkdir()
    site.write_text(fixture)
    assert run(root).returncode == 0 and site.read_text() == fixture, 'a look changes nothing'
    assert run(root, 'apply', nginx='false').returncode != 0 and site.read_text() == fixture, 'a refused file is put back'
    assert run(root, 'apply').returncode == 0
    done = site.read_text()
    others, shop = done[:done.index('    listen 80;')], done[done.rindex('server {'):]
    assert others == fixture[:fixture.index('    listen 80;')], 'other hosts are untouched'
    assert shop.count('add_header X-Robots-Tag "noindex" always;') == 2, 'server level and the location with its own headers'
    assert 'Disallow' not in shop and 'location = /robots.txt' in shop
    assert 'Already hidden' in run(root, 'apply').stdout and site.read_text() == done
    site.write_text(fixture.replace('uisub', 'other'))
    assert run(root, 'apply').returncode != 0, 'no such host: refuse'
print('PASS: test shop hidden, other hosts untouched, look-only by default, put back on failure, repeat run')
