export const STOREFRONT_PRODUCT_SECTIONS_SCRIPT = `
(function () {
  'use strict';

  /* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
   * genre: editorial commerce · macrostructure: Catalogue · studied: yes
   * DNA-source: user-supplied Rokomari mobile reference
   * sections: summary · book details · author · recommendations · reviews · popular-library
   * theme: existing Amolbooks brand preserved · enrichment: existing product artwork
   */

  var STYLE_ID = 'ab-product-sections-style';
  var ROOT_ID = 'ab-product-sections';
  var CATEGORY_LIBRARY_ID = 'ab-category-library';
  var API_BASE = 'https://apisub.amolbooks.com/api';
  function isLocalPreviewHost() {
    var host = window.location.hostname;
    return host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      /^10\\./.test(host) ||
      /^192\\.168\\./.test(host) ||
      /^172\\.(1[6-9]|2\\d|3[0-1])\\./.test(host) ||
      /\\.trycloudflare\\.com$/.test(host);
  }
  /* Use a same-origin proxy in local preview: the compiled storefront uses the
     published catalogue, whereas the local database only has fixture data. */
  var CATALOG_API_BASE = isLocalPreviewHost()
    ? window.location.origin + '/storefront-catalog'
    : API_BASE;
  var RECOMMENDATION_API_BASE = isLocalPreviewHost()
    ? window.location.origin + '/api'
    : API_BASE;
  var currentSlug = '';
  var loadingSlug = '';
  var renderVersion = 0;
  var timer = null;
  var observer = null;
  var boughtTogetherPlaceholder = null;
  var movedBoughtTogetherSection = null;
  var currentProduct = null;
  var categoryLibraryObserver = null;
  var categoryLibraryPage = 0;
  var categoryLibraryVersion = 0;
  var categoryLibraryLoading = false;
  var categoryLibraryDone = false;
  var categoryLibrarySeen = {};
  var productAccountCartItems = [];
  var productCartStateVersion = 0;
  var suppressAddedCartModalUntil = 0;
  var authenticatedCartItemsOverride = null;
  var cartPageRenderVersion = 0;
  var cartPageLoading = false;
  var cartPageRefreshQueued = false;
  var cartOfferConfig = null;
  var cartOfferConfigPending = false;
  var cartOfferSuggestionsLoading = false;
  var cartOfferSuggestionsProducts = null;
  var cartOfferNotebook = null;
  var cartOfferNotebookPending = false;
  var cartProductCache = {};
  var cartPackageCache = {};
  var cartPackageFetchPromises = {};
  var cartProductCacheHydrated = false;
  var cartProductFetchPromises = {};
  var cartCatalogProducts = null;
  var cartCatalogProductsPending = false;
  var cartOfferSuggestionSeed = Math.floor(Math.random() * 100000);
  var cartNativeProductSignature = '';
  var cartNativeProducts = [];
  var cartViewTrackingSent = false;
  var cartMigrationScheduled = false;
  var localCartControlTapAt = 0;
  var LOCAL_CART_ADOPT_MS = 4000;
  var authenticatedCartMergePending = false;
  var authenticatedCartMergeFinished = false;
  var recentlyViewedStorageKey = 'ab-recently-viewed-products';
  var nativeRecentlyViewedStorageKey = 'recentViewedProducts';
  /* The live API's nginx answers some requests in a page-load burst with 404,
     so shelf data retries shortly instead of leaving the shelf out. */
  var SHELF_RETRY_DELAYS_MS = [700, 2000, 5000];
  var cartRecentRequestSignature = '';
  var cartRecentRequestVersion = 0;
  var checkoutGiftRenderKey = '';
  var checkoutGiftPendingKey = '';
  var checkoutCartMirrorRenderKey = '';
  var checkoutCartMirrorPendingKey = '';
  var stickySearchTimer = null;
  var stickySearchRequestVersion = 0;
  var searchAuthorsPromise = null;
  var searchPublishersPromise = null;
  var SEARCH_BOOK_LIMIT = 8;
  var fastCartTapTarget = null;
  var fastCartTapAt = 0;
  var fastNavStartX = 0;
  var fastNavStartY = 0;
  var fastNavStartAt = 0;
  var CART_OFFER_FALLBACK_THRESHOLD = 799;
  var CART_OFFER_SUGGESTION_COUNT = 2;
  var NOTEBOOK_PAGE_COUNT = 72;
  var NOTEBOOK_FALLBACK_IMAGE = 'https://apisub.amolbooks.com/api/upload/images/amolbooks-notebook-8ddd.webp';
  var CART_PRODUCT_CACHE_KEY = 'ab-cart-product-cache-v1';
  /* Some older product payloads only carry an author id. Keep this published
     profile image as a rendering fallback while the author lookup hydrates. */
  var legacyAuthorImageById = {
    '69a804b3b32e6c3db37322f7': 'https://apisub.amolbooks.com/api/upload/images/dr-khalid-abu-shadi-3744.webp',
  };

  var css = \`
    /* Hallmark · macrostructure: Catalogue · genre: editorial commerce
     * anchor hue: Amol forest green · theme: studied-DNA (source: user Rokomari mobile reference)
     * knobs: author=borderless biography · recommendations=horizontal shelf · cart=ledger list + checkout summary · reviews=flat summary
     * pre-emit critique: P5 H5 E5 S5 R5 V4 · contrast: pass (46–50)
     * nav: existing · footer: existing · honest/chrome/tokens: pass (56–58)
     * slop: pass (51–60) · mobile: pass (36, 59, 61–69)
     */
    :root {
      --ab-product-paper: oklch(99.5% 0.006 145);
      --ab-product-paper-soft: oklch(97.5% 0.008 145);
      --ab-product-ink: oklch(28% 0.018 145);
      --ab-product-muted: oklch(48% 0.018 145);
      --ab-product-rule: oklch(88% 0.012 145);
      --ab-product-accent: oklch(53% 0.145 145);
      --ab-product-accent-dark: oklch(41% 0.11 145);
      --ab-product-focus: oklch(59% 0.17 145);
      --ab-product-discount: oklch(56% 0.22 28);
      --ab-product-discount-ink: oklch(99% 0.006 145);
      --ab-product-surface: oklch(100% 0 0);
      --ab-product-surface-muted: oklch(97.8% 0.006 145);
      --ab-product-shadow: rgb(20 45 28 / 0.1);
      --ab-product-body: inherit;
      --ab-product-heading: hind-siliguri, "Noto Sans Bengali", "Noto Sans", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      --ab-product-heading-bold: SolaimanLipi_Bold, var(--ab-product-heading);
      --ab-product-number: Inter, ui-sans-serif, system-ui, sans-serif;
      --ab-product-space-3xs: 0.25rem;
      --ab-product-space-2xs: 0.5rem;
      --ab-product-space-xs: 0.75rem;
      --ab-product-space-sm: 1rem;
      --ab-product-space-md: 1.5rem;
      --ab-product-space-lg: 2rem;
      --ab-product-radius-sm: 0.25rem;
      --ab-product-content-max: 81.25rem;
      --ab-product-dur-short: 140ms;
      --ab-product-ease-out: cubic-bezier(0.16, 1, 0.3, 1);
    }

    html,
    body { overflow-x: clip; }

    app-header a,
    app-header button,
    header a,
    header button,
    .bottom-nav li,
    .bottom-nav a,
    body.ab-cart-enhanced #ab-cart-sticky-checkout button,
    body.ab-cart-enhanced app-cart-information .cart-area-bottom button,
    body.ab-cart-enhanced app-cart-information .cart-area-bottom a {
      touch-action: manipulation !important;
      -webkit-tap-highlight-color: transparent !important;
    }

    #\${ROOT_ID},
    app-product-details .ab-review-section {
      min-width: 0;
      color: var(--ab-product-ink);
      font-family: var(--ab-product-body);
      font-weight: 400;
      font-synthesis-weight: none;
      -webkit-font-smoothing: antialiased;
      text-rendering: optimizeLegibility;
    }

    #\${ROOT_ID},
    app-product-details .ab-review-section {
      width: 100%;
      max-width: var(--ab-product-content-max);
      margin-inline: auto;
    }

    #\${ROOT_ID} .ab-product-section,
    app-product-details .ab-review-section {
      min-width: 0;
      margin: 0;
      padding-block: var(--ab-product-space-lg);
      border-block-start: 1px solid var(--ab-product-rule);
    }

    #\${ROOT_ID} .ab-product-section:first-child {
      border-block-start: 0;
      padding-block-start: 0;
    }

    #\${ROOT_ID} > .ab-bought-together-section {
      width: 100%;
      max-width: none;
      margin: 0 0 var(--ab-product-space-lg) !important;
    }

    /* Keep the primary purchase actions in a predictable order. */
    app-product-details .product-action-btn button[data-ab-action-label="buy-now"] {
      font-weight: 800 !important;
    }

    app-product-details .ab-native-inline-icon {
      display: inline-block !important;
      width: 1.1em !important;
      height: 1.1em !important;
      margin-inline-end: 0.4rem !important;
      fill: none !important;
      stroke: currentColor !important;
      stroke-width: 2 !important;
      stroke-linecap: round !important;
      stroke-linejoin: round !important;
      vertical-align: -0.16em !important;
    }

    app-product-details .oty-area .stock .ab-native-inline-icon {
      color: #2bbf50 !important;
    }

    .bottom-nav .ab-bottom-nav-icon {
      display: inline-grid !important;
      width: 1.55rem !important;
      height: 1.55rem !important;
      place-items: center !important;
      font-size: 0 !important;
    }

    .bottom-nav .ab-bottom-nav-icon::before {
      display: none !important;
      content: none !important;
    }

    .bottom-nav .ab-bottom-nav-icon svg {
      display: block !important;
      width: 100% !important;
      height: 100% !important;
      fill: none !important;
      stroke: currentColor !important;
      stroke-width: 2 !important;
      stroke-linecap: round !important;
      stroke-linejoin: round !important;
    }

    @media (min-width: 992px) {
      app-product-details .product-action-btn > ul {
        display: grid !important;
        grid-template-columns: repeat(2, minmax(8.75rem, 10rem)) minmax(18rem, 1fr) !important;
        gap: 0.85rem !important;
        align-items: center !important;
      }

      app-product-details .product-action-btn > ul > li,
      app-product-details .product-action-btn > ul > div {
        width: 100% !important;
        min-width: 0 !important;
        margin: 0 !important;
      }

      app-product-details .product-action-btn > ul > li:has(> button[style*="display: none"]) {
        display: none !important;
      }

      app-product-details .product-action-btn button[data-ab-action-label],
      app-product-details .product-action-btn #__wa-order-btn {
        width: 100% !important;
        min-height: 3.25rem !important;
        padding: 0.75rem 1.1rem !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        white-space: nowrap !important;
        font-size: 1rem !important;
        line-height: 1.2 !important;
        border-radius: 0.35rem !important;
        box-sizing: border-box !important;
      }
    }

    /* Tablet and large phones (551-991 px): the native row squeezed Buy Now / Add to Cart into
       narrow wrapped boxes beside a wide WhatsApp button (phones up to 550 px stack them natively).
       Two equal buttons side by side, WhatsApp across the full width below. */
    @media (min-width: 551px) and (max-width: 991px) {
      app-product-details .product-action-btn > ul {
        display: grid !important;
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: 0.75rem !important;
        align-items: stretch !important;
        width: 100% !important;
      }

      app-product-details .product-action-btn > ul > li,
      app-product-details .product-action-btn > ul > div {
        width: 100% !important;
        min-width: 0 !important;
        margin: 0 !important;
      }

      app-product-details .product-action-btn > ul > li:has(> button[style*="display: none"]) {
        display: none !important;
      }

      app-product-details .product-action-btn > ul > div {
        grid-column: 1 / -1 !important;
      }

      app-product-details .product-action-btn button[data-ab-action-label],
      app-product-details .product-action-btn #__wa-order-btn {
        width: 100% !important;
        min-height: 3.25rem !important;
        padding: 0.75rem 1rem !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        white-space: nowrap !important;
        font-size: 1rem !important;
        line-height: 1.2 !important;
        border-radius: 0.35rem !important;
        box-sizing: border-box !important;
      }
    }

    /* The native component used an animated catch-all transition here, which
       made its button appear to flash while the pointer was over it. */
    app-bought-together .add-all-btn,
    .bought-together-wrapper .add-all-btn {
      transform: none !important;
      transition: background-color var(--ab-product-dur-short) ease,
        border-color var(--ab-product-dur-short) ease,
        color var(--ab-product-dur-short) ease !important;
    }

    app-product-details .ab-review-section { margin-inline: auto; }

    #\${ROOT_ID} .ab-facts-section {
      margin-block: 0 var(--ab-product-space-md);
      padding-block: var(--ab-product-space-sm);
      padding-inline: 0;
      border-block: 1px solid var(--ab-product-rule);
    }

    #\${ROOT_ID} .ab-facts-strip {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(0, 1fr);
      grid-template-columns: none;
      align-items: stretch;
      min-width: 0;
    }

    #\${ROOT_ID} .ab-fact {
      min-width: 0;
      display: grid;
      grid-template-rows: 1rem 1.35rem minmax(2.15rem, auto);
      align-content: start;
      justify-items: center;
      gap: var(--ab-product-space-3xs);
      min-height: 6.15rem;
      padding-block: var(--ab-product-space-2xs);
      padding-inline: var(--ab-product-space-sm);
      text-align: center;
      border-inline-start: 1px solid var(--ab-product-rule);
    }

    #\${ROOT_ID} .ab-fact:first-child { border-inline-start: 0; }

    #\${ROOT_ID} .ab-fact-no-icon {
      grid-template-rows: minmax(2rem, auto) minmax(2.15rem, auto);
      row-gap: var(--ab-product-space-2xs);
    }

    #\${ROOT_ID} .ab-fact-label {
      margin: 0;
      color: var(--ab-product-ink);
      font-family: var(--ab-product-number);
      font-size: 0.72rem;
      font-weight: 600;
      line-height: 1.15;
      letter-spacing: 0.035em;
      text-transform: uppercase;
    }

    #\${ROOT_ID} .ab-fact-icon {
      display: grid;
      width: 1.35rem;
      min-height: 1.35rem;
      place-items: center;
      color: var(--ab-product-ink);
      font-family: var(--ab-product-number);
      font-size: 1.08rem;
      font-weight: 400;
      line-height: 1;
    }

    #\${ROOT_ID} .ab-fact-icon svg {
      display: block;
      width: 1.25rem;
      height: 1.25rem;
      stroke: currentColor;
    }

    #\${ROOT_ID} .ab-fact-no-icon .ab-fact-icon { display: none; }

    #\${ROOT_ID} .ab-fact-value {
      margin: 0;
      color: var(--ab-product-ink);
      font-size: 0.96rem;
      font-weight: 400;
      line-height: 1.28;
      overflow-wrap: anywhere;
      align-self: start;
    }

    #\${ROOT_ID} .ab-fact-value-strong {
      display: block;
      color: var(--ab-product-ink);
      font-family: var(--ab-product-number);
      font-size: 1.14rem;
      font-weight: 600;
      line-height: 1.05;
    }

    #\${ROOT_ID} .ab-fact-sub {
      display: block;
      margin-block-start: var(--ab-product-space-3xs);
      color: var(--ab-product-muted);
      font-size: 0.78rem;
      font-weight: 400;
      line-height: 1.25;
    }

    #\${ROOT_ID} .ab-section-heading,
    app-product-details .ab-review-section > .section-title h3 {
      min-width: 0;
      margin: 0 0 var(--ab-product-space-sm) !important;
      color: var(--ab-product-ink) !important;
      font-family: var(--ab-product-heading-bold) !important;
      font-size: clamp(1.24rem, 2.4vw, 1.55rem) !important;
      font-weight: 800 !important;
      line-height: 1.35 !important;
      letter-spacing: 0.01em;
      font-synthesis-weight: none !important;
      overflow-wrap: anywhere;
    }

    app-product-details .cash-on-delivery-area img[data-ab-delivery-icon="true"] {
      width: 1.75rem !important;
      height: 1.75rem !important;
      object-fit: contain !important;
      opacity: 0.82;
    }

    app-product-details #__shudhui-section {
      display: none !important;
    }

    .ab-library-retry {
      min-height: 44px; padding: 10px 18px; border: 1px solid #175c36;
      border-radius: 6px; background: #fff; color: #175c36; font: inherit; cursor: pointer;
    }

    #ab-sticky-commerce,
    #ab-sticky-product-actions,
    #ab-cart-sticky-checkout {
      display: none;
    }

    #ab-cart-page {
      position: fixed;
      z-index: 90;
      top: 0;
      right: 0;
      bottom: 0;
      left: 0;
      overflow: auto;
      background: var(--ab-product-paper);
      color: var(--ab-product-ink);
      font-family: var(--ab-product-body);
    }

    #ab-cart-page .ab-cart-page-shell {
      width: min(100%, var(--ab-product-content-max));
      margin: 0 auto;
      padding: var(--ab-product-space-md) max(var(--ab-product-space-sm), env(safe-area-inset-right)) calc(var(--ab-product-space-lg) + env(safe-area-inset-bottom)) max(var(--ab-product-space-sm), env(safe-area-inset-left));
    }

    #ab-cart-page .ab-cart-page-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0 0 var(--ab-product-space-sm);
      border-bottom: 1px solid var(--ab-product-rule);
    }

    #ab-cart-page .ab-cart-page-header h1 {
      margin: 0;
      font-family: var(--ab-product-heading-bold);
      font-size: clamp(1.35rem, 3vw, 1.8rem);
      font-weight: 800;
    }

    #ab-cart-page .ab-cart-page-count {
      margin: var(--ab-product-space-3xs) 0 0;
      color: var(--ab-product-muted);
      font-size: 0.86rem;
    }

    #ab-cart-page .ab-cart-page-back {
      display: inline-grid;
      min-height: 2.6rem;
      padding: 0 0.8rem;
      place-items: center;
      border: 1px solid var(--ab-product-rule);
      border-radius: var(--ab-product-radius-sm);
      background: var(--ab-product-surface);
      color: var(--ab-product-ink);
      font: inherit;
      cursor: pointer;
    }

    #ab-cart-page .ab-cart-page-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(18rem, 23rem);
      gap: var(--ab-product-space-md);
      align-items: start;
      margin-top: var(--ab-product-space-md);
    }

    #ab-cart-page .ab-cart-page-main,
    #ab-cart-page .ab-cart-page-summary-card {
      border: 1px solid var(--ab-product-rule);
      background: var(--ab-product-surface);
    }

    #ab-cart-page .ab-cart-page-selection {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--ab-product-space-sm);
      padding: var(--ab-product-space-sm);
      border-bottom: 1px solid var(--ab-product-rule);
      color: var(--ab-product-muted);
      font-size: 0.9rem;
    }

    #ab-cart-page .ab-cart-page-items {
      display: grid;
      gap: 0;
      margin: 0;
    }

    #ab-cart-page .ab-cart-page-item {
      display: grid;
      grid-template-columns: 5rem minmax(0, 1fr) auto;
      gap: var(--ab-product-space-sm);
      align-items: center;
      padding: var(--ab-product-space-sm);
      border-bottom: 1px solid var(--ab-product-rule);
      background: var(--ab-product-surface);
    }

    #ab-cart-page .ab-cart-page-item:last-child { border-bottom: 0; }

    #ab-cart-page .ab-cart-page-image {
      display: block;
      width: 5rem;
      height: 6.25rem;
      object-fit: contain;
      background: var(--ab-product-surface-muted);
    }

    #ab-cart-page .ab-cart-page-title {
      margin: 0 0 0.32rem;
      font-size: 1rem;
      font-weight: 700;
      line-height: 1.35;
    }

    #ab-cart-page .ab-cart-page-unit {
      margin: 0;
      color: var(--ab-product-muted);
      font-size: 0.86rem;
    }

    #ab-cart-page .ab-cart-page-quantity {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      margin-top: var(--ab-product-space-xs);
    }

    #ab-cart-page .ab-cart-page-quantity button {
      width: 2rem;
      height: 2rem;
      border: 1px solid var(--ab-product-rule);
      border-radius: var(--ab-product-radius-sm);
      background: var(--ab-product-surface);
      color: var(--ab-product-ink);
      font: inherit;
      cursor: pointer;
    }

    #ab-cart-page .ab-cart-page-quantity button:disabled { opacity: 0.45; cursor: not-allowed; }
    #ab-cart-page .ab-cart-page-quantity output { min-width: 1.4rem; text-align: center; }

    #ab-cart-page .ab-cart-page-price {
      text-align: right;
      color: var(--ab-product-accent-dark);
      font-family: var(--ab-product-number);
      font-size: 1.05rem;
      font-weight: 700;
      white-space: nowrap;
    }

    #ab-cart-page .ab-cart-page-remove {
      display: block;
      margin: var(--ab-product-space-2xs) 0 0 auto;
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--ab-product-discount);
      font: inherit;
      font-size: 0.82rem;
      cursor: pointer;
    }

    #ab-cart-page .ab-cart-page-summary-card {
      position: sticky;
      top: var(--ab-product-space-sm);
      padding: var(--ab-product-space-sm);
    }

    #ab-cart-page .ab-cart-page-summary-card h2 {
      margin: 0 0 var(--ab-product-space-sm);
      font-family: var(--ab-product-heading-bold);
      font-size: 1.12rem;
      font-weight: 800;
    }

    #ab-cart-page .ab-cart-page-summary-row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--ab-product-space-sm);
      padding: var(--ab-product-space-2xs) 0;
      color: var(--ab-product-muted);
      font-size: 0.92rem;
    }

    #ab-cart-page .ab-cart-page-summary-total {
      margin-top: var(--ab-product-space-sm);
      padding-top: var(--ab-product-space-sm);
      border-top: 1px solid var(--ab-product-rule);
      color: var(--ab-product-ink);
      font-family: var(--ab-product-number);
      font-size: 1.05rem;
      font-weight: 700;
    }

    #ab-cart-page .ab-cart-page-note {
      margin: var(--ab-product-space-sm) 0;
      padding: var(--ab-product-space-xs);
      border-left: 3px solid var(--ab-product-accent);
      background: var(--ab-product-surface-muted);
      color: var(--ab-product-muted);
      font-size: 0.84rem;
      line-height: 1.45;
    }

    #ab-cart-page .ab-cart-page-checkout {
      display: inline-grid;
      width: 100%;
      min-height: 3.1rem;
      padding: 0 var(--ab-product-space-sm);
      place-items: center;
      border: 0;
      border-radius: var(--ab-product-radius-sm);
      background: var(--ab-product-accent);
      color: var(--ab-product-surface);
      font: inherit;
      font-weight: 700;
      text-decoration: none;
    }

    #ab-cart-page .ab-cart-page-empty {
      margin: var(--ab-product-space-lg) 0;
      padding: var(--ab-product-space-lg);
      border: 1px solid var(--ab-product-rule);
      background: var(--ab-product-surface);
      color: var(--ab-product-muted);
      text-align: center;
    }

    app-product-details app-best-selling-book.ab-category-library-source {
      display: none !important;
    }

    app-product-details app-related-product.ab-publisher-products-source {
      display: none !important;
    }

    app-product-details app-recent-view.ab-recent-view-source {
      display: none !important;
    }

    #\${CATEGORY_LIBRARY_ID} {
      width: 100%;
      max-width: var(--ab-product-content-max);
      margin: var(--ab-product-space-lg) auto;
      padding: var(--ab-product-space-lg) var(--ab-product-space-sm);
      color: var(--ab-product-ink);
      font-family: var(--ab-product-body);
      border-block-start: 1px solid var(--ab-product-rule);
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-heading {
      min-width: 0;
      margin: 0 0 var(--ab-product-space-md) !important;
      color: var(--ab-product-ink);
      font-family: var(--ab-product-heading-bold);
      font-size: clamp(1.2rem, 2.4vw, 1.55rem);
      font-weight: 700;
      line-height: 1.35;
      text-align: center;
      overflow-wrap: anywhere;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--ab-product-space-md) var(--ab-product-space-xs);
      align-items: start;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-shelves {
      display: grid;
      gap: var(--ab-product-space-lg);
    }

    #\${CATEGORY_LIBRARY_ID} .ab-publisher-shelf {
      margin-block-end: var(--ab-product-space-lg);
      padding-block-end: var(--ab-product-space-lg);
      border-block-end: 1px solid var(--ab-product-rule);
    }

    #\${CATEGORY_LIBRARY_ID} .ab-shelf-source {
      margin: calc(-1 * var(--ab-product-space-sm)) 0 var(--ab-product-space-md) !important;
      color: var(--ab-product-muted, #5d6b63);
      font-size: 0.95rem;
      text-align: center;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-shelf-source a {
      display: inline !important;
      color: var(--ab-product-accent-dark, #0f6b36);
      font-weight: 700;
      text-decoration: none;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-shelf-source a:hover {
      text-decoration: underline;
    }

    /* Cards in a row share one height and keep price and Add to Cart on one line, even when
       one card has a star row (added by the homepage script) and the others do not. */
    #\${CATEGORY_LIBRARY_ID} .ab-library-grid {
      align-items: stretch;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-link {
      display: flex !important;
      flex-direction: column;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-link > .ab-library-image-wrap {
      flex: 0 0 auto;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-link > .ab-library-title {
      min-height: 2.5rem;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-link > .ab-library-price {
      margin-block-start: auto !important;
    }

    /* Tinted panel sets the visitor's own history apart from the catalogue
       shelves; green, not cream, so it does not run into the footer. */
    #\${CATEGORY_LIBRARY_ID} .ab-recent-shelf {
      margin-block-start: var(--ab-product-space-lg);
      padding: var(--ab-product-space-md) var(--ab-product-space-xs);
      background: color-mix(in oklab, var(--ab-product-accent) 9%, var(--ab-product-surface));
      border-radius: 0.75rem;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-recent-shelf .ab-library-card {
      padding: var(--ab-product-space-2xs);
      background: var(--ab-product-surface);
      border-radius: 0.5rem;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-shelf {
      min-width: 0;
      padding-block-start: var(--ab-product-space-md);
      border-block-start: 1px solid var(--ab-product-rule);
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-shelf:first-child {
      padding-block-start: 0;
      border-block-start: 0;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-shelf-heading {
      min-width: 0;
      margin: 0 0 var(--ab-product-space-sm) !important;
      color: var(--ab-product-accent-dark);
      font-family: var(--ab-product-heading-bold);
      font-size: clamp(1.05rem, 2vw, 1.28rem);
      font-weight: 700;
      line-height: 1.35;
      overflow-wrap: anywhere;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-card {
      display: grid;
      grid-template-rows: minmax(0, 1fr) auto;
      gap: var(--ab-product-space-2xs);
      min-width: 0;
      color: var(--ab-product-ink);
      text-align: center;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-link {
      display: grid;
      grid-template-rows: 11.5rem minmax(2.5rem, auto) auto auto;
      gap: var(--ab-product-space-3xs);
      min-width: 0;
      color: inherit;
      text-decoration: none;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-link:hover .ab-library-title {
      color: var(--ab-product-accent-dark);
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-link:active {
      opacity: 0.72;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-link:focus-visible,
    #\${CATEGORY_LIBRARY_ID} .ab-library-more:focus-visible {
      outline: 3px solid var(--ab-product-focus);
      outline-offset: 3px;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-image-wrap {
      position: relative;
      min-width: 0;
      height: 11.5rem;
      background: var(--ab-product-paper-soft);
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-image {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-discount {
      position: absolute;
      inset-block-start: var(--ab-product-space-2xs);
      inset-inline-end: var(--ab-product-space-2xs);
      display: grid;
      place-content: center;
      width: 3rem;
      aspect-ratio: 1;
      color: var(--ab-product-discount-ink);
      background: var(--ab-product-discount);
      font-family: var(--ab-product-number);
      font-size: 0.8rem;
      font-weight: 700;
      line-height: 1;
      border: 2px solid var(--ab-product-discount-ink);
      border-radius: 50%;
      box-shadow: 0 1px 3px oklch(20% 0.02 145 / 0.22);
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-discount small {
      display: block;
      margin-block-start: 0.12rem;
      font-size: 0.55rem;
      font-weight: 700;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-rank-badge {
      position: absolute;
      inset-block-start: var(--ab-product-space-2xs);
      inset-inline-start: var(--ab-product-space-2xs);
      z-index: 1;
      max-width: calc(100% - 4rem);
      padding: 0.3rem 0.45rem;
      overflow: hidden;
      color: var(--ab-product-paper);
      background: var(--ab-product-accent-dark);
      font-family: var(--ab-product-heading);
      font-size: 0.68rem;
      font-weight: 700;
      line-height: 1;
      text-overflow: ellipsis;
      white-space: nowrap;
      border-radius: var(--ab-product-radius-sm);
      box-shadow: 0 1px 3px oklch(20% 0.02 145 / 0.18);
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-title {
      display: -webkit-box;
      min-width: 0;
      min-height: 2.5rem;
      margin: 0 !important;
      overflow: hidden;
      font-size: 0.9rem;
      font-weight: 400;
      line-height: 1.35;
      overflow-wrap: anywhere;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-author {
      min-width: 0;
      margin: 0 !important;
      overflow: hidden;
      color: var(--ab-product-muted);
      font-size: 0.78rem;
      font-weight: 400;
      line-height: 1.3;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-price {
      margin: 0 !important;
      color: var(--ab-product-accent-dark);
      font-family: var(--ab-product-number);
      font-size: 0.88rem;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-footer {
      display: grid;
      place-items: center;
      min-height: 4.5rem;
      padding-block-start: var(--ab-product-space-md);
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-more {
      min-height: 2.75rem;
      padding-inline: var(--ab-product-space-md);
      color: var(--ab-product-accent-dark);
      background: var(--ab-product-paper);
      font-family: var(--ab-product-heading-bold);
      font-size: 0.95rem;
      font-weight: 700;
      white-space: nowrap;
      border: 1px solid var(--ab-product-accent);
      border-radius: var(--ab-product-radius-sm);
      cursor: pointer;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-more:hover {
      color: var(--ab-product-accent);
      border-color: var(--ab-product-accent-dark);
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-more:active {
      color: var(--ab-product-paper);
      background: var(--ab-product-accent-dark);
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-more:disabled {
      cursor: not-allowed;
      opacity: 0.55;
    }

    #\${CATEGORY_LIBRARY_ID} .ab-library-status {
      margin: 0 !important;
      color: var(--ab-product-muted);
      font-size: 0.85rem;
      line-height: 1.4;
      text-align: center;
    }

    app-product-details .ab-review-section .review-product-image-area[data-ab-review-image-empty="true"],
    app-product-details .ab-review-section lightgallery[data-ab-review-image-empty="true"],
    app-product-details .ab-review-section .review-product-img-main[data-ab-review-image-empty="true"],
    app-product-details .ab-review-section img[data-ab-review-image-broken="true"] {
      display: none !important;
    }

    #\${ROOT_ID} .ab-rich-text {
      max-width: 72ch;
      color: var(--ab-product-ink);
      font-size: 0.98rem;
      font-weight: 400;
      line-height: 1.78;
      font-synthesis-weight: none;
    }

    #\${ROOT_ID} .ab-rich-text * {
      color: inherit !important;
      font-family: inherit !important;
      font-weight: 400 !important;
      background: transparent !important;
    }

    #\${ROOT_ID} .ab-rich-text p {
      margin: 0 0 var(--ab-product-space-xs) !important;
      font-weight: 400 !important;
    }
    #\${ROOT_ID} .ab-rich-text strong,
    #\${ROOT_ID} .ab-rich-text b { font-weight: 400 !important; }
    #\${ROOT_ID} .ab-rich-text p:last-child { margin-bottom: 0 !important; }

    #\${ROOT_ID} .ab-summary-section .ab-rich-text,
    #\${ROOT_ID} .ab-description-section .ab-rich-text {
      width: 100%;
      max-width: none;
    }

    #\${ROOT_ID} .ab-author-list {
      display: grid;
      gap: var(--ab-product-space-lg);
    }

    #\${ROOT_ID} .ab-author-card {
      min-width: 0;
      display: grid;
      grid-template-columns: 5.5rem minmax(0, 1fr);
      gap: var(--ab-product-space-sm) var(--ab-product-space-md);
      align-items: center;
    }

    #\${ROOT_ID} .ab-author-image {
      width: 5.5rem;
      aspect-ratio: 1;
      object-fit: cover;
      border-radius: 50%;
      background: var(--ab-product-paper-soft);
      border: 1px solid var(--ab-product-rule);
    }

    #\${ROOT_ID} .ab-author-body { min-width: 0; }

    #\${ROOT_ID} .ab-author-name {
      display: inline-block;
      margin: 0;
      color: var(--ab-product-accent-dark);
      font-size: 1.18rem;
      font-weight: 400;
      line-height: 1.35;
      text-decoration: none;
      overflow-wrap: anywhere;
    }

    #\${ROOT_ID} .ab-author-meta {
      margin: var(--ab-product-space-3xs) 0 0;
      color: var(--ab-product-muted);
      font-family: var(--ab-product-number);
      font-size: 0.9rem;
    }

    #\${ROOT_ID} .ab-author-description {
      grid-column: 1 / -1;
      max-width: 72ch;
      color: var(--ab-product-ink);
      font-size: 0.98rem;
      font-weight: 400;
      line-height: 1.72;
      font-synthesis-weight: none;
    }

    #\${ROOT_ID} .ab-author-description * {
      color: inherit !important;
      font-family: inherit !important;
      font-weight: 400 !important;
      background: transparent !important;
    }

    #\${ROOT_ID} .ab-author-description p { margin: 0 0 var(--ab-product-space-xs); }
    #\${ROOT_ID} .ab-author-description p:last-child { margin-bottom: 0; }

    #\${ROOT_ID} .ab-author-description-empty {
      grid-column: 1 / -1;
      margin: var(--ab-product-space-3xs) 0 0;
      color: var(--ab-product-muted);
      font-size: 0.9rem;
      font-weight: 400;
      line-height: 1.5;
    }

    #\${ROOT_ID} .ab-author-name:hover { text-decoration: underline; }
    #\${ROOT_ID} .ab-author-name:active { color: var(--ab-product-accent); }
    #\${ROOT_ID} .ab-author-name:focus-visible,
    #\${ROOT_ID} .ab-product-link:focus-visible,
    #\${ROOT_ID} .ab-product-grid:focus-visible {
      outline: 3px solid var(--ab-product-focus);
      outline-offset: 3px;
    }

    #\${ROOT_ID} .ab-author-name[aria-disabled="true"],
    #\${ROOT_ID} .ab-product-link[aria-disabled="true"] {
      pointer-events: none;
      cursor: not-allowed;
      opacity: 0.55;
    }

    #\${ROOT_ID} .ab-section-note {
      margin: calc(var(--ab-product-space-xs) * -1) 0 var(--ab-product-space-sm);
      color: var(--ab-product-muted);
      font-size: 0.9rem;
      font-weight: 400;
      line-height: 1.5;
    }

    #\${ROOT_ID} .ab-product-grid {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(8.75rem, 44%);
      grid-template-columns: none;
      gap: var(--ab-product-space-xs);
      align-items: start;
      min-width: 0;
      overflow-x: auto;
      overscroll-behavior-inline: contain;
      scroll-snap-type: inline proximity;
      scrollbar-color: var(--ab-product-rule) transparent;
      scrollbar-width: thin;
      padding-block-end: var(--ab-product-space-2xs);
    }

    #\${ROOT_ID} .ab-product-card {
      min-width: 0;
      display: grid;
      grid-template-rows: 9.75rem minmax(2.5rem, auto) auto auto auto;
      gap: var(--ab-product-space-3xs);
      padding: 0;
      color: var(--ab-product-ink);
      text-align: center;
      text-decoration: none;
      background: transparent;
      border: 1px solid transparent;
      border-radius: 0;
      font-family: inherit;
      font-weight: 400;
      font-synthesis-weight: none;
      scroll-snap-align: start;
      transition: none;
    }

    #\${ROOT_ID} .ab-product-link {
      min-width: 0;
      color: inherit;
      text-decoration: none;
    }

    #\${ROOT_ID} .ab-product-link:active {
      color: var(--ab-product-accent-dark);
    }

    #\${ROOT_ID} .ab-product-card > .ab-product-link:first-child {
      display: grid;
      height: 9.75rem;
      place-items: center;
    }

    #\${ROOT_ID} .ab-product-card img {
      display: block;
      width: 7.25rem;
      height: 9.75rem;
      max-width: 100%;
      object-fit: contain;
      background: var(--ab-product-paper-soft);
      border-radius: 0;
    }

    #\${ROOT_ID} .ab-product-name {
      display: -webkit-box;
      min-width: 0;
      min-height: 2.5rem;
      margin: 0;
      overflow: hidden;
      font-size: 0.9rem;
      font-weight: 400;
      line-height: 1.3;
      overflow-wrap: anywhere;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }

    #\${ROOT_ID} .ab-product-author {
      min-width: 0;
      margin: 0;
      overflow: hidden;
      color: var(--ab-product-muted);
      font-size: 0.875rem;
      font-weight: 400;
      line-height: 1.25;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    #\${ROOT_ID} .ab-product-price {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: center;
      gap: var(--ab-product-space-3xs);
      margin: 0;
      font-family: var(--ab-product-number);
      font-variant-numeric: tabular-nums;
    }

    #\${ROOT_ID} .ab-product-current-price {
      color: var(--ab-product-ink);
      font-size: 0.875rem;
      font-weight: 400;
    }

    #\${ROOT_ID} .ab-product-old-price {
      color: var(--ab-product-muted);
      font-size: 0.8rem;
      text-decoration: line-through;
    }

    #\${ROOT_ID} .ab-add-cart-button,
    #\${CATEGORY_LIBRARY_ID} .ab-add-cart-button {
      display: flex;
      width: 100%;
      min-height: 2.75rem;
      margin-inline: auto;
      align-items: center;
      justify-content: center;
      padding-inline: var(--ab-product-space-2xs);
      color: var(--ab-product-accent-dark);
      background: var(--ab-product-paper);
      font-size: 0.875rem;
      font-weight: 400;
      line-height: 1;
      white-space: nowrap;
      border: 1px solid var(--ab-product-accent);
      border-radius: var(--ab-product-radius-sm);
      cursor: pointer;
      transition: none;
    }

    #\${ROOT_ID} .ab-add-cart-button:hover,
    #\${CATEGORY_LIBRARY_ID} .ab-add-cart-button:hover {
      color: var(--ab-product-accent);
      border-color: var(--ab-product-accent-dark);
    }

    #\${ROOT_ID} .ab-add-cart-button:active,
    #\${CATEGORY_LIBRARY_ID} .ab-add-cart-button:active {
      color: var(--ab-product-paper);
      background: var(--ab-product-accent-dark);
    }

    #\${ROOT_ID} .ab-add-cart-button:focus-visible,
    #\${CATEGORY_LIBRARY_ID} .ab-add-cart-button:focus-visible {
      outline: 3px solid var(--ab-product-focus);
      outline-offset: 3px;
    }

    #\${ROOT_ID} .ab-add-cart-button:disabled,
    #\${CATEGORY_LIBRARY_ID} .ab-add-cart-button:disabled {
      cursor: not-allowed;
      opacity: 0.55;
    }

    /* The Angular cart's component styles are scoped, so a cart row created
       by this enhancement needs the same styles explicitly. Keep this in
       lockstep with the native .cart-item treatment. */
    app-cart-slide .ab-live-cart-fallback {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 20px;
      padding: 15px;
      box-sizing: border-box;
      border-bottom: 1px solid #e8e8e8;
    }

    app-cart-slide .ab-live-cart-fallback .cart-img {
      display: block;
      position: relative;
      min-width: 100px;
      overflow: hidden;
      border-radius: 8px;
    }

    app-cart-slide .ab-live-cart-fallback .cart-img img {
      display: block;
      width: 100px;
    }

    app-cart-slide .ab-live-cart-fallback .del {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      visibility: hidden;
      opacity: 0;
      transform: scale(0);
      transform-origin: center;
      border-radius: 8px;
      background-color: #0006;
      transition: all .3s linear;
    }

    app-cart-slide .ab-live-cart-fallback:hover .del {
      visibility: visible;
      opacity: 1;
      transform: scale(1);
    }

    app-cart-slide .ab-live-cart-fallback .del span {
      display: inline-block;
      width: 32px;
      height: 32px;
      border-radius: 5px;
      color: #ff3838;
      background: rgba(255, 255, 255, .9);
      font-size: 18px;
      line-height: 32px;
      text-align: center;
      cursor: pointer;
    }

    app-cart-slide .ab-live-cart-fallback .cart-text {
      display: block;
      width: 100%;
      min-width: 0;
    }

    app-cart-slide .ab-live-cart-fallback .cart-text h4 {
      display: -webkit-box;
      margin: 0;
      overflow: hidden;
      color: #252525;
      font-size: 16px;
      font-weight: 400;
      line-height: 26px;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 1;
    }

    app-cart-slide .ab-live-cart-fallback .cart-text > span {
      display: block;
      color: #555;
      font-size: 14px;
      font-weight: 400;
      line-height: 22px;
    }

    app-cart-slide .ab-live-cart-fallback .quantity-price,
    app-cart-slide .ab-live-cart-fallback .quantity {
      display: flex;
      align-items: center;
    }

    app-cart-slide .ab-live-cart-fallback .quantity-price {
      justify-content: space-between;
      gap: 10px;
      margin-top: 13px;
    }

    app-cart-slide .ab-live-cart-fallback .quantity { gap: 5px; }

    app-cart-slide .ab-live-cart-fallback .quantity button {
      display: flex;
      width: 30px;
      height: 30px;
      align-items: center;
      justify-content: center;
      border: 0;
      border-radius: 5px;
      outline: 0;
      color: #555;
      background-color: #f5f5f5;
      font-size: 11px;
      cursor: pointer;
    }

    app-cart-slide .ab-live-cart-fallback .quantity input {
      width: 40px;
      height: 30px;
      border: 0;
      border-radius: 5px;
      outline: 0;
      color: #129245;
      background-color: #f5f5f5;
      font-size: 14px;
      font-weight: 500;
      text-align: center;
    }

    app-cart-slide .ab-live-cart-fallback .price b {
      display: block;
      color: #129245;
      font-size: 17px;
      font-weight: 500;
    }

    @media (min-width: 48rem) {
      #\${CATEGORY_LIBRARY_ID} .ab-library-grid {
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }

      #\${CATEGORY_LIBRARY_ID} .ab-recent-shelf {
        padding: var(--ab-product-space-lg);
      }

      #\${ROOT_ID} .ab-author-card {
        grid-template-columns: 6.5rem minmax(0, 1fr);
        gap: var(--ab-product-space-2xs) var(--ab-product-space-md);
        align-items: start;
      }

      #\${ROOT_ID} .ab-author-image {
        grid-row: 1 / span 2;
        width: 6.5rem;
      }

      #\${ROOT_ID} .ab-author-description {
        grid-column: 2;
        max-width: none;
      }

      #\${ROOT_ID} .ab-author-description-empty { grid-column: 2; }

      #\${ROOT_ID} .ab-recommendation-section {
        padding-block: var(--ab-product-space-lg);
      }

      #\${ROOT_ID} .ab-recommendation-section .ab-section-heading {
        margin-block-end: var(--ab-product-space-md) !important;
      }

      #\${ROOT_ID} .ab-product-grid {
        grid-auto-columns: 9rem;
        gap: var(--ab-product-space-md);
      }
    }

    @media (min-width: 64rem) {
      #\${CATEGORY_LIBRARY_ID} .ab-library-grid {
        grid-template-columns: repeat(6, minmax(0, 1fr));
      }

      #\${CATEGORY_LIBRARY_ID} .ab-library-link {
        grid-template-rows: 12rem minmax(2.5rem, auto) auto auto;
      }

      #\${CATEGORY_LIBRARY_ID} .ab-library-image-wrap {
        height: 12rem;
      }

      #\${ROOT_ID} .ab-product-grid {
        grid-auto-flow: row;
        grid-auto-columns: auto;
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: var(--ab-product-space-xs);
        width: 100%;
        overflow-x: visible;
        scroll-snap-type: none;
        padding-block-end: 0;
      }

      #\${ROOT_ID} .ab-product-card {
        grid-template-rows: 9rem minmax(2.5rem, auto) auto auto auto;
        padding: var(--ab-product-space-xs);
        background: var(--ab-product-paper);
        border-color: var(--ab-product-rule);
        border-radius: var(--ab-product-radius-sm);
      }

      #\${ROOT_ID} .ab-product-card > .ab-product-link:first-child {
        height: 9rem;
      }

      #\${ROOT_ID} .ab-product-card img {
        width: 6.75rem;
        height: 9rem;
      }

      #\${ROOT_ID} .ab-product-card:nth-child(n + 7) { display: none; }
    }

    app-product-details .ab-review-section > .product-menu { display: none !important; }
    app-product-details .ab-review-section > .section-title { margin: 0 !important; padding: 0 !important; }
    app-product-details .ab-review-section > .section-info-area { display: block !important; margin: 0 !important; padding: 0 !important; }

    app-product-details .ab-review-section app-all-reviews,
    app-product-details .ab-review-section app-all-reviews .review-area,
    app-product-details .ab-review-section app-all-reviews .container {
      display: block;
      width: 100%;
      max-width: none;
      margin: 0 !important;
      padding-inline: 0 !important;
    }

    app-product-details .ab-review-section .review-rating-main {
      border: 0 !important;
      border-radius: 0 !important;
      box-shadow: none !important;
    }

    app-product-details .ab-review-section button:focus-visible {
      outline: 3px solid var(--ab-product-focus) !important;
      outline-offset: 3px;
    }

    /* The native header search remains visible on desktop, so its injected
       results need their own desktop rules. Sticky search stays mobile-only. */
    @media (min-width: 768px) {
      app-header .header-middle {
        position: relative !important;
        overflow: visible !important;
      }

      app-header #auto-suggestion-mobile {
        display: none !important;
      }

      app-header .ab-header-search-results {
        position: absolute;
        z-index: 1001;
        top: calc(100% + 0.38rem);
        right: 0;
        left: 0;
        display: grid;
        max-height: min(25rem, calc(100vh - 6rem));
        overflow: auto;
        border: 1px solid var(--ab-product-rule);
        border-radius: 0.45rem;
        background: #fff;
        box-shadow: 0 0.85rem 1.7rem rgb(20 45 28 / 0.16);
      }

      app-header .ab-header-search-results[hidden] { display: none; }

      app-header .ab-sticky-search-state,
      app-header .ab-sticky-search-item {
        min-width: 0;
        padding: 0.72rem;
      }

      app-header .ab-sticky-search-state {
        margin: 0;
        color: var(--ab-product-muted);
        font-size: 0.88rem;
      }

      app-header .ab-sticky-search-item {
        display: grid;
        grid-template-columns: 2.7rem minmax(0, 1fr) auto;
        gap: 0.68rem;
        align-items: center;
        color: var(--ab-product-ink);
        text-decoration: none;
      }

      app-header .ab-sticky-search-item + .ab-sticky-search-item {
        border-top: 1px solid var(--ab-product-rule);
      }

      app-header .ab-sticky-search-item:focus-visible,
      app-header .ab-sticky-search-item:hover {
        background: var(--ab-product-surface-muted);
        outline: 0;
      }

      app-header .ab-sticky-search-item img {
        width: 2.7rem;
        height: 3.45rem;
        max-width: 2.7rem;
        object-fit: contain;
        background: var(--ab-product-surface-muted);
      }

      app-header .ab-sticky-search-title,
      app-header .ab-sticky-search-author,
      app-header .ab-sticky-search-price {
        margin: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      app-header .ab-sticky-search-title {
        font-size: 0.92rem;
        font-weight: 700;
        line-height: 1.35;
      }

      app-header .ab-sticky-search-author {
        margin-top: 0.14rem;
        color: var(--ab-product-muted);
        font-size: 0.78rem;
      }

      app-header .ab-sticky-search-price {
        color: var(--ab-product-accent-dark);
        font-family: var(--ab-product-number);
        font-size: 0.86rem;
        font-weight: 700;
      }
    }

    /* Search suggestions (header and sticky search): author rows, old/new price, add button. */
    app-header .ab-header-search-results .ab-search-row,
    #ab-sticky-commerce .ab-sticky-search-results .ab-search-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 0.35rem;
      align-items: center;
      padding-right: 0.72rem;
    }

    app-header .ab-header-search-results .ab-search-row + .ab-search-row,
    app-header .ab-header-search-results .ab-sticky-search-item + .ab-search-row,
    #ab-sticky-commerce .ab-sticky-search-results .ab-search-row + .ab-search-row,
    #ab-sticky-commerce .ab-sticky-search-results .ab-sticky-search-item + .ab-search-row {
      border-top: 1px solid var(--ab-product-rule);
    }

    app-header .ab-header-search-results .ab-search-author img,
    app-header .ab-header-search-results .ab-search-author-photo,
    #ab-sticky-commerce .ab-sticky-search-results .ab-search-author img,
    #ab-sticky-commerce .ab-sticky-search-results .ab-search-author-photo {
      width: 2.7rem;
      height: 2.7rem;
      max-width: 2.7rem;
      border-radius: 50%;
      object-fit: cover;
      background: var(--ab-product-surface-muted);
    }

    app-header .ab-header-search-results .ab-search-publisher img,
    app-header .ab-header-search-results .ab-search-publisher .ab-search-author-photo,
    #ab-sticky-commerce .ab-sticky-search-results .ab-search-publisher img,
    #ab-sticky-commerce .ab-sticky-search-results .ab-search-publisher .ab-search-author-photo {
      border-radius: 0.5rem;
      object-fit: contain;
      background: #fff;
      border: 1px solid var(--ab-product-rule);
    }

    app-header .ab-header-search-results .ab-search-author-photo,
    #ab-sticky-commerce .ab-sticky-search-results .ab-search-author-photo {
      display: grid;
      place-items: center;
      color: var(--ab-product-muted);
      font-size: 1.05rem;
    }

    app-header .ab-header-search-results .ab-search-author-label,
    #ab-sticky-commerce .ab-sticky-search-results .ab-search-author-label {
      margin: 0.12rem 0 0;
      color: var(--ab-product-accent-dark);
      font-size: 0.78rem;
      font-weight: 700;
    }

    app-header .ab-header-search-results .ab-sticky-search-price,
    #ab-sticky-commerce .ab-sticky-search-results .ab-sticky-search-price {
      display: grid;
      justify-items: end;
      gap: 0.05rem;
    }

    app-header .ab-header-search-results .ab-sticky-search-price s,
    #ab-sticky-commerce .ab-sticky-search-results .ab-sticky-search-price s {
      color: var(--ab-product-muted);
      font-size: 0.74rem;
      font-weight: 500;
    }

    app-header .ab-header-search-results .ab-search-add,
    #ab-sticky-commerce .ab-sticky-search-results .ab-search-add {
      min-height: 2.5rem;
      padding: 0 0.8rem;
      border: 0;
      border-radius: 999px;
      background: var(--ab-product-accent-dark);
      color: #fff;
      font: inherit;
      font-size: 0.84rem;
      font-weight: 700;
      line-height: 1;
      white-space: nowrap;
      cursor: pointer;
    }

    app-header .ab-header-search-results .ab-search-add:hover,
    #ab-sticky-commerce .ab-sticky-search-results .ab-search-add:hover {
      background: var(--ab-product-accent);
    }

    app-header .ab-header-search-results .ab-search-add:focus-visible,
    #ab-sticky-commerce .ab-sticky-search-results .ab-search-add:focus-visible {
      outline: 2px solid var(--ab-product-accent);
      outline-offset: 2px;
    }

    app-header .ab-header-search-results .ab-search-add:disabled,
    #ab-sticky-commerce .ab-sticky-search-results .ab-search-add:disabled {
      cursor: default;
      opacity: 0.8;
    }

    app-header .ab-header-search-results .ab-search-sold-out,
    #ab-sticky-commerce .ab-sticky-search-results .ab-search-sold-out {
      color: var(--ab-product-muted);
      font-size: 0.78rem;
      white-space: nowrap;
    }

    @media (max-width: 767px) {
      #ab-sticky-commerce {
        position: fixed;
        z-index: 10010;
        right: 0;
        top: 0;
        left: 0;
        display: grid;
        grid-template-columns: 2.75rem minmax(0, 1fr) 2.75rem;
        align-items: center;
        gap: 0.45rem;
        min-height: 3.6rem;
        padding: max(0.45rem, env(safe-area-inset-top)) 0.7rem 0.45rem;
        border-bottom: 1px solid var(--ab-product-rule);
        background: color-mix(in oklab, var(--ab-product-paper) 96%, white);
        box-shadow: 0 0.35rem 1.1rem rgb(20 45 28 / 0.1);
        opacity: 0;
        pointer-events: none;
        transform: translateY(-115%);
        transition: transform var(--ab-product-dur-short) var(--ab-product-ease-out), opacity var(--ab-product-dur-short) linear;
      }

      #ab-sticky-commerce.is-visible {
        opacity: 1;
        pointer-events: auto;
        transform: translateY(0);
      }

      #ab-sticky-commerce button {
        position: relative;
        display: grid;
        width: 2.75rem;
        height: 2.75rem;
        place-items: center;
        border: 0;
        border-radius: 0.35rem;
        background: transparent;
        color: var(--ab-product-accent-dark);
        font-size: 1.15rem;
      }

      /* Menu and bag are inline drawings, not Font Awesome glyphs, so they show with the bar
         (owner, 2026-11-13: "replace these two icons too"). */
      #ab-sticky-commerce .ab-sticky-icon {
        display: block;
        width: 1.4rem;
        height: 1.4rem;
      }

      #ab-sticky-commerce .ab-sticky-search {
        width: 100%;
        min-width: 0;
        height: 2.55rem;
        padding: 0 0.8rem;
        border: 1px solid var(--ab-product-rule);
        border-radius: 0.35rem;
        outline: 0;
        background: #fff;
        color: var(--ab-product-ink);
        font: inherit;
      }

      #ab-sticky-commerce .ab-sticky-search-wrap {
        position: relative;
        min-width: 0;
      }

      #ab-sticky-commerce .ab-sticky-search-results {
        position: absolute;
        z-index: 2;
        top: calc(100% + 0.38rem);
        right: 0;
        left: 0;
        display: grid;
        max-height: min(23rem, calc(100vh - 5rem));
        overflow: auto;
        border: 1px solid var(--ab-product-rule);
        border-radius: 0.45rem;
        background: #fff;
        box-shadow: 0 0.85rem 1.7rem rgb(20 45 28 / 0.16);
      }

      app-header .header-middle {
        position: relative !important;
        overflow: visible !important;
      }

      app-header #auto-suggestion-mobile {
        display: none !important;
      }

      app-header .ab-header-search-results {
        position: absolute;
        z-index: 1001;
        top: calc(100% + 0.38rem);
        right: 0;
        left: 0;
        display: grid;
        max-height: min(25rem, calc(100vh - 6rem));
        overflow: auto;
        border: 1px solid var(--ab-product-rule);
        border-radius: 0.45rem;
        background: #fff;
        box-shadow: 0 0.85rem 1.7rem rgb(20 45 28 / 0.16);
      }

      #ab-sticky-commerce .ab-sticky-search-results[hidden],
      app-header .ab-header-search-results[hidden] {
        display: none;
      }

      #ab-sticky-commerce .ab-sticky-search-state,
      #ab-sticky-commerce .ab-sticky-search-item,
      app-header .ab-sticky-search-state,
      app-header .ab-sticky-search-item {
        min-width: 0;
        padding: 0.72rem;
      }

      #ab-sticky-commerce .ab-sticky-search-state,
      app-header .ab-sticky-search-state {
        margin: 0;
        color: var(--ab-product-muted);
        font-size: 0.88rem;
      }

      #ab-sticky-commerce .ab-sticky-search-item,
      app-header .ab-sticky-search-item {
        display: grid;
        grid-template-columns: 2.7rem minmax(0, 1fr) auto;
        gap: 0.68rem;
        align-items: center;
        color: var(--ab-product-ink);
        text-decoration: none;
      }

      #ab-sticky-commerce .ab-sticky-search-item + .ab-sticky-search-item,
      app-header .ab-sticky-search-item + .ab-sticky-search-item {
        border-top: 1px solid var(--ab-product-rule);
      }

      #ab-sticky-commerce .ab-sticky-search-item:focus-visible,
      #ab-sticky-commerce .ab-sticky-search-item:hover,
      app-header .ab-sticky-search-item:focus-visible,
      app-header .ab-sticky-search-item:hover {
        background: var(--ab-product-surface-muted);
        outline: 0;
      }

      #ab-sticky-commerce .ab-sticky-search-item img,
      app-header .ab-sticky-search-item img {
        width: 2.7rem;
        height: 3.45rem;
        object-fit: contain;
        background: var(--ab-product-surface-muted);
      }

      #ab-sticky-commerce .ab-sticky-search-title,
      #ab-sticky-commerce .ab-sticky-search-author,
      #ab-sticky-commerce .ab-sticky-search-price,
      app-header .ab-sticky-search-title,
      app-header .ab-sticky-search-author,
      app-header .ab-sticky-search-price {
        margin: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      #ab-sticky-commerce .ab-sticky-search-title,
      app-header .ab-sticky-search-title {
        font-size: 0.92rem;
        font-weight: 700;
        line-height: 1.35;
      }

      #ab-sticky-commerce .ab-sticky-search-author,
      app-header .ab-sticky-search-author {
        margin-top: 0.14rem;
        color: var(--ab-product-muted);
        font-size: 0.78rem;
      }

      #ab-sticky-commerce .ab-sticky-search-price,
      app-header .ab-sticky-search-price {
        color: var(--ab-product-accent-dark);
        font-family: var(--ab-product-number);
        font-size: 0.86rem;
        font-weight: 700;
      }

      #ab-sticky-commerce .ab-sticky-cart-count {
        position: absolute;
        top: 0.1rem;
        right: 0.08rem;
        display: none;
        min-width: 1.15rem;
        height: 1.15rem;
        padding: 0 0.2rem;
        border: 2px solid var(--ab-product-paper);
        border-radius: 999px;
        background: var(--ab-product-discount);
        color: #fff;
        font-family: var(--ab-product-number);
        font-size: 0.66rem;
        font-weight: 700;
        line-height: 1rem;
        text-align: center;
      }

      #ab-sticky-commerce .ab-sticky-cart-count.has-items { display: block; }

      #ab-sticky-commerce .ab-sticky-cart.is-added {
        animation: ab-cart-guidance 720ms var(--ab-product-ease-out) 1;
      }

      #ab-sticky-product-actions {
        position: fixed;
        z-index: 10020;
        right: 0;
        bottom: 0;
        left: 0;
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: 0.65rem;
        padding: 0.65rem 0.85rem max(0.65rem, env(safe-area-inset-bottom));
        border-top: 1px solid var(--ab-product-rule);
        background: color-mix(in oklab, var(--ab-product-paper) 96%, white);
        box-shadow: 0 -0.35rem 1.1rem rgb(20 45 28 / 0.12);
        opacity: 0;
        pointer-events: none;
        transform: translateY(115%);
        transition: transform var(--ab-product-dur-short) var(--ab-product-ease-out), opacity var(--ab-product-dur-short) linear;
      }

      #ab-sticky-product-actions.is-visible {
        opacity: 1;
        pointer-events: auto;
        transform: translateY(0);
      }

      #ab-sticky-product-actions.is-cart-ready { grid-template-columns: minmax(0, 1fr); }

      #ab-sticky-product-actions button {
        min-width: 0;
        min-height: 3.15rem;
        border: 1px solid var(--ab-product-accent);
        border-radius: 0.35rem;
        background: var(--ab-product-surface);
        color: var(--ab-product-accent-dark);
        font: 800 1rem/1.1 var(--ab-product-heading);
      }

      #ab-sticky-product-actions .ab-sticky-product-buy,
      #ab-sticky-product-actions.is-cart-ready .ab-sticky-product-go-cart {
        background: var(--ab-product-accent);
        color: #fff;
      }

      #ab-sticky-product-actions.is-cart-ready .ab-sticky-product-buy,
      #ab-sticky-product-actions.is-cart-ready .ab-sticky-product-add {
        display: none;
      }

      #ab-sticky-product-actions .ab-sticky-product-go-cart { display: none; }
      #ab-sticky-product-actions.is-cart-ready .ab-sticky-product-go-cart { display: block; }

      #ab-cart-sticky-checkout {
        position: fixed;
        z-index: 10040;
        right: 0;
        bottom: 0;
        left: 0;
        display: none;
        padding: 0.65rem 0.8rem max(0.65rem, env(safe-area-inset-bottom));
        border-top: 1px solid var(--ab-product-rule);
        background: color-mix(in oklab, var(--ab-product-paper) 96%, white);
        box-shadow: 0 -0.35rem 1.1rem rgb(20 45 28 / 0.12);
      }

      body.ab-cart-enhanced #ab-cart-sticky-checkout {
        display: block;
      }

      #ab-cart-sticky-checkout button {
        display: block;
        width: 100%;
        min-height: 3.25rem;
        border: 0;
        border-radius: 0.35rem;
        background: #4495f8;
        color: #fff;
        font: 800 1.12rem/1.15 var(--ab-product-heading-bold);
        text-align: center;
      }

      #ab-added-cart-modal {
        position: fixed;
        z-index: 10060;
        inset: 0;
        display: grid;
        place-items: center;
        padding: 1.25rem;
        background: rgb(0 0 0 / 0.48);
      }

      #ab-added-cart-modal .ab-added-cart-panel {
        width: min(100%, 35rem);
        max-height: min(86vh, 44rem);
        overflow: auto;
        border-radius: 0.42rem;
        background: #fff;
        color: #2f3438;
        box-shadow: 0 1rem 3rem rgb(0 0 0 / 0.24);
      }

      #ab-added-cart-modal .ab-added-cart-head {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 2.5rem;
        align-items: center;
        gap: 0.5rem;
        padding: 1rem 1.25rem;
        border-bottom: 1px solid #eef0f2;
      }

      #ab-added-cart-modal .ab-added-cart-title {
        margin: 0;
        color: #26292c;
        font: 800 1.2rem/1.35 var(--ab-product-heading-bold);
      }

      #ab-added-cart-modal .ab-added-cart-check {
        display: inline-grid;
        width: 1.35rem;
        height: 1.35rem;
        place-items: center;
        margin-inline-start: 0.25rem;
        border: 2px solid #31c45d;
        border-radius: 999px;
        color: #31c45d;
        font: 900 0.9rem/1 var(--ab-product-number);
      }

      #ab-added-cart-modal .ab-added-cart-close {
        width: 2.25rem;
        height: 2.25rem;
        border: 0;
        background: transparent;
        color: #72777d;
        font-size: 1.8rem;
        line-height: 1;
      }

      #ab-added-cart-modal .ab-added-cart-body {
        padding: 1.1rem 1.25rem 1.25rem;
      }

      #ab-added-cart-modal .ab-added-cart-summary {
        margin-bottom: 1.2rem;
        padding: 1rem;
        background: #f7f7f7;
        text-align: center;
      }

      #ab-added-cart-modal .ab-added-cart-summary p {
        margin: 0 0 0.35rem;
        color: #33383d;
        font: 800 1rem/1.35 var(--ab-product-number);
      }

      #ab-added-cart-modal .ab-added-cart-actions {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: 0.75rem;
        margin-top: 0.85rem;
      }

      #ab-added-cart-modal .ab-added-cart-actions button {
        min-height: 2.85rem;
        border: 1px solid #08a5dd;
        border-radius: 0.25rem;
        background: #fff;
        color: #099bd0;
        font: 800 1rem/1 var(--ab-product-heading-bold);
      }

      #ab-added-cart-modal .ab-added-cart-actions .ab-added-cart-go {
        background: #0aa1d6;
        color: #fff;
      }

      #ab-added-cart-modal .ab-added-cart-reco-title {
        margin: 0 0 0.85rem;
        color: #33383d;
        font: 800 1.35rem/1.25 var(--ab-product-heading-bold);
      }

      #ab-added-cart-modal .ab-added-cart-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.85rem;
      }

      #ab-added-cart-modal .ab-added-cart-card {
        min-width: 0;
        overflow: hidden;
        border: 1px solid #eef0f2;
        border-radius: 0.35rem;
        background: #fff;
      }

      #ab-added-cart-modal .ab-added-cart-card img {
        display: block;
        width: 100%;
        height: 11rem;
        object-fit: contain;
        background: #f8faf8;
      }

      #ab-added-cart-modal .ab-added-cart-card-body { padding: 0.65rem; }
      #ab-added-cart-modal .ab-added-cart-card h3,
      #ab-added-cart-modal .ab-added-cart-card p {
        margin: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      #ab-added-cart-modal .ab-added-cart-card h3 { font: 800 1rem/1.25 var(--ab-product-heading-bold); }
      #ab-added-cart-modal .ab-added-cart-card p { color: #74787d; font-size: 0.85rem; }
      #ab-added-cart-modal .ab-added-cart-card-price { color: #25292d !important; font: 800 0.95rem/1.3 var(--ab-product-number) !important; }
      #ab-added-cart-modal .ab-added-cart-card-price s { color: #a3a6aa; font-weight: 700; }
      #ab-added-cart-modal .ab-added-cart-card .ab-add-cart-button {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        min-height: 2.7rem;
        margin: 0.65rem 0 0;
        padding: 0 0.7rem;
        border: 1px solid #0d62c8;
        border-radius: 0.25rem;
        background: #fff;
        color: #0d62c8;
        font: 800 0.98rem/1.1 var(--ab-product-heading-bold);
        text-decoration: none;
        appearance: none;
        box-shadow: none;
      }

      #ab-added-cart-modal .ab-added-cart-card .ab-add-cart-button:focus {
        outline: 2px solid #0d62c8;
        outline-offset: 2px;
      }
    }

    /* Cart and checkout: phones AND tablets. 768–1023 px had no layout of their own (cover filling the
     * width at checkout, cart text squeezed into the image column; owner, 2026-11-13), and the
     * storefront shows both pages in one column there too. */
    @media (max-width: 1023px) {

      /* Native cart/checkout repairs.  These are intentionally scoped to their
       * routes so the compiled storefront keeps ownership of its layout. */
      body.ab-cart-enhanced #ab-co-progress,
      body.ab-cart-enhanced #ab-co-giftrow,
      body.ab-cart-enhanced #ab-co-more { display: none !important; }

      body.ab-checkout-enhanced #ab-co-progress,
      body.ab-checkout-enhanced #ab-co-giftrow,
      body.ab-checkout-enhanced #ab-co-more { display: none !important; }

      #ab-checkout-gift {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        align-items: center;
        gap: 0.75rem;
        margin: 0;
        padding: 0.75rem;
        border: 0 solid var(--ab-product-rule);
        border-top-width: 1px;
        border-radius: 0;
        background: color-mix(in oklab, var(--ab-product-accent) 8%, var(--ab-product-surface));
        color: var(--ab-product-ink);
        font-family: var(--ab-product-heading);
      }

      #ab-checkout-gift img {
        width: 3.75rem;
        height: 4.75rem;
        object-fit: contain;
        background: var(--ab-product-surface);
      }

      #ab-checkout-gift h3 {
        margin: 0 0 0.2rem;
        color: var(--ab-product-ink);
        font: 800 1rem/1.25 var(--ab-product-heading-bold);
      }

      #ab-checkout-gift p {
        margin: 0;
        color: var(--ab-product-muted);
        font-size: 0.88rem;
        line-height: 1.35;
      }

      #ab-checkout-gift strong {
        color: var(--ab-product-accent-dark);
        font: 800 1rem/1 var(--ab-product-heading-bold);
      }

      body.ab-checkout-enhanced .method-data img[data-ab-delivery-icon="true"] {
        width: 2.5rem !important;
        height: 2.5rem !important;
        max-width: 2.5rem !important;
        object-fit: contain !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-area {
        overflow: hidden !important;
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: 0.45rem !important;
        background: var(--ab-product-surface) !important;
        box-shadow: 0 0.35rem 0.9rem var(--ab-product-shadow) !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-title {
        padding: 0.9rem 1rem !important;
        border-bottom: 1px solid var(--ab-product-rule) !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-title h3 {
        margin: 0 !important;
        color: var(--ab-product-ink) !important;
        font: 800 1.05rem/1.3 var(--ab-product-heading-bold) !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] {
        display: grid !important;
        grid-template-columns: 5.5rem minmax(0, 1fr) !important;
        gap: 0.85rem !important;
        align-items: start !important;
        margin: 0 !important;
        padding: 0.9rem 1rem !important;
        border: 0 !important;
        border-bottom: 1px solid var(--ab-product-rule) !important;
        border-radius: 0 !important;
        background: var(--ab-product-surface) !important;
        box-shadow: none !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item:last-child,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"]:last-child {
        border-bottom: 0 !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item .cart-product-img,
      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item .cart-product-img img,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] .cart-product-img,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] .cart-product-img img {
        display: block !important;
        width: 5.5rem !important;
        max-width: 5.5rem !important;
        height: 7.1rem !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item .cart-product-img img,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] .cart-product-img img {
        object-fit: contain !important;
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: var(--ab-product-radius-sm) !important;
        background: var(--ab-product-surface-muted) !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item .cart-product-info,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] .cart-product-info {
        min-width: 0 !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item h4,
      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item p,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] h4,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] p {
        margin: 0 !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item h4,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] h4 {
        display: -webkit-box !important;
        overflow: hidden !important;
        color: var(--ab-product-ink) !important;
        font: 800 1rem/1.35 var(--ab-product-heading-bold) !important;
        -webkit-box-orient: vertical !important;
        -webkit-line-clamp: 2 !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item .cart-product-price,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] .cart-product-price {
        display: flex !important;
        flex-wrap: wrap !important;
        gap: 0.25rem 0.45rem !important;
        align-items: baseline !important;
        margin-top: 0.35rem !important;
        color: var(--ab-product-discount) !important;
        font: 700 0.85rem/1.35 var(--ab-product-heading) !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item .current-price,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] .current-price {
        color: var(--ab-product-accent-dark) !important;
        font: 800 0.98rem/1.25 var(--ab-product-number) !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item .old-price,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] .old-price {
        color: var(--ab-product-muted) !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item p,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] p {
        margin-top: 0.45rem !important;
        color: var(--ab-product-muted) !important;
        font: 600 0.86rem/1.3 var(--ab-product-heading) !important;
      }

      @media (min-width: 768px) {
        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc {
          margin-bottom: 1rem !important;
        }

        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc .cart-products-list {
          max-height: 34rem !important;
          overflow-y: auto !important;
          scrollbar-color: var(--ab-product-accent) transparent !important;
          scrollbar-width: thin !important;
        }

        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc .cart-products-list::-webkit-scrollbar {
          width: 0.5rem !important;
        }

        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc .cart-products-list::-webkit-scrollbar-thumb {
          border-radius: 999px !important;
          background: var(--ab-product-accent) !important;
        }

        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc .ab-corow {
          display: flex !important;
          align-items: center !important;
          gap: 0.75rem !important;
          margin-top: 0.7rem !important;
        }

        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc .ab-coqty {
          display: inline-grid !important;
          grid-template-columns: repeat(2, 2.65rem) !important;
          overflow: hidden !important;
          border: 1px solid #dbe6f2 !important;
          border-radius: 0.55rem !important;
          background: #f3f8fe !important;
        }

        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc .ab-coqty button,
        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc .ab-codel {
          display: inline-grid !important;
          place-items: center !important;
          height: 2.65rem !important;
          border: 0 !important;
          background: transparent !important;
          color: var(--ab-product-accent) !important;
          cursor: pointer !important;
          font: 900 1.25rem/1 var(--ab-product-heading-bold) !important;
        }

        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc .ab-coqty button:first-child {
          border-right: 1px solid #dbe6f2 !important;
        }

        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc .ab-codel {
          width: 2.65rem !important;
          border: 1px solid #ffc9c9 !important;
          border-radius: 0.55rem !important;
          background: #fff7f7 !important;
          color: #e51b23 !important;
          font-size: 1.1rem !important;
        }

        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc #ab-cart-offer-progress {
          max-width: none !important;
          margin: 0 !important;
          padding: 0.75rem !important;
          border-width: 0 0 1px !important;
          border-radius: 0 !important;
          box-shadow: none !important;
        }

        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc #ab-cart-offer-suggestions {
          margin-top: 0.65rem !important;
          padding-top: 0.65rem !important;
        }

        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc #ab-cart-offer-suggestions .ab-cart-offer-books {
          display: grid !important;
          grid-template-columns: minmax(0, 1fr) !important;
          gap: 0.65rem !important;
        }

        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc #ab-cart-offer-suggestions .ab-cart-offer-book {
          display: grid !important;
          grid-template-columns: 3rem minmax(0, 1fr) !important;
          gap: 0.5rem !important;
          align-items: center !important;
          min-width: 0 !important;
          padding: 0.5rem !important;
          border: 1px solid var(--ab-product-rule) !important;
          border-radius: var(--ab-product-radius-sm) !important;
          background: var(--ab-product-surface-muted) !important;
        }

        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc #ab-cart-offer-suggestions .ab-cart-offer-book img {
          width: 3rem !important;
          max-width: 3rem !important;
          height: 4rem !important;
          max-height: 4rem !important;
          margin: 0 !important;
          object-fit: contain !important;
        }

        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc #ab-cart-offer-suggestions .ab-cart-offer-book h3 {
          display: -webkit-box !important;
          overflow: hidden !important;
          white-space: normal !important;
          -webkit-box-orient: vertical !important;
          -webkit-line-clamp: 2 !important;
        }

        body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc #ab-cart-offer-suggestions .ab-native-cart-add {
          grid-column: 1 / -1 !important;
        }
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list .ab-corow,
      body.ab-checkout-enhanced app-checkout .cart-products-list .ab-coqty,
      body.ab-checkout-enhanced app-checkout .cart-products-list .ab-codel,
      body.ab-checkout-enhanced app-checkout .cart-products-list .quantity-area,
      body.ab-checkout-enhanced app-checkout .cart-products-list .quantity,
      body.ab-checkout-enhanced app-checkout .cart-products-list .q-icon,
      body.ab-checkout-enhanced app-checkout .cart-products-list .del,
      body.ab-checkout-enhanced app-checkout .cart-products-list [data-ab-cart-op],
      body.ab-checkout-enhanced app-checkout .cart-products-list [data-ab-checkout-op],
      body.ab-checkout-enhanced app-checkout .cart-products-list .cart-text-info ul {
        display: none !important;
      }

      body.ab-checkout-enhanced {
        background: var(--ab-product-paper-soft) !important;
      }

      body.ab-checkout-enhanced app-checkout .container {
        width: min(100%, 58rem) !important;
        max-width: 58rem !important;
        margin-inline: auto !important;
        padding: var(--ab-product-space-sm) var(--ab-product-space-sm) var(--ab-product-space-lg) !important;
        box-sizing: border-box !important;
      }

      body.ab-checkout-enhanced app-checkout .section-main {
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) !important;
        gap: var(--ab-product-space-sm) !important;
        align-items: start !important;
        width: 100% !important;
        max-width: none !important;
        margin: 0 !important;
      }

      body.ab-checkout-enhanced app-checkout .section-left,
      body.ab-checkout-enhanced app-checkout .section-right {
        width: 100% !important;
        max-width: none !important;
        min-width: 0 !important;
        margin: 0 !important;
      }

      body.ab-checkout-enhanced app-checkout .section-left > *,
      body.ab-checkout-enhanced app-checkout .section-right > *,
      body.ab-checkout-enhanced app-checkout .payment-method-area,
      body.ab-checkout-enhanced app-checkout .summery-area {
        box-sizing: border-box !important;
      }

      body.ab-checkout-enhanced app-checkout .section-left > h3,
      body.ab-checkout-enhanced app-checkout .section-left > h4,
      body.ab-checkout-enhanced app-checkout .payment-method-area > h3,
      body.ab-checkout-enhanced app-checkout .payment-method-area > h4,
      body.ab-checkout-enhanced app-checkout .summery-area > h3,
      body.ab-checkout-enhanced app-checkout .summery-area > h4 {
        margin: 0 !important;
        padding: 0.95rem 1rem !important;
        border: 1px solid var(--ab-product-rule) !important;
        border-bottom: 0 !important;
        border-radius: 0.45rem 0.45rem 0 0 !important;
        background: var(--ab-product-surface) !important;
        color: var(--ab-product-ink) !important;
        font: 800 1.05rem/1.35 var(--ab-product-heading-bold) !important;
      }

      body.ab-checkout-enhanced app-checkout .address-area,
      body.ab-checkout-enhanced app-checkout .delivery-address-area,
      body.ab-checkout-enhanced app-checkout .customer-info-area,
      body.ab-checkout-enhanced app-checkout .payment-method-area,
      body.ab-checkout-enhanced app-checkout .summery-area,
      body.ab-checkout-enhanced app-checkout #ab-checkout-delivery-card {
        overflow: hidden !important;
        margin: 0 0 var(--ab-product-space-sm) !important;
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: 0.45rem !important;
        background: var(--ab-product-surface) !important;
        box-shadow: 0 0.5rem 1.1rem var(--ab-product-shadow) !important;
      }

      body.ab-checkout-enhanced app-checkout #ab-checkout-delivery-card .payment-method-top {
        padding: 0.95rem 1rem !important;
        border-bottom: 1px solid var(--ab-product-rule) !important;
        background: var(--ab-product-surface) !important;
      }

      body.ab-checkout-enhanced app-checkout #ab-checkout-delivery-card .payment-method-top h4 {
        margin: 0 !important;
        color: var(--ab-product-ink) !important;
        font: 800 1.05rem/1.35 var(--ab-product-heading-bold) !important;
      }

      body.ab-checkout-enhanced app-checkout #ab-checkout-delivery-card .radio-box-area {
        margin-top: 0 !important;
        padding: 0.25rem 0 !important;
      }

      body.ab-checkout-enhanced app-checkout .section-left > h3 + *,
      body.ab-checkout-enhanced app-checkout .section-left > h4 + * {
        border-top-left-radius: 0 !important;
        border-top-right-radius: 0 !important;
      }

      body.ab-checkout-enhanced app-checkout .mat-mdc-form-field,
      body.ab-checkout-enhanced app-checkout mat-form-field {
        width: 100% !important;
        margin: 0 0 0.75rem !important;
      }

      body.ab-checkout-enhanced app-checkout input,
      body.ab-checkout-enhanced app-checkout textarea,
      body.ab-checkout-enhanced app-checkout select {
        font-family: var(--ab-product-heading) !important;
      }

      body.ab-checkout-enhanced app-checkout input:focus,
      body.ab-checkout-enhanced app-checkout textarea:focus,
      body.ab-checkout-enhanced app-checkout button:focus-visible,
      body.ab-checkout-enhanced app-checkout a:focus-visible {
        outline: 2px solid var(--ab-product-focus) !important;
        outline-offset: 2px !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-area.summery-mbl,
      body.ab-checkout-enhanced app-checkout .summery-area.summery-mbl {
        margin-bottom: var(--ab-product-space-sm) !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list {
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list img {
        display: block !important;
        width: 4.8rem !important;
        max-width: 4.8rem !important;
        height: 6.15rem !important;
        max-height: 6.15rem !important;
        margin: 0 !important;
        object-fit: contain !important;
      }

      body.ab-checkout-enhanced app-checkout .summery-area {
        padding: 0 !important;
      }

      body.ab-checkout-enhanced app-checkout .summery-list {
        margin: 0 !important;
        padding: 0 !important;
        list-style: none !important;
      }

      body.ab-checkout-enhanced app-checkout .summery-list li {
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        gap: var(--ab-product-space-xs) !important;
        min-height: 2.65rem !important;
        margin: 0 !important;
        padding: 0.62rem 1rem !important;
        border-bottom: 1px solid var(--ab-product-rule) !important;
        color: var(--ab-product-muted) !important;
        font: 700 0.9rem/1.25 var(--ab-product-heading) !important;
      }

      body.ab-checkout-enhanced app-checkout .summery-list li.ab-summary-hidden,
      body.ab-checkout-enhanced app-checkout .summery-list li.ab-hide-discount-row {
        display: none !important;
      }

      body.ab-checkout-enhanced app-checkout .summery-list li:last-child {
        border-bottom: 0 !important;
      }

      body.ab-checkout-enhanced app-checkout .summery-list li span:last-child,
      body.ab-checkout-enhanced app-checkout .summery-list li .ab-actual-order-value {
        color: var(--ab-product-ink) !important;
        font: 800 0.95rem/1.2 var(--ab-product-number) !important;
        white-space: nowrap !important;
      }

      body.ab-checkout-enhanced app-checkout .promo-code-area {
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) auto !important;
        gap: var(--ab-product-space-2xs) !important;
        align-items: end !important;
        padding: 0.9rem 1rem 1rem !important;
        border-top: 1px solid var(--ab-product-rule) !important;
        background: var(--ab-product-surface-muted) !important;
      }

      body.ab-checkout-enhanced app-checkout .promo-code-area h4,
      body.ab-checkout-enhanced app-checkout .promo-code-area p {
        grid-column: 1 / -1 !important;
        margin: 0 !important;
        color: var(--ab-product-muted) !important;
        font: 700 0.86rem/1.35 var(--ab-product-heading) !important;
      }

      body.ab-checkout-enhanced app-checkout .promo-code-area input {
        min-height: 2.65rem !important;
      }

      body.ab-checkout-enhanced app-checkout .promo-code-area button,
      body.ab-checkout-enhanced app-checkout button[type="submit"],
      body.ab-checkout-enhanced app-checkout .order-btn button,
      body.ab-checkout-enhanced app-checkout .confirm-order-btn {
        min-height: 2.85rem !important;
        border: 0 !important;
        border-radius: var(--ab-product-radius-sm) !important;
        background: var(--ab-product-accent) !important;
        color: var(--ab-product-surface) !important;
        cursor: pointer !important;
        font: 800 0.95rem/1 var(--ab-product-heading-bold) !important;
        transition: transform var(--ab-product-dur-short) var(--ab-product-ease-out),
          background-color var(--ab-product-dur-short) var(--ab-product-ease-out) !important;
      }

      body.ab-checkout-enhanced app-checkout .promo-code-area button:hover,
      body.ab-checkout-enhanced app-checkout button[type="submit"]:hover,
      body.ab-checkout-enhanced app-checkout .order-btn button:hover,
      body.ab-checkout-enhanced app-checkout .confirm-order-btn:hover {
        background: var(--ab-product-accent-dark) !important;
      }

      body.ab-checkout-enhanced app-checkout .promo-code-area button:active,
      body.ab-checkout-enhanced app-checkout button[type="submit"]:active,
      body.ab-checkout-enhanced app-checkout .order-btn button:active,
      body.ab-checkout-enhanced app-checkout .confirm-order-btn:active {
        transform: translateY(1px) !important;
      }

      body.ab-checkout-enhanced app-checkout .method-data,
      body.ab-checkout-enhanced app-checkout .delivery-charge-area,
      body.ab-checkout-enhanced app-checkout .shipping-charge-area {
        margin: 0 !important;
        padding: 0.85rem 1rem !important;
        border-top: 1px solid var(--ab-product-rule) !important;
      }

      body.ab-checkout-enhanced app-checkout .mat-radio-group,
      body.ab-checkout-enhanced app-checkout mat-radio-group {
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) !important;
        gap: var(--ab-product-space-2xs) !important;
      }

      body.ab-checkout-enhanced app-checkout mat-radio-button,
      body.ab-checkout-enhanced app-checkout .mat-radio-button,
      body.ab-checkout-enhanced app-checkout .mat-mdc-radio-button {
        margin: 0 !important;
        padding: 0.65rem 0.75rem !important;
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: var(--ab-product-radius-sm) !important;
        background: var(--ab-product-surface-muted) !important;
      }

      body.ab-cart-enhanced #amol-cart-toast,
      body.ab-product-enhanced #amol-cart-toast,
      body.ab-home-redesign #amol-cart-toast,
      body.ab-cart-auth-syncing #amol-cart-toast { display: none !important; }

      body.ab-cart-enhanced .select-items-area.ab-cart-summary-source {
        display: none !important;
      }

      body.ab-cart-enhanced #ab-cart-summary-inline {
        margin: 0 !important;
        border-width: 1px 0 0 !important;
        border-radius: 0 !important;
        background: var(--ab-product-paper-soft) !important;
      }

      #ab-cart-offer-progress,
      #ab-cart-recent {
        max-width: var(--ab-product-content-max);
        margin: var(--ab-product-space-sm) auto;
        box-sizing: border-box;
        font-family: var(--ab-product-heading);
      }

      #ab-cart-offer-progress {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        gap: var(--ab-product-space-xs);
        align-items: center;
        padding: var(--ab-product-space-sm);
        border: 1px solid color-mix(in oklab, var(--ab-product-accent) 34%, var(--ab-product-rule));
        border-radius: 0.75rem;
        background: linear-gradient(135deg, color-mix(in oklab, var(--ab-product-accent) 14%, var(--ab-product-surface)), var(--ab-product-surface));
        color: var(--ab-product-ink);
      }
      #ab-cart-offer-progress .ab-cart-offer-icon { font-size: 1.5rem; }
      #ab-cart-offer-progress .ab-cart-offer-notebook { width: 3rem; height: 3.9rem; object-fit: cover; border-radius: var(--ab-product-radius-sm); background: var(--ab-product-surface); box-shadow: 0 2px 7px var(--ab-product-shadow); }
      #ab-cart-offer-progress strong { color: var(--ab-product-accent-dark); }
      #ab-cart-offer-progress p { margin: 0; font-size: 0.94rem; font-weight: 700; line-height: 1.45; }
      #ab-cart-offer-progress .ab-cart-offer-bar { grid-column: 2; height: 0.45rem; overflow: hidden; border-radius: 999px; background: color-mix(in oklab, var(--ab-product-accent) 20%, var(--ab-product-surface)); }
      #ab-cart-offer-progress .ab-cart-offer-fill { height: 100%; border-radius: inherit; background: var(--ab-product-accent); transition: width 280ms var(--ab-product-ease-out); }
      #ab-cart-offer-suggestions { grid-column: 1 / -1; padding-top: var(--ab-product-space-xs); border-top: 1px solid color-mix(in oklab, var(--ab-product-accent) 20%, var(--ab-product-rule)); }
      #ab-cart-offer-suggestions h2 { margin: 0 0 var(--ab-product-space-xs); color: var(--ab-product-accent-dark); font: 800 1rem/1.35 var(--ab-product-heading-bold); }
      #ab-cart-offer-suggestions .ab-cart-offer-books { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--ab-product-space-xs); }
      #ab-cart-offer-suggestions .ab-cart-offer-book { display: grid; grid-template-columns: 2.45rem minmax(0, 1fr); gap: 0.45rem; align-items: center; min-width: 0; }
      #ab-cart-offer-suggestions img { width: 2.45rem; height: 3.2rem; object-fit: contain; background: var(--ab-product-surface); }
      #ab-cart-offer-suggestions a:not(#ab-cart-offer-all-books) { color: inherit; text-decoration: none; }
      #ab-cart-offer-suggestions h3, #ab-cart-offer-suggestions p { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      #ab-cart-offer-suggestions h3 { font-size: 0.78rem; font-weight: 800; }
      #ab-cart-offer-suggestions p { color: var(--ab-product-accent-dark); font-family: var(--ab-product-number); font-size: 0.8rem; font-weight: 800; }
      #ab-cart-offer-suggestions .ab-native-cart-add { grid-column: 1 / -1; margin-top: 0; }
      #ab-cart-offer-all-books { display: inline-flex; align-items: center; justify-content: center; grid-column: 1 / -1; min-height: 2.25rem; margin-top: var(--ab-product-space-xs); border-radius: var(--ab-product-radius-sm); background: var(--ab-product-accent); color: var(--ab-product-surface); font: 800 0.86rem/1 var(--ab-product-heading); text-decoration: none; }

      #ab-cart-recent { padding: var(--ab-product-space-sm); border: 1px solid var(--ab-product-rule); border-radius: 0.75rem; background: var(--ab-product-paper-soft); }
      #ab-cart-recent h2 { margin: 0 0 var(--ab-product-space-xs); color: var(--ab-product-accent-dark); font: 800 1.2rem/1.3 var(--ab-product-heading-bold); }
      #ab-cart-recent .ab-cart-recent-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--ab-product-space-xs); }
      #ab-cart-recent .ab-cart-recent-card { display: grid; grid-template-rows: auto auto auto 1fr auto; gap: 0.3rem; min-width: 0; padding: var(--ab-product-space-2xs); border-radius: var(--ab-product-radius-sm); background: var(--ab-product-surface); }
      #ab-cart-recent img { display: block; width: min(100%, 5.5rem); height: 7.35rem; margin-inline: auto; object-fit: contain; background: var(--ab-product-surface-muted); }
      #ab-cart-recent h3, #ab-cart-recent p { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      #ab-cart-recent h3 { font-size: 0.82rem; font-weight: 700; }
      #ab-cart-recent p { color: var(--ab-product-muted); font-size: 0.72rem; }
      #ab-cart-recent .ab-cart-recent-price { color: var(--ab-product-accent-dark); font-family: var(--ab-product-number); font-size: 0.85rem; font-weight: 800; }

      .ab-native-cart-add {
        display: block;
        position: relative;
        z-index: 3;
        width: 100%;
        min-height: 2.75rem;
        margin-top: 0.55rem;
        padding: 0.5rem;
        border: 1px solid var(--ab-product-accent);
        border-radius: var(--ab-product-radius-sm);
        background: var(--ab-product-surface);
        color: var(--ab-product-accent-dark);
        cursor: pointer;
        font: 700 0.82rem/1 var(--ab-product-heading);
        touch-action: manipulation;
        user-select: none;
      }
      .ab-native-cart-add:active { transform: translateY(1px); }
      .ab-native-cart-add:disabled { cursor: wait; opacity: 0.62; }

      body.ab-cart-enhanced .cart-card .ab-cart-native-author,
      body.ab-cart-enhanced .cart-card .ab-cart-native-discount {
        display: block;
        margin-top: 0.25rem;
        font-family: var(--ab-product-heading);
        line-height: 1.35;
      }
      body.ab-cart-enhanced .cart-card .ab-cart-native-author { color: var(--ab-product-muted); font-size: 0.82rem; }
      body.ab-cart-enhanced .cart-card .ab-cart-native-discount { color: var(--ab-product-discount); font-size: 0.8rem; font-weight: 800; }

      body.ab-cart-enhanced .ab-live-cart-page-item {
        animation: none !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item {
        display: block !important;
        margin: 0 !important;
        padding: 0.9rem !important;
        border: 0 !important;
        border-bottom: 1px solid var(--ab-product-rule) !important;
        border-radius: 0 !important;
        background: var(--ab-product-surface) !important;
        box-shadow: none !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item:last-child {
        border-bottom: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-card-main {
        display: grid !important;
        grid-template-columns: 5.5rem minmax(0, 1fr) !important;
        gap: 0.85rem !important;
        align-items: start !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-img,
      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-img img {
        display: block !important;
        width: 5.5rem !important;
        max-width: 5.5rem !important;
        height: 7.1rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-img img {
        object-fit: contain !important;
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: var(--ab-product-radius-sm) !important;
        background: var(--ab-product-surface-muted) !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-body {
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) auto !important;
        gap: 0.55rem 0.75rem !important;
        min-width: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-text-info {
        grid-column: 1 / -1 !important;
        min-width: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-text-info h3,
      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-text-info p,
      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-text-info h4 {
        margin: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-text-info h3 {
        display: -webkit-box !important;
        overflow: hidden !important;
        color: var(--ab-product-ink) !important;
        font: 800 1rem/1.35 var(--ab-product-heading-bold) !important;
        -webkit-box-orient: vertical !important;
        -webkit-line-clamp: 2 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-text-info p {
        margin-top: 0.25rem !important;
        color: var(--ab-product-muted) !important;
        font: 500 0.86rem/1.3 var(--ab-product-heading) !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-text-info h4,
      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-price-area h3 {
        color: var(--ab-product-accent-dark) !important;
        font: 800 0.95rem/1.25 var(--ab-product-number) !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card .cart-product-price {
        display: flex !important;
        flex-wrap: wrap !important;
        gap: 0.25rem 0.45rem !important;
        align-items: baseline !important;
        color: var(--ab-product-discount) !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card .cart-product-price .current-price {
        color: var(--ab-product-accent-dark) !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card .cart-product-price .old-price {
        color: var(--ab-product-muted) !important;
        font-weight: 600 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card .cart-product-price .discount-percent {
        color: var(--ab-product-discount) !important;
        font-weight: 800 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .quantity-area {
        grid-column: 1 !important;
        justify-self: start !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .quantity {
        display: inline-grid !important;
        grid-template-columns: 2.35rem 3rem 2.35rem !important;
        align-items: center !important;
        margin: 0 !important;
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: 0.35rem !important;
        overflow: hidden !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .quantity button,
      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .quantity input {
        width: 100% !important;
        height: 2.25rem !important;
        border: 0 !important;
        background: #fff !important;
        color: var(--ab-product-ink) !important;
        text-align: center !important;
        font: 800 1rem/1 var(--ab-product-number) !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .quantity button {
        cursor: pointer !important;
        touch-action: manipulation !important;
        user-select: none !important;
        -webkit-tap-highlight-color: transparent !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .quantity button:active {
        background: var(--ab-product-surface-muted) !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .quantity button:disabled {
        cursor: not-allowed !important;
        opacity: 0.45 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .quantity input {
        border-inline: 1px solid var(--ab-product-rule) !important;
      }

      body.ab-cart-enhanced app-cart-information .ab-native-cart-quantity {
        display: inline-grid !important;
        grid-template-columns: 2.7rem 3rem 2.7rem !important;
        flex-direction: row !important;
        align-items: center !important;
        justify-self: start !important;
        width: auto !important;
        margin: 0 !important;
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: 0.45rem !important;
        overflow: hidden !important;
      }

      body.ab-cart-enhanced app-cart-information .ab-native-cart-quantity > .q-icon,
      body.ab-cart-enhanced app-cart-information .ab-native-cart-quantity > .q-val {
        display: block !important;
        width: 100% !important;
        margin: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .ab-native-cart-quantity > .q-icon:first-child { order: 3; }
      body.ab-cart-enhanced app-cart-information .ab-native-cart-quantity > .q-val { order: 2; }
      body.ab-cart-enhanced app-cart-information .ab-native-cart-quantity > .q-icon:last-child { order: 1; }

      body.ab-cart-enhanced app-cart-information .ab-native-cart-quantity > .q-icon > span,
      body.ab-cart-enhanced app-cart-information .ab-native-cart-quantity > .q-val > input {
        display: grid !important;
        width: 100% !important;
        min-width: 0 !important;
        height: 2.75rem !important;
        min-height: 2.75rem !important;
        place-items: center !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        border-radius: 0 !important;
        background: #fff !important;
        color: var(--ab-product-ink) !important;
        text-align: center !important;
        font: 800 1.05rem/1 var(--ab-product-number) !important;
        cursor: pointer !important;
        touch-action: manipulation !important;
        -webkit-tap-highlight-color: transparent !important;
      }

      body.ab-cart-enhanced app-cart-information .ab-native-cart-quantity > .q-val > input {
        border-inline: 1px solid var(--ab-product-rule) !important;
        cursor: default !important;
      }

      body.ab-cart-enhanced app-cart-information .ab-native-cart-quantity > .q-icon > span > i {
        display: none !important;
      }

      body.ab-cart-enhanced app-cart-information .ab-native-cart-quantity > .q-icon:first-child > span::before { content: '+'; }
      body.ab-cart-enhanced app-cart-information .ab-native-cart-quantity > .q-icon:last-child > span::before { content: '−'; }
      body.ab-cart-enhanced app-cart-information .ab-native-cart-quantity > .q-icon > span[disabled] { opacity: 0.45 !important; }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-price-area {
        grid-column: 2 !important;
        justify-self: end !important;
        align-self: center !important;
        text-align: right !important;
      }

      body.ab-cart-enhanced .cart-card.ab-cart-native-stale {
        display: none !important;
      }

      body.ab-cart-enhanced [data-ab-cart-prelude="true"],
      body.ab-cart-enhanced app-related-products,
      body.ab-cart-enhanced .kids-book-contents,
      body.ab-cart-enhanced .related-products,
      body.ab-cart-enhanced .products-list {
        display: none !important;
      }
    }

    /* Tablets only (768–1023 px). */
    @media (min-width: 768px) and (max-width: 1023px) {
      /* Checkout books: the storefront hides its phone list above 850 px and the desktop list is hidden
       * below 1024 px (rule further down), so 851–1023 px showed no books at all. Keep the phone list. */
      html body.ab-checkout-enhanced app-checkout .cart-products-area.summery-mbl {
        display: block !important;
      }

      /* The cart summary on one line (item count left, total right). */
      /* "html" outranks the desktop (768 px and up) grid rule that comes later in this sheet. */
      html body.ab-cart-enhanced #ab-cart-summary-inline {
        display: flex !important;
        flex-direction: row !important;
        flex-wrap: wrap !important;
        justify-content: space-between !important;
        align-items: center !important;
        gap: 0.5rem 1rem !important;
        padding: 0.9rem 1rem !important;
        text-align: left !important;
      }

      html body.ab-cart-enhanced #ab-cart-summary-inline .select-items-left,
      html body.ab-cart-enhanced #ab-cart-summary-inline .select-items-right {
        width: auto !important;
        text-align: left !important;
      }
    }

    @media (max-width: 767px) {

      @media (min-width: 768px) {
        body.ab-cart-enhanced {
          background: var(--ab-product-paper-soft) !important;
        }

        body.ab-cart-enhanced app-cart .section,
        body.ab-cart-enhanced app-cart .cart-section {
          background: var(--ab-product-paper-soft) !important;
        }

        body.ab-cart-enhanced app-cart .container {
          width: min(100%, var(--ab-product-content-max)) !important;
          max-width: var(--ab-product-content-max) !important;
          margin-inline: auto !important;
          padding: 1.5rem var(--ab-product-space-md) 2.25rem !important;
        }

        body.ab-cart-enhanced app-cart-information,
        body.ab-cart-enhanced app-cart-information .section-main,
        body.ab-cart-enhanced app-cart .section-main {
          display: grid !important;
          grid-template-columns: minmax(0, 1fr) !important;
          gap: 1.25rem !important;
          align-items: start !important;
          width: min(100%, 56rem) !important;
          max-width: 56rem !important;
          margin: 0 !important;
          margin-inline: auto !important;
        }

        body.ab-cart-enhanced app-cart .section-main > .section-left,
        body.ab-cart-enhanced app-cart .section-main > .section-right,
        body.ab-cart-enhanced app-cart-information .section-main > #ab-cart-offer-progress {
          grid-column: 1 / -1 !important;
          align-self: start !important;
          width: 100% !important;
          max-width: none !important;
          margin: 0 !important;
        }

        body.ab-cart-enhanced app-cart .section-main > .section-left {
          grid-row: 1 !important;
        }

        body.ab-cart-enhanced app-cart .section-main > .section-right {
          grid-row: 2 !important;
        }

        body.ab-cart-enhanced app-cart-information .section-main > #ab-cart-offer-progress {
          grid-row: 1 !important;
        }

        body.ab-cart-enhanced app-cart-information .section-main > .section-left {
          grid-column: 1 !important;
          grid-row: 2 !important;
          width: 100% !important;
          max-width: none !important;
        }

        body.ab-cart-enhanced app-cart-information .section-main > .section-right {
          grid-column: 1 !important;
          grid-row: 3 !important;
          width: 100% !important;
          max-width: none !important;
        }

        body.ab-cart-enhanced app-cart-information .section-left,
        body.ab-cart-enhanced app-cart-information .cart-area,
        body.ab-cart-enhanced app-cart-information .cart-area-main,
        body.ab-cart-enhanced app-cart-information .section-right,
        body.ab-cart-enhanced app-cart-information .section-main > *,
        body.ab-cart-enhanced app-cart-information .select-items-area,
        body.ab-cart-enhanced app-cart .section-main > .section-left,
        body.ab-cart-enhanced app-cart .section-main > .section-right {
          min-width: 0 !important;
          box-sizing: border-box !important;
        }

        body.ab-cart-enhanced app-cart-information .section-left,
        body.ab-cart-enhanced app-cart-information .cart-area {
          display: grid !important;
          gap: 0 !important;
        }

        body.ab-cart-enhanced app-cart-information .cart-area {
          overflow: hidden !important;
          border: 1px solid var(--ab-product-rule) !important;
          border-radius: 0.5rem !important;
          background: var(--ab-product-surface) !important;
          box-shadow: 0 0.45rem 1rem rgba(37, 41, 45, 0.06) !important;
        }

        body.ab-cart-enhanced app-cart-information .cart-area-main {
          display: grid !important;
          gap: 0 !important;
          padding: 0 !important;
        }

        body.ab-cart-enhanced app-cart-information .cart-card {
          display: grid !important;
          grid-template-columns: 6rem minmax(0, 1fr) 9rem !important;
          gap: 1rem !important;
          align-items: start !important;
          margin: 0 !important;
          padding: 1rem !important;
          border: 0 !important;
          border-bottom: 1px solid var(--ab-product-rule) !important;
          border-radius: 0 !important;
          background: var(--ab-product-surface) !important;
          box-shadow: none !important;
        }

        body.ab-cart-enhanced app-cart-information .cart-card:last-child {
          border-bottom: 0 !important;
        }

        body.ab-cart-enhanced app-cart-information .cart-card img {
          display: block !important;
          width: 6rem !important;
          height: 7.8rem !important;
          max-width: 6rem !important;
          object-fit: contain !important;
          background: var(--ab-product-surface-muted) !important;
          border-radius: 0.35rem !important;
        }

        body.ab-cart-enhanced app-cart-information .cart-text-info,
        body.ab-cart-enhanced app-cart-information .cart-text {
          display: block !important;
          min-width: 0 !important;
        }

        body.ab-cart-enhanced app-cart-information .cart-text-info h3,
        body.ab-cart-enhanced app-cart-information .cart-text h4 {
          display: -webkit-box !important;
          margin: 0 !important;
          overflow: hidden !important;
          color: var(--ab-product-ink) !important;
          font: 800 1rem/1.4 var(--ab-product-heading-bold) !important;
          -webkit-box-orient: vertical !important;
          -webkit-line-clamp: 2 !important;
        }

        body.ab-cart-enhanced app-cart-information .cart-price-area,
        body.ab-cart-enhanced app-cart-information .quantity-price {
          justify-self: end !important;
          align-self: stretch !important;
          display: grid !important;
          align-content: start !important;
          min-width: 0 !important;
          width: 9rem !important;
          text-align: right !important;
        }

        body.ab-cart-enhanced app-cart-information .cart-price-area h3,
        body.ab-cart-enhanced app-cart-information .price b {
          margin: 0 !important;
          color: var(--ab-product-accent-dark) !important;
          font: 800 1.05rem/1.25 var(--ab-product-number) !important;
          white-space: nowrap !important;
        }

        body.ab-cart-enhanced app-cart-information .quantity,
        body.ab-cart-enhanced app-cart-information .cart-quantity {
          display: inline-flex !important;
          align-items: center !important;
          justify-content: flex-end !important;
          gap: 0.35rem !important;
          margin-top: var(--ab-product-space-xs) !important;
        }

        body.ab-cart-enhanced app-cart-information .quantity button,
        body.ab-cart-enhanced app-cart-information .cart-quantity button {
          border: 1px solid var(--ab-product-rule) !important;
          border-radius: var(--ab-product-radius-sm) !important;
          background: var(--ab-product-surface-muted) !important;
          color: var(--ab-product-ink) !important;
        }

        body.ab-cart-enhanced app-cart-information .quantity input,
        body.ab-cart-enhanced app-cart-information .cart-quantity input {
          border: 1px solid var(--ab-product-rule) !important;
          border-radius: var(--ab-product-radius-sm) !important;
          background: var(--ab-product-surface) !important;
          color: var(--ab-product-accent-dark) !important;
        }

        body.ab-cart-enhanced app-cart-information .cart-area-bottom {
          display: grid !important;
          gap: var(--ab-product-space-sm) !important;
          padding: var(--ab-product-space-sm) !important;
          border-top: 1px solid var(--ab-product-rule) !important;
          background: var(--ab-product-surface-muted) !important;
        }

        body.ab-cart-enhanced #ab-cart-summary-inline {
          display: grid !important;
          gap: 0.55rem !important;
          padding: 0 !important;
          border: 0 !important;
          background: transparent !important;
        }

        body.ab-cart-enhanced #ab-cart-summary-inline h3,
        body.ab-cart-enhanced #ab-cart-summary-inline p {
          margin: 0 !important;
        }

        body.ab-cart-enhanced app-cart-information .cart-area-bottom button,
        body.ab-cart-enhanced app-cart-information .cart-area-bottom a {
          min-height: 2.85rem !important;
          border-radius: var(--ab-product-radius-sm) !important;
          font: 800 0.95rem/1 var(--ab-product-heading-bold) !important;
          width: 100% !important;
        }

        body.ab-cart-enhanced app-cart-information .section-right {
          position: static !important;
          display: grid !important;
          gap: var(--ab-product-space-sm) !important;
        }

        body.ab-cart-enhanced app-cart-information .section-right > *,
        body.ab-cart-enhanced app-cart-information .select-items-area:not(.ab-cart-summary-source) {
          overflow: hidden !important;
          border: 1px solid var(--ab-product-rule) !important;
          border-radius: 0.5rem !important;
          background: var(--ab-product-surface) !important;
          box-shadow: 0 0.45rem 1rem rgba(37, 41, 45, 0.06) !important;
        }

        body.ab-cart-enhanced app-cart-information .section-right ul {
          display: grid !important;
          gap: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
          list-style: none !important;
        }

        body.ab-cart-enhanced app-cart-information .section-right li {
          display: grid !important;
          grid-template-columns: 2.3rem minmax(0, 1fr) !important;
          gap: var(--ab-product-space-xs) !important;
          align-items: center !important;
          padding: var(--ab-product-space-sm) !important;
          border-bottom: 1px solid var(--ab-product-rule) !important;
        }

        body.ab-cart-enhanced app-cart-information .section-right li:last-child {
          border-bottom: 0 !important;
        }

        body.ab-cart-enhanced app-cart-information .section-right li img {
          width: 2.25rem !important;
          height: 2.25rem !important;
          object-fit: contain !important;
        }

        body.ab-cart-enhanced app-cart-information .section-right li,
        body.ab-cart-enhanced app-cart-information .section-right li * {
          color: var(--ab-product-ink) !important;
          font-family: var(--ab-product-heading) !important;
          font-size: 0.9rem !important;
          line-height: 1.45 !important;
        }

        body.ab-cart-enhanced #ab-cart-recent {
          margin: var(--ab-product-space-md) auto !important;
          border-radius: 0.5rem !important;
        }

        body.ab-cart-enhanced #ab-cart-offer-progress {
          border-radius: 0.5rem !important;
        }

        body.ab-cart-enhanced #ab-cart-recent {
          background: var(--ab-product-surface) !important;
        }

        body.ab-cart-enhanced #ab-cart-recent .ab-cart-recent-grid {
          grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
          gap: var(--ab-product-space-sm) !important;
        }

        body.ab-cart-enhanced app-related-products,
        body.ab-cart-enhanced .related-products,
        body.ab-cart-enhanced .related-product,
        body.ab-cart-enhanced .products-list {
          max-width: var(--ab-product-content-max) !important;
          margin-inline: auto !important;
          box-sizing: border-box !important;
        }

        body.ab-cart-enhanced app-related-products img,
        body.ab-cart-enhanced .related-products img,
        body.ab-cart-enhanced .products-list img {
          max-height: 12rem !important;
          object-fit: contain !important;
        }

        body.ab-cart-enhanced app-related-products .card,
        body.ab-cart-enhanced app-related-products .product-card,
        body.ab-cart-enhanced .related-products .card,
        body.ab-cart-enhanced .products-list .card {
          overflow: hidden !important;
          border: 1px solid var(--ab-product-rule) !important;
          border-radius: 0.5rem !important;
          background: var(--ab-product-surface) !important;
        }
      }

      @media (min-width: 1024px) {
        body.ab-cart-enhanced app-cart-information .section-main > .section-left {
          grid-column: 1 !important;
        }

        body.ab-cart-enhanced app-cart-information .section-main > .section-right {
          grid-column: 1 !important;
        }
      }

      @media (min-width: 1280px) {
        body.ab-cart-enhanced app-cart-information .section-main > .section-left {
          grid-column: 1 !important;
        }

        body.ab-cart-enhanced app-cart-information .section-main > .section-right {
          grid-column: 1 !important;
        }
      }

      body.ab-cart-enhanced .ab-cart-gift-row {
        border: 1px solid color-mix(in oklab, var(--ab-product-accent) 44%, var(--ab-product-rule));
        background: color-mix(in oklab, var(--ab-product-accent) 7%, var(--ab-product-surface));
      }

      body.ab-cart-enhanced .ab-cart-gift-row .ab-cart-gift-label {
        color: var(--ab-product-accent-dark);
        font-weight: 800;
      }

      body.ab-cart-enhanced .ab-cart-gift-row .cart-price-area h3 {
        color: var(--ab-product-accent-dark);
      }

      #ab-checkout-journey {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: var(--ab-product-space-xs);
        max-width: var(--ab-product-content-max);
        margin: var(--ab-product-space-sm) auto;
        padding: 0.7rem var(--ab-product-space-sm);
        border: 1px solid var(--ab-product-rule);
        background: var(--ab-product-surface-muted);
        color: var(--ab-product-muted);
        font: 700 0.84rem/1.2 var(--ab-product-heading);
      }
      #ab-checkout-journey a { color: var(--ab-product-accent-dark); text-decoration: none; }
      #ab-checkout-journey .is-active { color: var(--ab-product-accent-dark); }
      #ab-checkout-journey .ab-checkout-separator { color: var(--ab-product-rule); }

    @keyframes ab-cart-guidance {
        0%, 100% { transform: scale(1); background: transparent; }
        35% { transform: scale(1.22) rotate(-8deg); background: color-mix(in oklab, var(--ab-product-accent) 18%, transparent); }
        65% { transform: scale(1.07) rotate(5deg); }
      }

      #\${ROOT_ID} .ab-product-section,
      app-product-details .ab-review-section { padding-block: var(--ab-product-space-md); }

      #\${ROOT_ID} .ab-facts-section {
        margin-inline: 0;
        padding-inline: 0;
        overflow-x: auto;
        overscroll-behavior-inline: contain;
        scrollbar-width: thin;
      }

      #\${ROOT_ID} .ab-facts-strip {
        grid-auto-flow: column;
        grid-auto-columns: minmax(7.9rem, 33.333%);
        grid-template-columns: none;
        min-width: 100%;
      }

      #\${ROOT_ID} .ab-fact {
        min-height: 5.8rem;
        padding-inline: var(--ab-product-space-xs);
      }

      #\${ROOT_ID} .ab-fact-label { font-size: 0.68rem; }
      #\${ROOT_ID} .ab-fact-icon { font-size: 1.08rem; }
      #\${ROOT_ID} .ab-fact-value { font-size: 0.88rem; }
      #\${ROOT_ID} .ab-fact-value-strong { font-size: 1rem; }

      #\${ROOT_ID} .ab-rich-text { font-size: 0.95rem; line-height: 1.7; }
      #\${ROOT_ID} .ab-author-card { grid-template-columns: 4.5rem minmax(0, 1fr); gap: var(--ab-product-space-xs) var(--ab-product-space-sm); }
      #\${ROOT_ID} .ab-author-image { width: 4.5rem; }
      #\${ROOT_ID} .ab-author-name { font-size: 1rem; }

      #\${ROOT_ID} .ab-section-heading,
      app-product-details .ab-review-section > .section-title h3 { font-size: 1.3rem !important; }

      #ab-cart-page .ab-cart-page-shell { padding: var(--ab-product-space-sm); }
      #ab-cart-page .ab-cart-page-layout { grid-template-columns: minmax(0, 1fr); gap: var(--ab-product-space-sm); }
      #ab-cart-page .ab-cart-page-summary-card { position: static; }
      #ab-cart-page .ab-cart-page-item { grid-template-columns: 4.15rem minmax(0, 1fr); gap: var(--ab-product-space-xs); }
      #ab-cart-page .ab-cart-page-image { width: 4.15rem; height: 5.25rem; }
      #ab-cart-page .ab-cart-page-price { grid-column: 2; text-align: left; }
      #ab-cart-page .ab-cart-page-remove { display: inline; margin-left: var(--ab-product-space-xs); }

      #\${CATEGORY_LIBRARY_ID} .ab-library-card:nth-child(n + 5) {
        display: none;
      }

      #ab-cart-offer-progress, #ab-cart-recent, #ab-checkout-journey { margin-inline: var(--ab-product-space-sm); }
      #ab-cart-offer-progress .ab-cart-offer-notebook { width: 2.65rem; height: 3.45rem; }
      #ab-cart-recent .ab-cart-recent-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      #ab-cart-recent { padding: var(--ab-product-space-xs); }
      #ab-cart-recent h2 { font-size: 1.08rem; }
      #ab-cart-recent img { width: min(100%, 3.8rem); height: 5.05rem; }
      #ab-cart-recent .ab-cart-recent-card { padding: 0.4rem; }
      #ab-cart-recent .ab-native-cart-add { margin-top: 0.35rem; padding: 0.42rem; }
      #ab-cart-offer-suggestions .ab-cart-offer-books { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      #ab-checkout-journey { justify-content: flex-start; overflow-x: auto; white-space: nowrap; }
    }

    @media (min-width: 768px) {
      body.ab-checkout-enhanced #ab-checkout-journey {
        display: flex !important;
        justify-content: center !important;
        align-items: center !important;
        gap: 1.4rem !important;
        width: min(100% - 4rem, var(--ab-product-content-max)) !important;
        max-width: var(--ab-product-content-max) !important;
        margin: var(--ab-product-space-lg) auto var(--ab-product-space-md) !important;
        padding: 1rem 1.25rem !important;
        overflow: visible !important;
        white-space: normal !important;
        text-align: center !important;
        border: 1px solid var(--ab-product-rule) !important;
        background: var(--ab-product-surface-muted) !important;
        color: var(--ab-product-muted) !important;
        font: 800 1rem/1.35 var(--ab-product-heading-bold) !important;
        box-sizing: border-box !important;
      }

      body.ab-checkout-enhanced #ab-checkout-journey > * {
        flex: 0 0 auto !important;
      }

      body.ab-checkout-enhanced #ab-checkout-journey .ab-checkout-separator {
        color: color-mix(in oklab, var(--ab-product-muted) 45%, var(--ab-product-rule)) !important;
        font-size: 1.15rem !important;
      }

      body.ab-cart-enhanced app-cart .section,
      body.ab-cart-enhanced app-cart .cart-section {
        background: var(--ab-product-paper-soft) !important;
      }

      body.ab-cart-enhanced app-cart .container {
        width: min(100%, var(--ab-product-content-max)) !important;
        max-width: var(--ab-product-content-max) !important;
        margin-inline: auto !important;
        padding: var(--ab-product-space-lg) var(--ab-product-space-sm) !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main,
      body.ab-cart-enhanced app-cart .section-main {
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) !important;
        gap: var(--ab-product-space-md) !important;
        align-items: start !important;
        width: min(100%, 56rem) !important;
        max-width: 56rem !important;
        margin-inline: auto !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main > #ab-cart-offer-progress {
        display: grid !important;
        grid-template-columns: auto minmax(0, 1fr) !important;
        gap: var(--ab-product-space-xs) !important;
        align-items: center !important;
        grid-column: 1 / -1 !important;
        grid-row: 1 !important;
        align-self: start !important;
        width: 100% !important;
        max-width: none !important;
        margin: 0 !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-progress .ab-cart-offer-notebook-link {
        display: inline-grid !important;
        width: 3rem !important;
        height: 3.9rem !important;
        align-self: center !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-progress .ab-cart-offer-notebook {
        width: 3rem !important;
        height: 3.9rem !important;
        object-fit: cover !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-progress .ab-cart-offer-bar {
        grid-column: 2 !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main > .section-left {
        grid-column: 1 !important;
        grid-row: 2 !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main > .section-right {
        grid-column: 1 !important;
        grid-row: 3 !important;
      }

      body.ab-cart-enhanced app-cart-information .section-left,
      body.ab-cart-enhanced app-cart-information .cart-area,
      body.ab-cart-enhanced app-cart-information .cart-area-main,
      body.ab-cart-enhanced app-cart-information .section-right,
      body.ab-cart-enhanced app-cart-information .select-items-area {
        min-width: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-area {
        overflow: hidden !important;
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: 0.5rem !important;
        background: var(--ab-product-surface) !important;
        box-shadow: 0 0.55rem 1.4rem var(--ab-product-shadow) !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-area-main {
        display: grid !important;
        gap: 0 !important;
        padding: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card {
        display: grid !important;
        grid-template-columns: 5.75rem minmax(0, 1fr) minmax(7rem, auto) !important;
        gap: var(--ab-product-space-sm) !important;
        align-items: center !important;
        margin: 0 !important;
        padding: var(--ab-product-space-sm) !important;
        border: 0 !important;
        border-bottom: 1px solid var(--ab-product-rule) !important;
        border-radius: 0 !important;
        background: var(--ab-product-surface) !important;
        box-shadow: none !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card:last-child {
        border-bottom: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card img {
        width: 5.75rem !important;
        height: 7.4rem !important;
        max-width: 5.75rem !important;
        object-fit: contain !important;
        background: var(--ab-product-surface-muted) !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-text-info,
      body.ab-cart-enhanced app-cart-information .cart-text {
        min-width: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-text-info h3,
      body.ab-cart-enhanced app-cart-information .cart-text h4 {
        display: -webkit-box !important;
        margin: 0 !important;
        overflow: hidden !important;
        color: var(--ab-product-ink) !important;
        font: 800 1rem/1.4 var(--ab-product-heading-bold) !important;
        -webkit-box-orient: vertical !important;
        -webkit-line-clamp: 2 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-price-area,
      body.ab-cart-enhanced app-cart-information .quantity-price {
        justify-self: end !important;
        min-width: 7rem !important;
        text-align: right !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-price-area h3,
      body.ab-cart-enhanced app-cart-information .price b {
        margin: 0 !important;
        color: var(--ab-product-accent-dark) !important;
        font: 800 1.05rem/1.25 var(--ab-product-number) !important;
        white-space: nowrap !important;
      }

      body.ab-cart-enhanced app-cart-information .quantity,
      body.ab-cart-enhanced app-cart-information .cart-quantity {
        display: inline-flex !important;
        align-items: center !important;
        justify-content: flex-end !important;
        gap: 0.35rem !important;
        margin-top: var(--ab-product-space-xs) !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-area-bottom {
        display: grid !important;
        gap: var(--ab-product-space-sm) !important;
        padding: var(--ab-product-space-sm) !important;
        border-top: 1px solid var(--ab-product-rule) !important;
        background: var(--ab-product-surface-muted) !important;
      }

      body.ab-cart-enhanced #ab-cart-summary-inline {
        display: grid !important;
        gap: 0.55rem !important;
        padding: 0 !important;
        border: 0 !important;
        background: transparent !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-area-bottom button,
      body.ab-cart-enhanced app-cart-information .cart-area-bottom a {
        min-height: 2.85rem !important;
        border-radius: var(--ab-product-radius-sm) !important;
        font: 800 0.95rem/1 var(--ab-product-heading-bold) !important;
      }

      body.ab-cart-enhanced app-cart-information .section-right {
        position: static !important;
        display: grid !important;
        gap: var(--ab-product-space-sm) !important;
      }

      body.ab-cart-enhanced app-cart-information .section-right > * {
        overflow: hidden !important;
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: 0.5rem !important;
        background: var(--ab-product-surface) !important;
        box-shadow: 0 0.55rem 1.4rem var(--ab-product-shadow) !important;
      }

      body.ab-cart-enhanced app-cart-information .section-right ul {
        display: grid !important;
        gap: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        list-style: none !important;
      }

      body.ab-cart-enhanced app-cart-information .section-right li {
        display: grid !important;
        grid-template-columns: 2.3rem minmax(0, 1fr) !important;
        gap: var(--ab-product-space-xs) !important;
        align-items: center !important;
        padding: var(--ab-product-space-sm) !important;
        border-bottom: 1px solid var(--ab-product-rule) !important;
      }

      body.ab-cart-enhanced app-cart-information .section-right li:last-child {
        border-bottom: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .section-right li img {
        width: 2.25rem !important;
        height: 2.25rem !important;
        object-fit: contain !important;
      }

      body.ab-cart-enhanced #ab-cart-recent {
        margin: var(--ab-product-space-md) auto !important;
        border-radius: 0.5rem !important;
        background: var(--ab-product-surface) !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-progress {
        border-radius: 0.5rem !important;
      }

      body.ab-cart-enhanced #ab-cart-recent .ab-cart-recent-grid {
        grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
        gap: var(--ab-product-space-sm) !important;
      }
    }

    body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-text-info ul {
      margin: 0.35rem 0 0 !important;
      padding: 0 !important;
      list-style: none !important;
    }

    body.ab-cart-enhanced app-cart-information .cart-card .ab-cart-remove {
      display: inline-grid !important;
      width: 2.75rem !important;
      height: 2.75rem !important;
      place-items: center !important;
      margin: 0 !important;
      padding: 0 !important;
      border: 1px solid transparent !important;
      border-radius: 0.4rem !important;
      background: transparent !important;
      color: #3f4542 !important;
      cursor: pointer !important;
      line-height: 1 !important;
      touch-action: manipulation !important;
      -webkit-tap-highlight-color: transparent !important;
    }

    body.ab-cart-enhanced app-cart-information .cart-card .ab-cart-remove:active {
      border-color: color-mix(in oklab, #3f4542 20%, transparent) !important;
      background: var(--ab-product-surface-muted) !important;
    }

    body.ab-cart-enhanced app-cart-information .cart-card.ab-cart-removing {
      opacity: 0.5 !important;
      pointer-events: none !important;
      transition: opacity 120ms ease !important;
    }

    body.ab-cart-enhanced app-cart-information .ab-cart-remove svg {
      display: block !important;
      width: 1.45rem !important;
      height: 1.45rem !important;
      fill: none !important;
      stroke: currentColor !important;
      stroke-width: 1.8 !important;
      stroke-linecap: round !important;
      stroke-linejoin: round !important;
    }

    @media (max-width: 767px) {
      body.ab-cart-enhanced app-cart-information .cart-card.ab-native-cart-row .cart-card-main {
        display: grid !important;
        grid-template-columns: 5.5rem minmax(0, 1fr) !important;
        gap: 0.85rem !important;
        align-items: start !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-native-cart-row .cart-body {
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) auto !important;
        gap: 0.55rem 0.75rem !important;
        width: 100% !important;
        min-width: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-native-cart-row .cart-text-info {
        grid-column: 1 / -1 !important;
        min-width: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-native-cart-row .ab-native-cart-quantity {
        grid-column: 1 !important;
        justify-self: start !important;
        width: 8.4rem !important;
        min-width: 8.4rem !important;
        max-width: 8.4rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-native-cart-row .cart-price-area {
        grid-column: 2 !important;
        justify-self: end !important;
        align-self: center !important;
        text-align: right !important;
      }
    }

    @media (min-width: 768px) {
      body.ab-cart-enhanced app-cart .container {
        width: min(100%, 60rem) !important;
        max-width: 60rem !important;
        padding: 1.5rem var(--ab-product-space-md) 2.25rem !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main,
      body.ab-cart-enhanced app-cart .section-main,
      body.ab-cart-enhanced #ab-cart-offer-progress,
      body.ab-cart-enhanced #ab-cart-recent,
      body.ab-cart-enhanced app-related-products {
        width: min(100%, 56rem) !important;
        max-width: 56rem !important;
        margin-inline: auto !important;
        box-sizing: border-box !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main,
      body.ab-cart-enhanced app-cart .section-main {
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) !important;
        gap: 1rem !important;
        align-items: start !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main > #ab-cart-offer-progress,
      body.ab-cart-enhanced app-cart-information .section-main > .section-left,
      body.ab-cart-enhanced app-cart-information .section-main > .section-right {
        grid-column: 1 !important;
        width: 100% !important;
        max-width: 100% !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main > #ab-cart-offer-progress { grid-row: 1 !important; }
      body.ab-cart-enhanced app-cart-information .section-main > .section-left { grid-row: 2 !important; }
      body.ab-cart-enhanced app-cart-information .section-main > .section-right { grid-row: 3 !important; position: static !important; }

      body.ab-cart-enhanced app-cart-information .cart-area,
      body.ab-cart-enhanced app-cart-information .section-right > *,
      body.ab-cart-enhanced #ab-cart-recent {
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: 0.5rem !important;
        background: var(--ab-product-surface) !important;
        box-shadow: 0 0.35rem 0.9rem rgba(37, 41, 45, 0.06) !important;
        overflow: hidden !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card {
        display: grid !important;
        grid-template-columns: 6rem minmax(0, 1fr) 7.5rem !important;
        gap: 0.85rem !important;
        align-items: start !important;
        min-height: 9.25rem !important;
        padding: 1rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card img {
        width: 6rem !important;
        height: 7.8rem !important;
        max-width: 6rem !important;
        object-fit: contain !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-text-info h3,
      body.ab-cart-enhanced app-cart-information .cart-text h4 {
        font-size: 1rem !important;
        line-height: 1.45 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-price-area,
      body.ab-cart-enhanced app-cart-information .quantity-price {
        width: 7.5rem !important;
        min-width: 0 !important;
        justify-self: end !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-suggestions .ab-cart-offer-books,
      body.ab-cart-enhanced #ab-cart-recent .ab-cart-recent-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      }

      body.ab-cart-enhanced #ab-cart-recent img,
      body.ab-cart-enhanced app-related-products img,
      body.ab-cart-enhanced .related-products img,
      body.ab-cart-enhanced .products-list img {
        width: auto !important;
        max-width: 7rem !important;
        height: 9.25rem !important;
        max-height: 9.25rem !important;
        margin-inline: auto !important;
        object-fit: contain !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-area-bottom button,
      body.ab-cart-enhanced app-cart-information .cart-area-bottom a {
        width: 100% !important;
      }
    }

    @media (min-width: 1024px) {
      body.ab-cart-enhanced {
        background: #f6f8f7 !important;
      }

      body.ab-cart-enhanced app-cart .container {
        width: min(100%, 74rem) !important;
        max-width: 74rem !important;
        padding: 2rem 1.5rem 3rem !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main,
      body.ab-cart-enhanced app-cart .section-main {
        width: min(100%, 74rem) !important;
        max-width: 74rem !important;
        grid-template-columns: minmax(0, 1fr) minmax(18rem, 22rem) !important;
        gap: 1.25rem !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main > #ab-cart-offer-progress {
        grid-column: 1 / -1 !important;
        grid-row: 1 !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main > .section-left {
        grid-column: 1 !important;
        grid-row: 2 !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main > .section-right {
        grid-column: 2 !important;
        grid-row: 2 !important;
        position: sticky !important;
        top: 1rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-area,
      body.ab-cart-enhanced app-cart-information .section-right > *,
      body.ab-cart-enhanced #ab-cart-recent {
        border-color: #dfe5df !important;
        border-radius: 0.5rem !important;
        box-shadow: 0 1rem 2rem rgba(29, 42, 34, 0.07) !important;
      }

      body.ab-cart-enhanced app-cart-information .select-items-area {
        padding: 1.15rem 1.25rem !important;
        background: #ffffff !important;
      }

      body.ab-cart-enhanced app-cart-information .select-items-area h1,
      body.ab-cart-enhanced app-cart-information .select-items-area h2,
      body.ab-cart-enhanced app-cart-information .select-items-area h3 {
        margin: 0 !important;
        color: #26312b !important;
        font: 800 1.35rem/1.25 var(--ab-product-heading-bold) !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card {
        grid-template-columns: 6.5rem minmax(0, 1fr) 9.75rem !important;
        gap: 1.15rem !important;
        min-height: 9.75rem !important;
        padding: 1.15rem 1.25rem !important;
        align-items: center !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card img {
        width: 6.5rem !important;
        height: 8.25rem !important;
        max-width: 6.5rem !important;
        border: 1px solid #edf1ed !important;
        border-radius: 0.45rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-text-info h3,
      body.ab-cart-enhanced app-cart-information .cart-text h4 {
        max-width: 34rem !important;
        font-size: 1.08rem !important;
        line-height: 1.4 !important;
      }

      body.ab-cart-enhanced .cart-card .ab-cart-native-author {
        margin-top: 0.4rem !important;
        font-size: 0.9rem !important;
      }

      body.ab-cart-enhanced .cart-card .ab-cart-native-discount {
        margin-top: 0.25rem !important;
        font-size: 0.86rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-price-area,
      body.ab-cart-enhanced app-cart-information .quantity-price {
        width: 9.75rem !important;
        align-content: center !important;
      }

      body.ab-cart-enhanced app-cart-information .quantity,
      body.ab-cart-enhanced app-cart-information .cart-quantity {
        gap: 0 !important;
        border: 1px solid #dbe4dd !important;
        border-radius: 0.45rem !important;
        overflow: hidden !important;
        background: #f3f7f4 !important;
      }

      body.ab-cart-enhanced app-cart-information .quantity button,
      body.ab-cart-enhanced app-cart-information .cart-quantity button,
      body.ab-cart-enhanced app-cart-information .quantity input,
      body.ab-cart-enhanced app-cart-information .cart-quantity input {
        width: 2.4rem !important;
        height: 2.35rem !important;
        min-width: 2.4rem !important;
        border: 0 !important;
        border-radius: 0 !important;
        background: transparent !important;
        text-align: center !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-area-bottom {
        grid-template-columns: minmax(0, 1fr) 14rem !important;
        align-items: center !important;
        padding: 1.15rem 1.25rem !important;
        background: #f1f6f2 !important;
      }

      body.ab-cart-enhanced #ab-cart-summary-inline {
        gap: 0.25rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-area-bottom button,
      body.ab-cart-enhanced app-cart-information .cart-area-bottom a {
        min-height: 3.15rem !important;
        font-size: 1rem !important;
      }

      body.ab-cart-enhanced app-cart-information .section-right li {
        grid-template-columns: 2.5rem minmax(0, 1fr) !important;
        padding: 1rem !important;
      }

      body.ab-cart-enhanced #ab-cart-recent,
      body.ab-cart-enhanced app-related-products {
        width: min(100%, 74rem) !important;
        max-width: 74rem !important;
      }
    }

    @media (min-width: 768px) {
      body.ab-cart-enhanced app-cart .container,
      body.ab-cart-enhanced app-cart-information,
      body.ab-cart-enhanced app-cart-information .section-main,
      body.ab-cart-enhanced app-cart .section-main {
        width: min(100%, 56rem) !important;
        max-width: 56rem !important;
        margin-inline: auto !important;
        box-sizing: border-box !important;
      }

      body.ab-cart-enhanced app-cart-information,
      body.ab-cart-enhanced app-cart-information .section-main,
      body.ab-cart-enhanced app-cart .section-main {
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) !important;
        gap: 1rem !important;
      }

      body.ab-cart-enhanced app-cart .section-main > .section-left,
      body.ab-cart-enhanced app-cart .section-main > .section-right,
      body.ab-cart-enhanced app-cart-information .section-main > .section-left,
      body.ab-cart-enhanced app-cart-information .section-main > .section-right {
        grid-column: 1 !important;
        width: 100% !important;
        max-width: 100% !important;
        position: static !important;
      }

      body.ab-cart-enhanced app-cart .section-main > .section-left,
      body.ab-cart-enhanced app-cart-information .section-main > .section-left { grid-row: 1 !important; }

      body.ab-cart-enhanced app-cart .section-main > .section-right,
      body.ab-cart-enhanced app-cart-information .section-main > .section-right { grid-row: 2 !important; }

      body.ab-cart-enhanced app-cart app-related-products,
      body.ab-cart-enhanced app-cart .kids-book-contents,
      body.ab-cart-enhanced app-cart .related-products,
      body.ab-cart-enhanced app-cart .products-list {
        display: none !important;
      }
    }

    /* Hallmark · pre-emit critique: P4 H4 E4 S4 R5 V4 · contrast: pass · slop: pass · mobile: pass
     * Hallmark · macrostructure: Workbench · tone: quiet, utilitarian commerce · anchor hue: Amol forest green
     * Desktop cart reset. This must remain after the legacy tablet pass above:
     * the compiled page's responsive selectors otherwise collapse desktop into one column. */
    @media (min-width: 1024px) {
      body.ab-cart-enhanced {
        background: var(--ab-product-paper-soft) !important;
      }

      body.ab-cart-enhanced app-cart .container {
        width: min(100%, 78rem) !important;
        max-width: 78rem !important;
        padding: var(--ab-product-space-lg) var(--ab-product-space-lg) 3.5rem !important;
      }

      body.ab-cart-enhanced app-cart-information {
        display: block !important;
        width: 100% !important;
        max-width: none !important;
        margin: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main,
      body.ab-cart-enhanced app-cart .section-main {
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) 21.5rem !important;
        gap: var(--ab-product-space-md) !important;
        align-items: start !important;
        width: 100% !important;
        max-width: none !important;
        margin-inline: auto !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main > #ab-cart-offer-progress {
        grid-column: 1 !important;
        grid-row: 1 !important;
        width: 100% !important;
        margin: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main > .section-left,
      body.ab-cart-enhanced app-cart .section-main > .section-left {
        grid-column: 1 !important;
        grid-row: 2 !important;
        width: 100% !important;
        max-width: none !important;
        margin: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main > .section-right,
      body.ab-cart-enhanced app-cart .section-main > .section-right {
        grid-column: 2 !important;
        grid-row: 1 / span 2 !important;
        display: grid !important;
        gap: var(--ab-product-space-sm) !important;
        width: 100% !important;
        max-width: none !important;
        margin: 0 !important;
        position: sticky !important;
        top: var(--ab-product-space-sm) !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-area,
      body.ab-cart-enhanced app-cart-information .section-right > *,
      body.ab-cart-enhanced #ab-cart-offer-progress,
      body.ab-cart-enhanced #ab-cart-recent {
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: var(--ab-product-radius-sm) !important;
        background: var(--ab-product-surface) !important;
        box-shadow: 0 1rem 2.25rem var(--ab-product-shadow) !important;
        overflow: hidden !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-progress {
        display: block !important;
        padding: var(--ab-product-space-sm) var(--ab-product-space-md) !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-progress > .ab-cart-offer-notebook-link {
        display: inline-block !important;
        width: 3.5rem !important;
        height: 4.5rem !important;
        margin: 0 var(--ab-product-space-xs) 0 0 !important;
        vertical-align: middle !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-progress > p {
        display: inline-block !important;
        width: calc(100% - 4.5rem) !important;
        margin: 0 !important;
        vertical-align: middle !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-progress > .ab-cart-offer-bar {
        display: block !important;
        width: calc(100% - 4.5rem) !important;
        margin: var(--ab-product-space-xs) 0 0 4.25rem !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-suggestions {
        display: grid !important;
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: var(--ab-product-space-sm) !important;
        width: 100% !important;
        margin-top: var(--ab-product-space-sm) !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-suggestions h2,
      body.ab-cart-enhanced #ab-cart-offer-suggestions .ab-native-cart-add,
      body.ab-cart-enhanced #ab-cart-offer-suggestions #ab-cart-offer-all-books {
        grid-column: 1 / -1 !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-suggestions .ab-cart-offer-books {
        display: grid !important;
        grid-column: 1 / -1 !important;
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: var(--ab-product-space-sm) !important;
        width: 100% !important;
      }

      /* Override the earlier tablet-specific selector with the same ownership
         path. Without this, its display grid rule leaves a zero-width
         message column and turns the offer into a tall blank panel. */
      body.ab-cart-enhanced app-cart-information .section-main > #ab-cart-offer-progress {
        display: block !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main > #ab-cart-offer-progress > .ab-cart-offer-notebook-link {
        display: inline-block !important;
        width: 3.5rem !important;
        height: 4.5rem !important;
        margin: 0 var(--ab-product-space-xs) 0 0 !important;
        vertical-align: middle !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main > #ab-cart-offer-progress > p {
        display: inline-block !important;
        width: calc(100% - 4.5rem) !important;
        height: auto !important;
        margin: 0 !important;
        vertical-align: middle !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main > #ab-cart-offer-progress > .ab-cart-offer-bar {
        display: block !important;
        width: calc(100% - 4.5rem) !important;
        height: 0.45rem !important;
        margin: var(--ab-product-space-xs) 0 0 4.25rem !important;
      }

      body.ab-cart-enhanced app-cart-information .section-main > #ab-cart-offer-progress > #ab-cart-offer-suggestions {
        display: grid !important;
        width: 100% !important;
        margin-top: var(--ab-product-space-sm) !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-suggestions .ab-cart-offer-book {
        display: grid !important;
        grid-template-columns: 2.5rem minmax(0, 1fr) !important;
        gap: var(--ab-product-space-2xs) !important;
        align-items: center !important;
        min-width: 0 !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-suggestions img {
        display: block !important;
        width: 2.5rem !important;
        height: 3.25rem !important;
        max-width: 2.5rem !important;
        max-height: 3.25rem !important;
        margin: 0 !important;
        object-fit: contain !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-area-main {
        padding: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card {
        display: block !important;
        min-height: 9.5rem !important;
        padding: var(--ab-product-space-md) !important;
        border-bottom: 1px solid var(--ab-product-rule) !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card-main {
        display: grid !important;
        grid-template-columns: 5.75rem minmax(0, 1fr) !important;
        gap: var(--ab-product-space-md) !important;
        align-items: center !important;
        width: 100% !important;
        max-width: none !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card .cart-img {
        width: 5.75rem !important;
        min-width: 5.75rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card .cart-body {
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) 10.25rem !important;
        grid-template-rows: auto auto !important;
        gap: var(--ab-product-space-xs) var(--ab-product-space-md) !important;
        align-items: center !important;
        width: 100% !important;
        max-width: none !important;
        min-width: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card .cart-text-info {
        grid-column: 1 !important;
        grid-row: 1 / span 2 !important;
        width: auto !important;
        min-width: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card .quantity-area {
        grid-column: 2 !important;
        grid-row: 1 !important;
        justify-self: end !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card .cart-price-area {
        grid-column: 2 !important;
        grid-row: 2 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card img {
        width: 5.75rem !important;
        height: 7.5rem !important;
        max-width: 5.75rem !important;
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: var(--ab-product-radius-sm) !important;
        background: var(--ab-product-surface) !important;
        object-fit: contain !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-text-info h3,
      body.ab-cart-enhanced app-cart-information .cart-text h4 {
        max-width: 34rem !important;
        color: var(--ab-product-ink) !important;
        font: 800 1.15rem/1.4 var(--ab-product-heading-bold) !important;
      }

      body.ab-cart-enhanced .cart-card .ab-cart-native-author {
        margin-top: var(--ab-product-space-2xs) !important;
        color: var(--ab-product-muted) !important;
        font-size: 0.9rem !important;
      }

      body.ab-cart-enhanced .cart-card .ab-cart-native-discount {
        margin-top: var(--ab-product-space-3xs) !important;
        font-size: 0.84rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-price-area,
      body.ab-cart-enhanced app-cart-information .quantity-price {
        display: grid !important;
        width: 10.25rem !important;
        min-width: 0 !important;
        justify-items: end !important;
        align-content: center !important;
        gap: var(--ab-product-space-xs) !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-price-area h3,
      body.ab-cart-enhanced app-cart-information .price b {
        color: var(--ab-product-accent-dark) !important;
        font-size: 1.2rem !important;
      }

      body.ab-cart-enhanced app-cart-information .quantity,
      body.ab-cart-enhanced app-cart-information .cart-quantity {
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: var(--ab-product-radius-sm) !important;
        background: var(--ab-product-surface-muted) !important;
      }

      body.ab-cart-enhanced app-cart-information .quantity button,
      body.ab-cart-enhanced app-cart-information .cart-quantity button,
      body.ab-cart-enhanced app-cart-information .quantity input,
      body.ab-cart-enhanced app-cart-information .cart-quantity input {
        width: 2.55rem !important;
        height: 2.5rem !important;
        min-width: 2.55rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-area-bottom {
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) minmax(18rem, 22rem) !important;
        gap: var(--ab-product-space-md) !important;
        align-items: center !important;
        padding: 1.1rem 1.25rem !important;
        border-top: 1px solid var(--ab-product-rule) !important;
        background: color-mix(in oklab, var(--ab-product-accent) 8%, var(--ab-product-surface)) !important;
      }

      body.ab-cart-enhanced #ab-cart-summary-inline {
        display: grid !important;
        gap: var(--ab-product-space-3xs) !important;
      }

      body.ab-cart-enhanced #ab-cart-summary-inline h3 {
        color: var(--ab-product-ink) !important;
        font-size: 1.05rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-area-bottom #ab-cart-summary-inline {
        grid-column: 1 !important;
        grid-row: 1 / span 2 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-area-bottom button,
      body.ab-cart-enhanced app-cart-information .cart-area-bottom a {
        width: 100% !important;
        min-height: 3.45rem !important;
        border-radius: var(--ab-product-radius-sm) !important;
        font: 800 1.08rem/1 var(--ab-product-heading-bold) !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-area-bottom > a {
        grid-column: 2 !important;
        grid-row: 1 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-area-bottom a[href*="/checkout"],
      body.ab-cart-enhanced app-cart-information .cart-area-bottom button:last-child {
        grid-column: 2 !important;
        grid-row: 2 !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        border: 0 !important;
        background: var(--ab-product-accent) !important;
        color: var(--ab-product-surface) !important;
        text-decoration: none !important;
        box-shadow: 0 0.75rem 1.4rem color-mix(in oklab, var(--ab-product-accent) 24%, transparent) !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-area-bottom a[href*="/checkout"]:hover,
      body.ab-cart-enhanced app-cart-information .cart-area-bottom button:last-child:hover {
        background: var(--ab-product-accent-dark) !important;
      }

      body.ab-cart-enhanced app-cart-information .section-right > * {
        margin: 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .section-right li {
        grid-template-columns: 2.4rem minmax(0, 1fr) !important;
        gap: var(--ab-product-space-xs) !important;
        padding: var(--ab-product-space-sm) !important;
      }

      body.ab-cart-enhanced #ab-cart-recent {
        width: min(100%, 78rem) !important;
        max-width: 78rem !important;
        margin: var(--ab-product-space-lg) auto 0 !important;
      }

      body.ab-cart-enhanced #ab-cart-recent .ab-cart-recent-grid {
        display: grid !important;
        grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
        gap: var(--ab-product-space-sm) !important;
        align-items: stretch !important;
      }

      body.ab-cart-enhanced #ab-cart-recent {
        padding: var(--ab-product-space-md) !important;
      }

      body.ab-cart-enhanced #ab-cart-recent h2 {
        margin: 0 0 var(--ab-product-space-sm) !important;
        padding-bottom: var(--ab-product-space-xs) !important;
        border-bottom: 1px solid var(--ab-product-rule) !important;
        color: var(--ab-product-ink) !important;
        font: 800 1.25rem/1.3 var(--ab-product-heading-bold) !important;
      }

      body.ab-cart-enhanced #ab-cart-recent .ab-cart-recent-card {
        display: grid !important;
        grid-template-rows: 10rem auto auto auto 2.75rem !important;
        gap: var(--ab-product-space-3xs) !important;
        min-width: 0 !important;
        min-height: 19rem !important;
        padding: var(--ab-product-space-sm) !important;
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: var(--ab-product-radius-sm) !important;
        background: var(--ab-product-surface) !important;
        box-shadow: none !important;
      }

      body.ab-cart-enhanced #ab-cart-recent .ab-cart-recent-card img {
        display: block !important;
        width: 100% !important;
        max-width: 7.5rem !important;
        height: 10rem !important;
        max-height: 10rem !important;
        margin: 0 auto !important;
        object-fit: contain !important;
      }

      body.ab-cart-enhanced #ab-cart-recent .ab-cart-recent-card h3,
      body.ab-cart-enhanced #ab-cart-recent .ab-cart-recent-card p {
        position: static !important;
        width: auto !important;
        margin: 0 !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
        white-space: nowrap !important;
      }

      body.ab-cart-enhanced #ab-cart-recent .ab-cart-recent-card h3 {
        color: var(--ab-product-ink) !important;
        font: 800 0.95rem/1.4 var(--ab-product-heading-bold) !important;
      }

      body.ab-cart-enhanced #ab-cart-recent .ab-cart-recent-card p {
        color: var(--ab-product-muted) !important;
        font-size: 0.8rem !important;
        line-height: 1.4 !important;
      }

      body.ab-cart-enhanced #ab-cart-recent .ab-cart-recent-card .ab-cart-recent-price {
        color: var(--ab-product-accent-dark) !important;
        font-size: 0.95rem !important;
        font-weight: 800 !important;
      }

      body.ab-cart-enhanced #ab-cart-recent .ab-native-cart-add {
        align-self: end !important;
        min-height: 2.75rem !important;
        margin: var(--ab-product-space-2xs) 0 0 !important;
      }

      body.ab-cart-enhanced #ab-cart-recent .ab-native-cart-add:hover,
      body.ab-cart-enhanced #ab-cart-recent .ab-native-cart-add:active {
        background: var(--ab-product-surface-muted) !important;
      }

      body.ab-cart-enhanced #ab-cart-recent .ab-native-cart-add:focus-visible {
        outline: 2px solid var(--ab-product-focus) !important;
        outline-offset: 1px !important;
      }

      body.ab-cart-enhanced #ab-cart-recent .ab-native-cart-add:disabled {
        cursor: not-allowed !important;
      }

      body.ab-cart-enhanced #ab-sticky-product-actions {
        display: none !important;
      }
    }

    @media (max-width: 1023px) {
      body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc {
        display: none !important;
      }
    }

    /* Hallmark · pre-emit critique: P5 H5 E4 S5 R5 V4 · contrast: pass · slop: pass · mobile: pass
     * Hallmark · macrostructure: Workbench · tone: quiet, utilitarian checkout · anchor hue: Amol forest green
     * Desktop checkout reset. Keep after the cart desktop reset so the compiled
     * checkout cannot fall back to the long mobile receipt/feed shape. */
    @media (min-width: 1024px) {
      body.ab-checkout-enhanced {
        background: var(--ab-product-paper-soft) !important;
      }

      body.ab-checkout-enhanced app-checkout .container {
        width: min(100%, 78rem) !important;
        max-width: 78rem !important;
        padding: 0 var(--ab-product-space-lg) 3.5rem !important;
      }

      body.ab-checkout-enhanced app-checkout .section-main {
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) minmax(19rem, 23rem) !important;
        gap: var(--ab-product-space-md) !important;
        align-items: start !important;
        width: 100% !important;
        max-width: none !important;
      }

      body.ab-checkout-enhanced app-checkout .section-left {
        grid-column: 1 !important;
        width: 100% !important;
        max-width: none !important;
      }

      body.ab-checkout-enhanced app-checkout .section-right {
        grid-column: 2 !important;
        display: grid !important;
        gap: var(--ab-product-space-sm) !important;
        width: 100% !important;
        max-width: none !important;
        position: sticky !important;
        top: var(--ab-product-space-sm) !important;
      }

      body.ab-checkout-enhanced app-checkout .section-left > .summery-area.summery-mbl {
        display: none !important;
      }

      body.ab-checkout-enhanced app-checkout .section-main:has(.section-right .cart-products-area) .section-left > .cart-products-area.summery-mbl {
        display: none !important;
      }

      body.ab-checkout-enhanced app-checkout .section-right,
      body.ab-checkout-enhanced app-checkout .section-right > * {
        visibility: visible !important;
        opacity: 1 !important;
      }

      body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc,
      body.ab-checkout-enhanced app-checkout .section-right .summery-area,
      body.ab-checkout-enhanced app-checkout .section-right > .cart-products-area,
      body.ab-checkout-enhanced app-checkout .section-right > .summery-area {
        display: block !important;
        width: 100% !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] {
        display: grid !important;
        grid-template-columns: 4.1rem minmax(0, 1fr) !important;
        gap: 0.7rem !important;
        align-items: start !important;
        padding: 0.75rem !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item .cart-product-img,
      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item .cart-product-img img,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] .cart-product-img,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] .cart-product-img img,
      body.ab-checkout-enhanced app-checkout .cart-products-list img {
        width: 4.1rem !important;
        max-width: 4.1rem !important;
        height: 5.35rem !important;
        max-height: 5.35rem !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item h4,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] h4 {
        font-size: 0.9rem !important;
        line-height: 1.32 !important;
      }

      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item p,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] p,
      body.ab-checkout-enhanced app-checkout .cart-products-list > .cart-product-item .cart-product-price,
      body.ab-checkout-enhanced app-checkout [data-ab-checkout-cart-row="true"] .cart-product-price {
        font-size: 0.78rem !important;
      }

      body.ab-checkout-enhanced app-checkout .section-right .cart-products-area.summery-pc .cart-products-list {
        max-height: 24rem !important;
      }

      body.ab-checkout-enhanced app-checkout .address-area,
      body.ab-checkout-enhanced app-checkout .delivery-address-area,
      body.ab-checkout-enhanced app-checkout .customer-info-area,
      body.ab-checkout-enhanced app-checkout .payment-method-area,
      body.ab-checkout-enhanced app-checkout .summery-area,
      body.ab-checkout-enhanced app-checkout .cart-products-area {
        border-color: color-mix(in oklab, var(--ab-product-rule) 82%, var(--ab-product-ink)) !important;
        border-radius: var(--ab-product-radius-sm) !important;
        box-shadow: 0 1rem 2.25rem var(--ab-product-shadow) !important;
      }

      body.ab-checkout-enhanced app-checkout .mat-radio-group,
      body.ab-checkout-enhanced app-checkout mat-radio-group {
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      }

      body.ab-checkout-enhanced app-checkout button[type="submit"],
      body.ab-checkout-enhanced app-checkout .order-btn button,
      body.ab-checkout-enhanced app-checkout .confirm-order-btn {
        width: 100% !important;
        min-height: 3.15rem !important;
        font-size: 1.02rem !important;
      }
    }

    @media (min-width: 768px) {
      body.ab-cart-enhanced #ab-cart-offer-progress {
        display: grid !important;
        grid-template-columns: 4rem minmax(0, 1fr) !important;
        grid-template-rows: auto auto auto !important;
        gap: var(--ab-product-space-2xs) var(--ab-product-space-sm) !important;
        padding: var(--ab-product-space-md) !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-progress > .ab-cart-offer-notebook-link {
        grid-column: 1 !important;
        grid-row: 1 / span 2 !important;
        width: 4rem !important;
        height: 5.25rem !important;
        margin: 0 !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-progress .ab-cart-offer-notebook {
        width: 4rem !important;
        height: 5.25rem !important;
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: var(--ab-product-radius-sm) !important;
        object-fit: contain !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-progress > p {
        grid-column: 2 !important;
        grid-row: 1 !important;
        align-self: end !important;
        width: auto !important;
        margin: 0 !important;
        color: var(--ab-product-ink) !important;
        font-size: 1rem !important;
        line-height: 1.5 !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-progress > .ab-cart-offer-bar {
        grid-column: 2 !important;
        grid-row: 2 !important;
        align-self: start !important;
        width: 100% !important;
        height: 0.45rem !important;
        margin: 0 !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-suggestions,
      body.ab-cart-enhanced app-cart-information .section-main > #ab-cart-offer-progress > #ab-cart-offer-suggestions {
        display: block !important;
        grid-column: 1 / -1 !important;
        grid-row: 3 !important;
        width: 100% !important;
        margin: var(--ab-product-space-xs) 0 0 !important;
        padding-top: var(--ab-product-space-sm) !important;
        border-top: 1px solid var(--ab-product-rule) !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-suggestions h2 {
        margin: 0 0 var(--ab-product-space-xs) !important;
        color: var(--ab-product-ink) !important;
        font: 800 1.05rem/1.35 var(--ab-product-heading-bold) !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-suggestions .ab-cart-offer-books {
        display: grid !important;
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: var(--ab-product-space-xs) !important;
        width: 100% !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-suggestions .ab-cart-offer-book {
        display: grid !important;
        grid-template-columns: 3rem minmax(0, 1fr) !important;
        grid-template-rows: 4rem 2.5rem !important;
        gap: var(--ab-product-space-2xs) var(--ab-product-space-xs) !important;
        align-items: center !important;
        min-width: 0 !important;
        padding: var(--ab-product-space-xs) !important;
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: var(--ab-product-radius-sm) !important;
        background: var(--ab-product-surface-muted) !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-suggestions .ab-cart-offer-book img {
        grid-column: 1 !important;
        grid-row: 1 !important;
        width: 3rem !important;
        height: 4rem !important;
        max-width: 3rem !important;
        max-height: 4rem !important;
        margin: 0 !important;
        border-radius: var(--ab-product-radius-sm) !important;
        object-fit: contain !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-suggestions .ab-cart-offer-book > a {
        grid-column: 1 !important;
        grid-row: 1 !important;
        display: block !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-suggestions .ab-cart-offer-book > div {
        grid-column: 2 !important;
        grid-row: 1 !important;
        min-width: 0 !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-suggestions .ab-cart-offer-book h3 {
        display: -webkit-box !important;
        margin: 0 0 var(--ab-product-space-3xs) !important;
        overflow: hidden !important;
        color: var(--ab-product-ink) !important;
        font: 700 0.84rem/1.35 var(--ab-product-heading) !important;
        white-space: normal !important;
        -webkit-box-orient: vertical !important;
        -webkit-line-clamp: 2 !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-suggestions .ab-cart-offer-book p {
        margin: 0 !important;
        color: var(--ab-product-accent-dark) !important;
        font-size: 0.88rem !important;
        font-weight: 800 !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-suggestions .ab-cart-offer-book .ab-native-cart-add {
        grid-column: 1 / -1 !important;
        grid-row: 2 !important;
        align-self: end !important;
        min-height: 2.5rem !important;
        margin: 0 !important;
        border: 1px solid var(--ab-product-accent) !important;
        border-radius: var(--ab-product-radius-sm) !important;
        background: var(--ab-product-surface) !important;
        color: var(--ab-product-accent-dark) !important;
        font: 700 0.82rem/1 var(--ab-product-heading) !important;
        white-space: nowrap !important;
      }

      body.ab-cart-enhanced #ab-cart-offer-all-books {
        display: inline-flex !important;
        grid-column: 1 / -1 !important;
        align-items: center !important;
        justify-content: flex-start !important;
        min-height: 2.25rem !important;
        margin: 0 !important;
        padding: 0 var(--ab-product-space-xs) !important;
        background: transparent !important;
        color: var(--ab-product-accent-dark) !important;
        font-size: 0.86rem !important;
        text-decoration: underline !important;
        text-underline-offset: 0.15rem !important;
      }
    }

    @media (max-width: 767px) {
      body.ab-cart-enhanced #ab-cart-offer-suggestions .ab-cart-offer-book .ab-native-cart-add,
      body.ab-cart-enhanced app-related-products.ab-cart-popular .swiper-slide > .ab-native-cart-add {
        min-height: 2.9rem !important;
        padding: 0 var(--ab-product-space-xs) !important;
        border-width: 1.5px !important;
        font-size: 0.96rem !important;
        pointer-events: auto !important;
        touch-action: manipulation !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item {
        padding: 0.85rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-card-main {
        grid-template-columns: 5rem minmax(0, 1fr) !important;
        gap: 0.7rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-img,
      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-img img {
        width: 5rem !important;
        max-width: 5rem !important;
        height: 6.6rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-body {
        grid-template-columns: minmax(0, 1fr) auto !important;
        gap: 0.45rem 0.55rem !important;
        align-items: end !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-text-info {
        position: relative !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-text-info ul {
        position: static !important;
        margin: 0.35rem 0 0 !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-text-info h3 {
        font-size: 0.98rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-text-info p {
        font-size: 0.82rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .quantity {
        grid-template-columns: 2.7rem 3rem 2.7rem !important;
        border-radius: 0.45rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .quantity button,
      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .quantity input {
        min-height: 2.75rem !important;
        height: 2.75rem !important;
        font-size: 1.05rem !important;
      }

      body.ab-cart-enhanced app-cart-information .cart-card.ab-live-cart-page-item .cart-price-area h3 {
        font-size: 1.05rem !important;
      }
    }

    body.ab-cart-enhanced app-related-products.ab-cart-popular,
    body.ab-cart-enhanced app-related-products.ab-cart-popular .kids-book,
    body.ab-cart-enhanced app-related-products.ab-cart-popular .kids-book-contents {
      display: block !important;
    }

    body.ab-cart-enhanced app-related-products.ab-cart-popular .ab-cart-popular-price {
      display: flex !important;
      flex-wrap: wrap !important;
      align-items: center !important;
      justify-content: center !important;
      gap: 0.2rem 0.35rem !important;
    }

    body.ab-cart-enhanced app-related-products.ab-cart-popular .ab-cart-popular-price .current-price {
      color: var(--ab-product-accent-dark) !important;
      font-weight: 800 !important;
    }

    body.ab-cart-enhanced app-related-products.ab-cart-popular .ab-cart-popular-price .old-price {
      color: var(--ab-product-muted) !important;
      font-size: 0.82em !important;
    }

    body.ab-cart-enhanced app-related-products.ab-cart-popular .ab-cart-popular-price .discount-percent {
      color: var(--ab-product-discount) !important;
      font-size: 0.78em !important;
      font-weight: 800 !important;
    }

    @media (min-width: 1024px) {
      body.ab-cart-enhanced app-related-products.ab-cart-popular {
        display: none !important;
      }
    }

    @media (min-width: 768px) {
      body.ab-cart-enhanced app-related-products.ab-cart-popular .swiper-slide {
        display: flex !important;
        flex-direction: column !important;
        height: auto !important;
      }

      body.ab-cart-enhanced app-related-products.ab-cart-popular .swiper-slide > .ab-native-cart-add {
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        width: 100% !important;
        min-height: 2.5rem !important;
        margin: var(--ab-product-space-xs) 0 0 !important;
        padding: 0 var(--ab-product-space-xs) !important;
        border: 1px solid var(--ab-product-accent) !important;
        border-radius: var(--ab-product-radius-sm) !important;
        background: var(--ab-product-accent) !important;
        color: var(--ab-product-surface) !important;
        cursor: pointer !important;
        font: 700 0.82rem/1 var(--ab-product-heading) !important;
        white-space: nowrap !important;
      }

      body.ab-cart-enhanced app-related-products.ab-cart-popular .swiper-slide > .ab-native-cart-add:hover,
      body.ab-cart-enhanced app-related-products.ab-cart-popular .swiper-slide > .ab-native-cart-add:active {
        background: var(--ab-product-accent-dark) !important;
      }

      body.ab-cart-enhanced app-related-products.ab-cart-popular .swiper-slide > .ab-native-cart-add:focus-visible {
        outline: 2px solid var(--ab-product-focus) !important;
        outline-offset: 1px !important;
      }

      body.ab-cart-enhanced app-related-products.ab-cart-popular .swiper-slide > .ab-native-cart-add:disabled {
        cursor: not-allowed !important;
        opacity: 0.62 !important;
      }
    }

    /* Hallmark · component: mobile offer list · genre: editorial commerce · theme: existing Amol storefront
     * state: static stacked list · contrast: inherited pass (46–50)
     * pre-emit critique: P5 H5 E5 S5 R5 V5
     */
    @media (max-width: 767px) {
      app-offers app-special-package .special-packages-main.carousel swiper {
        height: auto !important;
      }

      app-offers app-special-package .special-packages-main.carousel .swiper-wrapper {
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) !important;
        gap: var(--ab-product-space-sm) !important;
        height: auto !important;
        transform: none !important;
        transition: none !important;
      }

      app-offers app-special-package .special-packages-main.carousel .swiper-slide {
        width: 100% !important;
        height: auto !important;
        margin: 0 !important;
        transform: none !important;
      }

      app-offers app-special-package .special-packages-main.carousel .swiper-slide-duplicate,
      app-offers app-special-package .special-packages-main.carousel .swiper-button-prev,
      app-offers app-special-package .special-packages-main.carousel .swiper-button-next,
      app-offers app-special-package .special-packages-main.carousel .swiper-pagination {
        display: none !important;
      }
    }

    @keyframes ab-cart-row-in {
      from { opacity: 0; transform: translateY(-0.45rem); }
      to { opacity: 1; transform: translateY(0); }
    }

    @media (max-width: 359px) {
      #\${ROOT_ID} .ab-product-grid { grid-auto-columns: minmax(8.5rem, 47%); }
      #\${ROOT_ID} .ab-product-name { font-size: 0.9rem; }
      #\${ROOT_ID} .ab-product-author { font-size: 0.74rem; }
    }

    @media (prefers-reduced-motion: reduce) {
      #\${ROOT_ID} .ab-product-card { transition-duration: 0ms; }
    }

    /* Desktop add-to-cart feedback (768px and wider). The phone popup above is
     * styled only for 767px and narrower; this gives desktop the same popup in
     * place of the old green toast, plus a short bump on the header cart. */
    @media (min-width: 768px) {
      #amol-cart-toast { display: none !important; }

      #ab-added-cart-modal {
        position: fixed;
        z-index: 10060;
        inset: 0;
        display: grid;
        place-items: center;
        padding: 2rem;
        background: rgb(0 0 0 / 0.48);
        animation: ab-added-cart-backdrop-in 180ms ease-out both;
      }

      #ab-added-cart-modal .ab-added-cart-panel {
        width: min(100%, 31rem);
        max-height: min(86vh, 40rem);
        overflow: auto;
        border-radius: 0.6rem;
        background: #fff;
        color: #2f3438;
        box-shadow: 0 1.5rem 4rem rgb(0 0 0 / 0.26);
      }

      #ab-added-cart-modal.ab-added-cart-enter .ab-added-cart-panel {
        animation: ab-added-cart-panel-in 240ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
      }

      #ab-added-cart-modal .ab-added-cart-head {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 2.5rem;
        align-items: center;
        gap: 0.75rem;
        padding: 1.1rem 1.1rem 1rem 1.5rem;
        border-bottom: 1px solid #eef0f2;
      }

      #ab-added-cart-modal .ab-added-cart-title {
        margin: 0;
        color: #26292c;
        font: 800 1.2rem/1.4 var(--ab-product-heading-bold);
      }

      #ab-added-cart-modal .ab-added-cart-check {
        display: inline-grid;
        width: 1.35rem;
        height: 1.35rem;
        place-items: center;
        margin-inline-start: 0.25rem;
        border: 2px solid #31c45d;
        border-radius: 999px;
        color: #31c45d;
        font: 900 0.9rem/1 var(--ab-product-number);
        vertical-align: -0.1rem;
      }

      #ab-added-cart-modal .ab-added-cart-close {
        display: grid;
        width: 2.5rem;
        height: 2.5rem;
        place-items: center;
        padding: 0;
        border: 0;
        border-radius: 999px;
        background: transparent;
        color: #72777d;
        font-size: 1.8rem;
        line-height: 1;
        cursor: pointer;
        transition: background-color 120ms ease, color 120ms ease;
      }

      #ab-added-cart-modal .ab-added-cart-close:hover {
        background: #f1f3f4;
        color: #2f3438;
      }

      #ab-added-cart-modal .ab-added-cart-body {
        padding: 1.25rem 1.5rem 1.5rem;
      }

      #ab-added-cart-modal .ab-added-cart-summary {
        padding: 1.1rem 1.25rem 1.25rem;
        border-radius: 0.4rem;
        background: #f7f7f7;
        text-align: center;
      }

      #ab-added-cart-modal .ab-added-cart-summary p {
        margin: 0 0 0.35rem;
        color: #33383d;
        font: 800 1.05rem/1.35 var(--ab-product-number);
      }

      #ab-added-cart-modal .ab-added-cart-actions {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 0.75rem;
        margin-top: 1rem;
      }

      #ab-added-cart-modal .ab-added-cart-actions button {
        min-height: 3rem;
        border: 1px solid #08a5dd;
        border-radius: 0.3rem;
        background: #fff;
        color: #099bd0;
        font: 800 1rem/1.3 var(--ab-product-heading-bold);
        cursor: pointer;
        transition: background-color 120ms ease, border-color 120ms ease;
      }

      #ab-added-cart-modal .ab-added-cart-actions button:hover { background: #effaff; }

      #ab-added-cart-modal .ab-added-cart-actions .ab-added-cart-go {
        background: #0aa1d6;
        color: #fff;
      }

      #ab-added-cart-modal .ab-added-cart-actions .ab-added-cart-go:hover {
        border-color: #0890c0;
        background: #0890c0;
      }

      #ab-added-cart-modal button:focus-visible {
        outline: 3px solid rgb(10 161 214 / 0.45);
        outline-offset: 2px;
      }

      app-header li.menu-cart.ab-cart-bump .header-action-icon img {
        animation: ab-desktop-cart-bump 640ms cubic-bezier(0.3, 0.7, 0.4, 1) 1;
        transform-origin: 50% 80%;
      }

      app-header li.menu-cart.ab-cart-bump .cart-quantity {
        animation: ab-desktop-cart-count 560ms cubic-bezier(0.3, 0.7, 0.4, 1) 1;
      }

      /* Header scrolled away: a small cart chip drops in at the same corner. */
      #ab-desktop-cart-chip {
        position: fixed;
        z-index: 10070;
        top: 0.9rem;
        right: 1.5rem;
        display: flex;
        align-items: center;
        gap: 0.55rem;
        padding: 0.4rem 0.95rem 0.4rem 0.6rem;
        border: 1px solid #e3e7ea;
        border-radius: 999px;
        background: #fff;
        color: #1f2a24;
        font: 700 0.95rem/1.2 var(--ab-product-heading-bold);
        text-decoration: none;
        box-shadow: 0 0.6rem 1.6rem rgb(0 0 0 / 0.18);
        opacity: 0;
        visibility: hidden;
        transform: translateY(calc(-100% - 1.2rem));
        transition: transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 180ms ease, visibility 0s linear 220ms;
      }

      #ab-desktop-cart-chip.is-visible {
        opacity: 1;
        visibility: visible;
        transform: none;
        transition: transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 180ms ease, visibility 0s;
      }

      #ab-desktop-cart-chip:hover { border-color: #cfd6db; }

      #ab-desktop-cart-chip:focus-visible {
        outline: 3px solid rgb(18 146 69 / 0.4);
        outline-offset: 2px;
      }

      #ab-desktop-cart-chip .ab-desktop-cart-chip-icon {
        display: grid;
        width: 1.9rem;
        height: 1.9rem;
        place-items: center;
      }

      #ab-desktop-cart-chip .ab-desktop-cart-chip-svg {
        display: block;
        width: 1.3rem;
        height: 1.3rem;
      }

      #ab-desktop-cart-chip .ab-desktop-cart-chip-icon img {
        display: block;
        width: 1.55rem;
        height: auto;
      }

      #ab-desktop-cart-chip .ab-desktop-cart-chip-count {
        display: grid;
        min-width: 1.4rem;
        height: 1.4rem;
        place-items: center;
        padding: 0 0.3rem;
        border-radius: 999px;
        background: #c82027;
        color: #fff;
        font: 700 0.78rem/1 var(--ab-product-number);
      }

      #ab-desktop-cart-chip .ab-desktop-cart-chip-count:empty { display: none; }

      #ab-desktop-cart-chip.ab-cart-bump .ab-desktop-cart-chip-icon img {
        animation: ab-desktop-cart-bump 640ms cubic-bezier(0.3, 0.7, 0.4, 1) 1;
        transform-origin: 50% 80%;
      }

      #ab-desktop-cart-chip.ab-cart-bump .ab-desktop-cart-chip-count {
        animation: ab-desktop-cart-count 560ms cubic-bezier(0.3, 0.7, 0.4, 1) 1;
      }

      .ab-cart-fly {
        position: fixed;
        z-index: 10080;
        margin: 0;
        border-radius: 0.3rem;
        object-fit: cover;
        box-shadow: 0 0.6rem 1.4rem rgb(0 0 0 / 0.25);
        pointer-events: none;
        will-change: transform, opacity;
      }
    }

    @keyframes ab-added-cart-backdrop-in {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @keyframes ab-added-cart-panel-in {
      from { opacity: 0; transform: translateY(0.75rem) scale(0.97); }
      to { opacity: 1; transform: none; }
    }

    @keyframes ab-desktop-cart-bump {
      0% { transform: none; }
      30% { transform: translateY(-0.3rem) scale(1.16) rotate(-7deg); }
      55% { transform: translateY(0) scale(0.95) rotate(4deg); }
      78% { transform: scale(1.04) rotate(-1deg); }
      100% { transform: none; }
    }

    @keyframes ab-desktop-cart-count {
      0% { transform: scale(1); }
      35% { transform: scale(1.45); }
      100% { transform: scale(1); }
    }

    /* Hallmark · Workbench · Amol green / existing Bengali type · P5 H5 E4 S5 R5 V4.
       One cart header, a quiet receipt, and two distinct desktop checkout actions. */
    @media (min-width: 768px) {
      body.ab-cart-enhanced app-cart-information .section-main:not(:has(> #ab-cart-offer-progress)) > .section-left { grid-row: 1 !important; }
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer #ab-cart-summary-inline .select-items-right { text-align: left !important; }

      body.ab-cart-enhanced app-cart-information .section-main > .section-left {
        border: 1px solid var(--ab-product-rule) !important;
        border-radius: 12px !important;
        background: var(--ab-product-surface) !important;
        box-shadow: 0 8px 24px rgb(20 55 35 / 6%) !important;
        overflow: hidden !important;
      }
      body.ab-cart-enhanced app-cart-information .section-left > .select-items-area {
        display: flex !important;
        margin: 0 !important;
        padding: 18px 24px !important;
        border: 0 !important;
        border-bottom: 1px solid var(--ab-product-rule) !important;
        background: var(--ab-product-surface) !important;
      }
      body.ab-cart-enhanced app-cart-information .section-left > .select-items-area h3 {
        margin: 0 !important;
        color: var(--ab-product-ink) !important;
        font: 600 20px/1.4 var(--ab-product-heading) !important;
      }
      body.ab-cart-enhanced app-cart-information .section-left > .select-items-area .select-items-right,
      body.ab-cart-enhanced app-cart-information .cart-area > .select-items-area { display: none !important; }
      body.ab-cart-enhanced app-cart-information .cart-area {
        margin: 0 !important; border: 0 !important; border-radius: 0 !important;
        background: var(--ab-product-surface) !important; box-shadow: none !important;
      }
      body.ab-cart-enhanced app-cart-information .cart-area-main { padding: 0 !important; }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) {
        min-height: 0 !important; margin: 0 !important; padding: 24px !important;
        background: var(--ab-product-surface) !important;
        border: 0 !important; border-bottom: 1px solid var(--ab-product-rule) !important;
        border-radius: 0 !important; box-shadow: none !important;
      }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .cart-card-main {
        display: grid !important; grid-template-columns: 84px minmax(0,1fr) !important;
        align-items: center !important; gap: 20px !important;
      }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .cart-img {
        width: 84px !important; min-width: 84px !important; height: 112px !important;
      }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .cart-img img {
        width: 100% !important; height: 100% !important; max-height: 112px !important;
        object-fit: contain !important; border-radius: 4px !important;
      }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .cart-body {
        display: grid !important; grid-template-columns: minmax(0,1fr) 132px !important;
        grid-template-rows: auto auto !important; align-items: center !important;
        gap: 14px 20px !important; min-width: 0 !important;
      }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .cart-text-info { grid-column: 1 !important; grid-row: 1 / span 2 !important; }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .cart-text-info h3 { margin: 0 0 4px !important; font: 600 20px/1.4 var(--ab-product-heading) !important; }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .cart-text-info p { margin: 0 0 10px !important; color: var(--ab-product-muted) !important; font-size: 15px !important; }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .cart-product-price {
        display: flex !important; align-items: center !important; flex-wrap: wrap !important;
        gap: 6px 10px !important; margin: 0 !important; font-size: 17px !important; width: auto !important; position: static !important;
      }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .cart-product-price .current-price { color: var(--ab-product-accent-dark) !important; font-weight: 700 !important; }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .cart-product-price .old-price { color: var(--ab-product-muted) !important; font-size: 14px !important; font-weight: 400 !important; }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .cart-product-price .discount-percent { color: var(--ab-product-accent-dark) !important; background: var(--ab-product-surface-muted) !important; padding: 2px 7px !important; border-radius: 4px !important; font-size: 13px !important; }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .cart-text-info ul { margin: 10px 0 0 !important; }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .quantity-area { grid-column: 2 !important; grid-row: 1 !important; justify-self: end !important; width: 132px !important; position: static !important; inset: auto !important; transform: none !important; }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .quantity { display: flex !important; width: 132px !important; padding: 0 !important; border-radius: 7px !important; background: var(--ab-product-surface) !important; overflow: hidden !important; }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .quantity button,
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .quantity input { width: 44px !important; min-width: 0 !important; height: 40px !important; padding: 0 !important; border: 0 !important; box-shadow: none !important; font-size: 16px !important; }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .cart-price-area { grid-column: 2 !important; grid-row: 2 !important; width: auto !important; min-width: 0 !important; justify-self: end !important; }
      body.ab-cart-enhanced app-cart-information .cart-card:is(.ab-live-cart-page-item,.ab-native-cart-row,.ab-cart-gift-row) .cart-price-area h3 { margin: 0 !important; font-size: 21px !important; color: var(--ab-product-accent-dark) !important; }
      body.ab-cart-enhanced app-cart-information .cart-card.ab-cart-gift-row { padding-block: 16px !important; background: var(--ab-product-surface-muted) !important; }
      body.ab-cart-enhanced app-cart-information .cart-card.ab-cart-gift-row .cart-card-main { grid-template-columns: 52px minmax(0,1fr) !important; }
      body.ab-cart-enhanced app-cart-information .cart-card.ab-cart-gift-row .cart-img { width: 52px !important; min-width: 52px !important; height: 68px !important; }
      body.ab-cart-enhanced app-cart-information .cart-card.ab-cart-gift-row .cart-text-info h3 { font-size: 17px !important; }
      body.ab-cart-enhanced app-cart-information .cart-card.ab-cart-gift-row .cart-text-info p { margin: 4px 0 0 !important; color: var(--ab-product-accent-dark) !important; font-size: 14px !important; }
      body.ab-cart-enhanced app-cart-information .cart-card.ab-cart-gift-row .cart-product-price { display: none !important; }
      body.ab-cart-enhanced app-cart-information .cart-card.ab-cart-gift-row .cart-price-area { grid-row: 1 / span 2 !important; align-self: center !important; }
      body.ab-cart-enhanced app-cart-information .cart-card.ab-cart-gift-row .cart-price-area h3 { display: none !important; }
      body.ab-cart-enhanced app-cart-information .cart-card.ab-cart-gift-row .cart-price-area::after { content: 'ফ্রি'; display: inline-block; padding: 4px 10px; border: 1px solid var(--ab-product-rule); border-radius: 5px; color: var(--ab-product-accent-dark); background: var(--ab-product-surface); font: 600 14px/1.5 var(--ab-product-heading); }
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer {
        display: grid !important; grid-template-columns: minmax(0,1fr) auto !important;
        gap: 18px 16px !important; padding: 24px !important; border: 0 !important;
        background: var(--ab-product-surface) !important;
      }
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer > ul,
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer > p,
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer #ab-cart-summary-inline .select-items-left { display: none !important; }
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer #ab-cart-summary-inline {
        display: block !important; grid-column: 1 !important; grid-row: 1 !important;
        margin: 0 !important; padding: 0 !important; border: 0 !important; background: transparent !important;
      }
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer #ab-cart-summary-inline h3 { margin: 0 !important; color: var(--ab-product-ink) !important; font: 600 21px/1.4 var(--ab-product-heading) !important; }
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer > [data-ab-cart-continue] {
        grid-column: 2 !important; grid-row: 1 !important; width: auto !important;
        min-height: 32px !important; margin: 0 !important; padding: 0 !important; border: 0 !important;
        color: var(--ab-product-accent-dark) !important; background: transparent !important;
        box-shadow: none !important; font: 500 15px/1.4 var(--ab-product-heading) !important; text-decoration: underline !important; text-underline-offset: 4px !important;
      }
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer > .ab-gift-cart-caption { grid-column: 1 / -1 !important; grid-row: 2 !important; margin: 0 !important; padding-top: 16px !important; border-top: 1px solid var(--ab-product-rule) !important; font-size: 15px !important; text-align: left !important; }
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer > .ab-gift-cart-buttons { grid-column: 1 / -1 !important; grid-row: 3 !important; display: grid !important; grid-template-columns: minmax(130px,1fr) minmax(0,1.7fr) !important; gap: 12px !important; width: 100% !important; margin: 0 !important; }
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer .ab-gift-cart-buttons > .ab-gift-start,
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer .ab-gift-cart-buttons > button.order { grid-area: auto !important; width: 100% !important; min-width: 0 !important; min-height: 50px !important; margin: 0 !important; padding: 12px !important; border-radius: 7px !important; font: 600 17px/1.4 var(--ab-product-heading) !important; box-shadow: none !important; }
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer .ab-gift-cart-buttons > .ab-gift-start { border: 1px solid var(--ab-gift-purple) !important; background: var(--ab-product-surface) !important; color: var(--ab-gift-purple) !important; }
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer .ab-gift-cart-buttons > button.order { border: 1px solid var(--ab-product-accent-dark) !important; background: var(--ab-product-accent-dark) !important; color: var(--ab-product-surface) !important; }
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer .ab-gift-cart-buttons > .ab-gift-start:hover { background: var(--ab-gift-pink) !important; }
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer .ab-gift-cart-buttons > button.order:hover { background: var(--ab-product-accent) !important; }
      body.ab-cart-enhanced app-cart-information .cart-area-bottom.ab-gift-cart-footer :is(a,button):focus-visible { outline: 2px solid var(--ab-product-accent-dark) !important; outline-offset: 3px !important; }
    }

    @media (min-width: 768px) and (prefers-reduced-motion: reduce) {
      #ab-added-cart-modal,
      #ab-added-cart-modal .ab-added-cart-panel,
      #ab-desktop-cart-chip,
      #ab-desktop-cart-chip *,
      app-header li.menu-cart.ab-cart-bump .header-action-icon img,
      app-header li.menu-cart.ab-cart-bump .cart-quantity {
        animation: none !important;
        transition: none !important;
      }
    }
  \`;

  function installStyle() {
    var style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      document.head.appendChild(style);
    }
    if (style.textContent !== css) {
      style.textContent = css;
    }
  }

  // Install layout rules before Angular's async data arrives, not after the
  // mutation debounce paints an intermediate native layout.
  installStyle();

  function isProductPage() {
    return location.pathname.indexOf('/product-details/') !== -1 ||
      location.pathname.indexOf('/product-detail/') !== -1;
  }

  function getSlug() {
    var parts = location.pathname.split('/').filter(Boolean);
    if (!parts.length) return '';
    try { return decodeURIComponent(parts[parts.length - 1]); } catch (_) { return parts[parts.length - 1]; }
  }

  // A slug in a storefront path. encodeURIComponent leaves ( and ) alone, and the storefront's router
  // reads them as route syntax: "…-(রহ.)" authors and "(SA)" books opened a blank page (owner,
  // 2026-11-13). Written as %28 / %29 they open normally.
  function routePart(value) {
    return encodeURIComponent(String(value || '')).split('(').join('%28').split(')').join('%29');
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeRichHtml(value) {
    var template = document.createElement('template');
    template.innerHTML = String(value || '');
    template.content.querySelectorAll('script,style,iframe,object,embed,form,input,button,textarea,select').forEach(function (node) {
      node.remove();
    });
    template.content.querySelectorAll('*').forEach(function (node) {
      Array.prototype.slice.call(node.attributes || []).forEach(function (attribute) {
        var name = attribute.name.toLowerCase();
        var val = String(attribute.value || '').trim().toLowerCase();
        if (name.indexOf('on') === 0 || name === 'style' || (name === 'href' && val.indexOf('javascript:') === 0)) {
          node.removeAttribute(attribute.name);
        }
      });
    });
    return template.innerHTML;
  }

  function plainText(value) {
    var box = document.createElement('div');
    box.innerHTML = String(value || '');
    return (box.textContent || '').replace(/\\s+/g, ' ').trim();
  }

  function fetchJson(path, options, baseUrl) {
    var url = (baseUrl || API_BASE) + path;
    options = options || {};
    if (typeof fetch === 'function') {
      return fetch(url, Object.assign({ credentials: 'omit' }, options))
        .then(function (response) {
          if (!response.ok) return null;
          return response.json();
        })
        .catch(function () { return null; });
    }
    return new Promise(function (resolve) {
      try {
        var xhr = new XMLHttpRequest();
        xhr.open(options.method || 'GET', url, true);
        var headers = options.headers || {};
        Object.keys(headers).forEach(function (name) {
          xhr.setRequestHeader(name, headers[name]);
        });
        xhr.onreadystatechange = function () {
          if (xhr.readyState !== 4) return;
          if (xhr.status < 200 || xhr.status >= 300) return resolve(null);
          try { resolve(JSON.parse(xhr.responseText)); } catch (_) { resolve(null); }
        };
        xhr.onerror = function () { resolve(null); };
        xhr.send(options.body || null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  function fetchJsonWithRetry(path, options, baseUrl, attempt) {
    attempt = attempt || 0;
    return fetchJson(path, options, baseUrl).then(function (result) {
      if (result || attempt >= SHELF_RETRY_DELAYS_MS.length) return result;
      return new Promise(function (resolve) {
        window.setTimeout(resolve, SHELF_RETRY_DELAYS_MS[attempt]);
      }).then(function () {
        return fetchJsonWithRetry(path, options, baseUrl, attempt + 1);
      });
    });
  }

  function normalizeCartOfferConfig(config) {
    if (!config) return null;
    config.giftMinAmount = Math.max(0, Number(config.giftMinAmount) || 0);
    return config;
  }

  function cartGiftEligibleItems(items) {
    // These three Dua campaign editions never contribute to a notebook offer.
    var excluded = ['699306ee0d6f5e6e26335390', '699309020d6f5e6e263353ea', '69d4b8c8f87b62b239b68b19'];
    return (items || []).filter(function (item) {
      return item.collectionSource !== 'abdullah-jahangir' && item.collectionSource !== 'poro-series' && excluded.indexOf(cartPageProductId(item)) === -1;
    });
  }

  function cartHasBookGift(items, products) {
    if (!cartOfferConfig || !cartOfferConfig.giftEnabled) return false;
    var offers = (cartOfferConfig.giftBookOffers || []).slice();
    if (cartOfferConfig.giftBuyXProductSlug && cartOfferConfig.giftBuyXQty) {
      offers.push({ bookSlug: cartOfferConfig.giftBuyXProductSlug, quantity: cartOfferConfig.giftBuyXQty, enabled: true });
    }
    return offers.some(function (offer) {
      if (!offer.enabled || !(Number(offer.quantity) >= 1)) return false;
      var quantity = cartGiftEligibleItems(items).reduce(function (sum, item) {
        if (item && (item.specialPackage || item.collectionSource === 'abdullah-jahangir')) return sum;
        var product = (products || []).find(function (p) { return String(p._id) === cartPageProductId(item); });
        var slug = product && product.slug || item.slug || item.product && item.product.slug;
        return slug === offer.bookSlug ? sum + Math.max(1, Number(item.selectedQty || item.quantity) || 1) : sum;
      }, 0);
      return quantity >= Number(offer.quantity);
    });
  }

  function imageUrl(value, fallback) {
    var image = String(value || '').trim();
    if (!image) return fallback || '/assets/images/avatar/user_low.png';
    if (image.indexOf('https://') === 0 || image.indexOf('http://') === 0) return image;
    return 'https://apisub.amolbooks.com' + (image.charAt(0) === '/' ? '' : '/') + image;
  }

  function notebookImageUrl(notebook) {
    var name = String(notebook && (notebook.name || notebook.nameEn || notebook.slug) || '').trim();
    if (/amol\\s*notebook/i.test(name)) return NOTEBOOK_FALLBACK_IMAGE;
    var image = String(notebook && (notebook.image || Array.isArray(notebook.images) && notebook.images[0]) || '').trim();
    if (!image || /avatar|placeholder|dummy|no-image|user_low|test\\.png/i.test(image)) return NOTEBOOK_FALLBACK_IMAGE;
    return imageUrl(image, NOTEBOOK_FALLBACK_IMAGE);
  }

  function finalPrice(product) {
    var explicit = Number(product && product.afterDiscountPrice);
    if (explicit > 0) return explicit;
    var sale = Math.max(0, Number(product && product.salePrice) || 0);
    var discount = Math.max(0, Number(product && product.discountAmount) || 0);
    var type = Number(product && product.discountType) || 0;
    if (type === 1) return Math.max(0, Math.floor(sale - sale * discount / 100));
    if (type === 2) return Math.max(0, Math.floor(sale - discount));
    return sale;
  }

  function discountPercent(product) {
    var sale = Math.max(0, Number(product && product.salePrice) || 0);
    var price = finalPrice(product);
    if (!sale || price >= sale) return 0;
    return Math.max(1, Math.min(99, Math.round((sale - price) * 100 / sale)));
  }

  function productPriceHtml(product) {
    var price = finalPrice(product);
    var sale = Math.max(0, Number(product && product.salePrice) || 0);
    var discount = discountPercent(product);
    return '<span class="current-price">' + escapeHtml(money(price)) + '</span>' +
      (sale > price ? '<span class="old-price"><s>' + escapeHtml(money(sale)) + '</s></span><span class="discount-percent">(' + escapeHtml(String(discount)) + '% ছাড়)</span>' : '');
  }

  function money(value) {
    return '৳' + Math.round(Number(value) || 0).toLocaleString('en-US');
  }

  function firstName(value) {
    if (Array.isArray(value)) return value.map(firstName).filter(Boolean).join(', ');
    if (value && typeof value === 'object') return value.name || value.title || '';
    return String(value || '').trim();
  }

  function firstCategoryName(product) {
    var categories = Array.isArray(product && product.category) ? product.category : [];
    return firstName(categories[0] || product && product.category || product && product.subCategory);
  }

  function languageCode(value) {
    var language = firstName(value);
    if (!language) return '';
    if (/bangla|bengali|বাংলা/i.test(language)) return 'BN';
    if (/english|ইংরেজ/i.test(language)) return 'EN';
    return language.slice(0, 2).toUpperCase();
  }

  function countryCode(value) {
    var country = String(value || '').trim();
    if (!country) return '';
    if (/bangladesh|বাংলাদেশ/i.test(country)) return 'BD';
    return country.slice(0, 2).toUpperCase();
  }

  function publicationYear(product) {
    var edition = String(product && product.edition || '').match(/(?:19|20)\\d{2}/);
    if (edition) return edition[0];
    var published = product && (product.publishedDate || product.publicationDate);
    if (!published) return '';
    var date = new Date(published);
    return Number.isFinite(date.getTime()) ? String(date.getFullYear()) : '';
  }

  function cartStorageKey() {
    /* The compiled storefront loaded by this local build uses this exact
       cased key. A prior bridge wrote uppercase ALAMBOOKS entries, splitting
       the injected cart from the native cart and checkout. Merge that stale
       key once into the native cart key, then remove it. */
    var storefrontKey = 'Amolbooks_USER_CART_1';
    var legacyKey = 'ALAMBOOKS_USER_CART_1';
    if (isLocalPreviewHost()) {
      var localKey = 'Amolbooks_LOCAL_USER_CART_1';
      var localItems = [];
      var tabItems = [];
      var sourceItems = [];
      var localSaved = null;
      try {
        localSaved = localStorage.getItem(localKey);
        localItems = JSON.parse(localSaved || '[]') || [];
      } catch (_) { localItems = []; }
      /* Angular's own cart controls (drawer, checkout stepper/trash) write only
         the native key. Right after such a tap, adopt that write instead of
         restoring the stale local copy over it. */
      if (Date.now() - localCartControlTapAt < LOCAL_CART_ADOPT_MS) {
        var nativeItems = null;
        try { nativeItems = JSON.parse(localStorage.getItem(storefrontKey) || 'null'); } catch (_) { nativeItems = null; }
        if (Array.isArray(nativeItems) && cartItemsSignature(nativeItems) !== cartItemsSignature(localItems)) {
          localStorage.setItem(localKey, JSON.stringify(nativeItems));
          setTabCartItems(nativeItems);
          return localKey;
        }
      }
      if (Array.isArray(localItems) && localItems.length) {
        localStorage.setItem(storefrontKey, JSON.stringify(localItems));
        setTabCartItems(localItems);
        return localKey;
      }
      /* A saved empty cart means its last book was removed, here or in another
         tab. Only a missing key (storage wiped) restores this tab's copy; an
         older copy in another tab must not bring the book back. */
      tabItems = localSaved === null ? tabCartItems() : [];
      if (localSaved !== null && tabCartItems().length) setTabCartItems([]);
      if (tabItems.length) {
        localStorage.setItem(localKey, JSON.stringify(tabItems));
        localStorage.setItem(storefrontKey, JSON.stringify(tabItems));
        return localKey;
      }
      try { sourceItems = JSON.parse(localStorage.getItem(storefrontKey) || localStorage.getItem(legacyKey) || '[]') || []; } catch (_) { sourceItems = []; }
      if (Array.isArray(sourceItems) && sourceItems.length) {
        localStorage.setItem(localKey, JSON.stringify(sourceItems));
        localStorage.setItem(storefrontKey, JSON.stringify(sourceItems));
        setTabCartItems(sourceItems);
      }
      return localKey;
    }
    if (cartMigrationScheduled) return storefrontKey;
    var legacyItems = [];
    var storefrontItems = [];
    try { legacyItems = JSON.parse(localStorage.getItem(legacyKey) || '[]') || []; } catch (_) { legacyItems = []; }
    if (!Array.isArray(legacyItems) || !legacyItems.length) return storefrontKey;
    try { storefrontItems = JSON.parse(localStorage.getItem(storefrontKey) || '[]') || []; } catch (_) { storefrontItems = []; }
    if (!Array.isArray(storefrontItems)) storefrontItems = [];
    legacyItems.forEach(function (legacyItem) {
      if (!legacyItem) return;
      var legacyProduct = String(legacyItem.product || '');
      var legacyPackage = String(legacyItem.specialPackage || '');
      var match = storefrontItems.find(function (item) {
        return item && String(item.product || '') === legacyProduct &&
          String(item.specialPackage || '') === legacyPackage &&
          String(item.selectedVariation || '') === String(legacyItem.selectedVariation || '');
      });
      if (!match) storefrontItems.push(legacyItem);
      else match.selectedQty = Math.max(Number(match.selectedQty) || 1, Number(legacyItem.selectedQty) || 1);
    });
    var mergedCart = JSON.stringify(storefrontItems);
    localStorage.setItem(storefrontKey, mergedCart);
    if (!cartMigrationScheduled) {
      cartMigrationScheduled = true;
      var finishMigration = function () {
        /* Angular persists its in-memory cart while unloading. Write the
           merged snapshot after that teardown too, so it cannot overwrite the
           recovered products before the next page reads them. */
        localStorage.setItem(storefrontKey, mergedCart);
        localStorage.removeItem(legacyKey);
      };
      window.addEventListener('beforeunload', finishMigration);
      window.addEventListener('pagehide', finishMigration);
      if (/^\\/(?:cart|checkout)(?:\\/|$)/.test(location.pathname)) {
        window.setTimeout(function () {
          var migrationUrl = new URL(window.location.href);
          if (migrationUrl.searchParams.has('ab-cart-migrated')) return;
          migrationUrl.searchParams.set('ab-cart-migrated', '1');
          window.location.replace(migrationUrl.toString());
        }, 0);
      }
    }
    return storefrontKey;
  }

  function tabCartItems() {
    var state = {};
    try { state = JSON.parse(window.name || '{}') || {}; } catch (_) { state = {}; }
    return Array.isArray(state.abCartItems) ? state.abCartItems : [];
  }

  function setTabCartItems(items) {
    var state = {};
    try { state = JSON.parse(window.name || '{}') || {}; } catch (_) { state = {}; }
    state.abCartItems = Array.isArray(items) ? items : [];
    window.name = JSON.stringify(state);
  }

  function guestCartItems() {
    if (Array.isArray(authenticatedCartItemsOverride)) return authenticatedCartItemsOverride.slice();
    return storedGuestCartItems();
  }

  function storedGuestCartItems() {
    var items = [];
    var saved = null;
    var readable = true;
    // Blocked storage (some private modes, in-app browsers) must not stop the whole script.
    try {
      saved = localStorage.getItem(cartStorageKey());
      items = JSON.parse(saved || '[]') || [];
    } catch (_) { items = []; readable = false; }
    if ((!Array.isArray(items) || !items.length) && readable && saved === null && isLocalPreviewHost()) {
      items = tabCartItems();
      if (items.length) localStorage.setItem(cartStorageKey(), JSON.stringify(items));
    }
    return Array.isArray(items) ? items : [];
  }

  function setGuestCartItems(items) {
    cartPageRenderVersion += 1;
    localStorage.setItem(cartStorageKey(), JSON.stringify(items));
    if (isLocalPreviewHost()) localStorage.setItem('Amolbooks_USER_CART_1', JSON.stringify(items));
    if (isLocalPreviewHost()) setTabCartItems(items);
    window.dispatchEvent(new Event('storage'));
    window.dispatchEvent(new CustomEvent('ab-cart-updated'));
  }

  function syncCheckoutCartStorage() {
    if (!isLocalPreviewHost()) return;
    var items = storedGuestCartItems();
    if (!items.length) return;
    var nativeItems = [];
    try { nativeItems = JSON.parse(localStorage.getItem('Amolbooks_USER_CART_1') || '[]') || []; } catch (_) { nativeItems = []; }
    var changed = cartItemsSignature(nativeItems) !== cartItemsSignature(items);
    localStorage.setItem('Amolbooks_USER_CART_1', JSON.stringify(items));
    if (changed && location.pathname.indexOf('/checkout') === 0 && !new URL(location.href).searchParams.has('ab-checkout-cart-synced')) {
      window.setTimeout(function () {
        var url = new URL(window.location.href);
        url.searchParams.set('ab-checkout-cart-synced', '1');
        window.location.replace(url.toString());
      }, 0);
    }
  }

  function goToCheckout() {
    syncCheckoutCartStorage();
    if (isLocalPreviewHost()) {
      reconcileAuthenticatedCartFromLocal().finally(function () {
        window.location.assign('/checkout');
      });
      return;
    }
    mergeGuestCartIntoAuthenticatedCart(true).finally(function () {
      syncCheckoutCartStorage();
      window.location.assign('/checkout');
    });
  }

  function cartAuthorization() {
    var authorization = String(window.__abCartAuthorization || '').trim();
    if (authorization) return authorization;
    var token = '';
    try {
      token = localStorage.getItem('Amolbooks_TOKEN_1') || localStorage.getItem('ALAMBOOKS_TOKEN_1') || '';
    } catch (_) { token = ''; }
    token = String(token || '').trim();
    if (!token) return '';
    return /^Bearer\\s+/i.test(token) ? token : 'Bearer ' + token;
  }

  function recordCartAuthorization(value) {
    var authorization = String(value || '').trim();
    if (!authorization || authorization === cartAuthorization()) return;
    window.__abCartAuthorization = authorization;
    window.dispatchEvent(new CustomEvent('ab-cart-authorization'));
  }

  function installCartAuthorizationBridge() {
    if (window.__abCartAuthorizationBridgeInstalled) return;
    window.__abCartAuthorizationBridgeInstalled = true;
    var setRequestHeader = XMLHttpRequest.prototype.setRequestHeader;
    XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
      if (String(name || '').toLowerCase() === 'authorization') {
        recordCartAuthorization(value);
      }
      return setRequestHeader.apply(this, arguments);
    };
  }

  function cartEntryKey(item) {
    if (!item) return '';
    return [
      String(item.product && item.product._id || item.product || ''),
      String(item.specialPackage && item.specialPackage._id || item.specialPackage || ''),
      String(item.selectedVariation && item.selectedVariation._id || item.selectedVariation || ''),
      String(Number(item.cartType) || 0),
    ].join(':');
  }

  function mergeGuestCartIntoAuthenticatedCart(force) {
    var authorization = cartAuthorization();
    if (!authorization || authenticatedCartMergePending || (authenticatedCartMergeFinished && !force)) return Promise.resolve();
    var guestItems = [];
    try { guestItems = JSON.parse(localStorage.getItem(cartStorageKey()) || '[]') || []; } catch (_) { guestItems = []; }
    guestItems = Array.isArray(guestItems) ? guestItems.filter(function (item) { return cartEntryKey(item); }) : [];
    if (!guestItems.length) {
      authenticatedCartMergeFinished = true;
      return Promise.resolve();
    }
    authenticatedCartMergePending = true;
    return fetchJson('/cart/get-carts-by-user', {
      headers: { Authorization: authorization },
    }, RECOMMENDATION_API_BASE).then(function (result) {
      var accountItems = result && Array.isArray(result.data) ? result.data : [];
      var accountKeys = {};
      accountItems.forEach(function (item) { accountKeys[cartEntryKey(item)] = true; });
      var missingItems = guestItems.filter(function (item) { return !accountKeys[cartEntryKey(item)]; });
      if (!missingItems.length) return { success: true };
      return fetchJson('/cart/add-to-cart-multiple', {
        method: 'POST',
        headers: { Authorization: authorization, 'Content-Type': 'application/json' },
        body: JSON.stringify(missingItems),
      }, RECOMMENDATION_API_BASE);
    }).then(function (result) {
      if (!result || result.success === false) return;
      if (!isLocalPreviewHost()) localStorage.removeItem(cartStorageKey());
      authenticatedCartMergeFinished = true;
      return syncAuthenticatedCartUi();
    }).finally(function () {
      authenticatedCartMergePending = false;
    });
  }

  function syncAuthenticatedCartUi(requireSaved) {
    var authorization = cartAuthorization();
    if (!authorization) return syncGuestCartUi();
    return fetchJson('/cart/get-carts-by-user', {
      headers: { Authorization: authorization },
    }, RECOMMENDATION_API_BASE).then(function (result) {
      if (requireSaved && (!result || result.success === false || !Array.isArray(result.data))) throw new Error('Cart unavailable');
      var carts = result && Array.isArray(result.data) ? result.data : [];
      authenticatedCartItemsOverride = carts.map(function (cart) {
        var product = cart && cart.product;
        var specialPackage = cart && cart.specialPackage;
        return {
          _id: cart && cart._id,
          collectionSource: cart && cart.collectionSource,
          product: product && product._id || product,
          specialPackage: specialPackage && specialPackage._id || specialPackage,
          selectedQty: Math.max(1, Number(cart && cart.selectedQty) || 1),
          cartType: Number(cart && cart.cartType) || 0,
        };
      }).filter(function (item) { return cartEntryKey(item); });
      productAccountCartItems = authenticatedCartItemsOverride.slice();
      repairProductActionLabels();
      repairBoughtTogetherActionLabels();
      updateStickyProductActions();
      var pending = syncGuestCartUi();
      authenticatedCartItemsOverride = null;
      return pending;
    });
  }

  function reconcileAuthenticatedCartFromLocal() {
    var authorization = cartAuthorization();
    var marker = 'ab-auth-cart-reconciled-v1';
    if (!isLocalPreviewHost() || !authorization || sessionStorage.getItem(marker)) return Promise.resolve();
    var localItems = storedGuestCartItems();
    if (!localItems.length) return Promise.resolve();
    sessionStorage.setItem(marker, 'pending');
    return new Promise(function (resolve) { window.setTimeout(resolve, 500); }).then(function () {
      return fetchJson('/cart/get-carts-by-user', {
        headers: { Authorization: authorization },
      }, API_BASE);
    }).then(function (result) {
      var accountItems = result && Array.isArray(result.data) ? result.data : [];
      var localByKey = {};
      localItems.forEach(function (item) { localByKey[cartEntryKey(item)] = item; });
      return Promise.all(accountItems.map(function (cart) {
        var local = localByKey[cartEntryKey(cart)];
        if (!cart || !cart._id) return Promise.resolve();
        if (!local) {
          return fetchJson('/cart/delete/' + encodeURIComponent(cart._id), {
            method: 'DELETE', headers: { Authorization: authorization },
          }, API_BASE);
        }
        var quantity = Math.max(1, Number(local.selectedQty) || 1);
        if (quantity === Math.max(1, Number(cart.selectedQty) || 1)) return Promise.resolve();
        return fetchJson('/cart/update/' + encodeURIComponent(cart._id), {
          method: 'PUT',
          headers: { Authorization: authorization, 'Content-Type': 'application/json' },
          body: JSON.stringify({ selectedQty: quantity }),
        }, API_BASE);
      }));
    }).then(function () {
      sessionStorage.setItem(marker, 'done');
      updateNativeCartCount(localItems);
      if (location.pathname.indexOf('/checkout') === 0 && !new URL(location.href).searchParams.has('ab-auth-cart-ready')) {
        var url = new URL(location.href);
        url.searchParams.set('ab-auth-cart-ready', '1');
        window.location.replace(url.toString());
      }
    }).catch(function () {
      sessionStorage.removeItem(marker);
    });
  }

  function syncLiveCartUi() {
    return cartAuthorization() ? syncAuthenticatedCartUi() : syncGuestCartUi();
  }

  function stickyCart() {
    return document.getElementById('ab-sticky-commerce');
  }

  function stickyProductActions() {
    return document.getElementById('ab-sticky-product-actions');
  }

  function updateStickyCartCount() {
    var bar = stickyCart();
    if (!bar) return;
    var count = guestCartItems().length;
    if (!count) {
      var nativeBadge = document.querySelector('.bottom-nav .fa-shopping-bag');
      nativeBadge = nativeBadge && nativeBadge.closest('li') && nativeBadge.closest('li').querySelector('small');
      var nativeCount = nativeBadge && Number(String(nativeBadge.textContent || '').replace(/\\D/g, ''));
      if (nativeCount) count = nativeCount;
    }
    var badge = bar.querySelector('.ab-sticky-cart-count');
    if (!badge) return;
    if (badge.textContent !== String(count)) badge.textContent = String(count);
    badge.classList.toggle('has-items', count > 0);
  }

  function updateNativeCartCount(items) {
    var count = Array.isArray(items) ? items.length : 0;
    // Desktop header badge; while a cover is flying in, it updates when it lands.
    if (desktopCartFlying) desktopCartPendingCount = count;
    else setDesktopHeaderCartCount(count, false);
    var navItem = document.querySelector('.bottom-nav .fa-shopping-bag');
    navItem = navItem && navItem.closest('li');
    if (!navItem) return;
    var badge = navItem.querySelector('small');
    if (!badge && count) {
      badge = document.createElement('small');
      navItem.appendChild(badge);
    }
    if (badge && badge.textContent !== String(count)) badge.textContent = String(count);
  }

  function pulseStickyCart() {
    updateStickyCartCount();
    var button = stickyCart() && stickyCart().querySelector('.ab-sticky-cart');
    if (!button) return;
    button.classList.remove('is-added');
    window.requestAnimationFrame(function () {
      button.classList.add('is-added');
      window.setTimeout(function () { button.classList.remove('is-added'); }, 760);
    });
  }

  function nativeSearchInput() {
    return document.querySelector('input#searchInput, app-header input[type="search"], app-header input[placeholder*="খুঁজ"], app-header input[placeholder*="Search"]');
  }

  function submitNativeSearch(value) {
    var query = String(value || '').trim();
    if (!query) return false;
    var nativeInput = nativeSearchInput();
    if (nativeInput) {
      nativeInput.focus();
      nativeInput.value = query;
      nativeInput.dispatchEvent(new Event('input', { bubbles: true }));
      nativeInput.dispatchEvent(new Event('change', { bubbles: true }));
    }
    var target = '/product-list?searchQuery=' + encodeURIComponent(query);
    if (location.pathname + location.search === target) window.dispatchEvent(new Event('popstate'));
    else window.location.assign(target);
    return true;
  }

  function syncNativeSearchValue(value) {
    var nativeInput = nativeSearchInput();
    if (!nativeInput) return;
    nativeInput.value = value;
    nativeInput.dispatchEvent(new Event('input', { bubbles: true }));
    nativeInput.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function stickySearchResults() {
    var bar = stickyCart();
    return bar && bar.querySelector('.ab-sticky-search-results');
  }

  function headerSearchResults() {
    var input = nativeSearchInput();
    var host = input && input.closest('.header-middle');
    if (!input || !host) return null;
    var results = host.querySelector('.ab-header-search-results');
    if (!results) {
      results = document.createElement('div');
      results.className = 'ab-header-search-results';
      results.hidden = true;
      results.setAttribute('aria-live', 'polite');
      results.id = 'ab-header-search-results';
      host.appendChild(results);
      input.setAttribute('aria-controls', results.id);
      input.setAttribute('aria-expanded', 'false');
    }
    return results;
  }

  function searchResults(input) {
    return input && input.matches && input.matches('.ab-sticky-search') ? stickySearchResults() : headerSearchResults();
  }

  function hideSearchResults(input) {
    var results = searchResults(input);
    if (!results) return;
    results.hidden = true;
    results.innerHTML = '';
    if (input) input.setAttribute('aria-expanded', 'false');
  }

  function hideAllSearchResults() {
    hideSearchResults(document.querySelector('.ab-sticky-search'));
    hideSearchResults(nativeSearchInput());
  }

  function renderSearchState(message, input) {
    var results = searchResults(input);
    if (!results) return;
    results.innerHTML = '<p class="ab-sticky-search-state">' + escapeHtml(message) + '</p>';
    results.hidden = false;
    if (input) input.setAttribute('aria-expanded', 'true');
  }

  /* Search suggestions, like Rokomari's: matching authors (photo, name, "লেখক") and
     publishers (logo, name, "প্রকাশনী") first, then books with the old and new price and an
     add button. */
  // Same folding as the API search (product-search.util.ts): letters people mix up
  // (ঔ/ও, ী/ি, ূ/ু, শ/ষ/স, ণ/ন, য/জ, ড়/র, ক্ষ/খ, hasanta, য় written two ways) count as one.
  function searchKey(value) {
    var text = String(value || '').normalize('NFC').toLowerCase()
      .replace(/\\u09DC/g, 'ড\\u09BC').replace(/\\u09DD/g, 'ঢ\\u09BC').replace(/\\u09DF/g, 'য\\u09BC')
      .replace(/ড\\u09BC|ঢ\\u09BC/g, 'র')
      .replace(/ক\\u09CDষ/g, 'খ')
      .replace(/জ\\u09CDঞ/g, 'গ')
      .replace(/[\\u09BC\\u09CD\\u0981\\u0983\\u200C\\u200D]/g, '')
      .replace(/ঈ/g, 'ই').replace(/ী/g, 'ি').replace(/ঊ/g, 'উ').replace(/ূ/g, 'ু')
      .replace(/ঔ/g, 'ও').replace(/ৌ/g, 'ো').replace(/ঐ/g, 'ই').replace(/ৈ/g, 'ি')
      .replace(/ঋ/g, 'রি').replace(/ৃ/g, 'রি')
      .replace(/[শষ]/g, 'স').replace(/ণ/g, 'ন').replace(/য/g, 'জ').replace(/ঙ/g, 'ং').replace(/ৎ/g, 'ত')
      .replace(/[০-৯]/g, function (digit) { return String('০১২৩৪৫৬৭৮৯'.indexOf(digit)); })
      .replace(/([\\u0980-\\u09FFa-z])\\1+/g, '$1')
      .replace(/[^\\u0980-\\u09FFa-z0-9]+/g, ' ')
      .replace(/\\s+/g, ' ')
      .trim();
    return text.replace(/কোরআন|কোরান|কুরান/g, 'কুরআন').replace(/দোজা|দুজা|দোআ/g, 'দুআ')
      .replace(/\\b(koran|kuran|quraan)/g, 'quran')
      .split(' ').map(function (word) { return /^[a-z]+$/.test(word) ? searchLatin(word) : word; }).join(' ');
  }

  // Banglish, same as the API (product-search.util.ts foldLatinWord / romanizeBengali), so
  // "nabulsi" or "arif ajad" also suggest the Bengali-named author.
  function searchLatin(word) {
    var text = word.replace(/ph/g, 'f').replace(/q/g, 'k').replace(/x/g, 'ks').replace(/z/g, 'j')
      .replace(/v/g, 'b').replace(/w/g, 'o').replace(/y/g, 'i').replace(/ee/g, 'i')
      .replace(/([bcdfgjklmnprst])h/g, '$1').replace(/a/g, 'o').replace(/(.)\\1+/g, '$1');
    if (text.length > 3 && text.charAt(text.length - 1) === 'o') text = text.slice(0, -1);
    return text;
  }

  var SEARCH_ROMAN_CONSONANTS = {
    'ক': 'k', 'খ': 'kh', 'গ': 'g', 'ঘ': 'gh', 'ঙ': 'ng', 'চ': 'c', 'ছ': 'ch', 'জ': 'j', 'ঝ': 'jh', 'ঞ': 'n',
    'ট': 't', 'ঠ': 'th', 'ড': 'd', 'ঢ': 'dh', 'ণ': 'n', 'ত': 't', 'থ': 'th', 'দ': 'd', 'ধ': 'dh', 'ন': 'n',
    'প': 'p', 'ফ': 'f', 'ব': 'b', 'ভ': 'bh', 'ম': 'm', 'য': 'j', 'র': 'r', 'ল': 'l', 'শ': 'sh', 'ষ': 'sh',
    'স': 's', 'হ': 'h', 'ৎ': 't'
  };
  var SEARCH_ROMAN_VOWEL_SIGNS = { 'া': 'a', 'ি': 'i', 'ী': 'i', 'ু': 'u', 'ূ': 'u', 'ৃ': 'ri', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou' };
  var SEARCH_ROMAN_VOWELS = { 'অ': 'o', 'আ': 'a', 'ই': 'i', 'ঈ': 'i', 'উ': 'u', 'ঊ': 'u', 'ঋ': 'ri', 'এ': 'e', 'ঐ': 'oi', 'ও': 'o', 'ঔ': 'ou' };
  var SEARCH_ROMAN_SIGNS = { 'ং': 'ng', 'ঃ': 'h', 'ঁ': '' };

  function searchRoman(value) {
    var words = String(value == null ? '' : value).normalize('NFC').match(/[\\u0980-\\u09FF]+/g) || [];
    return words.map(function (word) {
      var chars = Array.from(word);
      var out = '';
      var voweled = false;
      for (var i = 0; i < chars.length; i++) {
        var c = chars[i];
        if (c in SEARCH_ROMAN_CONSONANTS) {
          var base = SEARCH_ROMAN_CONSONANTS[c];
          var j = i + 1;
          if (chars[j] === '\\u09BC') {
            base = c === 'য' ? 'y' : 'r';
            j++;
          }
          if ((c === 'য' || c === 'ব') && chars[i - 1] === '\\u09CD' && j === i + 1) base = '';
          out += base;
          var next = chars[j];
          if (next in SEARCH_ROMAN_VOWEL_SIGNS) {
            out += SEARCH_ROMAN_VOWEL_SIGNS[next];
            voweled = true;
            i = j;
          } else if (next === '\\u09CD') {
            i = j;
          } else if (next && next in SEARCH_ROMAN_CONSONANTS) {
            var k = j + 1;
            if (chars[k] === '\\u09BC') k++;
            if (!(voweled && chars[k] in SEARCH_ROMAN_VOWEL_SIGNS)) {
              out += 'o';
              voweled = true;
            }
            i = j - 1;
          } else if (next in SEARCH_ROMAN_SIGNS) {
            out += 'o';
            voweled = true;
            i = j - 1;
          } else {
            i = j - 1;
          }
        } else if (c in SEARCH_ROMAN_VOWELS) {
          out += SEARCH_ROMAN_VOWELS[c];
          voweled = true;
        } else if (c in SEARCH_ROMAN_SIGNS) {
          out += SEARCH_ROMAN_SIGNS[c];
        } else if (c >= '০' && c <= '৯') {
          out += String('০১২৩৪৫৬৭৮৯'.indexOf(c));
        }
      }
      return out;
    }).filter(Boolean).join(' ');
  }

  // Edit distance (with swaps) between two words, up to max + 1.
  function searchTypos(a, b, max) {
    a = Array.from(a);
    b = Array.from(b);
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var before = [];
    var row = [];
    for (var j = 0; j <= b.length; j++) row[j] = j;
    for (var i = 1; i <= a.length; i++) {
      var next = [i];
      var best = i;
      for (j = 1; j <= b.length; j++) {
        var value = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) value = Math.min(value, before[j - 2] + 1);
        next[j] = value;
        if (value < best) best = value;
      }
      if (best > max) return max + 1;
      before = row;
      row = next;
    }
    return row[b.length];
  }

  // A typed word close to a name word: one wrong letter in 4-7 letters, two in longer words
  // (also against the start of a longer word, for names still being typed).
  function searchWordClose(word, token) {
    var length = Array.from(word).length;
    if (length < 4) return false;
    var max = length <= 7 ? 1 : 2;
    return searchTypos(word, token, max) <= max ||
      searchTypos(word, Array.from(token).slice(0, length).join(''), max) <= max;
  }

  function searchAuthorList() {
    if (!searchAuthorsPromise) {
      searchAuthorsPromise = fetchJson('/author/get-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ select: { name: 1, nameEn: 1, slug: 1, image: 1 } }),
      }, RECOMMENDATION_API_BASE).then(function (result) {
        var authors = result && Array.isArray(result.data) ? result.data : [];
        if (!authors.length) searchAuthorsPromise = null;
        return authors;
      });
    }
    return searchAuthorsPromise;
  }

  function searchPublisherList() {
    if (!searchPublishersPromise) {
      searchPublishersPromise = fetchJson('/publisher/get-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ select: { name: 1, nameEn: 1, slug: 1, image: 1 } }),
      }, CATALOG_API_BASE).then(function (result) {
        var publishers = result && Array.isArray(result.data) ? result.data : [];
        if (!publishers.length) searchPublishersPromise = null;
        return publishers;
      });
    }
    return searchPublishersPromise;
  }

  function matchSearchAuthors(authors, query) {
    return matchSearchNames(authors, query, 3);
  }

  function matchSearchPublishers(publishers, query) {
    return matchSearchNames(publishers, query, 2);
  }

  // Bengali name, English name (nameEn) or an English slug ("sottayon-prokashon"); every typed
  // word must start a word of one of them, or be a close spelling of one.
  function matchSearchNames(items, query, limit) {
    var words = searchKey(query).split(' ').filter(Boolean);
    if (!words.length) return [];
    var phrase = words.join(' ');
    var seen = {};
    var matches = (items || []).map(function (author) {
      var score = 0;
      var latinSlug = /^[a-z0-9-]+$/.test(String(author && author.slug || '')) ? String(author.slug).replace(/-/g, ' ') : '';
      [author && author.name, author && author.nameEn, latinSlug, searchRoman(author && author.name)].forEach(function (value) {
        var name = searchKey(value);
        if (!name) return;
        var tokens = name.split(' ');
        var atWordStart = words.every(function (word) {
          return tokens.some(function (token) { return token.indexOf(word) === 0; });
        });
        if (atWordStart) {
          score = Math.max(score, name.indexOf(phrase) === 0 ? 3 : 2);
          return;
        }
        // Close spelling ("ইবনুল কাইয়্যিম" typed "ইবনুল কায়িম"): ranked after exact matches.
        var close = words.every(function (word) {
          return tokens.some(function (token) { return token.indexOf(word) === 0 || searchWordClose(word, token); });
        });
        if (close) score = Math.max(score, 1);
      });
      return { author: author, score: score };
    }).filter(function (entry) {
      return entry.score > 0 && entry.author && entry.author.slug && entry.author.name;
    });
    // Close spellings only when no name matches as typed (like the book search).
    var exact = matches.some(function (entry) { return entry.score >= 2; });
    return matches.filter(function (entry) {
      return !exact || entry.score >= 2;
    }).sort(function (a, b) {
      return b.score - a.score ||
        (b.author.image ? 1 : 0) - (a.author.image ? 1 : 0) ||
        String(a.author.name).length - String(b.author.name).length;
    }).filter(function (entry) {
      var key = searchKey(entry.author.name);
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    }).slice(0, limit).map(function (entry) { return entry.author; });
  }

  function searchCatalogue(filter, query) {
    return fetchJson('/product/get-all' + (query ? '?q=' + encodeURIComponent(query) : ''), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filter: filter,
        pagination: { pageSize: SEARCH_BOOK_LIMIT, currentPage: 0 },
        sort: { priority: -1, totalSold: -1 },
        select: {
          name: 1, slug: 1, images: 1, salePrice: 1, afterDiscountPrice: 1,
          discountAmount: 1, discountType: 1, author: 1, quantity: 1,
        },
      }),
    }, CATALOG_API_BASE).then(function (result) {
      var products = result && Array.isArray(result.data) ? result.data : [];
      products = products.filter(function (product) { return product && product.slug && product.name; });
      // 'similar' / 'popular': the search itself found nothing and the API sent related books.
      products.related = result && result.related ? String(result.related) : '';
      return products;
    });
  }

  // What the customer is told when the books shown are related ones, not matches (owner,
  // 2026-11-16: whatever people search, show related books).
  function searchRelatedText(query, kind) {
    return '“' + query + '” নামে কোনো বই পাইনি। ' +
      (kind === 'popular' ? 'আমাদের জনপ্রিয় বইগুলো দেখুন।' : 'কাছাকাছি বইগুলো দেখুন।');
  }

  // Results page (/product-list?searchQuery=): the same note above the book list.
  var searchRelatedNote = { query: null, kind: '' };
  function mountSearchRelatedNote() {
    var query = '';
    if (location.pathname === '/product-list') {
      try { query = String(new URLSearchParams(location.search).get('searchQuery') || '').trim(); } catch (_) {}
    }
    var host = document.querySelector('app-product-list');
    var note = document.querySelector('.ab-search-related-note');
    if (!query || !host) {
      if (note) note.remove();
      if (!query) searchRelatedNote = { query: null, kind: '' };
      return;
    }
    if (searchRelatedNote.query !== query) {
      searchRelatedNote = { query: query, kind: '' };
      if (note) note.remove();
      fetchJson('/product/get-all?q=' + encodeURIComponent(query), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filter: { status: 'publish' }, pagination: { pageSize: 1, currentPage: 0 }, sort: { createdAt: -1 }, select: { name: 1 } }),
      }, CATALOG_API_BASE).then(function (result) {
        if (searchRelatedNote.query !== query) return;
        searchRelatedNote.kind = result && result.related ? String(result.related) : '';
        if (searchRelatedNote.kind) scheduleMount();
      });
      return;
    }
    if (!searchRelatedNote.kind) {
      if (note) note.remove();
      return;
    }
    var text = searchRelatedText(query, searchRelatedNote.kind);
    if (!note || note.parentNode !== host) {
      if (note) note.remove();
      note = document.createElement('p');
      note.className = 'ab-search-related-note';
      note.setAttribute('role', 'status');
      note.style.cssText = 'margin:12px 16px;padding:12px 14px;border:1px solid #f0d28a;border-radius:8px;background:#fff8e6;color:#5a3b00;font:600 16px/1.6 hind-siliguri,sans-serif;';
      host.insertBefore(note, host.firstChild);
    }
    if (note.textContent !== text) note.textContent = text;
  }

  function searchAuthorHtml(author) {
    var href = '/author-list/author-details/' + routePart(author.slug);
    var photo = author.image
      ? '<img src="' + escapeHtml(imageUrl(author.image)) + '" alt="" loading="lazy" decoding="async">'
      : '<span class="ab-search-author-photo" aria-hidden="true"><i class="fa fa-user"></i></span>';
    return '<a class="ab-sticky-search-item ab-search-author" href="' + escapeHtml(href) + '">' + photo +
      '<span>' +
        '<p class="ab-sticky-search-title">' + escapeHtml(author.name || '') + '</p>' +
        '<p class="ab-search-author-label">লেখক</p>' +
      '</span>' +
    '</a>';
  }

  // The storefront's publisher cards open the book list filtered by publisher (publisher-list module).
  function searchPublisherHtml(publisher) {
    var href = '/product-list?publisher=' + encodeURIComponent(publisher.slug || '') + '&publisherId=' + encodeURIComponent(String(publisher._id || ''));
    var logo = publisher.image
      ? '<img src="' + escapeHtml(imageUrl(publisher.image)) + '" alt="" loading="lazy" decoding="async">'
      : '<span class="ab-search-author-photo" aria-hidden="true"><i class="fa fa-book"></i></span>';
    return '<a class="ab-sticky-search-item ab-search-author ab-search-publisher" href="' + escapeHtml(href) + '">' + logo +
      '<span>' +
        '<p class="ab-sticky-search-title">' + escapeHtml(publisher.name || '') + '</p>' +
        '<p class="ab-search-author-label">প্রকাশনী</p>' +
      '</span>' +
    '</a>';
  }

  function stickySearchProductHtml(product) {
    var href = '/product-details/' + routePart(product.slug);
    var author = authorName(product);
    var price = finalPrice(product);
    var sale = Math.max(0, Number(product.salePrice) || 0);
    var soldOut = product.quantity !== undefined && product.quantity !== null && Number(product.quantity) <= 0;
    return '<div class="ab-search-row">' +
      '<a class="ab-sticky-search-item" href="' + escapeHtml(href) + '">' +
        '<img src="' + escapeHtml(imageUrl(product.images && product.images[0], '/assets/images/placeholder/test.png')) + '" alt="' + escapeHtml(product.name || 'বই') + '" loading="lazy" decoding="async">' +
        '<span>' +
          '<p class="ab-sticky-search-title">' + escapeHtml(product.name || '') + '</p>' +
          (author ? '<p class="ab-sticky-search-author">' + escapeHtml(author) + '</p>' : '') +
        '</span>' +
        '<p class="ab-sticky-search-price">' +
          (sale > price ? '<s>' + escapeHtml(money(sale)) + '</s>' : '') +
          '<span>' + escapeHtml(money(price)) + '</span>' +
        '</p>' +
      '</a>' +
      (soldOut
        ? '<span class="ab-search-sold-out">স্টক শেষ</span>'
        : '<button type="button" class="ab-search-add" data-product-id="' + escapeHtml(String(product._id || '')) + '" aria-label="' + escapeHtml((product.name || 'বই') + ' কার্টে যোগ করুন') + '">+ যোগ</button>') +
    '</div>';
  }

  function renderSearchProducts(products, input, popular, authors, publishers, related, query) {
    var results = searchResults(input);
    if (!results) return;
    authors = authors || [];
    publishers = publishers || [];
    if (!products.length && !authors.length && !publishers.length) {
      renderSearchState('কোনো বই, লেখক বা প্রকাশনী পাওয়া যায়নি', input);
      return;
    }
    rememberCartProducts(products);
    results.innerHTML = (popular ? '<p class="ab-sticky-search-state">জনপ্রিয় বই</p>' : '') +
      (related ? '<p class="ab-sticky-search-state">' + escapeHtml(searchRelatedText(query, related)) + '</p>' : '') +
      authors.map(searchAuthorHtml).join('') +
      publishers.map(searchPublisherHtml).join('') +
      products.map(stickySearchProductHtml).join('');
    results.hidden = false;
    if (input) input.setAttribute('aria-expanded', 'true');
  }

  function searchStickyProducts(query, input, popular) {
    stickySearchRequestVersion += 1;
    var version = stickySearchRequestVersion;
    var value = String(query || '').trim();
    if (value.length < 2 && !popular) {
      hideSearchResults(input);
      return;
    }
    renderSearchState('খোঁজা হচ্ছে...', input);
    Promise.all([
      searchCatalogue({ status: 'publish' }, value),
      value ? searchAuthorList() : Promise.resolve([]),
      value ? searchPublisherList().catch(function () { return []; }) : Promise.resolve([]),
    ]).then(function (found) {
      if (version !== stickySearchRequestVersion) return null;
      var authors = value ? matchSearchAuthors(found[1], value) : [];
      var publishers = value ? matchSearchPublishers(found[2], value) : [];
      // Matched authors and publishers (also by English name, which book search can't see) bring
      // their books first. One request each: the API takes a single author._id / publisher._id.
      return Promise.all(authors.map(function (author) {
        return searchCatalogue({ status: 'publish', 'author._id': author._id }, '');
      }).concat(publishers.map(function (publisher) {
        return searchCatalogue({ status: 'publish', 'publisher._id': publisher._id }, '');
      }))).then(function (lists) {
        if (version !== stickySearchRequestVersion) return;
        var seen = {};
        var products = [].concat.apply([], lists).concat(found[0]).filter(function (product) {
          var key = String(product._id || product.slug);
          if (seen[key]) return false;
          seen[key] = true;
          return true;
        }).slice(0, SEARCH_BOOK_LIMIT);
        // Related books are named as such only when nothing else matched (no author, publisher or their books).
        var related = value && !authors.length && !publishers.length ? found[0].related : '';
        renderSearchProducts(products, input, popular && !value, authors, publishers, related, value);
      });
    });
  }

  function handleSearchAddTap(event) {
    var button = event.target && event.target.closest && event.target.closest('.ab-search-add[data-product-id]');
    if (!button) return false;
    preventCartEvent(event);
    var productId = button.getAttribute('data-product-id');
    if (!productId || button.disabled) return true;
    button.disabled = true;
    button.textContent = 'যোগ হচ্ছে…';
    Promise.resolve(addProductToCart(productId, null)).then(function () {
      // addProductToCart reports add_to_cart only on product pages.
      if (!isProductPage()) pushAddToCartTracking(productId);
      button.textContent = '✓ যোগ হয়েছে';
    }, function () {
      button.textContent = '+ যোগ';
    }).then(function () {
      window.setTimeout(function () {
        button.textContent = '+ যোগ';
        button.disabled = false;
      }, 1500);
    });
    return true;
  }

  function scheduleStickyProductSearch(value, input, popular) {
    window.clearTimeout(stickySearchTimer);
    stickySearchTimer = window.setTimeout(function () {
      searchStickyProducts(value, input, popular);
    }, 220);
  }

  function nativeProductAction(label) {
    return document.querySelector('app-product-details .product-action-btn button[data-ab-action-label="' + label + '"]');
  }

  function clickNativeProductAction(label) {
    var button = nativeProductAction(label);
    if (!button || button.disabled) return false;
    if (label === 'buy-now') {
      buyNowCurrentProduct(button);
      return true;
    }
    button.click();
    return true;
  }

  function clearCartAddedFeedback() {
    var modal = document.getElementById('ab-added-cart-modal');
    if (modal) modal.remove();
    var toast = document.getElementById('amol-cart-toast');
    if (toast) toast.classList.remove('amol-show');
  }

  function finishBuyNowCheckout() {
    suppressAddedCartModalUntil = Date.now() + 1600;
    window.setTimeout(function () {
      clearCartAddedFeedback();
      if (location.pathname.indexOf('/checkout') !== 0) goToCheckout();
    }, 140);
  }

  function buyNowCurrentProduct(button) {
    suppressAddedCartModalUntil = Date.now() + 2200;
    var previousLabel = button && button.textContent;
    if (button) {
      button.textContent = 'Processing...';
      button.disabled = true;
    }
    var productPromise = currentProduct && currentProduct._id
      ? Promise.resolve(currentProduct)
      : fetchJson('/product/get-by-slug/' + encodeURIComponent(currentSlug || ''), null, CATALOG_API_BASE).then(function (result) {
        return result && result.data || null;
      });
    return productPromise.then(function (product) {
      if (!product || !product._id) return;
      return addProductToCart(product._id, null);
    }).then(function () {
      clearCartAddedFeedback();
      goToCheckout();
    }).finally(function () {
      if (!button) return;
      button.textContent = previousLabel || 'Buy Now';
      button.disabled = false;
    });
  }

  function openNativeCatalogue() {
    var bottomCategory = document.querySelector('.bottom-nav li .fa-bars');
    bottomCategory = bottomCategory && bottomCategory.closest('li');
    if (bottomCategory) {
      bottomCategory.click();
      return;
    }
    var categoryLink = document.querySelector('app-header a[href*="category"], header a[href*="category"]');
    if (categoryLink) categoryLink.click();
  }

  function cartPageOpen() {
    return location.pathname === '/cart';
  }

  function syncCartPageFrame(page) {
    if (!page) return;
    var header = document.querySelector('app-header .header, app-header, .header');
    var bottomNav = document.querySelector('.bottom-nav');
    var headerBottom = header ? Math.max(0, Math.round(header.getBoundingClientRect().bottom)) : 0;
    var bottomHeight = bottomNav ? Math.max(0, Math.round(bottomNav.getBoundingClientRect().height)) : 0;
    page.style.top = String(headerBottom) + 'px';
    page.style.bottom = String(bottomHeight) + 'px';
  }

  function closeCartPage() {
    var cartPage = document.getElementById('ab-cart-page');
    if (cartPage) cartPage.remove();
    if (history.state && history.state.abCartPage) history.back();
    else history.replaceState({}, '', currentSlug ? '/product-details/' + routePart(currentSlug) : '/');
  }

  function cartPageItems() {
    if (isLocalPreviewHost()) return Promise.resolve(storedGuestCartItems());
    if (cartAuthorization()) {
      return fetchJson('/cart/get-carts-by-user', { headers: { Authorization: cartAuthorization() } }, RECOMMENDATION_API_BASE)
        .then(function (result) {
          var accountItems = (result && Array.isArray(result.data) ? result.data : []).map(function (cart) {
            return {
              collectionSource: cart && cart.collectionSource,
              product: cart && cart.product,
              specialPackage: cart && cart.specialPackage,
              cartType: Number(cart && cart.cartType) || 0,
              selectedQty: Math.max(1, Number(cart && cart.selectedQty) || 1),
            };
          }).filter(function (item) { return cartPageProductId(item); });
          var seen = {};
          accountItems.forEach(function (item) { seen[cartPageProductId(item)] = true; });
          return accountItems.concat(storedGuestCartItems().filter(function (item) {
            var productId = cartPageProductId(item);
            if (!productId || seen[productId]) return false;
            seen[productId] = true;
            return true;
          }));
        });
    }
    return Promise.resolve(guestCartItems());
  }

  function cartPageProductId(item) {
    var product = item && item.product;
    var specialPackage = item && item.specialPackage;
    return String(product && product._id || product || specialPackage && specialPackage._id || specialPackage || '');
  }

  function lightCartProduct(product) {
    if (!product || !product._id) return null;
    return {
      _id: product._id,
      name: product.name,
      nameEn: product.nameEn,
      slug: product.slug,
      salePrice: product.salePrice,
      discountType: product.discountType,
      discountAmount: product.discountAmount,
      afterDiscountPrice: product.afterDiscountPrice,
      images: product.images,
      author: product.author,
    };
  }

  function hydrateCartProductCache() {
    if (cartProductCacheHydrated) return;
    cartProductCacheHydrated = true;
    try {
      var stored = JSON.parse(localStorage.getItem(CART_PRODUCT_CACHE_KEY) || '{}') || {};
      Object.keys(stored).forEach(function (id) {
        if (stored[id] && stored[id]._id) cartProductCache[String(id)] = stored[id];
      });
    } catch (_) {}
  }

  function persistCartProductCache() {
    try {
      var ids = Object.keys(cartProductCache).slice(-80);
      var stored = {};
      ids.forEach(function (id) {
        var product = lightCartProduct(cartProductCache[id]);
        if (product) stored[id] = product;
      });
      localStorage.setItem(CART_PRODUCT_CACHE_KEY, JSON.stringify(stored));
    } catch (_) {}
  }

  function rememberCartProducts(products) {
    hydrateCartProductCache();
    var changed = false;
    (products || []).forEach(function (product) {
      if (product && product._id) {
        cartProductCache[String(product._id)] = Object.assign({}, cartProductCache[String(product._id)] || {}, product);
        changed = true;
      }
    });
    if (changed) persistCartProductCache();
  }

  function cartPageHeader(count) {
    return '<header class="ab-cart-page-header"><div><h1>ক্রয় তালিকা</h1><p class="ab-cart-page-count">' + escapeHtml(String(count)) + ' টি বই নির্বাচিত</p></div><button class="ab-cart-page-back" type="button" data-ab-cart-page-close="true">ফিরে যান</button></header>';
  }

  function renderCartPage(force) {
    var stale = document.getElementById('ab-cart-page');
    if (stale) stale.remove();
    cartPageLoading = false;
    cartPageRefreshQueued = false;
  }

  function openCartPage() {
    if (!cartPageOpen()) window.location.assign('/cart');
  }

  function productIdIsInCart(productId) {
    var items = guestCartItems();
    if (!isLocalPreviewHost() && cartAuthorization()) items = items.concat(productAccountCartItems);
    return Boolean(productId) && items.some(function (item) {
      return cartPageProductId(item) === String(productId) && Number(item.selectedQty == null ? 1 : item.selectedQty) > 0;
    });
  }

  function productIsInCart() {
    return Boolean(currentProduct && currentProduct.slug === getSlug() && productIdIsInCart(currentProduct._id));
  }

  function refreshProductCartState() {
    var version = ++productCartStateVersion;
    return cartPageItems().then(function (items) {
      if (version !== productCartStateVersion) return;
      productAccountCartItems = items;
      repairProductActionLabels();
      repairBoughtTogetherActionLabels();
      updateStickyProductActions();
    });
  }

  function boughtTogetherIsInCart(button) {
    hydrateCartProductCache();
    var slugs = boughtTogetherSelectedSlugs(button);
    return slugs.length > 0 && slugs.every(function (slug) {
      return Object.keys(cartProductCache).some(function (id) {
        return cartProductCache[id].slug === slug && productIdIsInCart(id);
      });
    });
  }

  function repairBoughtTogetherActionLabels() {
    document.querySelectorAll('app-bought-together .add-all-btn, .bought-together-wrapper .add-all-btn').forEach(function (button) {
      if (button.disabled) return;
      var label = boughtTogetherIsInCart(button) ? 'Go To Cart' : 'Add All to Cart';
      if (button.textContent !== label) button.textContent = label;
    });
  }

  function updateStickyProductActions() {
    var bar = stickyProductActions();
    if (!bar) return;
    var visible = isProductPage() && window.scrollY > 150;
    var ready = productIsInCart();
    bar.classList.toggle('is-visible', visible);
    bar.classList.toggle('is-cart-ready', ready);
  }

  function mountStickyCommerce() {
    var bar = stickyCart();
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'ab-sticky-commerce';
      bar.setAttribute('aria-label', 'দ্রুত নেভিগেশন');
      bar.innerHTML = '<button class="ab-sticky-catalogue" type="button" aria-label="ক্যাটালগ খুলুন"><svg class="ab-sticky-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h16M4 12h16M4 17.5h16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button><div class="ab-sticky-search-wrap"><input class="ab-sticky-search" type="search" placeholder="বই খুঁজুন" aria-label="বই খুঁজুন" autocomplete="off"><div class="ab-sticky-search-results" hidden></div></div><button class="ab-sticky-cart" type="button" aria-label="ক্রয় তালিকা"><svg class="ab-sticky-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 8.5V6.6a3.5 3.5 0 0 1 7 0v1.9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5.3 8.5h13.4l1 11.1a2.1 2.1 0 0 1-2.1 2.4H6.4a2.1 2.1 0 0 1-2.1-2.4l1-11.1Z" fill="currentColor"/></svg><span class="ab-sticky-cart-count"></span></button>';
      document.body.appendChild(bar);
    }
    var visible = isProductPage() && window.scrollY > 150;
    bar.classList.toggle('is-visible', visible);
    updateStickyCartCount();
  }

  function mountStickyProductActions() {
    var bar = stickyProductActions();
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'ab-sticky-product-actions';
      bar.setAttribute('aria-label', 'দ্রুত ক্রয়');
      bar.innerHTML = '<button class="ab-sticky-product-buy" type="button">Buy Now</button><button class="ab-sticky-product-add" type="button">Add to Cart</button><button class="ab-sticky-product-go-cart" type="button">Go To Cart →</button>';
      document.body.appendChild(bar);
    }
    updateStickyProductActions();
  }

  function mountCartStickyCheckout() {
    var bar = document.getElementById('ab-cart-sticky-checkout');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'ab-cart-sticky-checkout';
      bar.setAttribute('aria-label', 'অর্ডার সম্পন্ন করুন');
      bar.innerHTML = '<button type="button" data-ab-cart-sticky-checkout="true">অর্ডার করতে এগিয়ে যান</button>';
      document.body.appendChild(bar);
    }
    bar.hidden = !cartPageOpen();
  }

  function updateCartCheckoutCtas(total) {
    var label = 'অর্ডার করতে এগিয়ে যান · ' + money(total) + ' →';
    document.querySelectorAll('#ab-cart-sticky-checkout [data-ab-cart-sticky-checkout], app-cart-information .cart-area-bottom a[href*="/checkout"]:not([data-ab-gift-start]), app-cart-information .cart-area-bottom button.order').forEach(function (button) {
      var compact = button.hasAttribute('data-ab-cart-sticky-checkout') && window.__amolGiftCheckout;
      updateNodeText(button, compact ? 'অর্ডার করতে এগিয়ে যান' : button.closest('.ab-gift-cart-buttons') ? 'অর্ডার করতে এগিয়ে যান →' : label);
    });
  }

  function renderAddedCartModal(addedProduct) {
    cartPageItems().then(function (items) {
      items = Array.isArray(items) ? items : [];
      if (addedProduct && addedProduct._id && !items.some(function (item) {
        return cartPageProductId(item) === String(addedProduct._id);
      })) {
        items = items.concat([{ product: addedProduct._id, selectedQty: 1, cartType: 0 }]);
      }
      var ids = items.map(cartPageProductId).filter(Boolean);
      var embeddedProducts = items.map(function (item) {
        return item && item.product && typeof item.product === 'object' ? item.product : null;
      }).filter(Boolean);
      fetchCartProducts(items).then(function (fetchedProducts) {
      var cartProducts = (addedProduct && addedProduct._id ? [addedProduct] : []).concat(embeddedProducts, fetchedProducts || []);
      var subtotal = cartTotalFromProducts(items, cartProducts);
      var itemCount = items.reduce(function (total, item) {
        return total + Math.max(1, Number(item && item.selectedQty) || 1);
      }, 0);
      if (!itemCount && addedProduct && addedProduct._id) itemCount = 1;
      if (!subtotal && addedProduct && addedProduct._id) subtotal = finalPrice(addedProduct);
      var modal = document.getElementById('ab-added-cart-modal');
      var created = !modal;
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'ab-added-cart-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-labelledby', 'ab-added-cart-title');
        document.body.appendChild(modal);
      }
      var title = (addedProduct && (addedProduct.name || addedProduct.nameEn)) || (desktopCartFeedback() ? DESKTOP_CART_FALLBACK_TITLE : 'Product');
      modal.innerHTML = '<div class="ab-added-cart-panel">' +
        '<header class="ab-added-cart-head"><h2 class="ab-added-cart-title" id="ab-added-cart-title">' + escapeHtml(title) + ' কার্টে যুক্ত হয়েছে <span class="ab-added-cart-check">✓</span></h2><button class="ab-added-cart-close" type="button" data-ab-added-cart-close="true" aria-label="বন্ধ করুন">×</button></header>' +
        '<div class="ab-added-cart-body">' +
          '<section class="ab-added-cart-summary"><p>' + escapeHtml(String(itemCount)) + ' Item(s)</p><p>Subtotal: ' + escapeHtml(money(subtotal)) + '</p><div class="ab-added-cart-actions"><button type="button" data-ab-added-cart-close="true">আরও বই কিনুন</button><button class="ab-added-cart-go" type="button" data-ab-added-cart-go="true">অর্ডার সম্পন্ন করতে কার্টে যান</button></div></section>' +
        '</div>' +
      '</div>';
      focusDesktopAddedCartModal(modal, created);
      });
    });
  }

  function showAddedCartModal(productId) {
    /* Phones keep the popup to the home and product pages. Desktop shows it after
       every add except on the cart and checkout pages themselves. */
    var desktop = desktopCartFeedback();
    if (desktop ? !desktopCartPopupRoute() : !isProductPage() && location.pathname !== '/') return;
    // On desktop list pages a product left over from an earlier product page is not the added book.
    var fallbackProduct = desktop && !isProductPage() ? null : currentProduct;
    var addedPromise = currentProduct && String(currentProduct._id || '') === String(productId)
      ? Promise.resolve(currentProduct)
      : (desktop && !productId ? Promise.resolve([]) : fetchProductsByIds([productId])).then(function (products) { return products[0] || fallbackProduct || null; });
    addedPromise.then(function (product) {
      if (desktop && !desktopCartPopupRoute()) return;
      renderAddedCartModal(product);
    });
  }

  function showAddedSpecialPackageModal(packageId) {
    if (desktopCartFeedback()) {
      // Package adds announce nothing else, so the cart animation starts here on desktop.
      playDesktopCartAdded();
      afterDesktopCartLanding(function () {
        if (desktopCartPopupRoute()) renderAddedSpecialPackageModal(packageId);
      });
      return Promise.resolve();
    }
    return renderAddedSpecialPackageModal(packageId);
  }

  function renderAddedSpecialPackageModal(packageId) {
    return fetchCartProducts([{ specialPackage: packageId, selectedQty: 1, cartType: 1 }]).then(function (packages) {
      if (packages[0]) renderAddedCartModal(packages[0]);
    });
  }

  /* ── Desktop add-to-cart feedback (768px and wider) ──
     Replaces the old green toast with the phone popup, and shows where the book
     went: its cover flies to the header cart, which bumps while its count ticks
     up. When the header has scrolled away, a small cart chip drops in at the
     same corner instead. Phones never reach this code. */
  var DESKTOP_CART_QUERY = '(min-width: 768px)';
  var DESKTOP_CART_FALLBACK_TITLE = 'আপনার বই';
  var DESKTOP_CART_FLY_MS = 480;
  var desktopCartSource = null;
  var desktopCartBuyNowAt = 0;
  var desktopCartReturnFocus = null;
  var desktopCartChipTimer = null;
  var desktopCartFlying = false;
  var desktopCartPlayedAt = 0;
  var desktopCartPendingCount = null;
  var desktopCartLandingCallbacks = [];

  function desktopCartFeedback() {
    return Boolean(window.matchMedia && window.matchMedia(DESKTOP_CART_QUERY).matches);
  }

  function desktopCartReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function desktopCartPopupRoute() {
    return location.pathname !== '/cart' && location.pathname.indexOf('/checkout') !== 0;
  }

  // The popup opens once the cover has landed (straight away without the animation).
  function afterDesktopCartLanding(callback) {
    if (desktopCartFlying) desktopCartLandingCallbacks.push(callback);
    else window.setTimeout(callback, 140);
  }

  // The add_to_cart entry the storefront just pushed, for adds that carry no product id.
  function recentDataLayerCartProductId() {
    var layer = Array.isArray(window.dataLayer) ? window.dataLayer : [];
    for (var index = layer.length - 1; index >= 0 && index >= layer.length - 40; index -= 1) {
      var entry = layer[index];
      if (!entry || entry.event !== 'add_to_cart' || !entry.ecommerce) continue;
      var items = entry.ecommerce.items || (entry.ecommerce.add && entry.ecommerce.add.products) || [];
      var id = items[0] && (items[0].item_id || items[0].id);
      if (id) return String(id);
    }
    return '';
  }

  function desktopHeaderCart() {
    var items = document.querySelectorAll('app-header li.menu-cart');
    for (var index = 0; index < items.length; index += 1) {
      if (items[index].getBoundingClientRect().width > 0) return items[index];
    }
    return null;
  }

  function desktopHeaderCartInView(item) {
    if (!item) return false;
    var rect = item.getBoundingClientRect();
    return rect.width > 0 && rect.bottom > 4 && rect.top < window.innerHeight;
  }

  function desktopHeaderCartCount() {
    var badge = desktopHeaderCart();
    badge = badge && badge.querySelector('.cart-quantity');
    return badge ? Number(String(badge.textContent || '').replace(/\\D/g, '')) || 0 : 0;
  }

  /* Book adds made by these scripts write the cart directly, so Angular's header
     badge can lag behind. Keep its text node (Angular's binding) and only add a
     badge of our own while Angular has none. */
  function setDesktopHeaderCartCount(count, onlyIncrease) {
    if (!desktopCartFeedback()) return;
    var item = desktopHeaderCart();
    if (!item) return;
    var badges = item.querySelectorAll('.cart-quantity');
    var ownBadge = item.querySelector('.ab-cart-quantity-fallback');
    if (ownBadge && (badges.length > 1 || !count)) {
      ownBadge.remove();
      badges = item.querySelectorAll('.cart-quantity');
    }
    var badge = badges[0] || null;
    var current = badge ? Number(String(badge.textContent || '').replace(/\\D/g, '')) || 0 : 0;
    if (onlyIncrease && count < current) count = current;
    if (!count || count === current) return;
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'cart-quantity ab-cart-quantity-fallback';
      Array.prototype.forEach.call(item.attributes, function (attribute) {
        if (attribute.name.indexOf('_ngcontent') === 0) badge.setAttribute(attribute.name, '');
      });
      badge.style.backgroundColor = '#c82027';
      item.appendChild(badge);
    }
    var text = badge.firstChild;
    if (text && text.nodeType === 3 && badge.childNodes.length === 1) text.nodeValue = String(count);
    else badge.textContent = String(count);
  }

  function desktopCartChip() {
    var chip = document.getElementById('ab-desktop-cart-chip');
    if (chip) return chip;
    var bag = document.querySelector('app-header li.menu-cart .header-action-icon img');
    var bagSource = bag && (bag.currentSrc || bag.src);
    chip = document.createElement('a');
    chip.id = 'ab-desktop-cart-chip';
    chip.href = '/cart';
    chip.setAttribute('data-ab-added-cart-go', 'true');
    chip.innerHTML = '<span class="ab-desktop-cart-chip-icon" aria-hidden="true">' +
      (bagSource ? '<img src="' + escapeHtml(bagSource) + '" alt="">' : '<svg class="ab-desktop-cart-chip-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 8.5V6.6a3.5 3.5 0 0 1 7 0v1.9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5.3 8.5h13.4l1 11.1a2.1 2.1 0 0 1-2.1 2.4H6.4a2.1 2.1 0 0 1-2.1-2.4l1-11.1Z" fill="currentColor"/></svg>') +
      '</span><span class="ab-desktop-cart-chip-label">ক্রয় তালিকা</span><span class="ab-desktop-cart-chip-count"></span>';
    chip.addEventListener('click', function () { hideDesktopCartChip(); });
    document.body.appendChild(chip);
    return chip;
  }

  function placeDesktopCartChip(chip) {
    var item = desktopHeaderCart();
    var rect = item && item.getBoundingClientRect();
    // Line the chip up under the header cart's right edge.
    var right = rect && rect.width ? Math.max(16, window.innerWidth - rect.right) : 24;
    chip.style.right = right + 'px';
  }

  function updateDesktopCartChip(chip, count) {
    var badge = chip.querySelector('.ab-desktop-cart-chip-count');
    if (badge) badge.textContent = count ? String(count) : '';
    chip.setAttribute('aria-label', count ? 'ক্রয় তালিকা, ' + count + 'টি বই' : 'ক্রয় তালিকা');
  }

  function hideDesktopCartChip() {
    window.clearTimeout(desktopCartChipTimer);
    var chip = document.getElementById('ab-desktop-cart-chip');
    if (chip) chip.classList.remove('is-visible');
  }

  // Leave the chip up while the popup is open, then a few seconds more.
  function scheduleDesktopCartChipHide(delay) {
    window.clearTimeout(desktopCartChipTimer);
    desktopCartChipTimer = window.setTimeout(function () {
      if (document.getElementById('ab-added-cart-modal')) {
        scheduleDesktopCartChipHide(2500);
        return;
      }
      hideDesktopCartChip();
    }, delay);
  }

  function bumpDesktopCartTarget(target) {
    if (!target || desktopCartReducedMotion()) return;
    target.classList.remove('ab-cart-bump');
    void target.offsetWidth;
    target.classList.add('ab-cart-bump');
    window.setTimeout(function () { target.classList.remove('ab-cart-bump'); }, 700);
  }

  // The cover of the card (or product page) whose add button was just used.
  function desktopCartSourceImage() {
    var source = desktopCartSource;
    if (!source || Date.now() - source.at > 6000 || !document.contains(source.element)) return null;
    var node = source.element;
    for (var depth = 0; node && node !== document.body && depth < 8; depth += 1) {
      var best = null;
      var bestArea = 0;
      Array.prototype.forEach.call(node.querySelectorAll('img'), function (image) {
        var rect = image.getBoundingClientRect();
        var visible = rect.width >= 40 && rect.height >= 40 && rect.bottom > 0 && rect.top < window.innerHeight;
        if (visible && rect.width * rect.height > bestArea && (image.currentSrc || image.src)) {
          best = image;
          bestArea = rect.width * rect.height;
        }
      });
      if (best) return best;
      node = node.parentElement;
    }
    return null;
  }

  function flyCoverToCart(image, to, done) {
    var from = image && image.getBoundingClientRect();
    if (!from || !from.width || !to || !to.width || desktopCartReducedMotion() || typeof document.body.animate !== 'function') {
      done();
      return;
    }
    var width = Math.min(from.width, 110);
    var height = Math.min(from.height * (width / from.width), 160);
    var left = from.left + (from.width - width) / 2;
    var top = from.top + (from.height - height) / 2;
    var fly = document.createElement('img');
    fly.className = 'ab-cart-fly';
    fly.alt = '';
    fly.src = image.currentSrc || image.src;
    fly.style.left = left + 'px';
    fly.style.top = top + 'px';
    fly.style.width = width + 'px';
    fly.style.height = height + 'px';
    document.body.appendChild(fly);
    var dx = to.left + to.width / 2 - (left + width / 2);
    var dy = to.top + to.height / 2 - (top + height / 2);
    var finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      fly.remove();
      done();
    }
    window.setTimeout(finish, DESKTOP_CART_FLY_MS + 200);
    var animation = fly.animate([
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      { transform: 'translate(' + dx * 0.45 + 'px, ' + (dy * 0.45 - 40) + 'px) scale(0.6)', opacity: 1, offset: 0.45 },
      { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(0.16)', opacity: 0.35 },
    ], { duration: DESKTOP_CART_FLY_MS, easing: 'cubic-bezier(0.45, 0, 0.25, 1)', fill: 'forwards' });
    animation.onfinish = finish;
  }

  // Where the cover lands: the header bag, or the chip's bag where the chip comes to rest
  // (offsets ignore the chip's slide-in transform).
  function desktopCartTargetRect(header, chip) {
    if (!chip) return (header.querySelector('.header-action-icon') || header).getBoundingClientRect();
    var icon = chip.querySelector('.ab-desktop-cart-chip-icon');
    return {
      left: chip.offsetLeft + (icon ? icon.offsetLeft : 0),
      top: chip.offsetTop + (icon ? icon.offsetTop : 0),
      width: icon ? icon.offsetWidth : chip.offsetWidth,
      height: icon ? icon.offsetHeight : chip.offsetHeight,
    };
  }

  function landDesktopCart(header, chip) {
    desktopCartFlying = false;
    try {
      if (desktopCartPendingCount !== null) setDesktopHeaderCartCount(desktopCartPendingCount, false);
      // A signed-in cart is counted from the account cart once it reloads.
      else if (!cartAuthorization()) setDesktopHeaderCartCount(storedGuestCartItems().length, true);
      if (chip) updateDesktopCartChip(chip, desktopHeaderCartCount() || storedGuestCartItems().length);
      bumpDesktopCartTarget(chip || header);
    } catch (_) {}
    desktopCartPendingCount = null;
    var callbacks = desktopCartLandingCallbacks;
    desktopCartLandingCallbacks = [];
    window.setTimeout(function () {
      callbacks.forEach(function (callback) { callback(); });
    }, 60);
  }

  function playDesktopCartAdded() {
    // One add can announce itself twice (this script, then the tracking mirror).
    if (Date.now() - desktopCartPlayedAt < 1000) return;
    desktopCartPlayedAt = Date.now();
    var header = desktopHeaderCart();
    var chip = null;
    var landed = false;
    function land() {
      if (landed) return;
      landed = true;
      landDesktopCart(header, chip);
    }
    desktopCartFlying = true;
    try {
      // Tablet widths keep the phone's bottom bar; its bag already bounces on every add.
      var bottomBag = document.querySelector('.bottom-nav .fa-shopping-bag');
      if (!desktopHeaderCartInView(header) && desktopHeaderCartInView(bottomBag)) {
        flyCoverToCart(desktopCartSourceImage(), bottomBag.getBoundingClientRect(), land);
        return;
      }
      if (!desktopHeaderCartInView(header)) {
        // On the cart and checkout pages the page itself shows the new book.
        if (!desktopCartPopupRoute()) {
          land();
          return;
        }
        chip = desktopCartChip();
        placeDesktopCartChip(chip);
        updateDesktopCartChip(chip, desktopHeaderCartCount());
        chip.classList.add('is-visible');
        scheduleDesktopCartChipHide(4000);
      }
      flyCoverToCart(desktopCartSourceImage(), desktopCartTargetRect(header, chip), land);
    } catch (_) {
      land();
    }
  }

  function focusDesktopAddedCartModal(modal, created) {
    if (!modal || !desktopCartFeedback()) return;
    if (created) {
      var active = document.activeElement;
      desktopCartReturnFocus = active && active !== document.body && !modal.contains(active)
        ? active
        : desktopCartSource && desktopCartSource.element || null;
      modal.classList.add('ab-added-cart-enter');
      window.setTimeout(function () { modal.classList.remove('ab-added-cart-enter'); }, 320);
    } else if (modal.contains(document.activeElement)) {
      return;
    }
    var primary = modal.querySelector('[data-ab-added-cart-go]');
    if (!primary) return;
    try { primary.focus({ preventScroll: true }); } catch (_) { primary.focus(); }
  }

  function restoreDesktopCartFocus() {
    var target = desktopCartReturnFocus;
    desktopCartReturnFocus = null;
    if (!target || !document.contains(target) || typeof target.focus !== 'function') return;
    try { target.focus({ preventScroll: true }); } catch (_) { target.focus(); }
  }

  function closeDesktopAddedCartModal() {
    var modal = document.getElementById('ab-added-cart-modal');
    if (modal) modal.remove();
    restoreDesktopCartFocus();
  }

  /* Remember which add button was used (for the flying cover) and Buy Now presses
     (no animation). Pointer and key presses come before any click handler, some
     of which stop the click from reaching other listeners. */
  function rememberDesktopCartSource(eventTarget) {
    if (!desktopCartFeedback()) return;
    var target = eventTarget && eventTarget.closest && eventTarget.closest('button, a, [role="button"], .add-to-cart-overlay');
    if (!target) return;
    var label = String(target.textContent || '').replace(/\\s+/g, ' ').trim();
    // Bengali "য়" comes both precomposed and as য + nukta; NFC gives one form.
    if (typeof label.normalize === 'function') label = label.normalize('NFC');
    if (target.matches('[data-ab-action-label="buy-now"], .ab-sticky-product-buy') || /^(?:অর্ডার করুন|Buy Now)$/i.test(label)) {
      desktopCartBuyNowAt = Date.now();
      return;
    }
    if (target.closest('#ab-added-cart-modal, #ab-desktop-cart-chip')) return;
    if (target.matches('.ab-add-cart-button, .add-to-cart-overlay, .add-all-btn, [data-ab-action-label="cart"], .ab-sticky-product-add') ||
      /কার্টে যোগ|কার্টে যুক্ত|ক্রয় তালিকায় (?:যুক্ত|রাখুন)|add (?:all )?to cart/i.test(label)) {
      desktopCartSource = { element: target, at: Date.now() };
    }
  }

  window.addEventListener('pointerdown', function (event) {
    rememberDesktopCartSource(event.target);
  }, true);

  window.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' || event.key === ' ') rememberDesktopCartSource(event.target);
  }, true);

  document.addEventListener('keydown', function (event) {
    var modal = document.getElementById('ab-added-cart-modal');
    if (!modal || !desktopCartFeedback()) return;
    if (event.key === 'Escape' || event.key === 'Esc') {
      event.preventDefault();
      closeDesktopAddedCartModal();
      return;
    }
    if (event.key !== 'Tab') return;
    var focusable = Array.prototype.filter.call(modal.querySelectorAll('button, a[href]'), function (element) {
      return !element.disabled && element.getClientRects().length > 0;
    });
    if (!focusable.length) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (!modal.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }, true);

  window.addEventListener('scroll', function () {
    var chip = document.getElementById('ab-desktop-cart-chip');
    if (chip && chip.classList.contains('is-visible') && desktopHeaderCartInView(desktopHeaderCart())) hideDesktopCartChip();
  }, { passive: true });

  function pushCartViewTracking(items, products) {
    if (!cartPageOpen() || cartViewTrackingSent || window.__amolCartViewTracked) return;
    var byId = {};
    (products || []).forEach(function (product) {
      if (product && product._id) byId[String(product._id)] = product;
    });
    var trackingItems = (items || []).map(function (item) {
      var productId = cartPageProductId(item);
      var product = byId[productId];
      if (!product) return null;
      var quantity = Math.max(1, Number(item && item.selectedQty) || 1);
      return {
        item_id: productId,
        item_name: product.name || product.nameEn || '',
        price: finalPrice(product),
        quantity: quantity,
      };
    }).filter(Boolean);
    if (!trackingItems.length) return;
    var value = trackingItems.reduce(function (total, item) {
      return total + item.price * item.quantity;
    }, 0);
    cartViewTrackingSent = true;
    window.__amolCartViewTracked = true;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ ecommerce: null });
    window.dataLayer.push({
      event: 'view_cart',
      ecommerce: { currency: 'BDT', value: value, items: trackingItems },
    });
  }

  function syncGuestCartUi() {
    var pageVersion = ++cartPageRenderVersion;
    var items = guestCartItems();
    updateStickyCartCount();
    updateNativeCartCount(items);

    var ids = items.map(cartPageProductId).filter(Boolean);
    if (!items.length) {
      syncNativeCartPage([], []);
      clearCartOffer();
      renderCartGiftRow(false);
      return Promise.resolve();
    }

    return fetchCartProducts(items).then(function (products) {
      if (pageVersion !== cartPageRenderVersion) return;
      rememberCartProducts(products);
      products = ids.map(function (id) {
        return (products || []).find(function (product) { return String(product && product._id || '') === String(id); }) ||
          cartProductCache[String(id)];
      }).filter(Boolean);
      if (!products.length) return;
      var productById = {};
      products.forEach(function (product) { productById[String(product._id)] = product; });
      if (cartPageOpen()) {
        cartNativeProductSignature = cartItemsSignature(items);
        cartNativeProducts = products;
        syncNativeCartPage(items, products);
        enhanceNativeCartRows(items, products);
        renderCartOffer(items, products);
        renderCartRecentlyViewed(items);
      }
      var slide = document.querySelector('app-cart-slide');
      var main = slide && slide.querySelector('.cart-slide-main');
      if (!main) return;
      var area = main.querySelector('.cart-item-area');
      if (!area) {
        area = document.createElement('div');
        area.className = 'cart-item-area';
        main.insertBefore(area, main.firstChild);
      }

      area.querySelectorAll('.ab-live-cart-item').forEach(function (row) {
        var stillPresent = items.some(function (item) {
          return cartPageProductId(item) === row.getAttribute('data-product-id');
        });
        if (!stillPresent) row.remove();
      });

      var total = 0;
      items.forEach(function (item) {
        var product = productById[cartPageProductId(item)];
        if (!product) return;
        var quantity = Math.max(1, Number(item.selectedQty) || 1);
        var unitPrice = finalPrice(product);
        total += unitPrice * quantity;
        var rows = Array.prototype.slice.call(area.querySelectorAll('.cart-item'));
        var row = rows.find(function (candidate) {
          var heading = candidate.querySelector('.cart-text h4');
          return candidate.getAttribute('data-product-id') === String(product._id) ||
            Boolean(heading && heading.textContent === product.name);
        });
        if (!row) {
          var nativeTemplate = area.querySelector('.cart-item:not(.ab-live-cart-item)');
          if (nativeTemplate) {
            row = nativeTemplate.cloneNode(true);
            row.classList.add('ab-live-cart-item');
          } else {
            row = document.createElement('div');
            row.className = 'cart-item ab-live-cart-item ab-live-cart-fallback';
            row.innerHTML =
              '<div class="cart-img"><img><div class="del"><span><i class="fa fa-trash-alt"></i></span></div></div>' +
              '<div class="cart-text"><h4></h4><span></span><div class="quantity-price"><div class="quantity">' +
                '<div><button type="button"><i class="fa fa-minus"></i></button></div>' +
                '<div><input type="text" readonly></div>' +
                '<div><button type="button"><i class="fa fa-plus"></i></button></div>' +
              '</div><div class="price"><b></b></div></div></div>';
          }
          area.appendChild(row);
        }
        row.setAttribute('data-product-id', String(product._id));
        var image = row.querySelector('.cart-img img');
        if (image) {
          image.src = imageUrl(product.images && product.images[0]);
          image.alt = product.name || 'বই';
        }
        var title = row.querySelector('.cart-text h4');
        if (title) title.textContent = product.name || '';
        var unitPriceNode = row.querySelector('.cart-text > span');
        if (unitPriceNode) unitPriceNode.textContent = 'Unit Price - ' + money(unitPrice);
        var remove = row.querySelector('.del');
        if (remove) {
          remove.setAttribute('data-ab-cart-op', 'remove');
          remove.setAttribute('aria-label', 'কার্ট থেকে সরান');
        }
        var quantityButtons = row.querySelectorAll('.quantity button');
        if (quantityButtons[0]) {
          quantityButtons[0].setAttribute('data-ab-cart-op', 'minus');
          quantityButtons[0].setAttribute('aria-label', 'পরিমাণ কমান');
        }
        if (quantityButtons[1]) {
          quantityButtons[1].setAttribute('data-ab-cart-op', 'plus');
          quantityButtons[1].setAttribute('aria-label', 'পরিমাণ বাড়ান');
          quantityButtons[1].disabled = false;
        }
        var input = row.querySelector('.quantity input');
        if (input) {
          input.value = String(quantity);
          input.setAttribute('aria-label', 'পরিমাণ');
        }
        var minus = row.querySelector('[data-ab-cart-op="minus"]');
        if (minus) minus.disabled = quantity <= 1;
        var linePrice = row.querySelector('.price b');
        if (linePrice) linePrice.textContent = money(unitPrice * quantity);
      });

      var countTitle = slide.querySelector('.cart-slide-top h3');
      if (countTitle) countTitle.innerHTML = '<i class="fas fa-shopping-basket"></i>কার্ট আইটেম(' + String(items.length).padStart(2, '0') + ')';
      var totalNode = slide.querySelector('.cart-slide-bottom a span');
      if (totalNode && products.length === ids.length) totalNode.textContent = money(total);
    });
  }

  function updateGuestCartItem(productId, operation) {
    var items = guestCartItems();
    var index = items.findIndex(function (item) {
      return cartPageProductId(item) === String(productId);
    });
    if (index < 0) return Promise.resolve(false);
    if (operation === 'remove') items.splice(index, 1);
    if (operation === 'plus') items[index].selectedQty = Math.max(1, Number(items[index].selectedQty) || 1) + 1;
    if (operation === 'minus') items[index].selectedQty = Math.max(1, (Number(items[index].selectedQty) || 1) - 1);
    setGuestCartItems(items);
    return Promise.resolve(syncGuestCartUi()).then(function () { return true; });
  }

  function updateNodeText(node, value) {
    if (node && node.textContent !== value) node.textContent = value;
  }

  function syncCartRowQuantity(row, quantity) {
    var input = row.querySelector('.quantity-area input');
    if (input && input.value !== String(quantity)) input.value = String(quantity);
    var minus = row.querySelector('[data-ab-cart-op="minus"]');
    if (minus) {
      minus.classList.toggle('is-disabled', quantity <= 1);
      if ('disabled' in minus && minus.getAttribute('data-ab-cart-busy') !== 'true') minus.disabled = quantity <= 1;
    }
  }

  function cartMirrorRowHtml(item, product) {
    var productId = cartPageProductId(item);
    var quantity = Math.max(1, Number(item && item.selectedQty) || 1);
    var unitPrice = finalPrice(product);
    return '<div class="cart-card ab-live-cart-item ab-live-cart-page-item" data-product-id="' + escapeHtml(productId) + '">' +
      '<div class="cart-card-main"><div class="cart-img"><img src="' + escapeHtml(imageUrl(product && product.images && product.images[0], '/assets/images/placeholder/test.png')) + '" alt="' + escapeHtml(product && product.name || 'বই') + '"></div>' +
      '<div class="cart-body"><div class="cart-text-info"><h3>' + escapeHtml(product && product.name || '') + '</h3><p>' + escapeHtml(authorName(product)) + '</p><h4 class="cart-product-price">' + productPriceHtml(product) + '</h4><ul><li><button class="ab-cart-remove" type="button" data-ab-cart-op="remove" aria-label="কার্ট থেকে সরান"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6.5 7l1 14h9l1-14M10 11v6M14 11v6"/></svg></button></li></ul></div>' +
      '<div class="quantity-area"><div class="quantity"><button type="button" data-ab-cart-op="minus"' + (quantity <= 1 ? ' disabled' : '') + '>−</button><input value="' + escapeHtml(String(quantity)) + '" aria-label="পরিমাণ" readonly><button type="button" data-ab-cart-op="plus">+</button></div></div>' +
      '<div class="cart-price-area"><h3>' + escapeHtml(money(unitPrice * quantity)) + '</h3></div></div></div></div>';
  }

  function syncNativeCartPage(items, products) {
    if (!cartPageOpen()) return;
    pushCartViewTracking(items, products);
    var area = document.querySelector('app-cart-information .cart-area-main');
    if (!area && isLocalPreviewHost()) {
      var cartArea = document.querySelector('app-cart-information .cart-area');
      if (cartArea) {
        cartArea.innerHTML = '<div class="select-items-area ab-cart-summary-source"><div class="select-items-left"><h3></h3></div><div class="select-items-right"><h3></h3></div></div><div class="cart-area-main"></div>';
        area = cartArea.querySelector('.cart-area-main');
      }
    }
    if (!area) return;
    var byId = {};
    (products || []).forEach(function (product) { byId[String(product._id)] = product; });
    var paidIds = (items || []).map(cartPageProductId).filter(Boolean);
    var activeNames = (products || []).map(function (product) { return String(product && product.name || '').trim(); }).filter(Boolean);
    if (isLocalPreviewHost()) {
      var rows = (items || []).map(function (item) {
        var product = byId[cartPageProductId(item)];
        return product ? cartMirrorRowHtml(item, product) : '';
      }).filter(Boolean);
      var renderKey = cartItemsSignature(items || []) + '|' + rows.join('').length;
      if (area.getAttribute('data-ab-render-key') !== renderKey) {
        var giftRow = area.querySelector('.ab-cart-gift-row');
        if (giftRow) giftRow.remove();
        area.innerHTML = rows.join('');
        if (giftRow) area.appendChild(giftRow);
        area.setAttribute('data-ab-render-key', renderKey);
      }
      var itemCount = (items || []).reduce(function (total, item) {
        return total + Math.max(1, Number(item && item.selectedQty) || 1);
      }, 0);
      var localTotal = cartTotalFromProducts(items || [], products || []);
      var summary = document.querySelector('app-cart-information .select-items-area, app-cart .select-items-area');
      if (summary) {
        updateNodeText(summary.querySelector('.select-items-left h3, h3'), 'মোট আইটেম(' + itemCount + ')');
        updateNodeText(summary.querySelector('.select-items-right h3'), 'সর্বমোট টাকা : ' + money(localTotal));
      }
      ensureCartBottom();
      updateCartCheckoutCtas(localTotal);
      placeCartSummaryInsideItems();
      return;
    }

    area.querySelectorAll('.cart-card:not(.ab-live-cart-page-item)').forEach(function (row) {
      var title = row.querySelector('.cart-text-info h3');
      var name = String(title && title.textContent || '').trim();
      row.classList.toggle('ab-cart-native-stale', !name || activeNames.indexOf(name) === -1);
    });

    area.querySelectorAll('.ab-live-cart-page-item:not(.ab-cart-gift-row)').forEach(function (row) {
      if (paidIds.indexOf(row.getAttribute('data-product-id') || '') === -1) row.remove();
    });

    (items || []).forEach(function (item) {
      var productId = cartPageProductId(item);
      var product = byId[productId];
      if (!product) return;
      var quantity = Math.max(1, Number(item && item.selectedQty) || 1);
      var injected = area.querySelector('.ab-live-cart-page-item[data-product-id="' + escapeHtml(productId) + '"]');
      var nativeMatch = Array.prototype.slice.call(area.querySelectorAll('.cart-card:not(.ab-live-cart-page-item)')).find(function (row) {
        var title = row.querySelector('.cart-text-info h3');
        return Boolean(title && (title.textContent || '').trim() === String(product.name || '').trim());
      });
      if (nativeMatch) {
        syncCartRowQuantity(nativeMatch, quantity);
        if (injected) injected.remove();
        return;
      }
      var row = injected;
      if (!row) {
        var template = area.querySelector('.cart-card:not(.ab-cart-gift-row)');
        if (!template) {
          area.insertAdjacentHTML('beforeend', cartMirrorRowHtml(item, product));
          return;
        }
        row = template.cloneNode(true);
        row.classList.remove('ab-cart-native-stale');
        row.classList.add('ab-live-cart-item', 'ab-live-cart-page-item');
        row.querySelectorAll('.ab-cart-native-author, .ab-cart-native-discount').forEach(function (node) { node.remove(); });
        area.appendChild(row);
      }
      row.setAttribute('data-product-id', productId);
      var image = row.querySelector('.cart-img img');
      if (image) {
        image.setAttribute('src', imageUrl(product.images && product.images[0]));
        image.setAttribute('alt', product.name || 'বই');
      }
      updateNodeText(row.querySelector('.cart-text-info h3'), product.name || '');
      updateNodeText(row.querySelector('.cart-text-info > p'), authorName(product));
      var unitPriceNode = row.querySelector('.cart-text-info h4');
      if (unitPriceNode) {
        unitPriceNode.classList.add('cart-product-price');
        var unitPriceHtml = productPriceHtml(product);
        if (unitPriceNode.innerHTML !== unitPriceHtml) unitPriceNode.innerHTML = unitPriceHtml;
      }
      updateNodeText(row.querySelector('.cart-price-area h3'), money(finalPrice(product) * quantity));
      var remove = row.querySelector('.cart-text-info ul [data-ab-cart-op], .cart-text-info ul button, .cart-text-info ul span');
      if (remove) {
        remove.setAttribute('data-ab-cart-op', 'remove');
        remove.setAttribute('aria-label', 'কার্ট থেকে সরান');
        if (remove.tagName === 'BUTTON') remove.setAttribute('type', 'button');
      }
      var controls = row.querySelectorAll('.quantity-area .q-icon span');
      if (controls[0]) {
        controls[0].setAttribute('data-ab-cart-op', 'plus');
        controls[0].setAttribute('aria-label', 'পরিমাণ বাড়ান');
      }
      if (controls[1]) {
        controls[1].setAttribute('data-ab-cart-op', 'minus');
        controls[1].setAttribute('aria-label', 'পরিমাণ কমান');
        controls[1].classList.toggle('is-disabled', quantity <= 1);
      }
      syncCartRowQuantity(row, quantity);
    });

    var total = cartTotalFromProducts(items || [], products || []);
    var summary = document.querySelectorAll('app-cart-information .select-items-area h3');
    updateNodeText(summary[0], 'মোট আইটেম(' + String((items || []).length) + ')');
    updateNodeText(summary[1], 'সর্বমোট টাকা : ' + money(total));
    updateCartCheckoutCtas(total);
    placeCartSummaryInsideItems();
  }

  function renderCartGiftRow(earned) {
    var area = document.querySelector('app-cart-information .cart-area-main');
    var existing = area && area.querySelector('.ab-cart-gift-row');
    if (!earned || !area) {
      if (existing) existing.remove();
      return;
    }
    var notebook = cartOfferNotebook || {};
    if (!notebook._id && !notebook.name) return;
    var row = existing;
    if (!row) {
      var template = area.querySelector('.cart-card:not(.ab-cart-gift-row)');
      if (!template) return;
      row = template.cloneNode(true);
      row.classList.remove('ab-cart-native-stale');
      row.classList.add('ab-live-cart-page-item', 'ab-cart-gift-row');
      row.removeAttribute('data-product-id');
      row.removeAttribute('aria-busy');
      row.classList.remove('ab-cart-removing');
      row.querySelectorAll('.quantity-area, .cart-text-info ul, .ab-cart-native-author, .ab-cart-native-discount').forEach(function (node) { node.remove(); });
      area.appendChild(row);
    }
    var notebookName = notebook.name || cartOfferConfig && cartOfferConfig.giftProduct && cartOfferConfig.giftProduct.name || 'ফ্রি নোটবুক';
    var notebookCover = notebookImageUrl(notebook);
    var image = row.querySelector('.cart-img img');
    if (image && notebookCover) {
      if (image.getAttribute('src') !== notebookCover) image.setAttribute('src', notebookCover);
      if (image.getAttribute('alt') !== notebookName) image.setAttribute('alt', notebookName);
    }
    updateNodeText(row.querySelector('.cart-text-info h3'), notebookName);
    var label = row.querySelector('.cart-text-info > p');
    updateNodeText(label, 'ফ্রি উপহার · ' + String(NOTEBOOK_PAGE_COUNT).replace(/\\d/g, function (digit) { return String.fromCharCode(0x09e6 + Number(digit)); }) + ' পৃষ্ঠা');
    if (label) label.classList.add('ab-cart-gift-label');
    updateNodeText(row.querySelector('.cart-text-info h4'), money(0));
    updateNodeText(row.querySelector('.cart-price-area h3'), money(0));
  }

  function updateAuthenticatedCartItem(productId, operation) {
    if (isLocalPreviewHost()) return updateGuestCartItem(productId, operation);
    var authorization = cartAuthorization();
    if (!authorization) return updateGuestCartItem(productId, operation);
    return fetchJson('/cart/get-carts-by-user', {
      headers: { Authorization: authorization },
    }, RECOMMENDATION_API_BASE).then(function (result) {
      var carts = result && Array.isArray(result.data) ? result.data : [];
      var cart = carts.find(function (entry) {
        var product = entry && entry.product;
        var specialPackage = entry && entry.specialPackage;
        return String(product && product._id || product || specialPackage && specialPackage._id || specialPackage || '') === String(productId);
      });
      if (!cart || !cart._id) return false;
      var path = operation === 'remove' ? '/cart/delete/' + encodeURIComponent(cart._id) :
        '/cart/update-qty/' + encodeURIComponent(cart._id);
      var options = operation === 'remove' ? {
        method: 'DELETE', headers: { Authorization: authorization },
      } : {
        method: 'PUT',
        headers: { Authorization: authorization, 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectedQty: 1, type: operation === 'plus' ? 'increment' : 'decrement' }),
      };
      return fetchJson(path, options, RECOMMENDATION_API_BASE).then(function (updateResult) {
        if (!updateResult || updateResult.success === false) return false;
        return Promise.resolve(syncAuthenticatedCartUi()).then(function () { return true; });
      });
    });
  }

  function pushProductPageAddToCartTracking(productId) {
    if (!isProductPage()) return;
    pushAddToCartTracking(productId);
  }

  function pushAddToCartTracking(productId) {
    var ids = Array.isArray(productId) ? productId : [productId];
    var items = ids.map(function (id) {
      var product = cartProductCache[String(id)] ||
        (currentProduct && String(currentProduct._id || '') === String(id) ? currentProduct : null);
      return product ? { item_id: String(id), item_name: product.name || product.nameEn || '', price: finalPrice(product), quantity: 1 } : null;
    }).filter(Boolean);
    if (!items.length) return;
    window.dataLayer = window.dataLayer || [];
    window.__amolCartUiEventHandled = true;
    try {
      window.dataLayer.push({ ecommerce: null });
      window.dataLayer.push({
        event: 'add_to_cart',
        __amolCartUiHandled: true,
        ecommerce: {
          currency: 'BDT',
          value: items.reduce(function (sum, item) { return sum + item.price; }, 0),
          items: items,
        },
      });
    } finally {
      window.__amolCartUiEventHandled = false;
    }
  }

  function addProductToCart(productId, button, requireSaved, collectionSource) {
    if (!productId) return Promise.resolve();
    var authorization = cartAuthorization();
    if (isLocalPreviewHost()) {
      addGuestProductToCart(productId, button, collectionSource);
      pushProductPageAddToCartTracking(productId);
      if (authorization) {
        fetchJson('/cart/add-to-cart', {
          method: 'POST',
          headers: { Authorization: authorization, 'Content-Type': 'application/json' },
          body: JSON.stringify({ product: productId, selectedQty: 1, cartType: 0, collectionSource: collectionSource }),
        }, RECOMMENDATION_API_BASE);
      }
      return Promise.resolve();
    }
    if (authorization) {
      var previousLabel = button && button.textContent;
      if (button) {
        button.textContent = 'Adding…';
        button.disabled = true;
      }
      return fetchJson('/cart/add-to-cart', {
        method: 'POST',
        headers: { Authorization: authorization, 'Content-Type': 'application/json' },
        body: JSON.stringify({ product: productId, selectedQty: 1, cartType: 0, collectionSource: collectionSource }),
      }, RECOMMENDATION_API_BASE).then(function (result) {
        if (!result || result.success === false) {
          if (requireSaved) throw new Error('Cart add failed');
          addGuestProductToCart(productId, button, collectionSource);
          pushProductPageAddToCartTracking(productId);
          return;
        }
        window.dispatchEvent(new CustomEvent('ab-cart-updated', { detail: { product: productId } }));
        window.dispatchEvent(new CustomEvent('amol-cart-added', { detail: { product: productId } }));
        pushProductPageAddToCartTracking(productId);
        pulseStickyCart();
        return syncAuthenticatedCartUi(requireSaved);
      }).finally(function () {
        if (!button) return;
        button.textContent = button.getAttribute('data-ab-action-label') === 'cart'
          ? (productIdIsInCart(productId) ? 'Go to Cart' : 'Add to Cart')
          : (previousLabel || 'Add to Cart');
        button.disabled = false;
      });
    }
    addGuestProductToCart(productId, button, collectionSource);
    pushProductPageAddToCartTracking(productId);
    return Promise.resolve();
  }

  function bookSelectionState(scope) {
    var items = !isLocalPreviewHost() && cartAuthorization() ? productAccountCartItems : storedGuestCartItems();
    var rows = items.filter(function (item) {
      return !item.specialPackage && Number(item.cartType || 0) === 0 && scope.indexOf(cartPageProductId(item)) !== -1;
    });
    return {
      productIds: rows.map(cartPageProductId),
      signature: rows.map(function (item) { return cartPageProductId(item) + ':' + Math.max(1, Number(item.selectedQty) || 1); }).sort().join('|'),
    };
  }

  // Curated book pages use the same cache, guest cart and authenticated cart mutations.
  window.AmolBookSelection = {
    price: finalPrice,
    checkout: goToCheckout,
    state: function (scope) {
      var ready = !isLocalPreviewHost() && cartAuthorization() ? syncAuthenticatedCartUi(true) : Promise.resolve();
      return ready.then(function () { return bookSelectionState(scope); });
    },
    decorateOrder: function (data) {
      var items = storedGuestCartItems();
      if (Array.isArray(data.cartData)) data.cartData = data.cartData.map(function (item) {
        var saved = items.find(function (row) { return cartPageProductId(row) === cartPageProductId(item); });
        return saved && saved.collectionSource === 'abdullah-jahangir'
          ? Object.assign({}, item, { collectionSource: saved.collectionSource }) : item;
      });
      return data;
    },
    add: function (products, scope) {
      if (!Array.isArray(products) || !products.length || products.length > 6 || products.some(function (product) {
        return !product || !/^[a-f0-9]{24}$/i.test(String(product._id || ''));
      })) return Promise.reject(new Error('Invalid selection'));
      scope = scope || products.map(function (product) { return String(product._id); });
      if (!Array.isArray(scope) || scope.length > 6 || scope.some(function (id) { return !/^[a-f0-9]{24}$/i.test(id); }) || products.some(function (product) { return scope.indexOf(String(product._id)) === -1; })) return Promise.reject(new Error('Invalid collection'));
      var selectedIds = products.map(function (product) { return String(product._id); });
      rememberCartProducts(products);
      var signedIn = !isLocalPreviewHost() && !!cartAuthorization();
      var ready = signedIn ? syncAuthenticatedCartUi(true) : Promise.resolve();
      suppressAddedCartModalUntil = Date.now() + 30000;
      return ready.then(function () {
        return products.reduce(function (pending, product) {
          return pending.then(function () {
            if (productIdIsInCart(product._id)) {
              if (signedIn) {
                var existing = productAccountCartItems.find(function (row) { return cartPageProductId(row) === String(product._id); });
                if (!existing || !existing._id) throw new Error('Cart unavailable');
                return fetchJson('/cart/update/' + encodeURIComponent(existing._id), {
                  method: 'PUT', headers: { Authorization: cartAuthorization(), 'Content-Type': 'application/json' },
                  body: JSON.stringify({ collectionSource: 'abdullah-jahangir' }),
                }, RECOMMENDATION_API_BASE).then(function (result) {
                  if (!result || result.success === false) throw new Error('Cart update failed');
                  return syncAuthenticatedCartUi(true);
                });
              }
              var items = storedGuestCartItems();
              items.forEach(function (row) { if (cartPageProductId(row) === String(product._id)) row.collectionSource = 'abdullah-jahangir'; });
              setGuestCartItems(items);
              return;
            }
            return addProductToCart(product._id, null, true, 'abdullah-jahangir');
          });
        }, Promise.resolve());
      }).then(function () {
        // Reconcile only this collection when its own purchase action is used.
        if (!signedIn) {
          var items = storedGuestCartItems().filter(function (item) {
            var id = cartPageProductId(item);
            return item.specialPackage || Number(item.cartType || 0) !== 0 || scope.indexOf(id) === -1 || selectedIds.indexOf(id) !== -1;
          });
          setGuestCartItems(items);
          updateNativeCartCount(items);
          return syncGuestCartUi();
        }
        var stale = productAccountCartItems.filter(function (item) {
          var id = cartPageProductId(item);
          return !item.specialPackage && Number(item.cartType || 0) === 0 && scope.indexOf(id) !== -1 && selectedIds.indexOf(id) === -1;
        });
        return stale.reduce(function (pending, item) {
          return pending.then(function () {
            return fetchJson('/cart/delete/' + encodeURIComponent(item._id), {
              method: 'DELETE', headers: { Authorization: cartAuthorization() },
            }, RECOMMENDATION_API_BASE).then(function (result) {
              if (!result || result.success === false) throw new Error('Cart update failed');
            });
          });
        }, Promise.resolve()).then(function () { return syncAuthenticatedCartUi(true); });
      }).then(function () { return bookSelectionState(scope); }).finally(function () { suppressAddedCartModalUntil = 0; });
    },
  };
  window.dispatchEvent(new Event('amol-book-selection-ready'));

  function addGuestSpecialPackageToCart(packageId, button) {
    var items = storedGuestCartItems();
    var index = items.findIndex(function (item) {
      return item && String(item.specialPackage || '') === String(packageId) && Number(item.cartType) === 1;
    });
    if (index === -1) {
      items.push({ specialPackage: packageId, selectedQty: 1, selectedVariation: null, cartType: 1 });
    } else {
      items[index].selectedQty = Math.max(1, Number(items[index].selectedQty) || 1) + 1;
    }
    setGuestCartItems(items);
    updateNativeCartCount(items);
    pulseStickyCart();
    syncGuestCartUi();
    if (!button) return;
    showAddedSpecialPackageModal(packageId);
    button.textContent = 'Added';
    window.setTimeout(function () {
      button.textContent = 'Add to Cart';
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }, 900);
  }

  function addSpecialPackageToCart(packageId, button) {
    if (!packageId) return Promise.resolve(false);
    var authorization = cartAuthorization();
    var payload = { specialPackage: packageId, selectedQty: 1, selectedVariation: null, cartType: 1 };
    if (button) {
      button.textContent = 'Adding…';
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
    }
    if (isLocalPreviewHost()) {
      addGuestSpecialPackageToCart(packageId, button);
      if (authorization) {
        fetchJson('/cart/add-to-cart', {
          method: 'POST',
          headers: { Authorization: authorization, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }, RECOMMENDATION_API_BASE);
      }
      return Promise.resolve(true);
    }
    if (!authorization) {
      addGuestSpecialPackageToCart(packageId, button);
      return Promise.resolve(true);
    }
    return fetchJson('/cart/add-to-cart', {
      method: 'POST',
      headers: { Authorization: authorization, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }, RECOMMENDATION_API_BASE).then(function (result) {
      if (!result || result.success === false) {
        addGuestSpecialPackageToCart(packageId, button);
        return true;
      }
      window.dispatchEvent(new CustomEvent('ab-cart-updated', { detail: { specialPackage: packageId } }));
      pulseStickyCart();
      return syncAuthenticatedCartUi().then(function () {
        if (button) showAddedSpecialPackageModal(packageId);
        return true;
      });
    }).finally(function () {
      if (!button || button.textContent === 'Added') return;
      button.textContent = 'Add to Cart';
      button.disabled = false;
      button.removeAttribute('aria-busy');
    });
  }

  function nativeProductCardSlug(target) {
    var card = target && target.closest && target.closest('app-product-card-one, app-product-card-two, .card');
    var link = target && target.closest && target.closest('a[href*="/product-details/"]');
    if (!link && card) link = card.querySelector('a[href*="/product-details/"]');
    if (!link) return '';
    try {
      var url = new URL(link.getAttribute('href') || link.href || '', window.location.origin);
      var match = url.pathname.match(/\\/product-details\\/([^/?#]+)/);
      return match ? decodeURIComponent(match[1]) : '';
    } catch (_) {
      return '';
    }
  }

  function productSlugFromLink(link) {
    if (!link) return '';
    try {
      var url = new URL(link.getAttribute('href') || link.href || '', window.location.origin);
      var match = url.pathname.match(/\\/product-details\\/([^/?#]+)/);
      return match ? decodeURIComponent(match[1]) : '';
    } catch (_) {
      return '';
    }
  }

  function boughtTogetherSelectedSlugs(button) {
    var section = button && button.closest && button.closest('app-bought-together, .bought-together-section');
    if (!section) return [];
    var products = Array.prototype.slice.call(section.querySelectorAll('.product-item'));
    var hasCheckboxes = products.some(function (item) { return item.querySelector('input[type="checkbox"]'); });
    var seen = {};
    return products.map(function (item) {
      var checkbox = item.querySelector('input[type="checkbox"]');
      if (hasCheckboxes && checkbox && !checkbox.checked) return '';
      var link = item.querySelector('a[href*="/product-details/"], .product-image[href*="/product-details/"], .product-name[href*="/product-details/"]');
      var slug = productSlugFromLink(link);
      if (!slug || seen[slug]) return '';
      seen[slug] = true;
      return slug;
    }).filter(Boolean);
  }

  function addBoughtTogetherToCart(button) {
    if (button && button.disabled) return;
    if (boughtTogetherIsInCart(button)) { openCartPage(); return; }
    var slugs = boughtTogetherSelectedSlugs(button);
    if (!slugs.length) return;
    if (button) {
      button.disabled = true;
      button.textContent = 'Adding…';
    }
    suppressAddedCartModalUntil = Date.now() + 5000;
    return Promise.all(slugs.map(function (slug) {
      return fetchJson('/product/get-by-slug/' + encodeURIComponent(slug), null, CATALOG_API_BASE)
        .then(function (result) { return result && result.data; });
    })).then(function (products) {
      products = (products || []).filter(function (product) { return product && product._id; });
      if (!products.length) return;
      rememberCartProducts(products);
      return Promise.all(products.map(function (product) {
        return addProductToCart(product._id, null);
      })).then(function () {
        suppressAddedCartModalUntil = 0;
        var lastProductId = products[products.length - 1]._id;
        if (desktopCartFeedback()) {
          // The individual adds above were kept quiet; show one cart animation for the set.
          desktopCartPlayedAt = 0;
          playDesktopCartAdded();
          afterDesktopCartLanding(function () { showAddedCartModal(lastProductId); });
        } else {
          showAddedCartModal(lastProductId);
        }
        pulseStickyCart();
        updateStickyProductActions();
      });
    }).finally(function () {
      if (!button) return;
      button.disabled = false;
      repairBoughtTogetherActionLabels();
    });
  }

  function addGuestProductToCart(productId, button, collectionSource) {
    if (!productId) return;
    var cachedProduct = cartProductCache[String(productId)];
    var key = cartStorageKey();
    var items = [];
    try { items = JSON.parse(localStorage.getItem(key) || '[]') || []; } catch (_) { items = []; }
    var index = items.findIndex(function (item) { return item && item.product === productId && !item.selectedVariation; });
    if (index === -1) {
      items.push({ product: productId, selectedQty: 1, cartType: 0, collectionSource: collectionSource });
    } else {
      items[index].selectedQty = Math.max(1, Number(items[index].selectedQty) || 1) + 1;
    }
    authenticatedCartItemsOverride = null;
    localStorage.setItem(key, JSON.stringify(items));
    if (isLocalPreviewHost()) localStorage.setItem('Amolbooks_USER_CART_1', JSON.stringify(items));
    if (isLocalPreviewHost()) setTabCartItems(items);
    window.dispatchEvent(new Event('storage'));
    window.dispatchEvent(new CustomEvent('ab-cart-updated', { detail: { product: productId } }));
    window.dispatchEvent(new CustomEvent('amol-cart-added', { detail: { product: productId } }));
    pulseStickyCart();
    if (cartPageOpen() && cachedProduct) {
      var cachedProducts = items.map(function (item) { return cartProductCache[cartPageProductId(item)]; }).filter(Boolean);
      if (cachedProducts.length === items.length) {
        syncNativeCartPage(items, cachedProducts);
        renderCartOffer(items, cachedProducts);
        renderCartRecentlyViewed(items);
      }
    }
    syncGuestCartUi();
    if (button) {
      var previous = button.textContent;
      button.textContent = 'Added';
      button.disabled = true;
      window.setTimeout(function () {
        button.textContent = button.getAttribute('data-ab-action-label') === 'cart'
          ? (productIdIsInCart(productId) ? 'Go to Cart' : 'Add to Cart')
          : (previous || 'Add to Cart');
        button.disabled = false;
      }, 900);
    }
  }

  function section(title, body, className) {
    return '<section class="ab-product-section ' + escapeHtml(className || '') + '">' +
      '<h2 class="ab-section-heading">' + escapeHtml(title) + '</h2>' + body + '</section>';
  }

  function factItem(label, icon, value, subValue, strongValue) {
    if (!value && !subValue && !strongValue) return '';
    var hasIcon = !!String(icon || '').trim();
    var iconHtml = icon === 'book'
      ? '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><path d="M4.5 5.25c0-.83.67-1.5 1.5-1.5h5.25c.97 0 1.75.78 1.75 1.75v14.25c0-.97-.78-1.75-1.75-1.75H6c-.83 0-1.5-.67-1.5-1.5V5.25Z" stroke-width="1.7" stroke-linejoin="round"/><path d="M19.5 5.25c0-.83-.67-1.5-1.5-1.5h-5.25c-.97 0-1.75.78-1.75 1.75v14.25c0-.97.78-1.75 1.75-1.75H18c.83 0 1.5-.67 1.5-1.5V5.25Z" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 5.5v14.25" stroke-width="1.7" stroke-linecap="round"/></svg>'
      : escapeHtml(icon);
    return '<div class="ab-fact' + (hasIcon ? '' : ' ab-fact-no-icon') + '">' +
      '<p class="ab-fact-label">' + escapeHtml(label) + '</p>' +
      (hasIcon ? '<div class="ab-fact-icon" aria-hidden="true">' + iconHtml + '</div>' : '') +
      '<p class="ab-fact-value">' +
        (strongValue ? '<span class="ab-fact-value-strong">' + escapeHtml(strongValue) + '</span>' : escapeHtml(value || '')) +
        (subValue ? '<span class="ab-fact-sub">' + escapeHtml(subValue) + '</span>' : '') +
      '</p>' +
    '</div>';
  }

  function productFactsHtml(product) {
    var pageCount = Number(product && product.totalPages) || 0;
    var language = firstName(product && product.language);
    var publisher = firstName(product && product.publisher);
    var authors = firstName(product && product.author);
    var country = product && product.country || '';
    var items = [
      factItem('Genre', '▦', firstCategoryName(product), '', ''),
      factItem('Number of Pages', '', '', pageCount ? 'Pages' : '', pageCount ? String(pageCount) : ''),
      factItem('Language', '', '', language, languageCode(product && product.language)),
      factItem('Publication', 'book', publisher, '', ''),
      factItem('Author', '✒', authors, '', ''),
      factItem('ISBN', '▧', product && (product.isbn || product.sku) || '', '', ''),
      factItem('Edition', '', '', product && product.edition || '', publicationYear(product)),
      factItem('Country', '', '', country, countryCode(country)),
    ].filter(Boolean).join('');
    if (!items) return '';
    return '<section class="ab-facts-section" aria-label="Product information">' +
      '<div class="ab-facts-strip">' + items + '</div>' +
    '</section>';
  }

  function authorHtml(author, fallback) {
    var source = author || fallback || {};
    var authorId = source._id || fallback && fallback._id || '';
    var slug = source.slug || fallback && fallback.slug || '';
    var name = source.name || fallback && fallback.name || 'লেখক';
    var authorImage = source.image || source.imageUrl || source.imagePath ||
      fallback && (fallback.image || fallback.imageUrl || fallback.imagePath) || legacyAuthorImageById[String(authorId)] || '';
    var href = slug ? '/author-list/author-details/' + routePart(slug) : '#';
    var description = safeRichHtml(
      source.description || source.descriptionEn || source.biography || source.bio || source.about ||
      fallback && (fallback.description || fallback.descriptionEn || fallback.biography || fallback.bio || fallback.about) || '',
    );
    var followers = Math.max(0, Number(source.followers) || 0);
    return '<article class="ab-author-card">' +
      '<img class="ab-author-image" src="' + escapeHtml(imageUrl(authorImage)) + '" alt="' + escapeHtml(name) + '" loading="lazy" decoding="async" data-author-id="' + escapeHtml(authorId) + '" data-ab-fallback="/assets/images/avatar/user_low.png" onerror="this.onerror=null;this.src=this.dataset.abFallback">' +
      '<div class="ab-author-body">' +
        '<a class="ab-author-name" href="' + escapeHtml(href) + '">' + escapeHtml(name) + '</a>' +
        (followers ? '<p class="ab-author-meta">' + escapeHtml(followers.toLocaleString('en-US')) + ' followers</p>' : '') +
      '</div>' +
      (description
        ? '<div class="ab-author-description">' + description + '</div>'
        : '<p class="ab-author-description-empty">লেখকের পরিচিতি এখনো যোগ করা হয়নি।</p>') +
    '</article>';
  }

  function hydrateAuthorImages(root) {
    if (!root) return;
    root.querySelectorAll('.ab-author-image[data-author-id]').forEach(function (image) {
      var authorId = image.getAttribute('data-author-id');
      var fallback = image.getAttribute('data-ab-fallback') || '/assets/images/avatar/user_low.png';
      if (image.getAttribute('src') === fallback) image.removeAttribute('data-ab-author-image-loading');
      if (!authorId || image.getAttribute('data-ab-author-image-loading')) return;
      image.setAttribute('data-ab-author-image-loading', 'true');
      fetchJson('/author/' + encodeURIComponent(authorId), { cache: 'no-store' }, CATALOG_API_BASE).then(function (result) {
        var author = result && result.data || {};
        var source = author.image || author.imageUrl || author.imagePath || '';
        if (!source) return;
        image.setAttribute('data-ab-author-image-source', imageUrl(source));
        image.src = imageUrl(source);
      });
    });
  }

  function relatedProducts(product) {
    var categories = Array.isArray(product.category) ? product.category : [];
    var categoryId = categories[0] && categories[0]._id;
    if (!categoryId) return Promise.resolve(null);
    return fetchJson('/product/get-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filter: { status: 'publish', quantity: { $gt: 0 }, 'category._id': categoryId },
        pagination: { pageSize: 9, currentPage: 0 },
        sort: { totalSold: -1, priority: -1 },
        select: {
          name: 1, slug: 1, images: 1, salePrice: 1, afterDiscountPrice: 1,
          discountAmount: 1, discountType: 1, author: 1,
        },
      }),
    }, CATALOG_API_BASE).then(function (result) {
      var products = result && Array.isArray(result.data) ? result.data : [];
      products = products.filter(function (entry) { return entry && entry.slug !== product.slug; }).slice(0, 8);
      return products.length ? { success: true, data: { source: 'related', products: products } } : null;
    });
  }

  function publisherIdOf(product) {
    var publisher = Array.isArray(product && product.publisher) ? product.publisher[0] : product && product.publisher;
    return publisher && publisher._id ? String(publisher._id) : '';
  }

  function publisherProducts(product, library) {
    var publisherId = publisherIdOf(product);
    if (!publisherId) return Promise.resolve([]);
    function others(products) {
      return products.filter(function (entry) {
        return entry && String(entry._id || '') !== String(product._id || '') && entry.slug !== product.slug;
      }).slice(0, 8);
    }
    /* The library already holds the whole in-stock catalogue in the same order,
       so while the catalogue fits in it the shelf needs no request of its own. */
    var catalogue = library && Array.isArray(library.data) ? library.data : null;
    if (catalogue && catalogue.length && Number(library.count) <= catalogue.length) {
      return Promise.resolve(others(catalogue.filter(function (entry) {
        return publisherIdOf(entry) === publisherId;
      })));
    }
    return fetchJsonWithRetry('/product/get-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filter: { status: 'publish', quantity: { $gt: 0 }, 'publisher._id': publisherId },
        pagination: { pageSize: 9, currentPage: 0 },
        sort: { totalSold: -1, priority: -1 },
        select: {
          name: 1, slug: 1, images: 1, salePrice: 1, afterDiscountPrice: 1,
          discountAmount: 1, discountType: 1, author: 1, publisher: 1,
        },
      }),
    }, CATALOG_API_BASE).then(function (result) {
      return others(result && Array.isArray(result.data) ? result.data : []);
    });
  }

  function recommendations(product) {
    return relatedProducts(product);
  }

  function recommendationsHtml(payload) {
    var data = payload && payload.data || {};
    var products = Array.isArray(data.products) ? data.products : [];
    if (!products.length) return '';
    var title = 'Customers Bought Together';
    var cards = products.map(function (product) {
      var price = finalPrice(product);
      var sale = Number(product.salePrice) || 0;
      var author = Array.isArray(product.author) && product.author[0] ? product.author[0].name : '';
      var href = '/product-details/' + routePart(product.slug);
      return '<article class="ab-product-card">' +
        '<a class="ab-product-link" href="' + escapeHtml(href) + '" aria-label="' + escapeHtml((product.name || 'বই') + ' দেখুন') + '">' +
          '<img src="' + escapeHtml(imageUrl(product.images && product.images[0], '/assets/images/placeholder/test.png')) + '" alt="' + escapeHtml(product.name || 'বই') + '" loading="lazy" decoding="async">' +
        '</a>' +
        '<h3 class="ab-product-name"><a class="ab-product-link" href="' + escapeHtml(href) + '">' + escapeHtml(product.name || '') + '</a></h3>' +
        '<p class="ab-product-author">' + escapeHtml(author) + '</p>' +
        '<p class="ab-product-price"><span class="ab-product-current-price">' + escapeHtml(money(price)) + '</span>' +
          (sale > price ? '<span class="ab-product-old-price">' + escapeHtml(money(sale)) + '</span>' : '') + '</p>' +
        '<button class="ab-add-cart-button" type="button" data-product-id="' + escapeHtml(product._id || '') + '" aria-live="polite">Add to Cart</button>' +
      '</article>';
    }).join('');
    return section(title, '<div class="ab-product-grid" role="region" aria-label="Customers Bought Together products" tabindex="0">' + cards + '</div>', 'ab-recommendation-section');
  }

  function libraryProductHtml(product, badge) {
    var price = finalPrice(product);
    var percent = discountPercent(product);
    var author = Array.isArray(product.author) && product.author[0] ? product.author[0].name : '';
    var href = '/product-details/' + routePart(product.slug);
    var badgeText = String(badge || '').trim();
    return '<article class="ab-library-card">' +
      '<a class="ab-library-link" href="' + escapeHtml(href) + '">' +
        '<div class="ab-library-image-wrap">' +
          '<img class="ab-library-image" src="' + escapeHtml(imageUrl(product.images && product.images[0], '/assets/images/placeholder/test.png')) + '" alt="' + escapeHtml(product.name || 'বই') + '" loading="lazy" decoding="async">' +
          (badgeText ? '<span class="ab-library-rank-badge">' + escapeHtml(badgeText) + '</span>' : '') +
          (percent ? '<span class="ab-library-discount" aria-label="' + escapeHtml(percent + ' percent discount') + '">' + escapeHtml(percent) + '%<small>OFF</small></span>' : '') +
        '</div>' +
        '<h3 class="ab-library-title">' + escapeHtml(product.name || '') + '</h3>' +
        '<p class="ab-library-author">' + escapeHtml(author) + '</p>' +
        '<p class="ab-library-price">' + escapeHtml(money(price)) + '</p>' +
      '</a>' +
      '<button class="ab-add-cart-button ab-library-cart" type="button" data-product-id="' + escapeHtml(product._id || '') + '" aria-live="polite">Add to Cart</button>' +
    '</article>';
  }

  function publisherShelfHtml(products, product) {
    if (!products.length) return '';
    // Name the publisher and link its full list, so the shelf reads as "more from this publisher".
    var publisher = Array.isArray(product && product.publisher) ? product.publisher[0] : product && product.publisher;
    var source = publisher && publisher.name
      ? '<p class="ab-shelf-source">প্রকাশক: <a href="/product-list?publisher=' + encodeURIComponent(publisher.slug || '') +
        (publisher._id ? '&amp;publisherId=' + encodeURIComponent(String(publisher._id)) : '') + '">' + escapeHtml(publisher.name) +
        '</a><span aria-hidden="true"> · </span><a href="/product-list?publisher=' + encodeURIComponent(publisher.slug || '') +
        (publisher._id ? '&amp;publisherId=' + encodeURIComponent(String(publisher._id)) : '') + '">সব বই দেখুন →</a></p>'
      : '';
    return '<section class="ab-publisher-shelf" aria-labelledby="ab-publisher-shelf-heading">' +
      '<h2 class="ab-library-heading" id="ab-publisher-shelf-heading">এই প্রকাশনীর অন্যান্য বই</h2>' + source +
      '<div class="ab-library-grid" role="region" aria-label="এই প্রকাশনীর অন্যান্য বই">' +
        products.map(function (product) { return libraryProductHtml(product, ''); }).join('') +
      '</div></section>';
  }

  /* The app's own recently-viewed carousel squeezes four covers into a phone
     row. Its stored products (newest first) feed a shelf like the others,
     with current catalogue prices where the library has the book. */
  function recentShelfProducts(product, library) {
    var current = {};
    (library && Array.isArray(library.data) ? library.data : []).forEach(function (entry) {
      if (entry && entry._id) current[String(entry._id)] = entry;
    });
    var viewed = [];
    try { viewed = JSON.parse(localStorage.getItem(nativeRecentlyViewedStorageKey) || '[]'); } catch (_) { viewed = []; }
    if (!Array.isArray(viewed) || !viewed.length) {
      var ids = [];
      try { ids = JSON.parse(localStorage.getItem(recentlyViewedStorageKey) || '[]'); } catch (_) { ids = []; }
      viewed = (Array.isArray(ids) ? ids : []).map(function (id) { return current[String(id)]; });
    }
    var seen = {};
    return viewed.filter(function (entry) {
      var id = entry && String(entry._id || '');
      if (!id || seen[id] || id === String(product._id || '') || entry.slug === product.slug) return false;
      seen[id] = true;
      return true;
    }).map(function (entry) {
      return current[String(entry._id)] || entry;
    }).slice(0, 6);
  }

  function recentShelfHtml(products) {
    if (!products.length) return '';
    return '<section class="ab-recent-shelf" aria-labelledby="ab-recent-shelf-heading">' +
      '<h2 class="ab-library-heading" id="ab-recent-shelf-heading">সর্বশেষ দেখা বই</h2>' +
      '<div class="ab-library-grid" role="region" aria-label="সর্বশেষ দেখা বই">' +
        products.map(function (product) { return libraryProductHtml(product, ''); }).join('') +
      '</div></section>';
  }

  function productCategories(product) {
    var categories = Array.isArray(product && product.category) ? product.category : [];
    return categories.map(function (category) {
      if (!category) return null;
      var name = firstName(category);
      if (!name) return null;
      return {
        key: String(category._id || name),
        name: name,
      };
    }).filter(Boolean);
  }

  function categoryShelfTitle(name) {
    var value = String(name || '').trim();
    if (/কুরআন|quran/i.test(value)) return 'কুরআন শেখার বই';
    if (/হাদিস|hadith/i.test(value)) return 'হাদিসের বই';
    if (/সীরাত|সিরাত|seerah/i.test(value)) return 'সিরাত গ্রন্থসমূহ';
    if (/দোয়া|দুআ|দরূদ|যিকর/i.test(value)) return 'দোয়া, দরূদ ও যিকরের বই';
    if (/আত্মশুদ্ধি|অনুপ্রেরণা/i.test(value)) return 'আত্মশুদ্ধি ও অনুপ্রেরণার বই';
    if (/প্রোডাক্টিভ/i.test(value)) return 'প্রোডাক্টিভিটির বই';
    if (/ইসলামে নারী|নারী/i.test(value)) return 'ইসলামে নারী বিষয়ক বই';
    if (/অর্থনীতি|বিনিয়োগ/i.test(value)) return 'অর্থনীতি ও বিনিয়োগের বই';
    if (/আদব|আখলাক/i.test(value)) return 'আদব ও আখলাকের বই';
    if (/আদর্শ|মতবাদ|আকিদা/i.test(value)) return 'ইসলামী আদর্শ ও আকিদার বই';
    return /বই|গ্রন্থ/.test(value) ? value : value + ' বই';
  }

  function categoryShelvesHtml(products, current) {
    var groups = {};
    (Array.isArray(products) ? products : []).forEach(function (product) {
      if (!product || product.slug === current.slug) return;
      productCategories(product).forEach(function (category) {
        if (!groups[category.key]) groups[category.key] = { key: category.key, name: category.name, products: [] };
        groups[category.key].products.push(product);
      });
    });

    var available = Object.keys(groups).map(function (key) { return groups[key]; }).filter(function (group) {
      return group.products.length >= 2;
    });
    var selected = [];
    function selectGroup(group) {
      if (!group || selected.some(function (entry) {
        return entry.key === group.key || categoryShelfTitle(entry.name) === categoryShelfTitle(group.name);
      })) return;
      selected.push(group);
    }

    var currentCategories = productCategories(current);
    currentCategories.forEach(function (category) { selectGroup(groups[category.key]); });
    [
      /হাদিস|hadith/i,
      /কুরআন|quran/i,
      /সীরাত|সিরাত|seerah/i,
      /আত্মশুদ্ধি|অনুপ্রেরণা/i,
      /দোয়া|দুআ|দরূদ|যিকর/i,
      /প্রোডাক্টিভ/i,
      /ইসলামে নারী|নারী/i,
      /অর্থনীতি|বিনিয়োগ/i,
      /আদব|আখলাক/i,
      /আদর্শ|মতবাদ|আকিদা/i,
    ].forEach(function (pattern) {
      if (selected.length >= 12) return;
      selectGroup(available.find(function (group) { return pattern.test(group.name); }));
    });
    available.sort(function (a, b) { return b.products.length - a.products.length; }).forEach(function (group) {
      if (selected.length < 12) selectGroup(group);
    });

    var usedProducts = {};
    var renderedShelfCount = 0;
    return selected.map(function (group) {
      if (renderedShelfCount >= 7) return '';
      var shelfProducts = group.products.filter(function (product) {
        var key = String(product && (product._id || product.slug) || '');
        return key && !usedProducts[key];
      }).slice(0, 6);
      if (shelfProducts.length < 2) return '';
      shelfProducts.forEach(function (product) {
        usedProducts[String(product._id || product.slug)] = true;
      });
      var index = renderedShelfCount;
      renderedShelfCount += 1;
      var cards = shelfProducts.map(function (product, productIndex) {
        var badge = productIndex === 0 && Number(product.totalSold) > 0 ? 'বেস্টসেলার' : '';
        return libraryProductHtml(product, badge);
      }).join('');
      return '<section class="ab-library-shelf" aria-labelledby="' + CATEGORY_LIBRARY_ID + '-shelf-' + index + '">' +
        '<h3 class="ab-library-shelf-heading" id="' + CATEGORY_LIBRARY_ID + '-shelf-' + index + '">' + escapeHtml(categoryShelfTitle(group.name)) + '</h3>' +
        '<div class="ab-library-grid">' + cards + '</div>' +
      '</section>';
    }).join('');
  }

  function fallbackLibraryHtml(products, current) {
    var books = (Array.isArray(products) ? products : []).filter(function (product) {
      return product && product.slug && product.slug !== current.slug;
    }).slice(0, 6);
    if (!books.length) return '';
    return '<section class="ab-library-shelf" aria-labelledby="' + CATEGORY_LIBRARY_ID + '-fallback">' +
      '<h3 class="ab-library-shelf-heading" id="' + CATEGORY_LIBRARY_ID + '-fallback">জনপ্রিয় বই</h3>' +
      '<div class="ab-library-grid">' + books.map(function (product, index) {
        return libraryProductHtml(product, index === 0 ? 'বেস্টসেলার' : '');
      }).join('') + '</div></section>';
  }

  function repairProductActionLabels() {
    var area = document.querySelector('app-product-details .product-action-btn');
    if (!area) return;
    area.querySelectorAll('button').forEach(function (button) {
      var text = (button.textContent || '').replace(/\\s+/g, ' ').trim();
      if (/অগ্রিম টাকা ছাড়া অর্ডার করুন/.test(text) && button.parentElement) {
        button.parentElement.style.display = 'none';
        return;
      }
      if (text === 'অর্ডার করুন' || button.getAttribute('data-ab-action-label') === 'buy-now') {
        button.setAttribute('data-ab-action-label', 'buy-now');
        if (text !== 'Buy Now') button.textContent = 'Buy Now';
        return;
      }
      var isCartAction = /ক্রয় তালিকা|ক্রয় তালিকা|Add to Cart|Go to Cart(?: Page)?/i.test(text) ||
        button.getAttribute('data-ab-action-label') === 'cart';
      if (!isCartAction) return;
      button.setAttribute('data-ab-action-label', 'cart');
      button.setAttribute('data-ab-cart-route', currentSlug);
      if (button.disabled) return;
      var isInCart = productIsInCart();
      var label = isInCart ? 'Go to Cart' : 'Add to Cart';
      if (text !== label) button.textContent = label;
    });

    /* The WhatsApp link is rendered before the purchase buttons by the
       compiled storefront. Keep it as the final purchase option. */
    var whatsApp = area.querySelector('#__wa-order-btn');
    var whatsAppRow = whatsApp && whatsApp.parentElement;
    var actionList = area.querySelector('ul');
    if (whatsAppRow && actionList && whatsAppRow.parentElement === actionList &&
      actionList.lastElementChild !== whatsAppRow) {
      actionList.appendChild(whatsAppRow);
    }
  }

  function repairProductUtilityIcons() {
    [
      ['.oty-area .stock .fa-check-circle', '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>'],
      ['.product-other-info .fa-gift', '<path d="M4 10h16v10H4zM3 6h18v4H3zM12 6v14M12 6H8.5a2.5 2.5 0 1 1 3.5-2.3V6Zm0 0h3.5A2.5 2.5 0 1 0 12 3.7V6Z"/>'],
      ['.product-other-info .fa-share', '<path d="m15 5 5 5-5 5"/><path d="M20 10h-7a7 7 0 0 0-7 7v2"/>'],
    ].forEach(function (entry) {
      var icon = document.querySelector('app-product-details ' + entry[0]);
      if (!icon) return;
      icon.insertAdjacentHTML('afterend', '<svg class="ab-native-inline-icon" aria-hidden="true" viewBox="0 0 24 24">' + entry[1] + '</svg>');
      icon.remove();
    });
  }

  function repairBottomNavIcons() {
    [
      ['.fa-home', '<path d="m3 11.5 9-7.5 9 7.5M5.5 10.5V20h13v-9.5M9 20v-6h6v6"/>'],
      ['.fa-bars', '<path d="M4 6h16M4 12h16M4 18h16"/>'],
      ['.fa-shopping-bag', '<path d="M6 8h12l1 12H5L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'],
      ['.fa-user-circle', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="9" r="3"/><path d="M6.5 18a6.5 6.5 0 0 1 11 0"/>'],
    ].forEach(function (entry) {
      var icon = document.querySelector('.bottom-nav ' + entry[0]);
      if (!icon || icon.classList.contains('ab-bottom-nav-icon')) return;
      icon.classList.add('ab-bottom-nav-icon');
      icon.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24">' + entry[1] + '</svg>';
    });
  }

  function repairDeliveryIcons() {
    var icons = document.querySelectorAll('app-product-details .cash-on-delivery-area > ul > li img');
    var sources = [
      '/assets/images/logo/cod-small.svg',
      '/assets/images/logo/happy-return-big.svg',
    ];
    var labels = ['ক্যাশ অন ডেলিভারি', 'পণ্য পরিবর্তনের সুবিধা'];
    icons.forEach(function (icon, index) {
      if (!sources[index]) return;
      if (icon.getAttribute('src') !== sources[index]) icon.setAttribute('src', sources[index]);
      icon.setAttribute('alt', labels[index]);
      icon.setAttribute('data-ab-delivery-icon', 'true');
    });
  }

  function svgIcon(path, label) {
    return 'data:image/svg+xml,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#1f5038" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-label="' + escapeHtml(label || '') + '">' + path + '</svg>'
    );
  }

  function replaceIcon(image, source, label) {
    if (!image || !source) return;
    if (image.getAttribute('src') !== source) image.setAttribute('src', source);
    image.setAttribute('alt', label || '');
    image.setAttribute('data-ab-delivery-icon', 'true');
  }

  function cartTrustList() {
    return Array.prototype.slice.call(document.querySelectorAll('.section-right ul, .cash-on-delivery-area ul')).find(function (list) {
      var text = (list.textContent || '').replace(/\\s+/g, ' ');
      return /পণ্য হাতে|পরিবর্তনের সুযোগ|অরিজিনাল|ত্রুটিযুক্ত/.test(text) && list.offsetParent !== null;
    });
  }

  function repairCartTrustIcons() {
    var list = cartTrustList();
    if (!list) return;
    var sources = [
      '/assets/images/logo/cod-small.svg',
      '/assets/images/logo/happy-return-big.svg',
      svgIcon('<path d="m12 3 7 3v5c0 4.5-3 7.8-7 10-4-2.2-7-5.5-7-10V6l7-3Z"/><path d="m9 12 2 2 4-4"/>', 'গুণগত মান নিশ্চিত'),
      svgIcon('<path d="M4 7h11l-2-2"/><path d="M15 7 13 5"/><path d="M20 17H9l2 2"/><path d="m9 17 2-2"/><path d="M4 7v4a6 6 0 0 0 6 6h10"/>', 'সহজ রিটার্ন'),
      svgIcon('<path d="M12 3v18"/><path d="M7 7h7a3 3 0 0 1 0 6H10a3 3 0 0 0 0 6h7"/>', 'সাশ্রয়ী মূল্য'),
    ];
    Array.prototype.slice.call(list.querySelectorAll('li')).forEach(function (item, index) {
      replaceIcon(item.querySelector('img'), sources[index] || sources[sources.length - 1], 'সেবার সুবিধা');
    });
  }

  function repairEmptyCartImage() {
    var image = document.querySelector('div.empty-cart-card > div.card-body > div.empty-cart-details > img');
    if (!image) return;
    var source = svgIcon(
      '<path d="M3 4h2l2.1 9.7a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 1.9-1.4L21 7H6.2"/>' +
      '<path d="M9 10h8"/><circle cx="10" cy="19" r="1.25"/><circle cx="18" cy="19" r="1.25"/>',
      'খালি ক্রয় তালিকা',
    );
    replaceIcon(image, source, 'খালি ক্রয় তালিকা');
    image.setAttribute('data-ab-empty-cart-image', 'true');
  }

  function placeCartSummaryInsideItems() {
    var summary = document.querySelector('app-cart-information .select-items-area');
    var cartArea = document.querySelector('app-cart-information .cart-area');
    ensureCartBottom();
    var cartBottom = cartArea && cartArea.querySelector('.cart-area-bottom');
    if (!summary || !cartArea || !cartBottom) return;
    summary.classList.add('ab-cart-summary-source');
    var left = cartArea.closest('.section-left');
    if (left && summary.parentNode !== left) left.insertBefore(summary, cartArea);
    var inline = document.getElementById('ab-cart-summary-inline');
    if (!inline) {
      inline = summary.cloneNode(true);
      inline.id = 'ab-cart-summary-inline';
      inline.classList.remove('ab-cart-summary-source');
      cartBottom.insertBefore(inline, cartBottom.firstChild);
    }
    var sourceValues = summary.querySelectorAll('h3');
    var inlineValues = inline.querySelectorAll('h3');
    for (var i = 0; i < Math.min(sourceValues.length, inlineValues.length); i++) {
      updateNodeText(inlineValues[i], sourceValues[i].textContent || '');
    }
  }

  function ensureCartBottom() {
    var cartArea = document.querySelector('app-cart-information .cart-area');
    if (!cartArea) return;
    var bottoms = Array.prototype.slice.call(cartArea.querySelectorAll('.cart-area-bottom'));
    var nativeBottom = bottoms.find(function (bottom) { return bottom.querySelector('ul'); });
    if (nativeBottom) {
      bottoms.forEach(function (bottom) {
        if (bottom !== nativeBottom && (bottom.getAttribute('data-ab-cart-fallback') === 'true' || bottom.querySelector(':scope > a[data-ab-cart-continue]'))) bottom.remove();
      });
      return;
    }
    if (bottoms.length) return;
    var bottom = document.createElement('div');
    bottom.className = 'cart-area-bottom';
    bottom.setAttribute('data-ab-cart-fallback', 'true');
    bottom.innerHTML = '<a href="/" data-ab-cart-continue="true">আরও কিনুন</a><button class="order" type="button">অর্ডার করতে এগিয়ে যান</button>';
    cartArea.appendChild(bottom);
  }

  function repairCheckoutDeliveryPlacement() {
    if (location.pathname.indexOf('/checkout') !== 0 || location.pathname.indexOf('order-success') !== -1) return;
    var section = document.querySelector('app-checkout .section-left');
    var paymentArea = section && section.querySelector('.payment-method-area');
    if (!section || !paymentArea) return;

    var card = document.getElementById('ab-checkout-delivery-card');
    var nativeHeading = Array.prototype.slice.call(paymentArea.children).find(function (child) {
      return child.classList && child.classList.contains('payment-method-top') && /ডেলিভারি চার্জ/.test(child.textContent || '');
    });
    var heading = nativeHeading || card && card.querySelector('.payment-method-top');
    var radioBox = nativeHeading && nativeHeading.nextElementSibling && nativeHeading.nextElementSibling.classList.contains('radio-box-area')
      ? nativeHeading.nextElementSibling
      : card && card.querySelector('.radio-box-area');
    if (!heading || !radioBox) return;

    if (window.innerWidth >= 768) {
      var restoreBefore = paymentArea.querySelector('.condition-area, .confirm-order');
      if (radioBox.parentNode !== paymentArea || radioBox.nextElementSibling !== restoreBefore) {
        paymentArea.insertBefore(radioBox, restoreBefore);
      }
      if (heading.parentNode !== paymentArea || heading.nextElementSibling !== radioBox) {
        paymentArea.insertBefore(heading, radioBox);
      }
      if (card) card.remove();
      return;
    }

    var summary = Array.prototype.slice.call(section.querySelectorAll(':scope > .summery-area')).find(function (area) {
      return area.offsetParent !== null;
    });
    if (!summary) return;
    if (!card) {
      card = document.createElement('section');
      card.id = 'ab-checkout-delivery-card';
      card.setAttribute('aria-label', 'ডেলিভারি চার্জ');
    }
    if (nativeHeading && card.firstElementChild && card.firstElementChild !== nativeHeading) card.innerHTML = '';
    // Keep native controls stationary once placed so a tap is not interrupted.
    if (heading.parentNode !== card) card.appendChild(heading);
    if (radioBox.parentNode !== card) card.appendChild(radioBox);
    if (card.nextElementSibling !== summary) section.insertBefore(card, summary);
  }

  function repairCheckoutJourney() {
    if (location.pathname.indexOf('/checkout') !== 0 || location.pathname.indexOf('order-success') !== -1) {
      /* The step bar sits beside app-checkout, so it and the checkout styling
         outlived the in-app move to the thank-you page. */
      document.body.classList.remove('ab-checkout-enhanced');
      var staleJourney = document.getElementById('ab-checkout-journey');
      if (staleJourney) staleJourney.remove();
      return;
    }
    document.body.classList.add('ab-checkout-enhanced');
    var existing = document.getElementById('ab-checkout-journey');
    if (!existing) {
      existing = document.createElement('nav');
      existing.id = 'ab-checkout-journey';
      existing.setAttribute('aria-label', 'অর্ডারের ধাপ');
      existing.innerHTML = '<a href="/cart">১. ক্রয় তালিকা</a><span class="ab-checkout-separator">→</span><span class="is-active">২. তথ্য ও পেমেন্ট</span><span class="ab-checkout-separator">→</span><span>৩. অর্ডার সম্পন্ন</span>';
      var form = document.querySelector('app-checkout form, app-checkout .container, app-checkout');
      if (form && form.parentNode) form.parentNode.insertBefore(existing, form);
    }
    repairCheckoutDeliveryPlacement();
    var methodImage = Array.prototype.slice.call(document.querySelectorAll('.method-data img')).find(function (image) {
      var container = image.closest('.method-data');
      return container && /Cash on Delivery|বই হাতে পেয়ে টাকা দিন/.test(container.textContent || '');
    });
    replaceIcon(methodImage, '/assets/images/logo/cod-small.svg', 'Cash on Delivery');
    if (!cartOfferConfig && !cartOfferConfigPending) {
      cartOfferConfigPending = true;
      fetchJson('/order-offer/get', null, isLocalPreviewHost() ? window.location.origin + '/api' : API_BASE).then(function (result) {
        cartOfferConfigPending = false;
        cartOfferConfig = normalizeCartOfferConfig(result && result.data);
        warmCartOfferNotebook();
        renderCheckoutGift();
      });
    }
    renderCheckoutCartMirror();
    renderCheckoutGift();
  }

  function checkoutGiftPlacement() {
    var rows = Array.prototype.slice.call(document.querySelectorAll('app-checkout .cart-card, app-checkout .cart-item')).filter(function (row) {
      return row.offsetParent && row.id !== 'ab-checkout-gift';
    });
    if (rows.length) {
      var last = rows[rows.length - 1];
      return { parent: last.parentNode, before: last.nextSibling };
    }
    var productImages = Array.prototype.slice.call(document.querySelectorAll('app-checkout img')).filter(function (image) {
      if (!image.offsetParent || image.closest('#ab-checkout-gift, header, app-header')) return false;
      var node = image.parentElement;
      for (var i = 0; node && i < 6; i += 1, node = node.parentElement) {
        var text = (node.textContent || '').replace(/\\s+/g, ' ');
        if (/৳|ট/.test(text) && /পরিমাণ|ছাড়|ছাড়/.test(text)) return true;
      }
      return false;
    });
    if (productImages.length) {
      var row = productImages[productImages.length - 1];
      while (row.parentElement && row.parentElement.querySelectorAll('img').length === 1) row = row.parentElement;
      return { parent: row.parentNode, before: row.nextSibling };
    }
    var heading = Array.prototype.slice.call(document.querySelectorAll('app-checkout h1, app-checkout h2, app-checkout h3, app-checkout h4, app-checkout p, app-checkout span')).find(function (node) {
      return node.offsetParent && /^মোট\\s+আইটেম/i.test((node.textContent || '').replace(/\\s+/g, ' ').trim());
    });
    var box = heading && heading.parentElement;
    while (box && box.parentElement && box.querySelectorAll('img').length < 1) box = box.parentElement;
    if (box) {
      var nextBlock = Array.prototype.slice.call(box.children).find(function (child) {
        return child !== heading && child.id !== 'ab-checkout-gift' && /coupon|promo|ভাউচার|প্রোমো|delivery|ডেলিভারি/i.test(child.textContent || '');
      });
      return { parent: box, before: nextBlock || null };
    }
    return null;
  }

  function removeCheckoutGift() {
    var existing = document.getElementById('ab-checkout-gift');
    if (existing) existing.remove();
  }

  function renderCheckoutGift() {
    if (location.pathname.indexOf('/checkout') !== 0 || location.pathname.indexOf('order-success') !== -1) {
      removeCheckoutGift();
      return;
    }
    if (!cartOfferConfig) return;
    cartPageItems().then(function (items) {
      items = cartGiftEligibleItems(items);
      var ids = items.map(cartPageProductId).filter(Boolean);
      if (!ids.length) {
        checkoutGiftRenderKey = '';
        checkoutGiftPendingKey = '';
        removeCheckoutGift();
        return;
      }
      var renderKey = cartItemsSignature(items) + '|' + String(cartOfferConfig.giftMinAmount || '') + '|' + String(cartOfferConfig.giftProduct && cartOfferConfig.giftProduct.slug || '') + '|' + JSON.stringify(cartOfferConfig.giftBookOffers || []);
      if (checkoutGiftRenderKey === renderKey && document.getElementById('ab-checkout-gift')) return;
      if (checkoutGiftPendingKey === renderKey) return;
      checkoutGiftPendingKey = renderKey;
      fetchCartProducts(items).then(function (products) {
        checkoutGiftPendingKey = '';
        var threshold = Number(cartOfferConfig.giftMinAmount) || 0;
        var giftSlug = cartOfferConfig.giftProduct && cartOfferConfig.giftProduct.slug;
        var paidProducts = products.filter(function (product) {
          return product && String(product.slug || '') !== String(giftSlug || '') && !(items || []).some(function (item) { return item.collectionSource === 'abdullah-jahangir' && cartPageProductId(item) === String(product._id); });
        });
        var total = cartTotalFromProducts(items, paidProducts);
        var earned = cartOfferConfig.giftEnabled && ((threshold > 0 && total >= threshold) || cartHasBookGift(items, products));
        if (!earned) {
          checkoutGiftRenderKey = '';
          removeCheckoutGift();
          return;
        }
        warmCartOfferNotebook();
        var notebook = cartOfferNotebook || cartOfferConfig.giftProduct || {};
        if (!notebook.name && !notebook.slug) return;
        var placement = checkoutGiftPlacement();
        if (!placement || !placement.parent) return;
        var gift = document.getElementById('ab-checkout-gift');
        if (!gift) {
          gift = document.createElement('section');
          gift.id = 'ab-checkout-gift';
          gift.setAttribute('aria-live', 'polite');
        }
        if (gift.parentNode !== placement.parent || gift.nextSibling !== placement.before) {
          placement.parent.insertBefore(gift, placement.before);
        }
        var cover = notebookImageUrl(notebook);
        var pages = String(NOTEBOOK_PAGE_COUNT).replace(/\\d/g, function (digit) { return String.fromCharCode(0x09e6 + Number(digit)); });
        gift.innerHTML =
          '<img src="' + escapeHtml(cover) + '" alt="' + escapeHtml(notebook.name || 'ফ্রি নোটবুক') + '" onerror="this.onerror=null;this.src=\\'' + NOTEBOOK_FALLBACK_IMAGE + '\\';">' +
          '<div><h3>' + escapeHtml(notebook.name || 'Amol Notebook') + '</h3><p>ফ্রি উপহার · ' + escapeHtml(pages) + ' পৃষ্ঠা</p></div><strong>' + money(0) + '</strong>';
        checkoutGiftRenderKey = renderKey;
      });
    });
  }

  function checkoutCartRowHtml(item, product) {
    var qty = Math.max(1, Number(item && item.selectedQty) || 1);
    return '<div class="cart-product-item cart-card ng-star-inserted" data-ab-checkout-cart-row="true">' +
      '<div class="cart-product-img"><img loading="lazy" src="' + escapeHtml(imageUrl(product && product.images && product.images[0], '/assets/images/placeholder/test.png')) + '" alt="' + escapeHtml(product && product.name || 'বই') + '"></div>' +
      '<div class="cart-product-info"><h4>' + escapeHtml(product && product.name || '') + '</h4>' +
      '<div class="cart-product-price">' + productPriceHtml(product) + '</div><p>পরিমাণ: ' + escapeHtml(String(qty)) + '</p></div></div>';
  }

  function updateCheckoutSummary(subtotal) {
    document.querySelectorAll('app-checkout .summery-area').forEach(function (area) {
      var shipping = 0;
      var rows = Array.prototype.slice.call(area.querySelectorAll('.summery-list li'));
      rows.forEach(function (row) {
        var text = (row.textContent || '').replace(/\\s+/g, ' ').trim();
        row.classList.toggle('ab-hide-discount-row', /Discount|ছাড়|ছাড়|ডিসকাউন্ট/i.test(text));
      });
      rows.forEach(function (row) {
        var text = row.textContent || '';
        if (/শিপিং|Shipping/i.test(text)) {
          var match = banglaNumber(text).match(/৳\\s*(\\d+(?:\\.\\d+)?)/);
          shipping = match ? Number(match[1]) || 0 : shipping;
        }
      });
      var list = area.querySelector('.summery-list');
      if (list && subtotal > 0) list.classList.add('ab-summary-ready');
      rows.forEach(function (row) {
        var text = row.textContent || '';
        var spans = row.querySelectorAll('span');
        var target = row.querySelector('.ab-actual-order-value') || spans[spans.length - 1] || row;
        if (/প্রকৃত অর্ডার মূল্য|Subtotal/i.test(text) || (/মোট টাকা/.test(text) && !/সর্বমোট টাকা/.test(text))) updateNodeText(target, money(subtotal));
        if (/Total|সর্বমোট টাকা/i.test(text)) updateNodeText(target, money(subtotal + shipping + (area.querySelector('.ab-gift-fee') ? 30 : 0)));
      });
    });
  }

  function renderCheckoutCartMirror() {
    if (!isLocalPreviewHost() || location.pathname.indexOf('/checkout') !== 0 || location.pathname.indexOf('order-success') !== -1) return;
    var generatedArea = document.querySelector('app-checkout .cart-products-area[data-ab-checkout-generated="true"]');
    var nativeArea = document.querySelector('app-checkout .cart-products-area:not([data-ab-checkout-generated="true"])');
    if (generatedArea && nativeArea) {
      generatedArea.remove();
      checkoutCartMirrorRenderKey = '';
    }
    cartPageItems().then(function (items) {
      items = Array.isArray(items) ? items : [];
      var ids = items.map(cartPageProductId).filter(Boolean);
      if (!ids.length) return;
      var delivery = document.querySelector('app-checkout #ab-checkout-delivery-card input:checked, app-checkout mat-radio-group[formcontrolname="deliveryOptions"] input:checked');
      var mirrorKey = cartItemsSignature(items) + '|' + (delivery ? delivery.value : '');
      if (checkoutCartMirrorRenderKey === mirrorKey || checkoutCartMirrorPendingKey === mirrorKey) return;
      checkoutCartMirrorPendingKey = mirrorKey;
      fetchCartProducts(items).then(function (products) {
        checkoutCartMirrorPendingKey = '';
        var rows = items.map(function (item) {
          var productId = cartPageProductId(item);
          var product = (products || []).find(function (entry) { return String(entry && entry._id || '') === productId; });
          return product ? checkoutCartRowHtml(item, product) : '';
        }).filter(Boolean);
        if (!rows.length) return;
        var count = items.reduce(function (total, item) {
          return total + Math.max(1, Number(item && item.selectedQty) || 1);
        }, 0);
        var areas = Array.prototype.slice.call(document.querySelectorAll('app-checkout .cart-products-area'));
        if (!areas.length) {
          var section = document.querySelector('app-checkout .section-left');
          var before = section && section.querySelector('.summery-area, .payment-method-area, .shipping-area');
          if (section) {
            var created = document.createElement('div');
            created.className = 'cart-products-area summery-mbl ng-star-inserted';
            created.setAttribute('data-ab-checkout-generated', 'true');
            created.innerHTML = '<div class="cart-products-title"><h3></h3></div><div class="cart-products-list"></div>';
            section.insertBefore(created, before || null);
            areas = [created];
          }
        }
        areas.forEach(function (area) {
          var title = area.querySelector('.cart-products-title h3');
          if (title) updateNodeText(title, 'মোট আইটেম (' + count + ')');
          var list = area.querySelector('.cart-products-list');
          var renderKey = cartItemsSignature(items || []) + '|' + rows.join('').length;
          if (list && list.getAttribute('data-ab-render-key') !== renderKey) {
            list.innerHTML = rows.join('');
            list.setAttribute('data-ab-render-key', renderKey);
          }
        });
        updateCheckoutSummary(cartTotalFromProducts(items, products || []));
        checkoutCartMirrorRenderKey = mirrorKey;
        renderCheckoutGift();
      }).catch(function () {
        checkoutCartMirrorPendingKey = '';
      });
    });
  }

  function cartItemsSignature(items) {
    return (items || []).map(function (item) {
      return cartPageProductId(item) + ':' + Math.max(1, Number(item && item.selectedQty) || 1) + ':' + (item.collectionSource || '');
    }).filter(Boolean).sort().join('|');
  }

  function fetchProductsByIds(ids) {
    hydrateCartProductCache();
    ids = (ids || []).map(function (id) { return String(id || ''); }).filter(Boolean);
    var uniqueIds = [];
    var seen = {};
    ids.forEach(function (id) {
      if (!seen[id]) {
        seen[id] = true;
        uniqueIds.push(id);
      }
    });
    if (!uniqueIds.length) return Promise.resolve([]);
    var missingIds = uniqueIds.filter(function (id) { return !cartProductCache[id]; });
    if (!missingIds.length) {
      return Promise.resolve(uniqueIds.map(function (id) { return cartProductCache[id]; }).filter(Boolean));
    }
    var path = '/product/get-products-by-ids?select=name%20slug%20salePrice%20discountType%20discountAmount%20afterDiscountPrice%20images%20author';
    var bases = [RECOMMENDATION_API_BASE];
    if (CATALOG_API_BASE !== RECOMMENDATION_API_BASE) bases.push(CATALOG_API_BASE);
    var requestKey = missingIds.slice().sort().join('|');
    if (cartProductFetchPromises[requestKey]) {
      return cartProductFetchPromises[requestKey].then(function () {
        return uniqueIds.map(function (id) { return cartProductCache[id]; }).filter(Boolean);
      });
    }
    cartProductFetchPromises[requestKey] = Promise.all(bases.map(function (baseUrl) {
      return fetchJson(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: missingIds }),
      }, baseUrl);
    })).then(function (results) {
      var byId = {};
      results.forEach(function (result) {
        var products = result && Array.isArray(result.data) ? result.data : [];
        products.forEach(function (product) {
          if (product && product._id) byId[String(product._id)] = Object.assign({}, byId[String(product._id)] || {}, product);
        });
      });
      rememberCartProducts(Object.keys(byId).map(function (id) { return byId[id]; }));
      return byId;
    }).then(function () {
      delete cartProductFetchPromises[requestKey];
      return uniqueIds.map(function (id) { return cartProductCache[id]; }).filter(Boolean);
    }).catch(function (error) {
      delete cartProductFetchPromises[requestKey];
      throw error;
    });
    return cartProductFetchPromises[requestKey];
  }

  function packageAsCartProduct(data) {
    if (!data || !data._id) return null;
    return Object.assign({}, data, {
      images: Array.isArray(data.images) && data.images.length ? data.images : data.image ? [data.image] : [],
      author: data.author || [{ name: 'Special Package' }],
      _abSpecialPackage: true,
    });
  }

  function fetchCartPackage(id) {
    if (cartPackageCache[id]) return Promise.resolve(cartPackageCache[id]);
    if (cartPackageFetchPromises[id]) return cartPackageFetchPromises[id];
    hydrateCartProductCache();
    var saved = cartProductCache[id];
    /* The published API answers a burst of requests with 404, and a cart page
       loads many at once; the package then vanished from the cart and checkout.
       Share one request per package, retry it when no copy is saved, and fall
       back to the saved copy (as books already do). */
    var path = '/special-package/' + encodeURIComponent(id);
    var request = saved ? fetchJson(path, null, RECOMMENDATION_API_BASE) : fetchJsonWithRetry(path, null, RECOMMENDATION_API_BASE);
    cartPackageFetchPromises[id] = request.then(function (result) {
      delete cartPackageFetchPromises[id];
      var product = packageAsCartProduct(result && result.data);
      if (!product) return saved ? packageAsCartProduct(saved) : null;
      cartPackageCache[id] = product;
      rememberCartProducts([product]);
      return product;
    });
    return cartPackageFetchPromises[id];
  }

  function fetchCartProducts(items) {
    items = Array.isArray(items) ? items : [];
    var productIds = items.filter(function (item) { return item && item.product; }).map(function (item) {
      var product = item.product;
      return product && product._id || product;
    });
    var packageIds = items.filter(function (item) { return item && item.specialPackage; }).map(function (item) {
      var specialPackage = item.specialPackage;
      return String(specialPackage && specialPackage._id || specialPackage || '');
    }).filter(Boolean);
    return Promise.all([
      fetchProductsByIds(productIds),
      Promise.all(packageIds.map(fetchCartPackage)),
    ]).then(function (results) {
      var byId = {};
      results[0].concat(results[1]).filter(Boolean).forEach(function (product) {
        byId[String(product._id)] = product;
      });
      return items.map(function (item) { return byId[cartPageProductId(item)]; }).filter(Boolean);
    });
  }

  function authorName(product) {
    var author = product && product.author;
    return Array.isArray(author) && author[0] ? firstName(author[0]) : firstName(author);
  }

  function enhanceNativeCartRows(items, products) {
    var productsById = {};
    products.forEach(function (product) { productsById[String(product._id)] = product; });
    Array.prototype.slice.call(document.querySelectorAll('.cart-card, .cart-item')).forEach(function (row) {
      if (!row.offsetParent) return;
      if (row.classList && row.classList.contains('ab-live-cart-page-item')) return;
      row.classList.add('ab-native-cart-row');
      var quantityArea = row.querySelector('.quantity-area');
      if (quantityArea && quantityArea.querySelector('.q-icon')) {
        quantityArea.classList.add('ab-native-cart-quantity');
      }
      var remove = row.querySelector('.cart-text-info ul button, .cart-text-info ul span');
      if (remove) {
        remove.classList.add('ab-cart-remove');
        remove.setAttribute('aria-label', 'কার্ট থেকে সরান');
        if (remove.tagName === 'BUTTON') remove.setAttribute('type', 'button');
        if (!remove.querySelector('svg')) {
          remove.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6.5 7l1 14h9l1-14M10 11v6M14 11v6"/></svg>';
        }
      }
      var text = (row.textContent || '').replace(/\\s+/g, ' ').trim();
      var product = products.find(function (candidate) { return candidate && candidate.name && text.indexOf(candidate.name) !== -1; });
      if (!product) return;
      var productId = String(product._id);
      var item = (items || []).find(function (candidate) { return cartPageProductId(candidate) === productId; });
      var quantity = Math.max(1, Number(item && item.selectedQty) || 1);
      row.setAttribute('data-product-id', productId);
      if (remove) remove.setAttribute('data-ab-cart-op', 'remove');
      var controls = row.querySelectorAll('.quantity-area .q-icon span');
      if (controls[0]) {
        controls[0].setAttribute('data-ab-cart-op', 'plus');
        controls[0].setAttribute('aria-label', 'পরিমাণ বাড়ান');
      }
      if (controls[1]) {
        controls[1].setAttribute('data-ab-cart-op', 'minus');
        controls[1].setAttribute('aria-label', 'পরিমাণ কমান');
        controls[1].classList.toggle('is-disabled', quantity <= 1);
      }
      if (item) syncCartRowQuantity(row, quantity);
      var target = row.querySelector('.cart-text-info, .cart-text') || row;
      var author = authorName(product);
      target.querySelectorAll('.ab-cart-native-discount').forEach(function (node) { node.remove(); });
      var authorNode = target.querySelector('.ab-cart-native-author');
      if (!authorNode && author) {
        authorNode = document.createElement('p');
        authorNode.className = 'ab-cart-native-author';
        target.appendChild(authorNode);
      }
      if (authorNode && authorNode.textContent !== author) authorNode.textContent = author;
      var priceNode = target.querySelector('h4');
      if (priceNode) {
        priceNode.classList.add('cart-product-price');
        var priceHtml = productPriceHtml(product);
        if (priceNode.innerHTML !== priceHtml) priceNode.innerHTML = priceHtml;
      }
    });
  }

  function fetchCartCatalogProducts() {
    if (Array.isArray(cartCatalogProducts)) return Promise.resolve(cartCatalogProducts);
    if (cartCatalogProductsPending) return Promise.resolve([]);
    cartCatalogProductsPending = true;
    return fetchJson('/product/get-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filter: { status: 'publish' },
        pagination: { pageSize: 300, currentPage: 0 },
        select: { _id: 1, name: 1, slug: 1, images: 1, salePrice: 1, afterDiscountPrice: 1, discountAmount: 1, discountType: 1, author: 1 },
      }),
    }, API_BASE).then(function (result) {
      cartCatalogProductsPending = false;
      cartCatalogProducts = result && Array.isArray(result.data) ? result.data : [];
      return cartCatalogProducts;
    });
  }

  function cartTotalFromProducts(items, products) {
    var byId = {};
    products.forEach(function (product) { byId[String(product._id)] = product; });
    return (items || []).reduce(function (total, item) {
      var product = byId[cartPageProductId(item)];
      return total + (product ? finalPrice(product) * Math.max(1, Number(item.selectedQty) || 1) : 0);
    }, 0);
  }

  function cartOfferAnchor() {
    return document.querySelector('app-cart-information .section-main, app-cart-information .section-main, .cart-information .section-main') ||
      document.querySelector('.cart-area-main, app-cart .container, app-cart .section-main');
  }

  function banglaNumber(value) {
    var digits = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };
    return String(value || '').replace(/[০-৯]/g, function (digit) { return digits[digit]; });
  }

  function cartDisplayedTotal() {
    var summary = document.querySelector('#ab-cart-summary-inline, app-cart-information .select-items-area, app-cart .select-items-area');
    if (!summary) return 0;
    var text = banglaNumber(summary.textContent || '').replace(/,/g, '');
    var match = text.match(/(?:সর্বমোট\\s*টাকা|মোট\\s*টাকা|Subtotal|Total)\\s*:?\\s*৳?\\s*(\\d+(?:\\.\\d+)?)/i);
    return match ? Number(match[1]) || 0 : 0;
  }

  function warmCartOfferNotebook() {
    if (cartOfferNotebook || cartOfferNotebookPending || !cartOfferConfig || !cartOfferConfig.giftProduct || !cartOfferConfig.giftProduct.slug) return;
    cartOfferNotebookPending = true;
    fetchJson('/product/get-by-slug/' + encodeURIComponent(cartOfferConfig.giftProduct.slug), null, API_BASE).then(function (result) {
      cartOfferNotebookPending = false;
      cartOfferNotebook = result && result.data || null;
      renderCartOffer([], []);
      renderCheckoutGift();
    });
  }

  function mountCartOfferSuggestions(host, earned) {
    var existing = document.getElementById('ab-cart-offer-suggestions');
    if (earned) {
      if (existing) existing.remove();
      return;
    }
    if (!host) return;
    function render(products) {
      cartPageItems().then(function (items) {
      var cartIds = {};
      (items || []).forEach(function (item) { cartIds[cartPageProductId(item)] = true; });
      var giftId = String(cartOfferConfig && cartOfferConfig.giftProduct && cartOfferConfig.giftProduct._id || '');
      if (giftId) cartIds[giftId] = true;
      products = (products || []).filter(function (product) {
        var price = finalPrice(product);
        return product && product._id && !cartIds[String(product._id)] && price >= 100 && price <= 200;
      }).sort(function (a, b) {
        return (Number(b.totalSold) || 0) - (Number(a.totalSold) || 0) ||
          (Number(b.priority) || 0) - (Number(a.priority) || 0);
      });
      if (products.length > CART_OFFER_SUGGESTION_COUNT) {
        var seedText = cartItemsSignature(items) + '|' + String(cartOfferSuggestionSeed);
        var seed = 0;
        for (var si = 0; si < seedText.length; si += 1) seed = (seed + seedText.charCodeAt(si)) % products.length;
        products = products.slice(seed).concat(products.slice(0, seed));
      }
      var varied = [];
      var seenTypes = {};
      products.forEach(function (product) {
        var categories = Array.isArray(product.category) ? product.category : [];
        var type = String(categories[0] && (categories[0]._id || categories[0].name) || '');
        if (varied.length >= CART_OFFER_SUGGESTION_COUNT || !type || seenTypes[type]) return;
        seenTypes[type] = true;
        varied.push(product);
      });
      products = varied.concat(products.filter(function (product) {
        return varied.indexOf(product) === -1;
      })).slice(0, CART_OFFER_SUGGESTION_COUNT);
      if (!products.length || !cartPageOpen()) {
        var old = document.getElementById('ab-cart-offer-suggestions');
        if (old) old.remove();
        return;
      }
      var box = document.getElementById('ab-cart-offer-suggestions');
      if (!box) {
        box = document.createElement('section');
        box.id = 'ab-cart-offer-suggestions';
        host.appendChild(box);
      }
      rememberCartProducts(products);
      box.innerHTML = '<h2>এই অফারটি পেতে আরও বই যোগ করুন</h2><div class="ab-cart-offer-books">' + products.map(function (product) {
        var productUrl = '/product-details/' + routePart(product.slug);
        var title = escapeHtml(product.name || '');
        return '<article class="ab-cart-offer-book" data-product-url="' + productUrl + '"><a class="ab-cart-offer-product-link" href="' + productUrl + '" aria-label="' + title + '"><img src="' + escapeHtml(imageUrl(product.images && product.images[0])) + '" alt="' + escapeHtml(product.name || 'বই') + '"></a><div><a class="ab-cart-offer-product-link" href="' + productUrl + '"><h3>' + title + '</h3></a><p>' + escapeHtml(money(finalPrice(product))) + '</p></div><button class="ab-add-cart-button ab-native-cart-add" type="button" data-product-id="' + escapeHtml(product._id || '') + '">Add to Cart</button></article>';
      }).join('') + '<a id="ab-cart-offer-all-books" href="/product-list">সব বই দেখুন</a></div>';
      });
    }
    if (Array.isArray(cartOfferSuggestionsProducts)) { render(cartOfferSuggestionsProducts); return; }
    if (cartOfferSuggestionsLoading) return;
    cartOfferSuggestionsLoading = true;
    fetchJson('/product/get-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filter: { status: 'publish', quantity: { $gt: 0 } },
        pagination: { pageSize: 80, currentPage: 0 },
        sort: { totalSold: -1, priority: -1 },
        select: { _id: 1, name: 1, slug: 1, images: 1, salePrice: 1, afterDiscountPrice: 1, discountAmount: 1, discountType: 1, category: 1, totalSold: 1, priority: 1 },
      }),
    }, API_BASE).then(function (result) {
      cartOfferSuggestionsLoading = false;
      cartOfferSuggestionsProducts = result && Array.isArray(result.data) ? result.data : [];
      render(cartOfferSuggestionsProducts);
    });
  }

  /* An empty cart shows no notebook offer (as on a fresh load); removing the
     last book must not leave the previous "আর মাত্র ৳… টাকার বই" box behind. */
  function clearCartOffer() {
    var progress = document.getElementById('ab-cart-offer-progress');
    if (progress) progress.remove();
  }

  function renderCartOffer(items, products) {
    if (!cartOfferConfig || !cartOfferConfig.giftEnabled) return;
    var anchor = cartOfferAnchor();
    if (!anchor) return;
    var threshold = Number(cartOfferConfig.giftMinAmount) || 0;
    var eligibleItems = cartGiftEligibleItems(items);
    if (!eligibleItems.length) { clearCartOffer(); renderCartGiftRow(false); return; }
    var calculatedTotal = cartTotalFromProducts(eligibleItems, products || []);
    var hasCartProducts = (items || []).length && (items || []).every(function (item) {
      return (products || []).some(function (product) { return String(product._id) === cartPageProductId(item); });
    });
    var total = hasCartProducts || eligibleItems.length !== (items || []).length || isLocalPreviewHost() ? calculatedTotal : cartDisplayedTotal();
    if (!total) return;
    var remaining = Math.max(0, Math.ceil(threshold - total));
    var progress = document.getElementById('ab-cart-offer-progress');
    if (!progress) {
      progress = document.createElement('section');
      progress.id = 'ab-cart-offer-progress';
      progress.setAttribute('aria-live', 'polite');
      anchor.insertBefore(progress, anchor.firstChild);
    }
    warmCartOfferNotebook();
    var notebook = cartOfferNotebook || {};
    var notebookCover = notebook.image || Array.isArray(notebook.images) && notebook.images[0] || '';
    var notebookPages = String(NOTEBOOK_PAGE_COUNT).replace(/\\d/g, function (digit) { return String.fromCharCode(0x09e6 + Number(digit)); });
    var notebookImage = notebookCover ? '<a class="ab-cart-offer-notebook-link" href="/product-details/' + routePart(notebook.slug || cartOfferConfig.giftProduct && cartOfferConfig.giftProduct.slug) + '" aria-label="' + escapeHtml((notebook.name || 'ফ্রি নোটবুক') + ' দেখুন') + '"><img class="ab-cart-offer-notebook" src="' + escapeHtml(imageUrl(notebookCover)) + '" alt="' + escapeHtml(notebook.name || 'ফ্রি নোটবুক') + '"></a>' : '<span class="ab-cart-offer-icon" aria-hidden="true">🎁</span>';
    var earned = cartOfferConfig.giftEnabled && ((threshold > 0 && remaining === 0) || cartHasBookGift(items, products));
    var progressMarkup = notebookImage + '<p>' +
      (earned ? '<strong>অভিনন্দন!</strong> আপনার অর্ডারের সঙ্গে <strong>' + escapeHtml(notebookPages) + ' পৃষ্ঠার ফ্রি নোটবুক</strong> উপহার হিসেবে যুক্ত হয়েছে।' : 'আর মাত্র <strong>' + money(remaining) + '</strong> টাকার বই যোগ করুন — পেয়ে যান <strong>' + escapeHtml(notebookPages) + ' পৃষ্ঠার ফ্রি নোটবুক</strong>!') +
      '</p><div class="ab-cart-offer-bar"><div class="ab-cart-offer-fill" style="width:' + Math.min(100, threshold ? Math.round(total * 100 / threshold) : 0) + '%"></div></div>';
    var progressRenderKey = [threshold, total, remaining, earned, notebookCover, notebookPages].join('|');
    if (progress.getAttribute('data-render-key') !== progressRenderKey) {
      progress.innerHTML = progressMarkup;
      progress.setAttribute('data-render-key', progressRenderKey);
    }
    mountCartOfferSuggestions(progress, earned);
    renderCartGiftRow(earned);
  }

  function rememberViewedProduct(product) {
    if (!product || !product._id) return;
    try {
      var ids = JSON.parse(localStorage.getItem(recentlyViewedStorageKey) || '[]');
      ids = Array.isArray(ids) ? ids.map(String).filter(Boolean) : [];
      ids = [String(product._id)].concat(ids.filter(function (id) { return id !== String(product._id); })).slice(0, 12);
      localStorage.setItem(recentlyViewedStorageKey, JSON.stringify(ids));
    } catch (_) {}
  }

  function renderCartRecentlyViewed(cartItems) {
    var ids;
    try { ids = JSON.parse(localStorage.getItem(recentlyViewedStorageKey) || '[]'); } catch (_) { ids = []; }
    ids = Array.isArray(ids) ? ids.map(String).filter(Boolean) : [];
    var cartIds = (cartItems || []).map(cartPageProductId);
    ids = ids.filter(function (id) { return cartIds.indexOf(id) === -1; }).slice(0, 4);
    var signature = ids.join('|');
    var existing = document.getElementById('ab-cart-recent');
    if (!ids.length) {
      cartRecentRequestSignature = '';
      cartRecentRequestVersion += 1;
      if (existing) existing.remove();
      return;
    }
    function placeRecentSection(node) {
      /* Angular owns everything inside .page-render and redraws both app-cart
         and app-related-products while cart state settles. Place this shelf at
         the stable route/footer boundary so Angular never removes and recreates it. */
      var routeHost = document.querySelector('app-pages > .page-render');
      if (routeHost && routeHost.parentNode && routeHost.nextElementSibling !== node) {
        routeHost.insertAdjacentElement('afterend', node);
      }
    }
    if (existing && existing.getAttribute('data-product-ids') === signature) {
      placeRecentSection(existing);
      return;
    }
    if (cartRecentRequestSignature === signature) return;
    cartRecentRequestSignature = signature;
    var requestVersion = ++cartRecentRequestVersion;
    fetchProductsByIds(ids).then(function (products) {
      if (requestVersion !== cartRecentRequestVersion) return;
      cartRecentRequestSignature = '';
      if (!products.length || !cartPageOpen()) return;
      var node = document.getElementById('ab-cart-recent');
      if (!node) {
        node = document.createElement('section');
        node.id = 'ab-cart-recent';
      }
      node.setAttribute('data-product-ids', signature);
      node.innerHTML = '<h2>আপনার দেখা বই</h2><div class="ab-cart-recent-grid">' + products.slice(0, 4).map(function (product) {
        return '<article class="ab-cart-recent-card"><img src="' + escapeHtml(imageUrl(product.images && product.images[0])) + '" alt="' + escapeHtml(product.name || 'বই') + '"><h3>' + escapeHtml(product.name || '') + '</h3><p>' + escapeHtml(authorName(product)) + '</p><p class="ab-cart-recent-price">' + escapeHtml(money(finalPrice(product))) + '</p><button class="ab-add-cart-button ab-native-cart-add" type="button" data-product-id="' + escapeHtml(product._id || '') + '">Add to Cart</button></article>';
      }).join('') + '</div>';
      placeRecentSection(node);
    });
  }

  function repairCartPopularProducts() {
    Array.prototype.slice.call(document.querySelectorAll('.kids-book-contents > .kids-book-main.carousel:nth-of-type(2) swiper .swiper-slide:not(.swiper-slide-duplicate), .kids-book-contents > .kids-book-main.carousel:nth-of-type(2) .swiper-slide:not(.swiper-slide-duplicate)')).forEach(function (slide) {
      if (!slide.offsetParent) return;
      var link = slide.querySelector('a[href*="product-details"]');
      if (!link) return;
      var href = link.getAttribute('href') || '';
      var slug = decodeURIComponent((href.split('/product-details/')[1] || '').split(/[?#]/)[0]);
      if (!slug) return;
      if (!slide.querySelector('.ab-native-cart-add')) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'ab-native-cart-add';
        button.setAttribute('data-ab-native-product-slug', slug);
        button.textContent = 'Add to Cart';
        slide.appendChild(button);
      }
      if (slide.getAttribute('data-ab-popular-price') === slug) return;
      slide.setAttribute('data-ab-popular-price', slug);
      fetchJson('/product/get-by-slug/' + encodeURIComponent(slug), null, CATALOG_API_BASE).then(function (result) {
        var product = result && result.data;
        var price = slide.querySelector('.price-aria');
        if (!product || !price || slide.getAttribute('data-ab-popular-price') !== slug) return;
        rememberCartProducts([product]);
        var addButton = slide.querySelector('.ab-native-cart-add');
        if (addButton) {
          addButton.classList.add('ab-add-cart-button');
          addButton.setAttribute('data-product-id', String(product._id));
        }
        price.innerHTML = '<div class="new-price"><p class="ab-cart-popular-price">' + productPriceHtml(product) + '</p></div>';
      }).catch(function () {
        if (slide.getAttribute('data-ab-popular-price') === slug) slide.removeAttribute('data-ab-popular-price');
      });
    });
  }

  function containCartRouteSections() {
    var cartInfo = document.querySelector('app-cart-information');
    if (!cartInfo) return;
    var node = cartInfo.previousElementSibling;
    while (node) {
      node.setAttribute('data-ab-cart-prelude', 'true');
      node = node.previousElementSibling;
    }
    Array.prototype.slice.call(document.querySelectorAll('app-cart app-related-products, app-cart .kids-book-contents, app-cart .products-list, app-cart .related-products')).forEach(function (section) {
      if (!cartInfo.contains(section)) section.setAttribute('data-ab-cart-prelude', 'true');
    });
    var popular = Array.prototype.slice.call(document.querySelectorAll('app-cart app-related-products')).find(function (section) {
      return (section.textContent || '').indexOf('জনপ্রিয় কিছু বই দেখুন') !== -1;
    });
    if (popular) {
      popular.classList.add('ab-cart-popular');
      popular.removeAttribute('data-ab-cart-prelude');
      Array.prototype.slice.call(popular.querySelectorAll('[data-ab-cart-prelude="true"]')).forEach(function (section) {
        section.removeAttribute('data-ab-cart-prelude');
      });
    }
  }

  function repairCartPage() {
    if (!cartPageOpen()) return;
    var pageVersion = cartPageRenderVersion;
    document.body.classList.add('ab-cart-enhanced');
    mountCartStickyCheckout();
    var cartToast = document.getElementById('amol-cart-toast');
    if (cartToast) cartToast.classList.remove('amol-show');
    placeCartSummaryInsideItems();
    var cartActions = Array.prototype.slice.call(document.querySelectorAll('.cart-area-bottom button, .cart-area-bottom a'));
    var continueAction = cartActions.find(function (action) {
      return !action.classList.contains('order') && (action.getAttribute('href') || '').indexOf('/checkout') === -1;
    });
    if (continueAction) {
      continueAction.setAttribute('data-ab-cart-continue', 'true');
      updateNodeText(continueAction, 'আরও কিনুন');
      if (continueAction.tagName === 'A') continueAction.setAttribute('href', '/');
    }
    var orderButton = document.querySelector('.cart-area-bottom button.order');
    if (orderButton && /অর্ডার প্রদান করুন/.test(orderButton.textContent || '')) {
      updateNodeText(orderButton, 'অর্ডার করতে এগিয়ে যান');
    }
    repairEmptyCartImage();
    repairCartTrustIcons();
    containCartRouteSections();
    repairCartPopularProducts();
    if (!cartOfferConfig && !cartOfferConfigPending) {
      cartOfferConfigPending = true;
      // Read the same offer configuration used by this environment’s order API.
      fetchJson('/order-offer/get', null, isLocalPreviewHost() ? window.location.origin + '/api' : API_BASE).then(function (result) {
        cartOfferConfigPending = false;
        cartOfferConfig = normalizeCartOfferConfig(result && result.data);
        warmCartOfferNotebook();
        renderCartOffer([], []);
      });
    }
    cartPageItems().then(function (items) {
      if (pageVersion !== cartPageRenderVersion) return;
      updateNativeCartCount(items);
      var signature = cartItemsSignature(items);
      var ids = (items || []).map(cartPageProductId).filter(Boolean);
      if (!ids.length) {
        cartNativeProductSignature = '';
        cartNativeProducts = [];
        syncNativeCartPage([], []);
        clearCartOffer();
        renderCartRecentlyViewed([]);
        return;
      }
      if (cartNativeProductSignature === signature && cartNativeProducts.length) {
        syncNativeCartPage(items, cartNativeProducts);
        enhanceNativeCartRows(items, cartNativeProducts);
        renderCartOffer(items, cartNativeProducts);
        renderCartRecentlyViewed(items);
        return;
      }
      fetchCartProducts(items).then(function (products) {
        if (!cartPageOpen() || pageVersion !== cartPageRenderVersion) return;
        cartNativeProductSignature = signature;
        cartNativeProducts = products;
        syncNativeCartPage(items, products);
        enhanceNativeCartRows(items, products);
        renderCartOffer(items, products);
        renderCartRecentlyViewed(items);
      });
      fetchCartCatalogProducts().then(function (products) {
        if (cartPageOpen()) enhanceNativeCartRows(items, products);
      });
    });
  }

  function removeCategoryLibrary() {
    categoryLibraryVersion += 1;
    if (categoryLibraryObserver) categoryLibraryObserver.disconnect();
    categoryLibraryObserver = null;
    var library = document.getElementById(CATEGORY_LIBRARY_ID);
    if (library) library.remove();
    document.querySelectorAll('app-product-details app-best-selling-book.ab-category-library-source').forEach(function (nativeSection) {
      nativeSection.classList.remove('ab-category-library-source');
    });
    document.querySelectorAll('app-product-details app-related-product.ab-publisher-products-source').forEach(function (nativeSection) {
      nativeSection.classList.remove('ab-publisher-products-source');
    });
    document.querySelectorAll('app-product-details app-recent-view.ab-recent-view-source').forEach(function (nativeSection) {
      nativeSection.classList.remove('ab-recent-view-source');
    });
    categoryLibraryPage = 0;
    categoryLibraryLoading = false;
    categoryLibraryDone = false;
    categoryLibrarySeen = {};
  }

  function categoryLibraryProducts() {
    // Use the same curated, same-origin catalogue as the homepage. Direct
    // catalogue POSTs can fail during a product page's concurrent requests.
    if (isLocalPreviewHost() || /^(www\\.)?amolbooks\\.com$/.test(location.hostname)) {
      return fetchJsonWithRetry('/library', null, window.location.origin + '/storefront-catalog');
    }
    return fetchJsonWithRetry('/product/get-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filter: { status: 'publish', quantity: { $gt: 0 } },
        pagination: { pageSize: 180, currentPage: 0 },
        sort: { totalSold: -1, priority: -1 },
        select: {
          _id: 1, name: 1, slug: 1, images: 1, salePrice: 1, afterDiscountPrice: 1,
          discountAmount: 1, discountType: 1, totalSold: 1, author: 1, category: 1,
          publisher: 1, ratingCount: 1, ratingTotal: 1, reviewTotal: 1,
        },
      }),
    }, CATALOG_API_BASE);
  }

  function mountCategoryLibrary(product) {
    var nativeSection = document.querySelector('app-product-details app-best-selling-book');
    if (!product || !nativeSection || !nativeSection.parentNode) return;
    var existing = document.getElementById(CATEGORY_LIBRARY_ID);
    if (existing && existing.getAttribute('data-product-slug') === String(product.slug || currentSlug)) {
      nativeSection.classList.toggle('ab-category-library-source', !!existing.querySelector('.ab-library-shelves .ab-library-grid'));
      var nativeRecentView = document.querySelector('app-product-details app-recent-view');
      if (nativeRecentView) nativeRecentView.classList.toggle('ab-recent-view-source', !!existing.querySelector('.ab-recent-products .ab-library-grid'));
      return;
    }
    removeCategoryLibrary();
    currentProduct = product;
    categoryLibrarySeen[String(product.slug || currentSlug)] = true;
    var library = document.createElement('section');
    library.id = CATEGORY_LIBRARY_ID;
    library.setAttribute('data-product-slug', String(product.slug || currentSlug));
    library.setAttribute('aria-labelledby', CATEGORY_LIBRARY_ID + '-heading');
    library.innerHTML =
      '<div class="ab-publisher-products"></div>' +
      '<h2 class="ab-library-heading" id="' + CATEGORY_LIBRARY_ID + '-heading">বিষয়ভিত্তিক জনপ্রিয় বই</h2>' +
      '<div class="ab-library-shelves" role="status" aria-live="polite">বইগুলো সাজানো হচ্ছে…</div>' +
      '<div class="ab-recent-products"></div>';
    nativeSection.parentNode.insertBefore(library, nativeSection);
    var requestVersion = categoryLibraryVersion;
    var requestSlug = library.getAttribute('data-product-slug');
    function loadLibrary() {
      var shelves = library.querySelector('.ab-library-shelves');
      if (shelves) shelves.textContent = 'বইগুলো সাজানো হচ্ছে…';
      categoryLibraryProducts().then(function (result) {
        return publisherProducts(product, result).then(function (publisherList) {
          return [result, publisherList];
        });
      }).then(function (results) {
        var activeLibrary = document.getElementById(CATEGORY_LIBRARY_ID);
        if (!activeLibrary || requestVersion !== categoryLibraryVersion || activeLibrary.getAttribute('data-product-slug') !== requestSlug) return;
        var result = results[0];
        var publisherList = results[1] || [];
        var publisherTarget = activeLibrary.querySelector('.ab-publisher-products');
        if (publisherTarget) publisherTarget.innerHTML = publisherShelfHtml(publisherList, product);
        var nativeRelated = document.querySelector('app-product-details app-related-product');
        if (nativeRelated && publisherList.length) nativeRelated.classList.add('ab-publisher-products-source');
        var recentList = recentShelfProducts(product, result);
        var recentTarget = activeLibrary.querySelector('.ab-recent-products');
        if (recentTarget) recentTarget.innerHTML = recentShelfHtml(recentList);
        var nativeRecent = document.querySelector('app-product-details app-recent-view');
        if (nativeRecent) nativeRecent.classList.toggle('ab-recent-view-source', !!recentTarget && recentList.length > 0);
        var target = activeLibrary.querySelector('.ab-library-shelves');
        if (!target) return;
        if (!result || result.success === false || !Array.isArray(result.data)) {
          nativeSection.classList.remove('ab-category-library-source');
          target.innerHTML = '<p class="ab-library-status">বইগুলো লোড করা যায়নি। আবার চেষ্টা করুন।</p><button type="button" class="ab-library-retry">আবার চেষ্টা করুন</button>';
          target.querySelector('.ab-library-retry').onclick = loadLibrary;
          return;
        }
        var products = result.data;
        var html = categoryShelvesHtml(products, product) || fallbackLibraryHtml(products, product);
        nativeSection.classList.toggle('ab-category-library-source', !!html);
        target.innerHTML = html || '<p class="ab-library-status">এই মুহূর্তে বিষয়ভিত্তিক বই পাওয়া যাচ্ছে না।</p>';
      });
    }
    loadLibrary();
  }

  function findOverviewSection() {
    var headings = document.querySelectorAll('app-product-details h3');
    for (var i = 0; i < headings.length; i++) {
      var text = (headings[i].textContent || '').replace(/\\s+/g, ' ').trim();
      if (text === 'একনজরে বইয়ের বিবরণ' || text === 'রিভিউ ও রেটিং') {
        var sectionMain = headings[i].closest('.section-main');
        if (sectionMain) return sectionMain;
      }
    }
    return null;
  }

  function activateReviewSection(overview) {
    if (!overview) return;
    var buttons = overview.querySelectorAll('.product-menu button');
    var reviewButton = null;
    for (var i = 0; i < buttons.length; i++) {
      if ((buttons[i].textContent || '').trim() === 'রিভিউ') reviewButton = buttons[i];
    }
    if (!overview.querySelector('app-all-reviews') && reviewButton) {
      reviewButton.click();
      window.setTimeout(function () { activateReviewSection(overview); }, 180);
      return;
    }
    if (!overview.querySelector('app-all-reviews')) return;
    overview.classList.add('ab-review-section');
    var heading = overview.querySelector(':scope > .section-title h3');
    // Only when it differs: every DOM change re-runs this, so an unconditional
    // write re-triggered it and kept the page busy indefinitely.
    if (heading && heading.textContent !== 'রিভিউ ও রেটিং') heading.textContent = 'রিভিউ ও রেটিং';
    repairReviewImages(overview);
    window.setTimeout(function () { repairReviewImages(overview); }, 300);
  }

  function isPlaceholderReviewImage(src) {
    return /dummy-image|user-young|avatar|placeholder|no-image/i.test(src || '');
  }

  function normalizeReviewImageSrc(src) {
    var value = String(src || '').trim();
    if (!value || isPlaceholderReviewImage(value)) return value;
    if (/^https?:\\/\\//i.test(value)) return value;
    if (value.indexOf('/api/upload/images/') === 0) {
      return 'https://apisub.amolbooks.com' + value;
    }
    if (value.indexOf('api/upload/images/') === 0) {
      return 'https://apisub.amolbooks.com/' + value;
    }
    if (value.indexOf('/upload/images/') === 0) {
      return 'https://apisub.amolbooks.com/api' + value;
    }
    if (value.indexOf('upload/images/') === 0) {
      return 'https://apisub.amolbooks.com/api/' + value;
    }
    return value;
  }

  function markReviewImageBroken(img) {
    if (!img) return;
    img.setAttribute('data-ab-review-image-broken', 'true');
    var wrapper = img.closest('lightgallery') || img.closest('.review-product-img-main') || img.parentElement;
    if (wrapper) wrapper.setAttribute('data-ab-review-image-empty', 'true');
    var area = img.closest('.review-product-image-area');
    if (area) {
      var visibleImages = area.querySelectorAll('img:not([data-ab-review-image-broken="true"])');
      if (!visibleImages.length) area.setAttribute('data-ab-review-image-empty', 'true');
    }
  }

  function repairReviewImages(scope) {
    var root = scope || document;
    root.querySelectorAll('.review-product-image-area img, .review-product-img-main img, lightgallery img').forEach(function (img) {
      var rawSrc = img.getAttribute('src') || img.getAttribute('data-src') || '';
      var currentSrc = img.currentSrc || img.src || rawSrc;
      if (isPlaceholderReviewImage(rawSrc) || isPlaceholderReviewImage(currentSrc)) {
        markReviewImageBroken(img);
        return;
      }
      var normalizedSrc = normalizeReviewImageSrc(rawSrc || currentSrc);
      if (normalizedSrc && normalizedSrc !== rawSrc && normalizedSrc !== currentSrc) {
        img.setAttribute('src', normalizedSrc);
      }
      if (img.complete && img.naturalWidth === 0) {
        markReviewImageBroken(img);
        return;
      }
      if (!img.getAttribute('data-ab-review-image-watch')) {
        img.setAttribute('data-ab-review-image-watch', 'true');
        img.addEventListener('error', function () {
          markReviewImageBroken(img);
        });
      }
    });
  }

  function restoreOverview() {
    document.querySelectorAll('app-product-details .ab-review-section').forEach(function (overview) {
      overview.classList.remove('ab-review-section');
      var heading = overview.querySelector(':scope > .section-title h3');
      if (heading) heading.textContent = 'একনজরে বইয়ের বিবরণ';
    });
  }

  function moveBoughtTogetherBelowRecommendations(root) {
    if (!root) return;
    var recommendation = root.querySelector('.ab-recommendation-section');
    var component = document.querySelector('app-product-details app-bought-together');
    var sectionMain = component && (component.closest('.section-main') || component);
    if (!recommendation || !sectionMain || sectionMain === root) return;

    if (!boughtTogetherPlaceholder || !boughtTogetherPlaceholder.isConnected) {
      boughtTogetherPlaceholder = document.createComment('ab-bought-together-home');
      sectionMain.parentNode.insertBefore(boughtTogetherPlaceholder, sectionMain);
    }

    movedBoughtTogetherSection = sectionMain;
    sectionMain.classList.add('ab-bought-together-section');
    /* mount() runs repeatedly as Angular updates the page. Re-inserting an
       already correctly placed native component restarts its hover state. */
    if (recommendation.nextElementSibling !== sectionMain) {
      recommendation.insertAdjacentElement('afterend', sectionMain);
    }
  }

  function restoreBoughtTogetherSection() {
    if (movedBoughtTogetherSection) {
      movedBoughtTogetherSection.classList.remove('ab-bought-together-section');
      if (boughtTogetherPlaceholder && boughtTogetherPlaceholder.parentNode) {
        boughtTogetherPlaceholder.parentNode.insertBefore(
          movedBoughtTogetherSection,
          boughtTogetherPlaceholder.nextSibling,
        );
        boughtTogetherPlaceholder.remove();
      }
    }
    boughtTogetherPlaceholder = null;
    movedBoughtTogetherSection = null;
  }

  function removeMountedSections() {
    restoreBoughtTogetherSection();
    removeCategoryLibrary();
    var root = document.getElementById(ROOT_ID);
    if (root) root.remove();
    restoreOverview();
    currentProduct = null;
  }

  function renderProductSections(product, authors, recommendations, overview, version) {
    if (version !== renderVersion || getSlug() !== currentSlug || !overview || !overview.isConnected) return;
    removeMountedSections();
    currentProduct = product;
    rememberCartProducts([product]);
    rememberViewedProduct(product);
    var root = document.createElement('div');
    root.id = ROOT_ID;
    root.setAttribute('data-product-slug', currentSlug);

    var summaryValue = product.shortDescription || product.description || '';
    var descriptionValue = product.description || '';
    var summary = safeRichHtml(summaryValue);
    var description = descriptionValue && plainText(descriptionValue) !== plainText(summaryValue)
      ? safeRichHtml(descriptionValue)
      : '';

    var html = productFactsHtml(product);
    if (summary) html += section('সারসংক্ষেপ', '<div class="ab-rich-text">' + summary + '</div>', 'ab-summary-section');
    if (description) html += section('বিবরণ', '<div class="ab-rich-text">' + description + '</div>', 'ab-description-section');
    if (authors.length) {
      html += section('লেখক পরিচিতি', '<div class="ab-author-list">' + authors.map(function (entry) {
        return authorHtml(entry.detail, entry.fallback);
      }).join('') + '</div>', 'ab-author-section');
    }
    html += recommendationsHtml(recommendations);
    root.innerHTML = html;
    overview.parentNode.insertBefore(root, overview);
    hydrateAuthorImages(root);
    moveBoughtTogetherBelowRecommendations(root);
    repairDeliveryIcons();
    mountCategoryLibrary(product);
    activateReviewSection(overview);
  }

  function loadAndRender(overview, slug, version) {
    fetchJson('/product/get-by-slug/' + encodeURIComponent(slug), null, CATALOG_API_BASE).then(function (productResult) {
      if (version !== renderVersion) return;
      if (!productResult || !productResult.data) {
        loadingSlug = '';
        return;
      }
      var product = productResult.data;
      var authorRefs = Array.isArray(product.author) ? product.author.filter(Boolean) : [];
      var authorRequests = authorRefs.map(function (author) {
        if (!author._id) return Promise.resolve({ detail: author, fallback: author });
        return fetchJson('/author/' + encodeURIComponent(author._id), { cache: 'no-store' }, CATALOG_API_BASE).then(function (result) {
          return { detail: result && result.data || author, fallback: author };
        });
      });
      Promise.all([
        Promise.all(authorRequests),
        recommendations(product),
      ]).then(function (results) {
        if (version === renderVersion) loadingSlug = '';
        renderProductSections(product, results[0] || [], results[1], overview, version);
      });
    });
  }

  function mount() {
    installStyle();
    document.body.classList.toggle('ab-product-enhanced', isProductPage());
    if (isLocalPreviewHost()) updateNativeCartCount(storedGuestCartItems());
    mountStickyCommerce();
    mountStickyProductActions();
    repairBottomNavIcons();
    mountSearchRelatedNote();
    if (location.pathname.indexOf('/checkout') === 0) syncCheckoutCartStorage();
    repairCheckoutJourney();
    if (cartPageOpen()) {
      repairCartPage();
      renderCartPage();
      return;
    }
    document.body.classList.remove('ab-cart-enhanced');
    mountCartStickyCheckout();
    cartRecentRequestSignature = '';
    cartRecentRequestVersion += 1;
    var cartRecent = document.getElementById('ab-cart-recent');
    if (cartRecent) cartRecent.remove();
    renderCartPage();
    repairDeliveryIcons();
    repairProductUtilityIcons();
    repairProductActionLabels();
    repairBoughtTogetherActionLabels();
    if (!isProductPage()) {
      if (currentSlug) {
        currentSlug = '';
        loadingSlug = '';
        renderVersion += 1;
        removeMountedSections();
      }
      return;
    }
    var slug = getSlug();
    var overview = findOverviewSection();
    if (!slug || !overview) return;
    var existing = document.getElementById(ROOT_ID);
    if (slug === currentSlug && loadingSlug === slug) return;
    if (slug === currentSlug && existing && existing.getAttribute('data-product-slug') === slug) {
      moveBoughtTogetherBelowRecommendations(existing);
      mountCategoryLibrary(currentProduct);
      activateReviewSection(overview);
      repairReviewImages(overview);
      return;
    }
    currentSlug = slug;
    refreshProductCartState();
    loadingSlug = slug;
    renderVersion += 1;
    removeMountedSections();
    loadAndRender(overview, slug, renderVersion);
  }

  function scheduleMount() {
    if (timer !== null) return;
    timer = window.setTimeout(function () {
      timer = null;
      mount();
      repairReviewImages(document);
    }, 120);
  }

  function replaceLegacyBrand(root) {
    if (!root) return;
    function updateText(node) {
      if (node.parentElement && node.parentElement.closest('script, style, noscript, textarea')) return;
      var value = brandedText(node.nodeValue);
      if (value !== node.nodeValue) node.nodeValue = value;
    }
    if (root.nodeType === 3) return updateText(root);
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var node;
    while ((node = walker.nextNode())) updateText(node);
  }

  function brandedText(value) {
    return String(value || '')
      .replace(/Alam Book|Alambooks?(?![A-Za-z.@])/gi, 'Amol Books')
      .replace(/আলম\\s*বুকস?/g, 'আমল বুকস');
  }

  function preventCartEvent(event) {
    event.preventDefault();
    if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    else event.stopPropagation();
  }

  function markFastCartTap(target) {
    fastCartTapTarget = target;
    fastCartTapAt = Date.now();
  }

  function wasFastCartTap(target) {
    return Boolean(target && fastCartTapTarget === target && Date.now() - fastCartTapAt < 700);
  }

  function eventPoint(event) {
    var source = event.changedTouches && event.changedTouches[0] || event.touches && event.touches[0] || event;
    return {
      x: Number(source && source.clientX) || 0,
      y: Number(source && source.clientY) || 0,
    };
  }

  function rememberFastNavStart(event) {
    var point = eventPoint(event);
    fastNavStartX = point.x;
    fastNavStartY = point.y;
    fastNavStartAt = Date.now();
  }

  function isStationaryTap(event) {
    if (!fastNavStartAt) return true;
    var point = eventPoint(event);
    return Date.now() - fastNavStartAt < 900 &&
      Math.abs(point.x - fastNavStartX) < 12 &&
      Math.abs(point.y - fastNavStartY) < 12;
  }

  function navigateFast(target) {
    if (!target) return;
    if (location.pathname + location.search === target) {
      window.dispatchEvent(new Event('popstate'));
      return;
    }
    window.location.assign(target);
  }

  function claimCartControl(control, delay) {
    if (!control) return;
    control.setAttribute('data-ab-cart-busy', 'true');
    if ('disabled' in control) control.disabled = true;
    window.setTimeout(function () {
      control.removeAttribute('data-ab-cart-busy');
      if ('disabled' in control) control.disabled = false;
    }, delay || 320);
  }

  function handleCartOperationTap(event) {
    var cartOperation = event.target && event.target.closest && event.target.closest('[data-ab-cart-op]');
    if (!cartOperation) return false;
    var cartRow = cartOperation.closest('.ab-live-cart-item, .cart-card[data-product-id]');
    if (!cartRow) return false;
    if (event.type !== 'click' && !isStationaryTap(event)) return false;
    preventCartEvent(event);
    if (wasFastCartTap(cartOperation)) return true;
    // A phone's click follows the handled tap at the same spot; once the tapped row is gone it lands
    // on the next row's button (removing two books with one tap). Ignore it.
    if (event.type === 'click' && fastCartTapAt && Date.now() - fastCartTapAt < 700) return true;
    if (cartOperation.getAttribute('data-ab-cart-busy') === 'true') return true;
    if (event.type !== 'click') markFastCartTap(cartOperation);
    var operation = cartOperation.getAttribute('data-ab-cart-op');
    cartOperation.setAttribute('data-ab-cart-busy', 'true');
    if ('disabled' in cartOperation) cartOperation.disabled = true;
    if (operation === 'remove') {
      cartRow.classList.add('ab-cart-removing');
      cartRow.setAttribute('aria-busy', 'true');
    }
    Promise.resolve(updateAuthenticatedCartItem(cartRow.getAttribute('data-product-id'), operation)).then(function (success) {
      if (success && operation === 'remove' && cartRow.isConnected) cartRow.remove();
    }).catch(function () {
      return false;
    }).finally(function () {
      cartOperation.removeAttribute('data-ab-cart-busy');
      if ('disabled' in cartOperation) cartOperation.disabled = operation === 'minus' && cartOperation.classList.contains('is-disabled');
      cartRow.classList.remove('ab-cart-removing');
      cartRow.removeAttribute('aria-busy');
    });
    return true;
  }

  function handleDirectAddCartTap(event) {
    var button = event.target && event.target.closest && event.target.closest('.ab-add-cart-button[data-product-id]');
    if (!button) return false;
    preventCartEvent(event);
    if (wasFastCartTap(button)) return true;
    if (button.getAttribute('data-ab-cart-busy') === 'true') return true;
    if (event.type !== 'click') markFastCartTap(button);
    claimCartControl(button, 980);
    addProductToCart(button.getAttribute('data-product-id'), button);
    return true;
  }

  function handleNativeSlugAddTap(event) {
    var nativeCartAdd = event.target && event.target.closest && event.target.closest('.ab-native-cart-add[data-ab-native-product-slug]');
    if (!nativeCartAdd) return false;
    preventCartEvent(event);
    if (wasFastCartTap(nativeCartAdd)) return true;
    if (nativeCartAdd.getAttribute('data-ab-cart-busy') === 'true') return true;
    if (event.type !== 'click') markFastCartTap(nativeCartAdd);
    claimCartControl(nativeCartAdd, 1400);
    var nativeSlug = nativeCartAdd.getAttribute('data-ab-native-product-slug');
    if (!nativeSlug) return true;
    var previousLabel = nativeCartAdd.textContent || 'Add to Cart';
    nativeCartAdd.textContent = 'Adding...';
    fetchJson('/product/get-by-slug/' + encodeURIComponent(nativeSlug), null, CATALOG_API_BASE).then(function (result) {
      var product = result && result.data;
      if (product && product._id) {
        rememberCartProducts([product]);
        return addProductToCart(product._id, nativeCartAdd);
      }
    }).finally(function () {
      window.setTimeout(function () {
        nativeCartAdd.textContent = previousLabel || 'Add to Cart';
        nativeCartAdd.removeAttribute('data-ab-cart-busy');
        nativeCartAdd.disabled = false;
      }, 900);
    });
    return true;
  }

  function handleFastCartTap(event) {
    if (!cartPageOpen()) return;
    handleCartOperationTap(event) || handleDirectAddCartTap(event) || handleNativeSlugAddTap(event);
  }

  function handleCheckoutCtaTap(event) {
    var continueAction = event.target && event.target.closest && event.target.closest('[data-ab-cart-continue]');
    if (cartPageOpen() && continueAction) {
      if (event.type !== 'click' && !isStationaryTap(event)) return false;
      preventCartEvent(event);
      if (wasFastCartTap(continueAction)) return true;
      if (event.type !== 'click') markFastCartTap(continueAction);
      navigateFast('/');
      return true;
    }
    var stickyCheckout = event.target && event.target.closest && event.target.closest('[data-ab-cart-sticky-checkout]');
    var checkoutLink = event.target && event.target.closest && event.target.closest('.cart-area-bottom button, .cart-area-bottom a');
    var checkoutText = checkoutLink && (checkoutLink.textContent || '').replace(/\\s+/g, ' ').trim();
    if (!stickyCheckout && !(cartPageOpen() && checkoutLink && /অর্ডার (?:করতে এগিয়ে যান|প্রদান করুন)|checkout/i.test(checkoutText))) return false;
    preventCartEvent(event);
    if (wasFastCartTap(stickyCheckout || checkoutLink)) return true;
    if (event.type !== 'click') markFastCartTap(stickyCheckout || checkoutLink);
    goToCheckout();
    return true;
  }

  function handleMenuTap(event) {
    var target = event.target;
    if (!target || !target.closest) return false;
    if (target.closest('#ab-added-cart-modal, #ab-pdf-dialog')) return false;
    /* The header search dropdown lives inside app-header; its add buttons are
       not menu buttons (claiming them here swallowed the add). */
    if (target.closest('.ab-sticky-search-wrap, input, textarea, select, [data-ab-cart-op], .ab-add-cart-button, .ab-native-cart-add, .ab-search-add')) return false;

    var stickyCatalogue = target.closest('.ab-sticky-catalogue');
    var stickyCartButton = target.closest('.ab-sticky-cart');
    var bottomItem = target.closest('.bottom-nav li');
    var headerLink = target.closest('app-header a[href], header a[href], .menu a[href], nav a[href]');
    var menuButton = target.closest('app-header button, header button');

    if (!stickyCatalogue && !stickyCartButton && !bottomItem && !headerLink && !menuButton) return false;
    if (event.type !== 'click' && !isStationaryTap(event)) return false;
    var claimed = stickyCatalogue || stickyCartButton || headerLink || menuButton || bottomItem;
    if (menuButton && event.type === 'click' && !wasFastCartTap(claimed)) return false;
    preventCartEvent(event);
    if (wasFastCartTap(claimed)) return true;
    if (event.type !== 'click') markFastCartTap(claimed);

    if (stickyCatalogue) {
      openNativeCatalogue();
      return true;
    }
    if (stickyCartButton) {
      openCartPage();
      return true;
    }
    if (headerLink) {
      navigateFast(headerLink.getAttribute('href') || headerLink.href);
      return true;
    }
    if (menuButton) {
      menuButton.click();
      return true;
    }
    if (bottomItem) {
      if (bottomItem.querySelector('.fa-home')) navigateFast('/');
      else if (bottomItem.querySelector('.fa-bars')) openNativeCatalogue();
      else if (bottomItem.querySelector('.fa-shopping-bag')) {
        if (cartPageOpen()) refreshCartPage();
        else openCartPage();
      } else if (bottomItem.querySelector('.fa-user, .fa-user-circle')) navigateFast('/login');
      else return false;
      return true;
    }
    return false;
  }

  if (isLocalPreviewHost()) {
    document.addEventListener('click', function (event) {
      var target = event.target;
      if (target && target.closest && target.closest('.ab-corow, .cart-slide-area, app-checkout .cart-product-item')) {
        localCartControlTapAt = Date.now();
      }
    }, true);
  }
  document.addEventListener('pointerdown', rememberFastNavStart, true);
  document.addEventListener('touchstart', rememberFastNavStart, true);
  document.addEventListener('pointerup', handleFastCartTap, true);
  document.addEventListener('touchend', handleFastCartTap, true);
  document.addEventListener('pointerup', function (event) {
    handleCheckoutCtaTap(event) || handleMenuTap(event);
  }, true);
  document.addEventListener('touchend', function (event) {
    handleCheckoutCtaTap(event) || handleMenuTap(event);
  }, true);

  document.addEventListener('click', function (event) {
    var offerProductLink = event.target && event.target.closest &&
      event.target.closest('#ab-cart-offer-suggestions a.ab-cart-offer-product-link[href]');
    var offerProductCard = event.target && event.target.closest &&
      event.target.closest('#ab-cart-offer-suggestions .ab-cart-offer-book[data-product-url]');
    if (!offerProductLink && (!offerProductCard || event.target.closest('button'))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    window.location.href = offerProductLink ? offerProductLink.href : offerProductCard.getAttribute('data-product-url');
  }, true);

  document.addEventListener('click', function (event) {
    if (handleCheckoutCtaTap(event) || handleMenuTap(event)) return;
    if (handleSearchAddTap(event)) return;

    var stickyCatalogue = event.target && event.target.closest && event.target.closest('.ab-sticky-catalogue');
    if (stickyCatalogue) {
      event.preventDefault();
      openNativeCatalogue();
      return;
    }

    var stickyCartButton = event.target && event.target.closest && event.target.closest('.ab-sticky-cart');
    if (stickyCartButton) {
      event.preventDefault();
      openCartPage();
      return;
    }

    var stickyProductBuy = event.target && event.target.closest && event.target.closest('.ab-sticky-product-buy');
    if (stickyProductBuy) {
      event.preventDefault();
      event.stopPropagation();
      clickNativeProductAction('buy-now');
      return;
    }

    var stickyProductAdd = event.target && event.target.closest && event.target.closest('.ab-sticky-product-add');
    if (stickyProductAdd) {
      event.preventDefault();
      event.stopPropagation();
      clickNativeProductAction('cart');
      return;
    }

    var stickyProductGo = event.target && event.target.closest && event.target.closest('.ab-sticky-product-go-cart, [data-ab-added-cart-go]');
    if (stickyProductGo) {
      event.preventDefault();
      event.stopPropagation();
      openCartPage();
      return;
    }

    var cartStickyCheckout = event.target && event.target.closest && event.target.closest('[data-ab-cart-sticky-checkout]');
    if (cartStickyCheckout) {
      event.preventDefault();
      event.stopPropagation();
      goToCheckout();
      return;
    }

    var closeAddedCartModal = event.target && event.target.closest && event.target.closest('[data-ab-added-cart-close]');
    if (closeAddedCartModal || event.target && event.target.id === 'ab-added-cart-modal') {
      event.preventDefault();
      var modal = document.getElementById('ab-added-cart-modal');
      if (modal) modal.remove();
      restoreDesktopCartFocus();
      return;
    }

    var checkoutLink = event.target && event.target.closest && event.target.closest('.cart-area-bottom button, .cart-area-bottom a');
    var checkoutText = checkoutLink && (checkoutLink.textContent || '').replace(/\\s+/g, ' ').trim();
    if (cartPageOpen() && checkoutLink && /অর্ডার (?:করতে এগিয়ে যান|প্রদান করুন)|checkout/i.test(checkoutText)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      goToCheckout();
      return;
    }

    var cartPageClose = event.target && event.target.closest && event.target.closest('[data-ab-cart-page-close]');
    if (cartPageClose) {
      event.preventDefault();
      closeCartPage();
      return;
    }

    var cartPageOperation = event.target && event.target.closest && event.target.closest('[data-ab-cart-page-op]');
    if (cartPageOperation) {
      var cartPageRow = cartPageOperation.closest('.ab-cart-page-item');
      var cartPageProduct = cartPageRow && cartPageRow.getAttribute('data-product-id');
      if (cartPageProduct) {
        event.preventDefault();
        var operation = cartPageOperation.getAttribute('data-ab-cart-page-op');
        if (cartAuthorization()) updateAuthenticatedCartItem(cartPageProduct, operation);
        else updateGuestCartItem(cartPageProduct, operation);
        window.setTimeout(function () {
          syncLiveCartUi();
          renderCartPage();
        }, 180);
      }
      return;
    }

    if (cartPageOpen() && handleCartOperationTap(event)) return;

    var nativeBuyButton = event.target && event.target.closest &&
      event.target.closest('app-product-details .product-action-btn button[data-ab-action-label="buy-now"]');
    if (nativeBuyButton) {
      event.preventDefault();
      event.stopImmediatePropagation();
      buyNowCurrentProduct(nativeBuyButton);
      return;
    }

    var nativeCartButton = event.target && event.target.closest &&
      event.target.closest('app-product-details .product-action-btn button[data-ab-action-label="cart"]');
    if (nativeCartButton) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (productIsInCart()) {
        openCartPage();
        return;
      }
      if (currentProduct && currentProduct._id) {
        addProductToCart(currentProduct._id, nativeCartButton);
      } else if (currentSlug) {
        nativeCartButton.textContent = 'Adding…';
        nativeCartButton.disabled = true;
        fetchJson('/product/get-by-slug/' + encodeURIComponent(currentSlug), null, CATALOG_API_BASE).then(function (result) {
          var product = result && result.data;
          if (product && product._id) return addProductToCart(product._id, nativeCartButton);
        }).finally(function () {
          nativeCartButton.disabled = false;
          repairProductActionLabels();
        });
      }
      return;
    }

    var bottomCart = event.target && event.target.closest && event.target.closest('.bottom-nav li');
    if (bottomCart && bottomCart.querySelector('.fa-shopping-bag')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (cartPageOpen()) refreshCartPage();
      else openCartPage();
      return;
    }

    if (handleDirectAddCartTap(event)) return;

    var boughtTogetherAddAll = event.target && event.target.closest &&
      event.target.closest('app-bought-together .add-all-btn, .bought-together-wrapper .add-all-btn');
    if (boughtTogetherAddAll) {
      event.preventDefault();
      event.stopImmediatePropagation();
      addBoughtTogetherToCart(boughtTogetherAddAll);
      return;
    }

    var nativeCardAdd = event.target && event.target.closest && event.target.closest('.add-to-cart-overlay');
    if (nativeCardAdd) {
      event.preventDefault();
      event.stopImmediatePropagation();
      var cardSlug = nativeProductCardSlug(nativeCardAdd);
      if (!cardSlug) return;
      nativeCardAdd.textContent = 'Adding…';
      fetchJson('/product/get-by-slug/' + encodeURIComponent(cardSlug), null, CATALOG_API_BASE).then(function (result) {
        var product = result && result.data;
        if (product && product._id) {
          rememberCartProducts([product]);
          return addProductToCart(product._id, nativeCardAdd);
        }
      }).finally(function () {
        window.setTimeout(function () {
          nativeCardAdd.textContent = 'Add to Cart';
        }, 900);
      });
      return;
    }

    handleNativeSlugAddTap(event);
  }, true);

  document.addEventListener('input', function (event) {
    var input = event.target && event.target.matches && event.target.matches('.ab-sticky-search, #searchInput') ? event.target : null;
    if (!input) return;
    if (input.matches('.ab-sticky-search')) syncNativeSearchValue(input.value);
    scheduleStickyProductSearch(input.value, input, !String(input.value || '').trim() && input.id === 'searchInput');
  }, true);

  document.addEventListener('keydown', function (event) {
    var input = event.target && event.target.matches && event.target.matches('.ab-sticky-search, #searchInput') ? event.target : null;
    if (!input) return;
    if (event.key === 'Escape') {
      hideSearchResults(input);
      return;
    }
    if (event.key === 'ArrowDown') {
      var firstResult = searchResults(input);
      firstResult = firstResult && firstResult.querySelector('.ab-sticky-search-item');
      if (firstResult) {
        event.preventDefault();
        firstResult.focus();
      }
      return;
    }
    if (event.key !== 'Enter') return;
    event.preventDefault();
    hideSearchResults(input);
    submitNativeSearch(input.value);
  }, true);

  document.addEventListener('search', function (event) {
    var stickySearch = event.target && event.target.matches && event.target.matches('.ab-sticky-search') ? event.target : null;
    if (!stickySearch) return;
    event.preventDefault();
    hideSearchResults(stickySearch);
    submitNativeSearch(stickySearch.value);
  }, true);

  document.addEventListener('change', function (event) {
    var input = event.target && event.target.matches && event.target.matches('.ab-sticky-search, #searchInput') ? event.target : null;
    if (!input) return;
    if (input.matches('.ab-sticky-search')) syncNativeSearchValue(input.value);
    scheduleStickyProductSearch(input.value, input, !String(input.value || '').trim() && input.id === 'searchInput');
  }, true);

  document.addEventListener('focusin', function (event) {
    var input = event.target && event.target.matches && event.target.matches('.ab-sticky-search, #searchInput') ? event.target : null;
    if (!input) return;
    var value = String(input.value || '').trim();
    if (!value && input.id !== 'searchInput') return;
    scheduleStickyProductSearch(value, input, !value);
  }, true);

  document.addEventListener('click', function (event) {
    if (event.target && event.target.closest && event.target.closest('#ab-sticky-commerce .ab-sticky-search-wrap, app-header .header-middle-top, app-header .ab-header-search-results')) return;
    hideAllSearchResults();
  }, true);

  installStyle();
  installCartAuthorizationBridge();
  window.__abCommerceBridge = Object.assign(window.__abCommerceBridge || {}, {
    buyProduct: function (product) {
      if (!product || !/^[a-f0-9]{24}$/i.test(String(product._id || ''))) return Promise.reject(new Error('Invalid product'));
      rememberCartProducts([product]);
      suppressAddedCartModalUntil = Date.now() + 30000;
      return addProductToCart(String(product._id), null, true).then(function () {
        if (!isProductPage()) pushAddToCartTracking(String(product._id));
        goToCheckout();
      }).finally(function () { suppressAddedCartModalUntil = 0; });
    },
    buyProducts: function (products) {
      if (!Array.isArray(products) || !products.length || products.length > 3 || products.some(function (product, index) {
        return !product || !/^[a-f0-9]{24}$/i.test(String(product._id || '')) || products.slice(0, index).some(function (previous) { return String(previous._id) === String(product._id); });
      })) return Promise.reject(new Error('Invalid products'));
      rememberCartProducts(products);
      var added = [], trackBatch = !isProductPage();
      suppressAddedCartModalUntil = Date.now() + 30000;
      var ready = !isLocalPreviewHost() && cartAuthorization() ? syncAuthenticatedCartUi(true) : Promise.resolve();
      return ready.then(function () {
        return products.reduce(function (pending, product) {
          return pending.then(function () {
            if (productIdIsInCart(product._id)) return;
            return addProductToCart(String(product._id), null, true).then(function () { added.push(String(product._id)); });
          });
        }, Promise.resolve());
      }).then(function () { goToCheckout(); }).finally(function () {
        if (trackBatch && added.length) pushAddToCartTracking(added);
        suppressAddedCartModalUntil = 0;
      });
    },
    addSpecialPackageToCart: addSpecialPackageToCart,
    goToCheckout: goToCheckout,
  });
  window.dispatchEvent(new Event('ab-commerce-bridge-ready'));
  reconcileAuthenticatedCartFromLocal();
  replaceLegacyBrand(document.body);
  scheduleMount();
  window.addEventListener('scroll', mountStickyCommerce, { passive: true });
  window.addEventListener('scroll', mountStickyProductActions, { passive: true });
  window.addEventListener('resize', function () {
    syncCartPageFrame(document.getElementById('ab-cart-page'));
    repairCheckoutDeliveryPlacement();
  }, { passive: true });
  window.addEventListener('ab-cart-updated', function () {
    updateStickyCartCount();
    repairProductActionLabels();
    repairBoughtTogetherActionLabels();
    updateStickyProductActions();
    if (cartPageOpen()) renderCartPage(true);
  });
  window.addEventListener('amol-cart-added', function (event) {
    pulseStickyCart();
    updateStickyProductActions();
    var productId = event && event.detail && event.detail.product;
    var desktop = desktopCartFeedback();
    // Desktop list pages may still hold a product from an earlier product page.
    if (!productId && currentProduct && currentProduct._id && !(desktop && !isProductPage())) productId = currentProduct._id;
    var desktopBuyNow = desktop && (Date.now() < suppressAddedCartModalUntil || Date.now() - desktopCartBuyNowAt < 2500);
    if (desktop && !desktopBuyNow) playDesktopCartAdded();
    var showPopup = function () {
      if (Date.now() < suppressAddedCartModalUntil) {
        clearCartAddedFeedback();
        return;
      }
      // Buy Now and "Add All" kept this add quiet; they show their own result.
      if (desktop && (desktopBuyNow || Date.now() - desktopCartBuyNowAt < 2500)) return;
      if (desktop && !productId) productId = recentDataLayerCartProductId();
      showAddedCartModal(productId);
    };
    if (desktop && !desktopBuyNow) afterDesktopCartLanding(showPopup);
    else window.setTimeout(showPopup, 140);
  });
  window.addEventListener('storage', function () {
    if (isProductPage()) refreshProductCartState();
  });
  /* Cart hydration after login is synchronization, not a fresh add-to-cart. */
  window.addEventListener('ab-cart-authorization', function () {
    document.body.classList.add('ab-cart-auth-syncing');
    clearCartAddedFeedback();
    window.setTimeout(function () {
      clearCartAddedFeedback();
      document.body.classList.remove('ab-cart-auth-syncing');
    }, 7000);
    productAccountCartItems = [];
    refreshProductCartState();
    reconcileAuthenticatedCartFromLocal();
  });
  window.setInterval(mount, 900);
  observer = new MutationObserver(function (records) {
    records.forEach(function (record) {
      Array.prototype.forEach.call(record.addedNodes || [], function (node) {
        if (node.nodeType === 1 || node.nodeType === 3 || node.nodeType === 11) replaceLegacyBrand(node);
      });
    });
    scheduleMount();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('popstate', scheduleMount);
  window.addEventListener('hashchange', scheduleMount);
})();
`;
