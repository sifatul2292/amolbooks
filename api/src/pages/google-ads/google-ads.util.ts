// Google's cost next to Meta's, in taka, for the profit report.

const number = (value: any) => (Number.isFinite(Number(value)) ? Number(value) : 0);

export interface AdDay {
  date: string;
  spend: number;
  metaSpend: number;
  googleSpend: number;
  views: number;
  clicks: number;
  /** False when only Google's cost of the day is known: Meta's was not synced or logged. */
  metaKnown: boolean;
  breakdown: any[];
}

/** One row a day with the cost of both. A day of Google cost without a rate counts as 0 (the panel warns). */
export function joinAdDays(metaRows: any[], googleDays: any[]): AdDay[] {
  const days = new Map<string, AdDay>();
  const day = (date: string) => {
    if (!days.has(date)) days.set(date, { date, spend: 0, metaSpend: 0, googleSpend: 0, views: 0, clicks: 0, metaKnown: false, breakdown: [] });
    return days.get(date);
  };
  metaRows.forEach((row) => {
    const one = day(row.date);
    one.metaKnown = true;
    one.metaSpend += number(row.spend);
    one.breakdown.push(...(row.breakdown || []).map((ad: any) => ({
      channel: 'meta', campaignId: ad.campaignId, campaignName: ad.campaignName,
      spend: number(ad.spend), purchases: number(ad.purchases), purchaseValue: number(ad.purchaseValue),
    })));
  });
  googleDays.forEach((row) => {
    const one = day(row.date), rate = number(row.rate);
    one.googleSpend += number(row.cost) * rate;
    one.views += number(row.views);
    one.clicks += number(row.clicks);
    one.breakdown.push(...(row.campaigns || []).map((ad: any) => ({
      channel: 'google', campaignId: ad.id, campaignName: ad.name,
      spend: number(ad.cost) * rate, purchases: number(ad.sales), purchaseValue: number(ad.salesValue) * rate,
    })));
  });
  return Array.from(days.values())
    .map((one) => ({ ...one, spend: one.metaSpend + one.googleSpend }))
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
