import { Area } from './area.interface';
import { Zone } from './zone.interface';
import { Division } from './division.interface';

export interface Order {
  _id: string;
  orderId: string;
  discountTypes: DiscountType;
  name: string;
  phoneNo: string;
  email: string;
  city: string;
  courierData: any;
  courierStatus?: {
    status?: string;
    notificationType?: string;
    trackingMessage?: string;
    codAmount?: number;
    deliveryCharge?: number;
    updatedAt?: string;
    receivedAt?: Date;
    lastSyncedAt?: Date;
    lastSyncError?: string;
    chargeLookupAttemptedAt?: Date;
    chargeLookupError?: string;
    backfillAttemptedAt?: Date;
    backfillError?: string;
  };
  deliveryNote: any;
  courierLink: string;
  shippingAddress: string;
  paymentType: string;
  isGiftOrder?: boolean;
  giftWrap?: boolean;
  giftWrapCharge?: number;
  gift?: {
    senderName: string;
    senderPhone: string;
    occasion?: string;
    occasionDate?: string;
    recipientAlternativePhone?: string;
    message?: string;
  };
  orderFrom?: string;
  orderOrigin?: 'website' | 'incomplete' | 'admin';
  manualOrderSource?: string;
  manualOrderRequestId?: string;
  metaPurchaseStatus?: 'sending' | 'sent' | 'failed';
  metaPurchaseEventId?: string;
  metaPurchaseLastAttemptAt?: Date;
  metaPurchaseAttemptCount?: number;
  metaPurchaseSentAt?: Date;
  metaPurchaseError?: string;
  metaPurchaseDeliveryChannel?:
    'tagioo' | 'direct_meta' | 'direct_meta_fallback' | 'website_gap_fill';
  tagiooPurchaseEventId?: string;
  tagiooPurchaseError?: string;
  browserPurchaseFiredAt?: Date;
  browserPurchaseEventId?: string;
  orderedItems: OrderedItem[];
  subTotal: number;
  area?: Area;
  division?: Division;
  zone?: Zone;
  deliveryCharge: number;
  actualCourierCost?: number;
  packagingCost?: number;
  paymentFee?: number;
  refundAmount?: number;
  returnLoss?: number;
  weightBasedDeliveryCharge?: number;
  discount: number;
  grandTotal: number;
  checkoutDate: string;
  deliveryDate?: any;
  paymentStatus: string;
  orderStatus: number;
  sslSessionId: string;
  paymentGateway?: string;
  paymentGatewayStatus?: string;
  paymentGatewayMessage?: string;
  paymentCheckedAt?: Date;
  epsMerchantTransactionId?: string;
  epsTransactionId?: string;
  epsAttempts?: {
    merchantTransactionId: string;
    transactionId?: string;
    amount: number;
    status?: string;
    createdAt: Date;
  }[];
  paidAmount?: number;
  paidAt?: Date;
  paymentFinancialEntity?: string;
  orderSmsSent?: boolean;
  customerCancelledAt?: Date;
  hasOrderTimeline?: boolean;
  processingDate?: Date;
  shippingDate?: Date;
  deliveringDate?: Date;
  preferredDate?: Date;
  preferredTime?: string;
  orderTimeline?: OrderTimeline;
  user?: string;
  productDiscount?: number;
  note?: string;
  adminNote?: string;
  stockDecremented?: boolean;
  stockRestocked?: boolean;
  attribution?: {
    anonymousId?: string;
    gaClientId?: string;
    gaSessionId?: string;
    firstTouch?: OrderAttributionTouch;
    lastTouch?: OrderAttributionTouch;
    clientUserAgent?: string;
    clientIpAddress?: string;
  };
  createdAt?: Date;
  updatedAt?: Date;
}

export interface OrderedItem {
  _id: string;
  name: string;
  slug: string;
  image: string;
  category: any;
  subCategory: any;
  publisher: any;
  author?: any;
  brand: any;
  regularPrice: number;
  unitPrice: number;
  quantity: number;
  orderType: string;
  costPriceAtOrder?: number;
}

export interface OrderAttributionTouch {
  source?: string;
  medium?: string;
  campaign?: string;
  campaignId?: string;
  adSet?: string;
  adSetId?: string;
  ad?: string;
  adId?: string;
  landingPage?: string;
  referrer?: string;
  fbclid?: string;
  ttclid?: string;
  gclid?: string;
  wbraid?: string;
  gbraid?: string;
  fbc?: string;
  fbp?: string;
  ttp?: string;
  capturedAt?: Date;
}

export interface OrderTimeline {
  confirmed: OrderTimelineType;
  processed: OrderTimelineType;
  shipped: OrderTimelineType;
  delivered: OrderTimelineType;
  canceled: OrderTimelineType;
  refunded: OrderTimelineType;
}

export interface DiscountType {
  type: string;
  amount: number;
}

export interface OrderTimelineType {
  success: boolean;
  date?: Date;
  expectedDate?: Date;
}
