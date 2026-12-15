import { Request, Response, NextFunction } from 'express';

// Public HTML uses the same route and content for readers and search crawlers.
export function bookGuidesRouting(send: (path: string, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!['GET', 'HEAD'].includes(req.method) || !/^\/(islamic-books|guides)(\/|$)/.test(req.path)) return next();
    if (!['www.amolbooks.com', 'amolbooks.com', 'apisub.amolbooks.com'].includes(req.hostname)) return next();
    const path = req.path.replace(/\/+$/, '');
    if (req.hostname !== 'www.amolbooks.com' || req.path !== path || req.originalUrl.includes('?')) {
      return res.redirect(301, 'https://www.amolbooks.com' + path);
    }
    return send(path, res).catch(next);
  };
}
