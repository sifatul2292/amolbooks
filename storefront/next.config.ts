import type { NextConfig } from 'next';

// The test backend: this Mac, or its Wi-Fi address when started with `npm run dev:phone`.
const api = new URL(process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4010');

const nextConfig: NextConfig = {
  allowedDevOrigins: [api.hostname],
  // The developer badge sits on top of the phone's bottom bar.
  devIndicators: false,
  // The PDF reader's build for older phones; its normal one needs iOS 17.4 or Chrome 119.
  turbopack: { resolveAlias: { 'pdfjs-dist': 'pdfjs-dist/legacy/build/pdf.mjs' } },
  // Used on the server to draw the first page of a sample PDF (lib/firstPage.ts).
  serverExternalPackages: ['pdfjs-dist', '@napi-rs/canvas'],
  async redirects() {
    return [{ source: '/blog-details/:id', destination: '/blogs/blog-details/:id', permanent: true }];
  },
  async rewrites() {
    return [
      // Links in customers' WhatsApp review messages.
      { source: '/rate/:token', destination: '/pages/order-review?t=:token' },
    ];
  },
  images: {
    // No AVIF: it takes several times the work, and the live server's two processors also run the APIs.
    formats: ['image/webp'],
    // Fewer steps than Next's own list: that list was a third of the homepage's size. All of these are in
    // Next's list too, so copies already made on the server stay useful.
    deviceSizes: [640, 828, 1200, 1920],
    imageSizes: [64, 96, 128, 256, 384],
    // Upload filenames are unique per upload, so cached copies can live long.
    minimumCacheTTL: 60 * 60 * 24 * 30,
    qualities: [75, 88],
    // The local test backend is a private address; the live shop never needs this.
    dangerouslyAllowLocalIP: process.env.NODE_ENV !== 'production',
    remotePatterns: [
      { protocol: 'http', hostname: 'localhost', port: '4010', pathname: '/**' },
      ...(api.protocol === 'http:' ? [{ protocol: 'http' as const, hostname: api.hostname, port: api.port, pathname: '/**' }] : []),
      { protocol: 'https', hostname: 'apisub.amolbooks.com', pathname: '/**' },
    ],
  },
};

export default nextConfig;
