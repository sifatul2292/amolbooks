import { Schema } from 'mongoose';

// Codes that confirm a new cash order (OrderOtpService). _id is the order's id. Kept apart from the
// order, which the thank-you page reads without a login.
export const OrderOtpSchema = new Schema(
  {
    _id: { type: Schema.Types.ObjectId, required: true },
    phoneNo: { type: String, index: true },
    // The newest code and the one before it: a late SMS still works after "send again".
    codes: { type: [String], default: [] },
    codeExpiresAt: Date,
    attempts: { type: Number, default: 0 },
    sends: { type: Number, default: 0 },
    resendAfter: Date,
    sentAt: Date,
    purgeAt: { type: Date, expires: 0 },
  },
  { versionKey: false, autoIndex: true },
);
