// The delivery charge. Place names and prices come from delivery-zone-core.js, a copy of
// gtm-snippets/delivery-zone-core.js that the API also uses, so page and bill always agree.
import core, { type Place, type Zone } from '@/lib/delivery-zone-core';
import type { ShippingCharge } from '@/types';

export type DeliveryArea = Zone;

/** The place an address names, or null when none can be read from it. */
export const placeOf = (address: string): (Place & { zone: Zone | null; label: string }) | null => {
  const place = core.detect(address);
  if (!place.district) return null;
  return { ...place, zone: core.zoneFor(place.district, place.area), label: core.label(place) };
};

/** District and division, spelled the way Meta matches them. */
export const metaPlaceOf = (address: string): { city: string; region: string } => {
  const district = core.detect(address).district || '';
  return { city: core.metaCity(district), region: core.metaRegion(district) };
};

/** Weights are saved in grams, a few old ones in kilograms. */
export const gramsOf = (weight: unknown): number => core.weightGram(weight);

/** `booksTotal` matters outside Dhaka: orders under ৳294 pay at least ৳100. */
export const deliveryFee = (charge: ShippingCharge | null, area: DeliveryArea, grams: number, booksTotal?: number): number =>
  core.chargeFor(area, grams, charge, booksTotal)
  ?? core.smallOrderCharge(area, area === 'inside' ? 60 : 75, booksTotal);

export const DELIVERY_DAYS: Record<DeliveryArea, string> = { inside: '১–২ কার্যদিবস', outside: '২–৪ কার্যদিবস' };

/** "২৯ ডিসেম্বর, মঙ্গলবারের মধ্যে": the last day of the promise above, in Bangladesh time. */
export const deliverBy = (area: DeliveryArea, now = Date.now()): string => {
  const day = new Date(now + 6 * 3600000 + (area === 'inside' ? 2 : 4) * 86400000);
  const say = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('bn-BD', { ...options, timeZone: 'UTC' }).format(day);
  return `${say({ calendar: 'gregory', day: 'numeric', month: 'long' })}, ${say({ weekday: 'long' })}ের মধ্যে`;
};

/** 01XXXXXXXXX from what people paste: +880…, spaces, dashes, Bangla digits. */
export const cleanPhone = (raw: string): string => {
  const digits = raw.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/\D/g, '');
  const local = digits.replace(/^(?:00)?880?(?=1)/, '0');
  return (/^1\d{9}$/.test(local) ? `0${local}` : local).slice(0, 11);
};

export const isMobile = (phone: string): boolean => /^01[3-9]\d{8}$/.test(phone);
