// Google's and TikTok's cost next to Meta's, in taka, for the profit report.
import * as moment from 'moment-timezone';
import { Model } from 'mongoose';

const number = (value: any) => (Number.isFinite(Number(value)) ? Number(value) : 0);

export interface AdDay {
  date: string;
  spend: number;
  metaSpend: number;
  googleSpend: number;
  tiktokSpend: number;
  /** Google's. */
  views: number;
  clicks: number;
  tiktokViews: number;
  tiktokClicks: number;
  /** False when only the cost of Google or TikTok is known: Meta's was not synced or logged. */
  metaKnown: boolean;
  /** Meta's amount of this day was typed in by hand. */
  metaTyped: boolean;
  breakdown: any[];
}

/** One row a day with the cost of all. A day of Google or TikTok cost without a rate counts as 0 (the panel warns). */
export function joinAdDays(metaRows: any[], googleDays: any[], tiktokDays: any[] = []): AdDay[] {
  const days = new Map<string, AdDay>();
  const day = (date: string) => {
    if (!days.has(date)) days.set(date, { date, spend: 0, metaSpend: 0, googleSpend: 0, tiktokSpend: 0, views: 0, clicks: 0, tiktokViews: 0, tiktokClicks: 0, metaKnown: false, metaTyped: false, breakdown: [] });
    return days.get(date);
  };
  metaRows.forEach((row) => {
    const one = day(row.date);
    one.metaKnown = true;
    one.metaTyped = row.source === 'manual' && number(row.spend) > 0;
    one.metaSpend += number(row.spend);
    one.breakdown.push(...(row.breakdown || []).map((ad: any) => ({
      channel: 'meta', campaignId: ad.campaignId, campaignName: ad.campaignName,
      spend: number(ad.spend), purchases: number(ad.purchases), purchaseValue: number(ad.purchaseValue),
    })));
  });
  const addDay = (channel: 'google' | 'tiktok', row: any) => {
    const one = day(row.date), rate = number(row.rate);
    if (channel === 'google') {
      one.googleSpend += number(row.cost) * rate;
      one.views += number(row.views);
      one.clicks += number(row.clicks);
    } else {
      one.tiktokSpend += number(row.cost) * rate;
      one.tiktokViews += number(row.views);
      one.tiktokClicks += number(row.clicks);
    }
    one.breakdown.push(...(row.campaigns || []).map((ad: any) => ({
      channel, campaignId: ad.id, campaignName: ad.name,
      spend: number(ad.cost) * rate, purchases: number(ad.sales), purchaseValue: number(ad.salesValue) * rate,
    })));
  };
  googleDays.forEach((row) => addDay('google', row));
  tiktokDays.forEach((row) => addDay('tiktok', row));
  return Array.from(days.values())
    .map((one) => ({ ...one, spend: one.metaSpend + one.googleSpend + one.tiktokSpend }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Days before today that Google has not told about, counted from the first day it did. */
export function missingGoogleDays(dates: string[], first: string | null, startDate: string, endDate: string, today: string): string[] {
  if (!first) return [];
  const known = new Set(dates), missing: string[] = [];
  const at = new Date((startDate > first ? startDate : first) + 'T00:00:00Z');
  for (;; at.setUTCDate(at.getUTCDate() + 1)) {
    const date = at.toISOString().slice(0, 10);
    if (date > endDate || date >= today) return missing;
    if (!known.has(date)) missing.push(date);
  }
}

export interface GoogleState { used: boolean; missingDays: number; noRate: boolean }

/** What is known about Google's cost in one period. */
export async function googlePeriodState(googleAdDays: Model<any>, startDate: string, endDate: string): Promise<GoogleState> {
  const [first, days]: any[] = await Promise.all([
    googleAdDays.findOne().sort({ date: 1 }).select('date').lean(),
    googleAdDays.find({ date: { $gte: startDate, $lte: endDate } }).select('date rate cost').lean(),
  ]);
  const today = moment.tz('Asia/Dhaka').format('YYYY-MM-DD');
  return {
    used: days.length > 0,
    missingDays: missingGoogleDays(days.map((day: any) => day.date), first?.date || null, startDate, endDate, today).length,
    noRate: days.some((day: any) => day.cost > 0 && !day.rate),
  };
}
