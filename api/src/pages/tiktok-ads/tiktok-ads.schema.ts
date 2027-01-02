import { Schema } from 'mongoose';

/** What TikTok ads cost on one day, in the money of the ads account. Filled by tiktok-ads.service.ts. */
export const TiktokAdDaySchema = new Schema(
  {
    date: { type: String, required: true }, // YYYY-MM-DD, a day of the ads account
    account: { type: String, required: true },
    currency: { type: String, default: 'USD' },
    // Taka for one unit of that money, kept with the day: a new rate must not change last month's profit.
    rate: { type: Number, default: null },
    cost: { type: Number, default: 0 },
    views: { type: Number, default: 0 },
    clicks: { type: Number, default: 0 },
    sales: { type: Number, default: 0 }, // website purchases counted by TikTok
    salesValue: { type: Number, default: 0 },
    campaigns: {
      type: [new Schema({
        id: String, name: String,
        cost: { type: Number, default: 0 }, views: { type: Number, default: 0 }, clicks: { type: Number, default: 0 },
        sales: { type: Number, default: 0 }, salesValue: { type: Number, default: 0 },
      }, { _id: false })],
      default: [],
    },
    receivedAt: Date,
  },
  { versionKey: false },
);
TiktokAdDaySchema.index({ account: 1, date: 1 }, { unique: true });

/** One row. The access token is not here: it stays in the server's .env. */
export const TiktokAdSettingSchema = new Schema(
  {
    _id: { type: String, default: 'tiktok' },
    rate: Number,
    rateFor: String,
    account: String,
    accountName: String,
    currency: String,
    timeZone: String,
    lastAt: Date, // the last time the newest days came in
    error: String, // why the last try failed; gone after a good one
    errorAt: Date,
  },
  { versionKey: false },
);
