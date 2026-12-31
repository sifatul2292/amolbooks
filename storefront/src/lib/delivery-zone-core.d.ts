import type { ShippingCharge } from '@/types';

export type Zone = 'inside' | 'outside';
export interface Place { district?: string; area?: string }
declare const core: {
  detect(text: string): Place;
  zoneFor(district?: string, area?: string): Zone | null;
  chargeFor(zone: Zone, grams: number, shipping: ShippingCharge | null, productTotal?: number): number | null;
  smallOrderCharge(zone: Zone, charge: number, productTotal?: number): number;
  weightGram(value: unknown): number;
  label(place: Place): string;
  metaCity(district: string): string;
  metaRegion(district: string): string;
  SMALL_ORDER: { below: number; outside: number };
};
export default core;
