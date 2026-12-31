import type { Metadata, Viewport } from "next";
import "./globals.css";
import "@/styles/shop.css";
import { Toaster } from "react-hot-toast";
import { Anek_Bangla } from "next/font/google";
import { Suspense } from "react";
import BookSetOffer from "@/components/common/BookSetOffer";
import CartSync from "@/components/common/CartSync";
import GTMRouteTracker from "@/components/common/GTMRouteTracker";
import LiveVisit from "@/components/common/LiveVisit";
import PostHog from "@/components/common/PostHog";
import FloatingCart from "@/components/common/FloatingCart";
import RouteProgress from "@/components/common/RouteProgress";
import { GTM_ID } from "@/lib/gtm";
import { API_BASE, SHOP, SITE_URL, SLOGAN } from "@/lib/seo";
import { KNOWN_VISITOR } from "@/lib/visitor";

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

// Runs before the shop's own code has arrived, which takes seconds on a slow phone.
// 1. A press on a button is remembered and carried out as soon as the button works; a form is held
//    back too (the browser would send it itself and reload the page).
//    React must not see the held press as well, or the button would be pressed twice.
// 2. Very weak phones, and people saving data, get solid bars in place of the blurred glass.
// 3. On a first visit the homepage draws only the rows near the screen (shop.css). Going back draws
//    everything, so the page returns to exactly the place it was left at.
const EARLY = `(function(d,n){var c=n.connection||{};if((n.deviceMemory&&n.deviceMemory<=2)||c.saveData)d.documentElement.setAttribute('data-lite','');
var go=(performance.getEntriesByType&&performance.getEntriesByType('navigation')[0]||{}).type;if(go==='navigate'){d.documentElement.setAttribute('data-first','');addEventListener('popstate',function(){d.documentElement.removeAttribute('data-first')})}
var last=null;function works(e){for(var k in e)if(k.indexOf('__reactProps')===0)return true}
function hold(el,go){if(last)last.removeAttribute('data-wait');last=el;el.setAttribute('data-wait','');var t=Date.now();(function look(){if(last!==el)return;if(!el.isConnected||Date.now()-t>40000){last=null;el.removeAttribute('data-wait');return}
if(!works(el))return setTimeout(look,80);setTimeout(function(){if(last!==el)return;last=null;el.removeAttribute('data-wait');if(el.isConnected)go()},120)})()}
d.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button');if(b&&!b.disabled&&b.type!=='submit'&&!works(b)){e.preventDefault();e.stopImmediatePropagation();hold(b,function(){b.click()})}},true);
d.addEventListener('submit',function(e){var f=e.target;if(!f.getAttribute('action')&&!works(f)){e.preventDefault();e.stopImmediatePropagation();hold(f,function(){var b=f.querySelector('[type=submit],button:not([type])');f.requestSubmit?f.requestSubmit():b&&b.click()})}},true)})(document,navigator);`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {/* Book covers come from the API host: open the connection early. */}
        <link rel="preconnect" href={API_BASE} crossOrigin="" />
        <link rel="dns-prefetch" href={API_BASE} />
        <script dangerouslySetInnerHTML={{ __html: EARLY }} />
        <script dangerouslySetInnerHTML={{ __html: KNOWN_VISITOR + TAGS }} />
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
        <Suspense fallback={null}><LiveVisit /></Suspense>
        <CartSync />
        <Toaster position="top-right" />
        {children}
        <FloatingCart />
        <BookSetOffer />
      </body>
    </html>
  );
}
