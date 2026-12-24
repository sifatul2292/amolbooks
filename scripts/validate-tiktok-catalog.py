#!/usr/bin/env python3
"""Read-only, rate-conscious validation of the deployed Amol Books catalog.
Run outside the VPS or on it; requires only Python 3 standard library.
"""
import argparse
import json
import re
import sys
import time
from decimal import Decimal
from urllib.parse import urlsplit, quote
from urllib.request import Request, build_opener, HTTPRedirectHandler
import xml.etree.ElementTree as ET

HOSTS = {"amolbooks.com", "www.amolbooks.com", "apisub.amolbooks.com"}
NS = {"g": "http://base.google.com/ns/1.0"}
REQUIRED = "id title description availability condition price link image_link brand".split()
PRICE = re.compile(r"^\d+\.\d{2} BDT$")
ORIGIN = "https://amolbooks.com"


def safe(url):
    parts = urlsplit(url)
    if parts.scheme != "https" or parts.hostname not in HOSTS or parts.port or parts.username or parts.password:
        raise ValueError("unexpected URL host or scheme")
    return url


class Redirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, code, msg, headers, safe(newurl))


opener = build_opener(Redirect())


def fetch(url, limit=10_000_000, accept="*/*"):
    with opener.open(Request(safe(url), headers={"User-Agent": "AmolBooks-Catalog-Validator/1.0", "Accept": accept}), timeout=20) as result:
        data = result.read(limit + 1)
        if len(data) > limit:
            raise ValueError("response exceeds limit")
        return data, result.headers.get_content_type()


def jpeg_size(data):
    if not data.startswith(b"\xff\xd8") or not data.endswith(b"\xff\xd9"):
        raise ValueError("not a complete JPEG")
    p = 2
    while p + 4 < len(data):
        if data[p] != 255:
            break
        while p < len(data) and data[p] == 255:
            p += 1
        marker = data[p]
        p += 1
        length = int.from_bytes(data[p:p+2], "big")
        if length < 2 or p + length > len(data):
            break
        if marker in (0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf):
            return int.from_bytes(data[p+5:p+7], "big"), int.from_bytes(data[p+3:p+5], "big")
        if marker == 0xda:
            break
        p += length
    raise ValueError("JPEG frame dimensions not found")


def money(value):
    if not PRICE.fullmatch(value or "") or Decimal(value.split()[0]) <= 0:
        raise ValueError("invalid BDT price")
    return Decimal(value.split()[0])


def validate():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, default=0, help="HTTP-check first N products; XML-check all (0 = all)")
    parser.add_argument("--event-id", action="append", default=[], help="observed TikTok content ID (repeatable)")
    parser.add_argument("--api-origin", default="https://apisub.amolbooks.com")
    parser.add_argument("--delay", type=float, default=2.0, help="seconds between product HTTP checks")
    args = parser.parse_args()
    feed, mime = fetch(ORIGIN + "/api/tiktok-feed.xml", 50_000_000)
    if mime not in ("application/xml", "text/xml", "application/rss+xml"):
        raise ValueError("not XML HTTP content type: " + mime)
    feed.decode("utf-8", errors="strict")
    if re.search(br"<!DOCTYPE|<!ENTITY", feed, re.I):
        raise ValueError("unexpected XML DTD")
    root = ET.fromstring(feed)
    if root.tag != "rss" or root.get("version") != "2.0":
        raise ValueError("not RSS 2.0")
    items = root.findall("./channel/item")
    if not items:
        raise ValueError("empty catalog")
    errors, warnings, seen = [], [], set()
    checked = 0
    for row in items:
        fields = {key: row.findtext("g:" + key, namespaces=NS) for key in REQUIRED + ["sale_price"]}
        pid = fields["id"] or "(missing)"
        try:
            if any(not fields[k] for k in REQUIRED):
                raise ValueError("missing required attribute")
            if not re.fullmatch(r"[a-f0-9]{24}", pid) or pid in seen:
                raise ValueError("invalid or duplicate product ID")
            seen.add(pid)
            regular = money(fields["price"])
            final = money(fields["sale_price"]) if fields["sale_price"] else regular
            if fields["sale_price"] and final >= regular:
                raise ValueError("sale price must be lower than regular price")
            if fields["availability"] not in ("in stock", "out of stock", "preorder", "available for order", "discontinued"):
                raise ValueError("invalid availability")
            if fields["condition"] != "new":
                raise ValueError("invalid condition")
            link = safe(fields["link"])
            image = safe(fields["image_link"])
            if not re.fullmatch(r"/api/tiktok-images/[a-f0-9]{64}\.jpeg", urlsplit(image).path):
                raise ValueError("not a versioned JPEG URL")
            if not urlsplit(link).path.startswith("/product-details/"):
                raise ValueError("invalid landing page")
            if args.limit and checked >= args.limit:
                continue
            checked += 1
            try:
                body, page_type = fetch(link)
                if page_type != "text/html" or not body.strip():
                    raise ValueError("landing page is not HTML")
            except Exception as exc:
                errors.append(f"{pid}: landing page: {exc}")
            try:
                body, image_type = fetch(image, accept="image/avif,image/webp,image/jpeg,*/*;q=0.8")
                if image_type != "image/jpeg":
                    raise ValueError("wrong image Content-Type: " + image_type)
                width, height = jpeg_size(body)
                if width < 500 or height < 500:
                    raise ValueError(f"image below minimum: {width}x{height}")
                if (width, height) != (1080, 1080):
                    warnings.append(f"{pid}: unexpected canvas {width}x{height}")
            except Exception as exc:
                errors.append(f"{pid}: image: {exc}")
            try:
                slug = urlsplit(link).path.split("/")[-1]
                data, _ = fetch(args.api_origin.rstrip("/") + "/api/product/get-by-slug/" + slug + "?select=" + quote("_id status salePrice afterDiscountPrice discountType discountAmount quantity stock"))
                envelope = json.loads(data)
                product = envelope.get("data")
                if not envelope.get("success") or not isinstance(product, dict):
                    raise ValueError("published product not returned by API")
                if str(product.get("_id")) != pid or product.get("status") != "publish":
                    raise ValueError("product ID/status mismatch")
                actual_regular = Decimal(str(product["salePrice"]))
                actual_final = Decimal(str(product.get("afterDiscountPrice") or 0))
                if actual_final <= 0:
                    discount = Decimal(str(product.get("discountAmount") or 0))
                    dtype = product.get("discountType")
                    actual_final = (actual_regular - (actual_regular * discount / 100 if dtype == 1 else discount if dtype == 2 else 0)).to_integral_value(rounding="ROUND_FLOOR") if discount > 0 else actual_regular
                actual_available = "in stock" if product["quantity"] > 0 else "out of stock"
                if regular != actual_regular or final != actual_final or fields["availability"] != actual_available:
                    raise ValueError("price or storefront quantity changed/mismatch; retry after refresh")
                if product.get("stock") is not None and (product["stock"] > 0) != (product["quantity"] > 0):
                    warnings.append(f"{pid}: manual stock differs from storefront quantity")
            except Exception as exc:
                errors.append(f"{pid}: API consistency: {exc}")
            time.sleep(max(0, args.delay))
        except Exception as exc:
            errors.append(f"{pid}: {exc}")
    for event_id in args.event_id:
        if event_id not in seen:
            errors.append(f"Observed TikTok content ID absent: {event_id}")
    if not args.event_id:
        warnings.append("No observed TikTok content IDs supplied; live match-rate unverified")
    for issue in warnings:
        print("WARN", issue)
    for issue in errors:
        print("ERROR", issue)
    print(f"{len(items)} XML items; {checked} HTTP-checked; {len(errors)} errors; {len(warnings)} warnings")
    return 1 if errors else 0


if __name__ == "__main__":
    try:
        sys.exit(validate())
    except Exception as exc:
        print("Validation failed:", exc, file=sys.stderr)
        sys.exit(1)
