#!/usr/bin/env python3
"""Aggregate existing nginx combined logs; never output IPs or query strings.

Counts HTTP requests, not people, purchases, verified bots or recommendations.
Referrers/UTMs can be absent or spoofed. No new tracking is installed.
Usage: python3 scripts/report-ai-discovery.py /var/log/nginx/access.log
"""
import collections
import gzip
import json
import re
import sys
from urllib.parse import parse_qs, urlsplit

PATTERN = re.compile(r'^\S+ \S+ \S+ \[([^\]]+)\] "(GET|HEAD) ([^ ]+) HTTP/[^" ]+" (\d{3}) \S+ "([^"\r\n]*)" "[^"\r\n]*"')
PUBLIC = re.compile(r'^/(?:$|islamic-books/?$|guides(?:/|$)|product-list/?$|product-details/|category-list(?:/|$)|publisher-list(?:/|$)|author-list(?:/|$)|blogs(?:/|$)|offers/?$|sahabi-series/?$|special-package-details/)')
SOURCES = {'chatgpt.com':'ChatGPT', 'chat.openai.com':'ChatGPT', 'claude.ai':'Claude', 'claude.com':'Claude'}

def aggregate(lines):
    counts, dates = collections.Counter(), []
    scanned = 0
    for line in lines:
        match = PATTERN.match(line)
        if not match:
            continue
        stamp, method, target, status, referrer = match.groups()
        scanned += 1
        try:
            url, ref = urlsplit(target), urlsplit(referrer)
            if not PUBLIC.match(url.path):
                continue
            source = SOURCES.get((ref.hostname or '').lower())
            if not source:
                utm = parse_qs(url.query).get('utm_source', [''])[0].lower()
                source = {'chatgpt.com':'ChatGPT', 'chatgpt':'ChatGPT', 'claude.ai':'Claude', 'claude':'Claude'}.get(utm)
            if not source:
                continue
            # Only fixed public route groups are emitted; product slugs and query strings are not.
            group = '/' if url.path == '/' else '/' + url.path.strip('/').split('/')[0] + '/*'
            counts[(source, group, status)] += 1
            dates.append(stamp)
        except (ValueError, IndexError):
            continue
    return {'scope':'Supplied log files only; request counts, not visitors, conversions or confirmed recommendations. Referrers and UTMs may be missing or spoofed.',
            'parsed_get_head_requests':scanned, 'attributed_public_requests':sum(counts.values()),
            'first_attributed_log_entry':dates[0] if dates else None, 'last_attributed_log_entry':dates[-1] if dates else None,
            'counts':[{'source':source, 'route_group':group, 'status':status, 'requests':count} for (source, group, status), count in sorted(counts.items())]}

if __name__ == '__main__':
    def lines():
        for filename in sys.argv[1:]:
            opener = gzip.open if filename.endswith('.gz') else open
            with opener(filename, 'rt', encoding='utf-8', errors='replace') as stream:
                yield from stream
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    print(json.dumps(aggregate(lines()), indent=2, ensure_ascii=False))
