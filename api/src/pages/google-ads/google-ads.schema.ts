import { Schema } from 'mongoose';

/** What Google Ads cost on one day, in the money of the ads account. Sent by the script in google-ads.script.ts. */
export const GoogleAdDaySchema = new Schema(
  {
    date: { type: String, required: true, unique: true }, // YYYY-MM-DD, a day of the ads account
    currency: { type: String, default: 'USD' },
    // Taka for one unit of that money, kept with the day: a new rate must not change last month's profit.
    rate: { type: Number, default: null },
    cost: { type: Number, default: 0 },
    views: { type: Number, default: 0 },
    clicks: { type: Number, default: 0 },
    sales: { type: Number, default: 0 }, // counted by Google; may be a fraction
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

/** One row. The key itself is only shown once, inside the script; here is its hash. */
export const GoogleAdSettingSchema = new Schema(
  {
    _id: { type: String, default: 'google' },
    keyHash: String,
    keyAt: Date,
    rate: Number,
    rateFor: { type: String, default: 'USD' },
    account: String,
    accountName: String,
    currency: String,
    timeZone: String,
    lastAt: Date,
  },
  { versionKey: false },
);
