import { Schema } from 'mongoose';

export const CampaignProductSchema = new Schema(
  {
    campaignId: { type: String, required: true, unique: true },
    productId: { type: Schema.Types.ObjectId, required: true },
    productName: { type: String, required: true },
    kind: { type: String, enum: ['product', 'package'], required: true },
    products: {
      type: [new Schema({
        productId: { type: Schema.Types.ObjectId, required: true },
        productName: { type: String, required: true },
        kind: { type: String, enum: ['product', 'package'], required: true },
      }, { _id: false })],
      default: undefined,
    },
  },
  { timestamps: true, versionKey: false },
);
