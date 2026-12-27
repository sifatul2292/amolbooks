import type { ReactNode } from 'react';

const icon = (paths: ReactNode) =>
  function Icon({ size = 20 }: { size?: number }) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {paths}
      </svg>
    );
  };

export const IcSearch = icon(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></>);
export const IcUser = icon(<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>);
export const IcBag = icon(<><path d="M5 8h14l-1 13H6L5 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></>);
export const IcHome = icon(<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" />);
export const IcGrid = icon(<><rect x="4" y="4" width="6.5" height="6.5" rx="1.8" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" /></>);
export const IcMenu = icon(<path d="M4 7h16M4 12h16M4 17h16" />);
export const IcClose = icon(<path d="M6 6l12 12M18 6 6 18" />);
export const IcChevron = icon(<path d="m9 6 6 6-6 6" />);
export const IcDown = icon(<path d="m6 9 6 6 6-6" />);
export const IcBack = icon(<path d="M19 12H5M11 6l-6 6 6 6" />);
export const IcTruck = icon(<><path d="M2 6h12v11H2zM14 10h4l4 4v3h-8" /><circle cx="6.5" cy="18.5" r="2" /><circle cx="17.5" cy="18.5" r="2" /></>);
export const IcCash = icon(<><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.8" /><path d="M6 12h.01M18 12h.01" /></>);
export const IcReturn = icon(<><path d="M4 9h11a5 5 0 0 1 0 10H9" /><path d="M8 5 4 9l4 4" /></>);
export const IcPhone = icon(<path d="M6.5 3h3l1.5 5-2 1.5a12 12 0 0 0 5.5 5.5l1.5-2 5 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.2 2 2 0 0 1 6.5 3Z" />);
export const IcPin = icon(<><path d="M12 21s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12Z" /><circle cx="12" cy="9" r="2.5" /></>);
export const IcHeart = icon(<path d="M20.8 5.6a5.2 5.2 0 0 0-7.4 0L12 7l-1.4-1.4a5.2 5.2 0 1 0-7.4 7.4L12 21l8.8-8a5.2 5.2 0 0 0 0-7.4Z" />);
export const IcCheck = icon(<path d="m5 12.5 4.5 4.5L19 7.5" />);
export const IcPlus = icon(<path d="M12 5v14M5 12h14" />);
export const IcMinus = icon(<path d="M5 12h14" />);
export const IcTrash = icon(<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />);
export const IcBook = icon(<><path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2z" /><path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7z" /></>);
export const IcFilter = icon(<path d="M4 7h16M7 12h10M10 17h4" />);
export const IcGift = icon(<><path d="M3 9h18v4H3zM5 13v8h14v-8M12 9v12" /><path d="M12 9S10.5 3.5 8 4.5 9 9 12 9Zm0 0s1.5-5.5 4-4.5S15 9 12 9Z" /></>);

export function IcWhatsApp({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2a9.9 9.9 0 0 0-8.5 15L2 22l5.2-1.4A9.9 9.9 0 1 0 12 2Zm0 18a8 8 0 0 1-4.2-1.2l-.3-.2-3 .8.800-2.9-.2-.3A8 8 0 1 1 12 20Zm4.6-6c-.3-.1-1.5-.8-1.7-.8-.3-.1-.4-.2-.6.100l-.8 1c-.1.200-.3.200-.5.100a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.200-.4.700-1.3.100-.2 0-.3 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.300 3 3 0 0 0-.9 2.2c0 1.3.900 2.5 1.1 2.7.100.2 1.9 2.9 4.6 4 1.7.700 2.4.800 3.2.700.5-.1 1.5-.6 1.8-1.2.200-.6.200-1.1.100-1.2 0-.1-.2-.2-.5-.3Z" />
    </svg>
  );
}
export const IcBell = icon(<><path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7Z" /><path d="M10 20a2 2 0 0 0 4 0" /></>);
export const IcStar = icon(<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8L12 3.5Z" />);
export const IcShield = icon(<><path d="M12 3 5 6v5.5c0 4.3 2.9 7.6 7 9.5 4.1-1.9 7-5.2 7-9.5V6l-7-3Z" /><path d="m9 12 2.2 2.2L15.2 10" /></>);
export const IcShare = icon(<><circle cx="6" cy="12" r="2.6" /><circle cx="17" cy="6" r="2.6" /><circle cx="17" cy="18" r="2.6" /><path d="m8.4 10.8 6.2-3.5M8.4 13.2l6.2 3.5" /></>);
export const IcNote = icon(<><path d="M6 3h9l4 4v14H6z" /><path d="M9 12h7M9 16h5" /></>);
export const IcTag = icon(<><path d="M3 12V4h8l10 10-8 8L3 12Z" /><circle cx="7.5" cy="8.5" r="1.3" /></>);
export const IcPen = icon(<><path d="m12 20 8.5-8.5-5-5L7 15l-3 6 8-1Z" /><path d="m13 9 5 5" /></>);
export const IcBarcode = icon(<path d="M3 5v14M7 5v14M10 5v14M14 5v14M17 5v14M21 5v14" />);
