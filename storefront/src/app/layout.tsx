import type { Metadata, Viewport } from "next";
import "./globals.css";
import "@/styles/shop.css";
import { Toaster } from "react-hot-toast";
import { Anek_Bangla } from "next/font/google";
import { Suspense } from "react";
import BookSetOffer from "@/components/common/BookSetOffer";
import CartSync from "@/components/common/CartSync";
import GTMRouteTracker from "@/components/common/GTMRouteTracker";
import PostHog from "@/components/common/PostHog";
import FloatingCart from "@/components/common/FloatingCart";
import RouteProgress from "@/components/common/RouteProgress";
import { GTM_ID } from "@/lib/gtm";
import { API_BASE, SHOP, SITE_URL, SLOGAN } from "@/lib/seo";

export const viewport: Viewport = {
  themeColor: '#ffffff',
};

// Bangla UI/body font: Anek Bangla — clean, modern, variable weight (100–800).
const anekBangla = Anek_Bangla({
  subsets: ["latin", "bengali"],
  variable: "--font-bengali",
  display: "swap",
});

// Search Console's code, once the owner has it: only the content="..." part.
const GOOGLE_VERIFICATION = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;

// Every public page says its own title, description and address (lib/seo pageMeta); these are the shared parts.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SHOP,
  title: `আমল বুকস — ${SLOGAN} | ${SHOP}`,
  description: SLOGAN,
  formatDetection: { telephone: false },
  icons: {
    // favicon.ico is linked by Next itself (app/favicon.ico).
    icon: { url: '/icons/icon-96.png', sizes: '96x96', type: 'image/png' },
    apple: '/icons/apple-touch-icon.png',
  },
  ...(GOOGLE_VERIFICATION ? { verification: { google: GOOGLE_VERIFICATION } } : {}),
};

// The shop's own tag loader. Not on a developer's Mac, so tests never reach the ad accounts.
const TAGS = `(function(w,d,s,l,i){if(!/(^|\\.)amolbooks\\.com$/.test(location.hostname))return;w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s);j.async=true;j.src='https://server.amolbooks.com/tagioo-loader/gtm.js?id='+i;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn">
      <head>
        {/* Book covers come from the API host: open the connection early. */}
        <link rel="preconnect" href={API_BASE} crossOrigin="" />
        <link rel="dns-prefetch" href={API_BASE} />
        <script dangerouslySetInnerHTML={{ __html: TAGS }} />
      </head>
      <body className={anekBangla.variable}>
        {process.env.NODE_ENV === 'production' && (
          <noscript
            dangerouslySetInnerHTML={{
              __html: `<iframe src="https://server.amolbooks.com/tagioo-loader/ns.html?id=${GTM_ID}" height="0" width="0" style="display:none;visibility:hidden"></iframe>`,
            }}
          />
        )}
        <Suspense fallback={null}><GTMRouteTracker /></Suspense>
        <Suspense fallback={null}><RouteProgress /></Suspense>
        <PostHog />
        <CartSync />
        <Toaster position="top-right" />
        {children}
        <FloatingCart />
        <BookSetOffer />
      </body>
    </html>
  );
}
