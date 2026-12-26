import { createHmac, timingSafeEqual } from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { staticRequestPath } from './request-path';

// Invoice files are named after the order number, which can be counted through, and show the
// customer's name, phone and address. A link therefore carries a key only the server can make.
function invoiceKey(file: string, secret: string): string {
  return createHmac('sha256', secret).update('invoice:' + file.toLowerCase()).digest('hex').slice(0, 32);
}

export function invoiceLink(orderId: string, secret: string): string {
  const file = `invoice-${orderId}.pdf`;
  return `https://apisub.amolbooks.com/invoice/${file}?k=${invoiceKey(file, secret)}`;
}

export function invoiceGate(secret: () => string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const match = /^\/(?:upload\/)?invoice\/(.+)$/.exec(staticRequestPath(req.path));
    if (!match) return next();
    const key = secret();
    const given = Buffer.from(typeof req.query.k === 'string' ? req.query.k : '');
    const expected = Buffer.from(key ? invoiceKey(match[1], key) : '');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (expected.length && given.length === expected.length && timingSafeEqual(given, expected)) return next();
    return res.status(404).type('text').send('Not found');
  };
}
