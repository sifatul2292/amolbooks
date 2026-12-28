import { Schema } from 'mongoose';

// One small row per visit to the shop. No name, phone number, IP address or full web address is kept.
export const ShopVisitSchema = new Schema(
  {
    _id: { type: String, required: true }, // the visit's random id, made in the browser
    day: { type: String, required: true }, // YYYY-MM-DD in Dhaka
    visitor: { type: String, required: true }, // hash of the browser's anonymous id
    source: { type: String, default: 'Direct' },
    paid: { type: Boolean, default: false },
    campaign: { type: String, default: '' },
    phone: { type: Boolean, default: false },
    entry: { type: String, default: '/' },
    // The furthest step: 1 visited, 2 looked at a book, 3 books in the cart, 4 checkout, 5 ordered.
    step: { type: Number, default: 1 },
    pages: { type: Number, default: 0 },
    seen: { type: [String], default: [] }, // the pages opened, each once
    order: { type: String }, // the order's number
    startedAt: { type: Date, required: true },
    lastAt: { type: Date, required: true },
  },
  { versionKey: false },
);
ShopVisitSchema.index({ day: 1 });
// Kept for 90 days.
ShopVisitSchema.index({ startedAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

// One row: is the counting on?
export const LiveVisitorSettingSchema = new Schema(
  { _id: { type: String, default: 'live-visitors' }, on: { type: Boolean, default: true }, by: String, at: Date },
  { versionKey: false },
);
