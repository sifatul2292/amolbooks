import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * True for reads by the storefront that runs on this same server. They come
 * straight to this port: anything that passed Cloudflare or nginx names its visitor.
 */
export function isStorefrontServer(req: Record<string, any>): boolean {
  const headers = req.headers || {};
  return (
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(
      req.socket?.remoteAddress,
    ) &&
    headers['x-amol-storefront'] === '1' &&
    !headers['cf-connecting-ip'] &&
    !headers['x-forwarded-for'] &&
    !headers['x-real-ip']
  );
}

/**
 * Rate-limit each visitor instead of the proxy in front of the API.
 * Behind Cloudflare and nginx, req.ip is the local proxy address, so every
 * visitor shared one bucket and busy minutes returned 429 to everyone.
 */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  /** The storefront reads the catalogue for every shopper: not one busy visitor. */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (
      context.getType() === 'http' &&
      isStorefrontServer(context.switchToHttp().getRequest())
    ) {
      return true;
    }
    return super.canActivate(context);
  }

  protected getTracker(req: Record<string, any>): string {
    const headers = req.headers || {};
    const cloudflareIp = String(headers['cf-connecting-ip'] || '').trim();
    if (cloudflareIp) return cloudflareIp;
    const forwardedIp = String(headers['x-forwarded-for'] || '')
      .split(',')
      .map((ip) => ip.trim())
      .find(Boolean);
    return forwardedIp || req.ip;
  }
}
