#!/usr/bin/env python3
"""Notify IndexNow about public book/guide pages. Dry-run unless --submit.

AMOL_INDEXNOW_KEY must be a private random 32-character lowercase hex value in
the environment or the specified gitignored .env. Never print/store it in reports.
Hosting its matching public validation file proves ownership for URL notification
only; it provides no application/account access. No schedules are installed.
"""
import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlsplit

ORIGIN = 'https://www.amolbooks.com'
GUIDES = ['/islamic-books', '/guides/islamic-books-for-beginners', '/guides/dua-and-dhikr-books', '/guides/seerah-books']

def public_urls(xml):
    urls = []
    for entry in ET.fromstring(xml).findall('{http://www.sitemaps.org/schemas/sitemap/0.9}url'):
        value = entry.findtext('{http://www.sitemaps.org/schemas/sitemap/0.9}loc', '')
        url = urlsplit(value)
        if url.scheme != 'https' or url.netloc != 'www.amolbooks.com' or url.query or url.fragment:
            continue
        if url.path == '/' or url.path in GUIDES or url.path.startswith('/product-details/'):
            urls.append(value)
    urls = sorted(set(urls))
    if not all(ORIGIN + path in urls for path in GUIDES) or not 5 <= len(urls) <= 10000:
        raise ValueError('Sitemap must contain all four guides and a valid number of public URLs.')
    return urls

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--env', type=Path, help='Optional gitignored production .env file')
    parser.add_argument('--submit', action='store_true')
    args = parser.parse_args()
    key = os.environ.get('AMOL_INDEXNOW_KEY', '')
    if args.env:
        for line in args.env.read_text().splitlines():
            if line.startswith('AMOL_INDEXNOW_KEY='):
                key = line.partition('=')[2].strip().strip('\"\'')
    if not re.fullmatch('[a-f0-9]{32}', key):
        raise ValueError('Missing valid AMOL_INDEXNOW_KEY; do not put this key in source control.')
    def get(url):
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent':'Amolbooks-IndexNow-validation/1.0'}), timeout=30) as response:
            return response.read()
    if get(ORIGIN + '/' + key + '.txt').decode().strip() != key:
        raise ValueError('Public ownership validation file does not match.')
    urls = public_urls(get(ORIGIN + '/sitemap.xml'))
    result = {'host':'www.amolbooks.com', 'url_count':len(urls), 'product_urls':sum('/product-details/' in url for url in urls), 'guide_urls':len(GUIDES), 'submitted':False}
    if args.submit:
        payload = json.dumps({'host':'www.amolbooks.com', 'key':key, 'keyLocation':ORIGIN + '/' + key + '.txt', 'urlList':urls}).encode()
        request = urllib.request.Request('https://api.indexnow.org/indexnow', data=payload, headers={'Content-Type':'application/json; charset=utf-8','User-Agent':'Amolbooks-IndexNow/1.0'}, method='POST')
        with urllib.request.urlopen(request, timeout=60) as response:
            result.update(submitted=True, http_status=response.status, status='Notification received; indexing/ranking not guaranteed.' if response.status == 200 else 'Received; ownership validation pending.' if response.status == 202 else 'Unexpected response')
    print(json.dumps(result, indent=2))

if __name__ == '__main__':
    try:
        main()
    except urllib.error.HTTPError as error:
        print('IndexNow verification/submission returned HTTP ' + str(error.code) + '; key and request details omitted.', file=sys.stderr)
        sys.exit(1)
    except Exception:
        print('IndexNow verification/submission failed; check network, sitemap and key configuration. Private details omitted.', file=sys.stderr)
        sys.exit(1)
