import { AMOL_COLLECTION_SLUGS, AMOL_UPSELL_SLUGS } from '../../../shared/utils/amol-collection.util';
import { DUA_COLLECTION_CHECKOUT_SLUGS, DUA_COLLECTION_SLUGS, DUA_LEGACY_UPSELL_SLUG, DUA_SHELF_SLUGS, DUA_UPSELL_SLUG } from '../../../shared/utils/dua-collection.util';
import { PORO_COLLECTION_SLUGS, PORO_VOLUME_SLUGS, PORO_SET_SLUG } from '../../../shared/utils/poro-collection.util';
import { SAHABI_COLLECTION_SLUGS, applySahabiBundlePrice } from '../../../shared/utils/sahabi-collection.util';
import { orderPhoneAliases, unbookedOrderFilter } from '../../guest-orders/guest-orders.policy';
import { hasFreeDelivery, JAHANGIR_CHECKOUT_SLUGS, SEERAT_COLLECTION_SLUGS } from '../../../shared/utils/package-free-delivery.util';
import { CollectionQuoteDto, CollectionCheckoutDto } from '../../../dto/collection-checkout.dto';
import { DeliveryZoneService } from '../../../shared/delivery-zone/delivery-zone.service';
import { giftOrderDetails, giftFulfilmentNote } from '../../../shared/utils/gift-order.util';
import { invoiceLink } from '../../../shared/utils/invoice-link';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import { UtilsService } from '../../../shared/utils/utils.service';
import { Order } from '../../../interfaces/common/order.interface';
import { IncompleteOrder } from '../../../interfaces/common/incomplete-order.interface';
import {
  AddIncompleteOrderDto,
  FilterAndPaginationIncompleteOrderDto,
  UpdateIncompleteOrderDto,
} from '../../../dto/incomplete-order.dto';
import { ResponsePayload } from '../../../interfaces/core/response-payload.interface';
import { ErrorCodes } from '../../../enum/error-code.enum';
import {
  AddOrderDto,
  FilterAndPaginationOrderDto,
  OptionOrderDto,
  UpdateOrderDto,
  UpdateOrderStatusDto,
} from '../../../dto/order.dto';
import { Product } from '../../../interfaces/common/product.interface';
import { UniqueId } from '../../../interfaces/core/unique-id.interface';
import { OrderStatus } from '../../../enum/order.enum';
import { User } from '../../../interfaces/user/user.interface';
import { Cart } from '../../../interfaces/common/cart.interface';
import { BulkSmsService } from '../../../shared/bulk-sms/bulk-sms.service';
import { EmailService } from '../../../shared/email/email.service';
import { Coupon } from '../../../interfaces/common/coupon.interface';
import { DiscountTypeEnum } from '../../../enum/product.enum';
import { OrderOffer } from '../../../interfaces/common/order-offer.interface';
import { SpecialPackage } from '../../../interfaces/common/special-package.interface';
import { ShopInformation } from '../../../interfaces/common/shop-information.interface';
import { Setting } from '../../customization/setting/interface/setting.interface';
import {
  CourierApiConfig,
  SteadfastCourierPayload,
} from 'src/shared/courier/interfaces/courier.interface';
import { CourierService } from '../../../shared/courier/courier.service';
import * as schedule from 'node-schedule';
import * as crypto from 'crypto';
import { Admin } from '../../../interfaces/admin/admin.interface';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { StockMovement } from '../../../interfaces/common/stock-movement.interface';
import { withCalculatedSpecialPackageSubtotal } from '../../../shared/utils/special-package-price.util';
import { StaffActivityService } from '../../staff-activity/staff-activity.service';
import { WhatsappBooksRequest, WhatsappBooksResult, WhatsappService } from '../../../shared/whatsapp/whatsapp.service';
const ObjectId = Types.ObjectId;

// Process-level TTL cache for the public recent-buyers feed. Caps DB load on a
// high-traffic live site to ~1 query per product slug per RECENT_BUYERS_TTL_MS,
// regardless of pageview volume.
const RECENT_BUYERS_TTL_MS = 120000; // 2 min
const recentBuyersCache = new Map<string, { at: number; data: any[] }>();

// Failed/stuck website deliveries are retried after this grace period. The
// immediate API sender owns every new website order; the browser copy uses the
// same event ID and is deduplicated by Meta.
const WEBSITE_PURCHASE_GRACE_MS = 20 * 60 * 1000;
// Meta rejects CAPI events with an event_time older than 7 days. Stay a day
// clear of the edge so a late-entered order is still accepted.
const META_EVENT_MAX_AGE_MS = 6 * 24 * 60 * 60 * 1000;

type ManualOrderSource =
  | 'whatsapp'
  | 'whatsapp_ad'
  | 'phone'
  | 'facebook'
  | 'instagram'
  | 'email'
  | 'walk_in'
  | 'other';

type SteadfastWebhookPayload = {
  notification_type?: 'delivery_status' | 'tracking_update';
  consignment_id?: string | number;
  invoice?: string;
  cod_amount?: number | string;
  status?: string;
  delivery_charge?: number | string;
  delivery_fee?: number | string;
  tracking_message?: string;
  updated_at?: string;
};

/** The customer can add books by WhatsApp while the order is new, processing or confirmed. */
const WHATSAPP_BOOK_STATUSES = [OrderStatus.NONE, OrderStatus.PENDING, OrderStatus.CONFIRM, OrderStatus.PROCESSING];
const WHATSAPP_BOOK_GUARD_MS = 12 * 60 * 60 * 1000;
/** "বইয়ের নাম × ২", as the WhatsApp answer lists it. */
const WHATSAPP_BOOK_LINE = (line: any): string =>
  Number(line.quantity) > 1 ? `${line.name} × ${WhatsappService.bengaliNumber(line.quantity)}` : String(line.name);

@Injectable()
export class OrderService {
  private logger = new Logger(OrderService.name);
  private steadfastBackfillRunning = false;
  private steadfastInReviewSyncRunning = false;
  private steadfastInReviewSyncCompletedAt = 0;
  private steadfastInReviewSyncResult: ResponsePayload | null = null;
  private steadfastMissingChargeSyncRunning = false;
  private steadfastMissingChargeSyncCompletedAt = 0;
  private websitePurchaseGapFillRunning = false;

  constructor(
    @InjectModel('Admin') private readonly adminModel: Model<Admin>,
    @InjectModel('Order') private readonly orderModel: Model<Order>,
    @InjectModel('IncompleteOrder')
    private readonly incompleteOrderModel: Model<IncompleteOrder>,
    @InjectModel('Product') private readonly productModel: Model<Product>,
    @InjectModel('SpecialPackage')
    private readonly specialPackageModel: Model<SpecialPackage>,
    @InjectModel('UniqueId') private readonly uniqueIdModel: Model<UniqueId>,
    @InjectModel('Cart') private readonly cartModel: Model<Cart>,
    @InjectModel('User') private readonly userModel: Model<Cart>,
    @InjectModel('Setting') private readonly settingModel: Model<Setting>,
    @InjectModel('Coupon') private readonly couponModel: Model<Coupon>,
    private readonly courierService: CourierService,
    @InjectModel('ShopInformation')
    private readonly shopInformationModel: Model<ShopInformation>,
    @InjectModel('OrderOffer')
    private readonly orderOfferModel: Model<OrderOffer>,
    @InjectModel('StockMovement')
    private readonly stockMovementModel: Model<StockMovement>,
    private configService: ConfigService,
    private utilsService: UtilsService,
    private bulkSmsService: BulkSmsService,
    private emailService: EmailService, // private pdfMakerService: TCreatedPdf,
    private analyticsService: AnalyticsService,
    @Optional()
    private readonly staffActivityService?: StaffActivityService,
    @Optional()
    private readonly whatsappService?: WhatsappService,
    @Optional()
    private readonly deliveryZoneService?: DeliveryZoneService,
  ) {
    this.checkAndUpdateCourierStatus();
    this.scheduleManualMetaPurchaseRetries();
    this.scheduleWebsitePurchaseGapFill();
    // A tap on the WhatsApp order message's buttons (shared/whatsapp).
    this.whatsappService?.onCustomerReply((reply) => this.handleWhatsappReply(reply));
    // Books the customer picks from the WhatsApp book list go into the order by themselves.
    this.whatsappService?.onBooks((request) => this.changeWhatsappBooks(request));
    // An order SMS held back for WhatsApp, sent when the message was not delivered in time.
    this.whatsappService?.onOrderSms((orderId) => this.sendHeldOrderSms(orderId));
    schedule.scheduleJob('*/1 * * * *', () => {
      this.reconcileCustomerCancellationStock().catch(() => this.logger.error('Customer cancellation stock reconciliation failed'));
    });
  }

  private getSteadfastDeliveryCharge(payload: any): number | undefined {
    const candidates = [
      payload?.delivery_charge,
      payload?.delivery_fee,
      payload?.consignment?.delivery_charge,
      payload?.consignment?.delivery_fee,
      payload?.data?.delivery_charge,
      payload?.data?.delivery_fee,
    ];
    for (const candidate of candidates) {
      if (candidate === null || candidate === undefined || candidate === '') {
        continue;
      }
      const charge = Number(candidate);
      if (Number.isFinite(charge) && charge >= 0) return charge;
    }
    return undefined;
  }

  /**
   * addOrder
   * insertManyOrder
   */
  async addOrderAdmin(
    admin,
    addOrderDto: AddOrderDto,
    staffOrigin?: 'crm',
  ): Promise<ResponsePayload> {
    if (!admin || !admin._id) {
      this.logger.error('Admin data is missing in addOrderAdmin');
      throw new BadRequestException(
        'Admin authentication failed: Admin data is missing',
      );
    }
    this.stripStaffStamps(addOrderDto);
    const manualOrderRequestId = String(
      addOrderDto.manualOrderRequestId || '',
    ).trim();
    if (manualOrderRequestId) {
      const existingOrder: any = await this.orderModel
        .findOne({ manualOrderRequestId })
        .select('_id orderId')
        .maxTimeMS(5000)
        .lean();
      if (existingOrder) {
        return {
          success: true,
          message: 'Order already created',
          data: existingOrder,
        } as ResponsePayload;
      }
    }
    let user;
    let mData;
    const adminData = await this.adminModel.findById(admin._id).maxTimeMS(5000);
    // this.logger.error(addOrderDto);
    // Increment Order Id Unique
    const incOrder = await this.uniqueIdModel.findOneAndUpdate(
      {},
      { $inc: { orderId: 1 } },
      { new: true, upsert: true, maxTimeMS: 5000 },
    );

    const orderIdUnique = this.utilsService.padLeadingZeros(incOrder.orderId);

    const dataExtra = {
      orderId: orderIdUnique,
      month: this.utilsService.getDateMonth(false, new Date()),
      year: this.utilsService.getDateYear(new Date()),
    };

    if (addOrderDto.phoneNo && !addOrderDto.user) {
      user = await this.userModel
        .findOne({ phoneNo: addOrderDto.phoneNo })
        .maxTimeMS(5000);
      // console.log(user);
      if (user) {
        mData = { ...addOrderDto, ...dataExtra, ...{ user: user._id } };
      } else {
        mData = { ...addOrderDto, ...dataExtra };
      }
    } else {
      mData = { ...addOrderDto, ...dataExtra, ...adminData };
    }

    const convertedIncomplete: any =
      addOrderDto.incompleteOrderId &&
      ObjectId.isValid(addOrderDto.incompleteOrderId)
        ? await this.incompleteOrderModel
            .findById(addOrderDto.incompleteOrderId)
            .select('attribution adminNote adminNoteBy adminNotes orderedItems deliveryLocation')
            .lean()
        : null;

    // A row created from Incomplete Orders was recovered by a phone call. The
    // remaining admin-entry flow defaults to WhatsApp because the compiled form
    // has no source selector.
    const adminManualSource = this.normalizeManualOrderSource(
      addOrderDto.incompleteOrderId ? 'phone' : addOrderDto.manualOrderSource,
      'whatsapp',
    );
    mData.manualOrderSource = adminManualSource;
    mData.orderFrom = this.manualOrderLabel(adminManualSource);
    mData.orderOrigin = addOrderDto.incompleteOrderId
      ? 'incomplete'
      : 'admin';
    mData.attribution = this.normalizeAttribution(
      convertedIncomplete?.attribution || addOrderDto.attribution,
    );
    mData = this.normalizeAdminOrderData(mData);
    // The district the customer picked before leaving the checkout goes with the order (district
    // chip, city, Meta town).
    if (convertedIncomplete?.deliveryLocation?.district && !mData.deliveryLocation) {
      mData.deliveryLocation = convertedIncomplete.deliveryLocation;
      if (!String(mData.city || '').trim()) {
        mData.city = convertedIncomplete.deliveryLocation.districtEn;
      }
    }
    mData.orderedItems = await this.attachCostSnapshots(mData.orderedItems);
    const staffActor = await this.staffActor(admin);
    // A note carried over from Incomplete Orders keeps its original author.
    if (String(mData.adminNote || '').trim()) {
      const carriedNote =
        convertedIncomplete?.adminNoteBy?.name &&
        String(convertedIncomplete.adminNote || '').trim() ===
          String(mData.adminNote).trim();
      const noteBy = carriedNote
        ? convertedIncomplete.adminNoteBy
        : staffActor && { ...staffActor, at: new Date() };
      if (noteBy) mData.adminNoteBy = noteBy;
    }
    // A converted Incomplete Orders record brings its note list along.
    if (Array.isArray(convertedIncomplete?.adminNotes) && convertedIncomplete.adminNotes.length) {
      mData.adminNotes = convertedIncomplete.adminNotes;
    }
    // Conversion and books added by the call; they score when the parcel is sent.
    await this.trackStaff(async (staff) => {
      const credit = staff.newOrderCredit(
        staffActor,
        {
          incompleteOrderId: convertedIncomplete && addOrderDto.incompleteOrderId,
          incompleteItems: convertedIncomplete?.orderedItems,
          crm: staffOrigin === 'crm',
        },
        mData.orderedItems,
      );
      if (credit) mData.staffCredit = credit;
    });

    const newData = new this.orderModel(mData);

    try {
      const saveData = await newData.save();

      // if (saveData.email) {
      //
      //   const file = await this.pdfMakerService.makePDF(saveData)
      //   await this.emailService.sendEmail(saveData.name, saveData.email, file);
      //
      // }

      const data = {
        _id: saveData._id,
        orderId: saveData.orderId,
      };

      const response = {
        success: true,
        message: 'Order Added Success',
        data,
      } as ResponsePayload;

      // Nothing after save may hold the admin response open. Conversion
      // marking and sales counters are durable follow-up work.
      this.processAdminOrderBookkeeping(saveData, addOrderDto, staffActor).catch(
        (error) => {
          this.logger.error(
            `Admin bookkeeping failed for order ${saveData.orderId}:`,
            error,
          );
        },
      );

      // Meta delivery is intentionally independent from stock, invoice, fraud,
      // SMS, and email work. A failure in any of those tasks must never prevent
      // an authenticated admin order from reaching Meta.
      this.sendManualOrderToMeta(saveData, adminManualSource).catch((error) => {
        this.logger.error(
          `Manual-order CAPI task failed for order ${saveData.orderId}:`,
          error,
        );
      });

      // Run the remaining background tasks without blocking order creation.
      this.processOrderBackgroundTasks(saveData, addOrderDto).catch((error) => {
        this.logger.error(
          `Error in background order processing for order ${saveData.orderId}:`,
          error,
        );
      });

      return response;
    } catch (error) {
      if (manualOrderRequestId && Number(error?.code) === 11000) {
        const existingOrder: any = await this.orderModel
          .findOne({ manualOrderRequestId })
          .select('_id orderId')
          .maxTimeMS(5000)
          .lean();
        if (existingOrder) {
          return {
            success: true,
            message: 'Order already created',
            data: existingOrder,
          } as ResponsePayload;
        }
      }
      console.log(error);
      throw new InternalServerErrorException(error.message);
    }
  }

  private async processAdminOrderBookkeeping(
    saveData: any,
    addOrderDto: AddOrderDto,
    staffActor: any = null,
  ): Promise<void> {
    if (addOrderDto.incompleteOrderId) {
      try {
        await this.markIncompleteOrderConverted(
          addOrderDto.incompleteOrderId,
          saveData.orderId,
        );
        await this.trackStaff((staff) =>
          staff.incompleteConverted(addOrderDto.incompleteOrderId, staffActor),
        );
      } catch (error) {
        this.logger.warn(
          `Order ${saveData.orderId} was created, but incomplete order conversion marking failed:`,
          error?.message || error,
        );
      }
    }

    // Sales-counter increment only. Stock deduction remains in
    // decreaseProductStock, preserving its existing single source of truth.
    for (const item of addOrderDto['orderedItems'] || []) {
      try {
        if (!item?._id || !ObjectId.isValid(item._id)) continue;
        const quantity = Number(item.quantity) || 0;
        if (quantity <= 0) continue;
        await this.productModel.findByIdAndUpdate(item._id, {
          $inc: { totalSold: quantity },
        });
      } catch (error) {
        this.logger.warn(
          `Order ${saveData.orderId} was created, but totalSold update failed for product ${item?._id}:`,
          error?.message || error,
        );
      }
    }
  }

  async trackManualOrderMetaAdmin(
    admin: Admin,
    orderId: string,
    source?: string,
  ): Promise<ResponsePayload> {
    if (!admin || !admin._id) {
      throw new BadRequestException('Admin authentication failed');
    }

    const order: any = await this.orderModel.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');

    const manualOrderSource = this.normalizeManualOrderSource(
      source || 'whatsapp',
    );
    await this.orderModel.updateOne(
      { _id: order._id },
      {
        $set: {
          orderFrom: this.manualOrderLabel(manualOrderSource),
          manualOrderSource,
        },
      },
    );
    await this.sendManualOrderToMeta(order, manualOrderSource);

    const result: any = await this.orderModel
      .findById(order._id)
      .select(
        'metaPurchaseStatus metaPurchaseEventId metaPurchaseError metaPurchaseDeliveryChannel tagiooPurchaseEventId tagiooPurchaseError',
      )
      .lean();
    const sent = result?.metaPurchaseStatus === 'sent';
    return {
      success: sent,
      message: sent
        ? 'Manual Purchase acknowledged by Meta'
        : result?.metaPurchaseError || 'Manual Purchase was not sent to Meta',
      data: result,
    } as ResponsePayload;
  }

  async getManualOrderRequestStatusAdmin(
    admin: Admin,
    requestId: string,
  ): Promise<ResponsePayload> {
    if (!admin || !admin._id) {
      throw new BadRequestException('Admin authentication failed');
    }
    const normalizedRequestId = String(requestId || '')
      .trim()
      .slice(0, 120);
    if (!/^ai_[A-Za-z0-9_-]+$/.test(normalizedRequestId)) {
      throw new BadRequestException('Invalid manual order request ID');
    }

    const order: any = await this.orderModel
      .findOne({ manualOrderRequestId: normalizedRequestId })
      .select('_id orderId')
      .maxTimeMS(5000)
      .lean();
    return {
      success: true,
      message: order ? 'Order created' : 'Order is still processing',
      data: order
        ? { status: 'completed', _id: order._id, orderId: order.orderId }
        : { status: 'pending' },
    } as ResponsePayload;
  }

  async addAiAssistOrderAdmin(
    admin: Admin,
    addOrderDto: AddOrderDto,
    manualOrderSource: 'phone' | 'whatsapp' = 'whatsapp',
    staffOrigin?: 'crm',
  ): Promise<ResponsePayload> {
    if (!admin || !admin._id) {
      throw new BadRequestException('Admin authentication failed');
    }

    const rawCart = Array.isArray((addOrderDto as any).cartData)
      ? (addOrderDto as any).cartData
      : [];
    const selections = rawCart
      .map((item: any) => ({
        productId: String(item?.product || ''),
        quantity: Math.max(1, Math.floor(Number(item?.selectedQty) || 1)),
      }))
      .filter((item: any) => ObjectId.isValid(item.productId));
    if (!selections.length) {
      throw new BadRequestException('Please select at least one product');
    }

    const products: any[] = await this.productModel
      .find({ _id: { $in: selections.map((item: any) => item.productId) } })
      .maxTimeMS(8000)
      .lean();
    const productById = new Map(
      products.map((product: any) => [String(product._id), product]),
    );
    if (
      productById.size !==
      new Set(selections.map((item) => item.productId)).size
    ) {
      throw new BadRequestException(
        'One or more selected products are no longer available',
      );
    }

    const orderedItems = selections.map((selection: any) => {
      const product: any = productById.get(selection.productId);
      const regularPrice = this.utilsService.transform(product, 'regularPrice');
      const salePrice = this.utilsService.transform(product, 'salePrice');
      return {
        _id: String(product._id),
        name: product.name,
        nameEn: product.nameEn,
        slug: product.slug,
        image: product.images?.[0] || null,
        author: product.author,
        category: product.category,
        subCategory: product.subCategory,
        publisher: product.publisher,
        brand: product.brand,
        regularPrice,
        unitPrice: salePrice,
        salePrice,
        quantity: selection.quantity,
        orderType: 'regular',
        discountType: product.discountType,
        discountAmount: product.discountAmount,
      };
    });
    const subTotal = orderedItems.reduce(
      (sum: number, item: any) => sum + item.regularPrice * item.quantity,
      0,
    );
    const saleTotal = orderedItems.reduce(
      (sum: number, item: any) => sum + item.salePrice * item.quantity,
      0,
    );
    const deliveryCharge = Math.max(
      0,
      Number((addOrderDto as any).deliveryCharge) || 0,
    );
    const manualOrderDto = {
      ...addOrderDto,
      orderedItems,
      subTotal,
      discount: Math.max(0, subTotal - saleTotal),
      deliveryCharge,
      grandTotal: saleTotal + deliveryCharge,
      paymentStatus: (addOrderDto as any).paymentStatus || 'unpaid',
      orderStatus: OrderStatus.PENDING,
      manualOrderSource,
      orderFrom: this.manualOrderLabel(manualOrderSource),
    } as AddOrderDto;

    return this.addOrderAdmin(admin, manualOrderDto, staffOrigin);
  }

  private collectionCheckouts = new Map<string, { fingerprint: string; result: Promise<ResponsePayload> }>();

  private async prepareCollection(body: CollectionQuoteDto & Partial<CollectionCheckoutDto>) {
    const slugs = body.bookSlugs;
    const collection = body.collection || 'abdullah-jahangir';
    const allowedSlugs = collection === 'amol-bissokosh' ? [...AMOL_COLLECTION_SLUGS, ...AMOL_UPSELL_SLUGS, DUA_COLLECTION_SLUGS[0]] : collection === 'dua-bishwokosh' ? DUA_COLLECTION_CHECKOUT_SLUGS : collection === 'poro-series' ? PORO_COLLECTION_SLUGS : collection === 'sahabi-series' ? SAHABI_COLLECTION_SLUGS : collection === 'seerat-sunnah' ? SEERAT_COLLECTION_SLUGS : JAHANGIR_CHECKOUT_SLUGS;
    if (!Array.isArray(slugs) || !slugs.length || !['abdullah-jahangir', 'sahabi-series', 'seerat-sunnah', 'poro-series', 'dua-bishwokosh', 'amol-bissokosh'].includes(collection) || (collection === 'amol-bissokosh' && !slugs.includes(AMOL_COLLECTION_SLUGS[0])) || (collection === 'dua-bishwokosh' && !slugs.includes(DUA_COLLECTION_SLUGS[0])) || (collection === 'poro-series' && ((!slugs.includes(PORO_SET_SLUG) && !PORO_VOLUME_SLUGS.some((slug) => slugs.includes(slug))) || (slugs.includes(PORO_SET_SLUG) && PORO_VOLUME_SLUGS.some((slug) => slugs.includes(slug))))) || slugs.length > allowedSlugs.length || new Set(slugs).size !== slugs.length || slugs.some((slug) => !allowedSlugs.includes(slug))) {
      throw new BadRequestException('Select books from this collection');
    }
    const quantity = body.quantity === undefined ? 1 : body.quantity;
    if ((body.quantity !== undefined && !['dua-bishwokosh', 'amol-bissokosh'].includes(collection)) || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
      throw new BadRequestException('Select a valid whole copy quantity from 1 to 100');
    }
    const products = await this.productModel.find({ slug: { $in: slugs } }).lean();
    if (products.length !== slugs.length || products.some((book) => book.status !== 'publish' || (book.trackQuantity === true && !(Number(book.quantity) > 0)))) {
      throw new BadRequestException('A selected book is no longer available. Please refresh the selection.');
    }
    const rows = slugs.map((slug) => ({ product: products.find((book) => book.slug === slug), selectedQty: (collection === 'dua-bishwokosh' && slug === DUA_COLLECTION_SLUGS[0]) || (collection === 'amol-bissokosh' && slug === AMOL_COLLECTION_SLUGS[0]) ? quantity : 1, cartType: 0, collectionSource: collection }));
    if (rows.some((row) => row.product.trackQuantity === true && row.selectedQty > Number(row.product.quantity))) {
      throw new BadRequestException('The selected quantity exceeds available stock. Please choose fewer copies.');
    }
    const total = rows.reduce((sum, row) => sum + this.utilsService.transform(row.product as Product, 'salePrice') * row.selectedQty, 0);
    if (!Number.isFinite(total) || total < 0) throw new BadRequestException('Selected book prices are unavailable');
    const charge = await this.deliveryZoneService.quoteCollection(body, rows, hasFreeDelivery(rows), total);
    const input: any = {
      name: body.name?.trim(), phoneNo: body.phoneNo, shippingAddress: body.shippingAddress.trim(),
      paymentType: body.paymentType || 'cash_on_delivery', deliveryCharge: charge,
      deliveryOptions: body.deliveryOptions, note: body.note?.trim(), country: 'Bangladesh',
      orderFrom: 'Website', orderOrigin: 'website', attribution: body.attribution,
      carts: products.map((book) => String(book._id)),
      cartData: rows.map((row) => ({ ...row, product: String(row.product._id) })),
    };
    const order = await this.newOrderMake(input);
    if (collection === 'sahabi-series') applySahabiBundlePrice(order);
    // Preserve the notebook for checkouts started with the retired Rukaiyah offer.
    if (collection === 'dua-bishwokosh' && slugs.includes(DUA_LEGACY_UPSELL_SLUG) && !slugs.includes(DUA_UPSELL_SLUG)) {
      const notebook = await this.productModel.findOne({ slug: 'Amol Notebook' }).lean();
      if (!notebook || notebook.status !== 'publish' || (notebook.trackQuantity === true && !(Number(notebook.quantity) > 0))) {
        throw new BadRequestException('The free Amol Notebook is no longer available. Please remove the featured add-on or try again later.');
      }
      order.orderedItems = order.orderedItems.filter((item) => String(item._id) !== String(notebook._id));
      order.orderedItems.push({
        _id: notebook._id, name: notebook.name, nameEn: notebook.nameEn,
        slug: notebook.slug, image: notebook.images?.[0] || null,
        regularPrice: 0, unitPrice: 0, salePrice: 0, discountAmount: 0,
        costPriceAtOrder: this.getProductUnitCostSnapshot(notebook),
        quantity: 1, orderType: 'gift', isGift: true,
      });
    }
    return { input, order };
  }

  async quoteCollection(body: CollectionQuoteDto): Promise<ResponsePayload> {
    const { order } = await this.prepareCollection(body);
    return { success: true, message: 'Success', data: {
      grandTotal: order.grandTotal, deliveryCharge: order.deliveryCharge,
      bookTotal: order.grandTotal - order.deliveryCharge,
      items: order.orderedItems.map((item) => ({ item_id: String(item._id), item_name: item.name, price: item.salePrice, quantity: item.quantity, ...(item.isGift ? { isGift: true } : {}) })),
    } } as ResponsePayload;
  }

  private collectionResponse(order: any): ResponsePayload {
    return { success: true, message: 'Order received', data: {
      _id: order._id, orderId: order.orderId, grandTotal: order.grandTotal,
      deliveryCharge: order.deliveryCharge, paymentType: order.paymentType,
    } } as ResponsePayload;
  }

  async checkoutCollection(body: CollectionCheckoutDto, req?: any): Promise<ResponsePayload> {
    await this.orderModel.init();
    const phone = this.checkoutLocalPhone(body.phoneNo);
    if (!/^01[3-9]\d{8}$/.test(phone) || !body.name?.trim() || !body.shippingAddress?.trim()) {
      throw new BadRequestException('Enter your name, valid mobile number and full delivery address');
    }
    const fingerprintData: any[] = [
      [...body.bookSlugs].sort(), phone, body.name.trim(), body.shippingAddress.trim(),
      body.paymentType, body.deliveryOptions, body.note || '',
    ];
    // Preserve existing one-copy retry fingerprints across the quantity rollout.
    if (body.quantity !== undefined && body.quantity !== 1) fingerprintData.push(['quantity', body.quantity]);
    const fingerprint = crypto.createHash('sha256').update(JSON.stringify(fingerprintData)).digest('hex');
    const saved = await this.orderModel.findOne({ collectionCheckoutRequestId: body.requestId }).select('+collectionCheckoutFingerprint');
    const existingResponse = (order: any) => {
      if (order.collectionCheckoutFingerprint !== fingerprint) throw new ConflictException('This request already belongs to a different order. Use the original details to retry.');
      return this.collectionResponse(order);
    };
    if (saved) return existingResponse(saved);
    const pending = this.collectionCheckouts.get(body.requestId);
    if (pending) {
      if (pending.fingerprint !== fingerprint) throw new ConflictException('The original order request is still processing');
      return pending.result;
    }
    const result = (async () => {
      const { input, order } = await this.prepareCollection({ ...body, phoneNo: phone });
      if (Math.abs(order.grandTotal - body.expectedTotal) > 0.009) {
        throw new ConflictException('The price or delivery charge changed. Review the refreshed total and submit again.');
      }
      const prepared = { ...order, collectionCheckoutCollection: body.collection || 'abdullah-jahangir', collectionCheckoutRequestId: body.requestId, collectionCheckoutFingerprint: fingerprint };
      try {
        const response = await this.addOrder(input, req, prepared);
        return { ...response, data: { ...response.data, grandTotal: order.grandTotal, deliveryCharge: order.deliveryCharge, paymentType: order.paymentType } };
      } catch (error) {
        // A second API process may have saved the same retry token first.
        const duplicate = await this.orderModel.findOne({ collectionCheckoutRequestId: body.requestId }).select('+collectionCheckoutFingerprint');
        if (duplicate) return existingResponse(duplicate);
        throw error;
      }
    })();
    this.collectionCheckouts.set(body.requestId, { fingerprint, result });
    try { return await result; }
    finally { this.collectionCheckouts.delete(body.requestId); }
  }

  async addOrder(
    addOrderDto: AddOrderDto,
    req?: any,
    preparedOrder?: any,
  ): Promise<ResponsePayload> {
    try {
      // Autofill can send +880/0088 forms: keep the local 01XXXXXXXXX number.
      if (addOrderDto?.phoneNo) {
        addOrderDto.phoneNo = this.checkoutLocalPhone(addOrderDto.phoneNo);
      }
      let newOrderMake: any;
      const fraudCheckerData: any = null;
      const orderInput: any = { ...addOrderDto };
      orderInput.orderFrom = 'Website';
      orderInput.orderOrigin = 'website';
      delete orderInput.manualOrderSource;

      // Meta requires the same IP + user agent that produced fbc/fbp. Take them
      // from the order request itself rather than trusting the client body, so a
      // later server-side Purchase for this order matches what Meta expects.
      if (req) {
        orderInput.attribution = {
          ...(orderInput.attribution || {}),
          clientUserAgent:
            orderInput.attribution?.clientUserAgent ||
            req.headers?.['user-agent'],
          clientIpAddress:
            orderInput.attribution?.clientIpAddress ||
            this.utilsService.getClientIp(req),
        };
      }

      // New Order Make
      // if (addOrderDto.user) {
      newOrderMake = preparedOrder || await this.newOrderMake(orderInput);
      if (preparedOrder) newOrderMake.attribution = this.normalizeAttribution(orderInput.attribution);
      // console.log('newOrderMake data', newOrderMake);
      // } else {
      //   newOrderMake = await this.newOrderMake(addOrderDto);
      // }
      // if (addOrderDto.phoneNo) {
      //   try {
      //     fraudCheckerData = await this.courierService.checkFraudOrder(
      //       addOrderDto.phoneNo,
      //     );
      //     // Validate response structure
      //     if (fraudCheckerData && !fraudCheckerData.summary) {
      //       this.logger.warn(
      //         `Fraud checker response missing summary for phone: ${addOrderDto.phoneNo}`,
      //       );
      //     }
      //   } catch (error) {
      //     this.logger.warn(
      //       `Failed to fetch fraud checker data for phone: ${addOrderDto?.phoneNo}`,
      //       error?.message || error,
      //     );
      //     // Continue with order creation even if fraud check fails
      //   }
      // }

      // Increment Order Id Unique
      const incOrder = await this.uniqueIdModel.findOneAndUpdate(
        {},
        { $inc: { orderId: 1 } },
        { new: true, upsert: true },
      );

      const orderIdUnique = this.utilsService.padLeadingZeros(incOrder.orderId);

      const dataExtra = {
        orderId: orderIdUnique,
        month: this.utilsService.getDateMonth(false, new Date()),
        year: this.utilsService.getDateYear(new Date()),
      };

      newOrderMake.orderedItems = await this.attachCostSnapshots(
        newOrderMake.orderedItems,
      );
      const mData = { ...newOrderMake, ...dataExtra };
      const newData = new this.orderModel(mData);

      const saveData = await newData.save();

      // Prepare response data immediately
      const data = {
        _id: saveData._id,
        orderId: saveData.orderId,
      };

      await this.cleanupIncompleteOrdersForPlacedOrder(
        saveData,
        addOrderDto.incompleteOrderId,
      );

      // Return response immediately - UI will get response fast
      const response = {
        success: true,
        message: 'Order Added Success',
        data,
      } as ResponsePayload;

      // Run background tasks after response is prepared (fire and forget)
      // This will execute after the response is sent to UI
      this.processOrderBackgroundTasks(saveData, orderInput).catch((error) => {
        this.logger.error(
          `Error in background order processing for order ${saveData.orderId}:`,
          error,
        );
      });

      // The API is the authoritative Purchase sender. The browser still emits
      // the same event through Tagioo, using order_<orderId>; Meta deduplicates
      // the pair while this path covers closed tabs, blockers and lost redirects.
      this.sendWebsiteOrderToMeta(saveData).catch((error) => {
        this.logger.error(
          `Website-order CAPI task failed for order ${saveData.orderId}:`,
          error,
        );
      });

      return response;
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      if (preparedOrder && error?.code === 11000 && error?.keyPattern?.collectionCheckoutRequestId) throw error;
      console.log(error);
      throw new InternalServerErrorException(error.message);
    }
  }

  /**
   * Process background tasks after order is saved
   * This runs asynchronously without blocking the response
   */
  private async processOrderBackgroundTasks(
    saveData: any,
    addOrderDto: AddOrderDto,
  ): Promise<void> {
    try {
      // Cancellation cannot race inventory deduction. A cancelled order is never deducted later.
      const stockClaim = await this.orderModel.findOneAndUpdate({
        _id: saveData._id, orderStatus: { $nin: [6, 7, 9] },
        customerCancelledAt: { $exists: false }, stockDecremented: { $ne: true },
        stockOperationInProgress: { $ne: true },
      }, { $set: { stockOperationInProgress: true } }, { new: true });
      if (!stockClaim) return;
      const stockDecremented = await this.decreaseProductStock(saveData._id, stockClaim.orderedItems);
      await this.orderModel.updateOne({ _id: saveData._id }, {
        $set: { stockDecremented }, $unset: { stockOperationInProgress: 1 },
      });

      // 1) Fraud Checker Call + Order Update
      if (addOrderDto.phoneNo) {
        try {
          const fraudCheckerData = await this.courierService.checkFraudOrder(
            addOrderDto.phoneNo,
          );

          // Validate response structure
          if (fraudCheckerData && !fraudCheckerData.summary) {
            this.logger.warn(
              `Fraud checker response missing summary for phone: ${addOrderDto.phoneNo}`,
            );
          }

          // Fraud data পেলে order এ সেট করি
          if (fraudCheckerData) {
            await this.orderModel.updateOne(
              { _id: saveData._id },
              { $set: { fraudChecker: fraudCheckerData } },
            );
          }
        } catch (error) {
          this.logger.warn(
            `Failed to fetch fraud checker data for phone: ${addOrderDto?.phoneNo}`,
            error?.message || error,
          );
          // Fraud checker fail হলেও order ঠিক থাকবে
        }
      }

      // 2) Delete checkout-created incomplete records after a normal customer order.
      // Admin conversions (status 'converted') are kept as the audit row; only
      // un-converted abandoned records for this phone are removed.
      if (addOrderDto.phoneNo && !addOrderDto.incompleteOrderId) {
        await this.incompleteOrderModel.deleteMany({
          phoneNo: addOrderDto.phoneNo,
          status: { $ne: 'converted' },
        });
      }

      // 3) Cart cleanup and coupon update
      if (addOrderDto.user && saveData._id) {
        await this.cartModel.deleteMany({
          user: new ObjectId(addOrderDto.user),
        });
        await this.userModel.findOneAndUpdate(
          { _id: addOrderDto.user },
          {
            $set: {
              carts: [],
            },
          },
        );
        if (addOrderDto.coupon) {
          await this.userModel.findOneAndUpdate(
            { _id: addOrderDto.user },
            {
              $push: {
                usedCoupons: addOrderDto.coupon,
              },
            },
          );
        }
      }

      // 4) Generate Invoice PDF
      await this.utilsService.generateInvoicePdf(saveData);

      // 5) Send SMS and Email for Cash on Delivery
      // (online payment orders get them once the payment is confirmed: PaymentService)
      // With WhatsApp order messages on, the SMS waits and goes out only when the WhatsApp
      // message is not delivered in time (owner, 2026-11-10; WhatsappService.settleOrderSms).
      if (saveData['paymentType'] === 'cash_on_delivery') {
        const smsHeld = await this.holdOrderSmsForWhatsapp(saveData);
        await this.sendOrderPlacedNotifications(saveData, { sms: !smsHeld });
      }

      // 6) WhatsApp order message (off unless WHATSAPP_* is set); customers' own orders only
      if (saveData['paymentType'] === 'cash_on_delivery' && !this.staffAddedOrder(saveData)) {
        // It waits for the SMS code after checkout: see WhatsappService.holdOrderMessage.
        if (!(await this.holdWhatsappForOtp(saveData))) this.notifyWhatsapp('order_placed', saveData);
      }
    } catch (error) {
      this.logger.error(
        `Error processing background tasks for order ${saveData.orderId}:`,
        error,
      );
      // Don't throw - background tasks should not fail the order
    }
  }

  /** Order-confirmed SMS (once per order) and email with the invoice link. */
  async sendOrderPlacedNotifications(saveData: any, options: { sms?: boolean; email?: boolean } = {}): Promise<void> {
    const pdfLink = invoiceLink(saveData.orderId, this.configService.get<string>('adminJwtSecret') || '');
    // Check from database if SMS has already been sent to prevent duplicate SMS
    // Check database to see if SMS was already sent (prevents race condition)
    const orderCheck: any = await this.orderModel
      .findById(saveData._id)
      .select('orderSmsSent');
    if (options.sms !== false && !orderCheck?.orderSmsSent) {
      const message = `অর্ডারটি কনফার্ম হয়েছে, ৩ দিনের মধ্যে ডেলিভারি করা হবে, amolbooks.com`;
      // const message = `আপনার অর্ডারটি amolbooks.com-এ সফলভাবে সম্পন্ন হয়েছে। আপনার অর্ডার আইডি (${saveData.orderId}) যেকোনো প্রয়োজনে আমাদের সাথে যোগাযোগ করুন 01754896763`;
      // const message = `Thank you for your purchase from amolbooks.com. Your order (${saveData.orderId}) has been placed successfully. Please wait for a confirmation Call.`;
      this.bulkSmsService.sentSingleSms(saveData.phoneNo, message);

      // Mark SMS as sent to prevent duplicate (atomic update)
      await this.orderModel.updateOne(
        { _id: saveData._id },
        { $set: { orderSmsSent: true } },
      );
    }

    // Sent Email
    if (options.email !== false && saveData.email) {
      const html = `
      <p>Thank you for your purchase from Amol Books. Your order (${saveData.orderId}) has been placed successfully. Please wait for a confirmation call. Track your order at https://www.amolbooks.com/order-track/${saveData._id}
      </p>
      <iframe src="${pdfLink}" frameborder="0" width="100%" height="500px"></iframe>
      <a href="${pdfLink}">Download your invoice</a>
      `;
      this.emailService.sendEmail(saveData.email, 'Amol Books', html);
    }
  }

  /** Receive authenticated delivery and tracking updates from Steadfast. */
  async receiveSteadfastWebhook(
    authorization: string,
    payload: SteadfastWebhookPayload,
  ): Promise<void> {
    const configuredToken = this.configService.get<string>(
      'steadfastWebhookToken',
    );
    if (!configuredToken) {
      this.logger.error('STEADFAST_WEBHOOK_TOKEN is not configured');
      throw new ServiceUnavailableException('Webhook is not configured.');
    }

    const suppliedToken = String(authorization || '').replace(
      /^Bearer\s+/i,
      '',
    );
    const expectedHash = crypto
      .createHash('sha256')
      .update(configuredToken)
      .digest();
    const suppliedHash = crypto
      .createHash('sha256')
      .update(suppliedToken)
      .digest();
    if (!suppliedToken || !crypto.timingSafeEqual(expectedHash, suppliedHash)) {
      throw new UnauthorizedException('Invalid webhook token.');
    }

    if (
      !payload ||
      !['delivery_status', 'tracking_update'].includes(
        payload.notification_type,
      ) ||
      (payload.consignment_id == null && !payload.invoice)
    ) {
      throw new BadRequestException('Invalid Steadfast webhook payload.');
    }

    const consignmentId =
      payload.consignment_id == null
        ? null
        : String(payload.consignment_id).trim();
    const invoice =
      payload.invoice == null ? null : String(payload.invoice).trim();
    const [byConsignment, byInvoice] = await Promise.all([
      consignmentId
        ? this.orderModel.findOne({
            'courierData.providerName': 'Steadfast Courier',
            'courierData.consignmentId': consignmentId,
          })
        : null,
      invoice ? this.orderModel.findOne({ orderId: invoice }) : null,
    ]);

    if (
      byConsignment &&
      byInvoice &&
      String(byConsignment._id) !== String(byInvoice._id)
    ) {
      throw new BadRequestException(
        'Consignment ID and invoice identify different orders.',
      );
    }

    const order = byConsignment || byInvoice;
    if (!order) {
      throw new NotFoundException('Invalid consignment ID or invoice.');
    }
    if (
      order.courierData?.providerName &&
      order.courierData.providerName !== 'Steadfast Courier'
    ) {
      throw new BadRequestException('Order does not use Steadfast Courier.');
    }
    if (
      consignmentId &&
      order.courierData?.consignmentId &&
      String(order.courierData.consignmentId) !== consignmentId
    ) {
      throw new BadRequestException('Consignment ID does not match invoice.');
    }
    if (invoice && String(order.orderId) !== invoice) {
      throw new BadRequestException('Invoice does not match consignment ID.');
    }

    const notificationType = payload.notification_type;
    const rawStatus =
      notificationType === 'delivery_status' && payload.status
        ? String(payload.status).trim().toLowerCase()
        : undefined;
    const updatedAt = payload.updated_at
      ? String(payload.updated_at).trim()
      : new Date().toISOString();
    const trackingMessage = payload.tracking_message
      ? String(payload.tracking_message).trim()
      : undefined;
    const codAmount =
      payload.cod_amount === null || payload.cod_amount === undefined
        ? undefined
        : Number(payload.cod_amount);
    const deliveryCharge = this.getSteadfastDeliveryCharge(payload);
    const eventKey = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          notificationType,
          consignmentId,
          invoice,
          rawStatus,
          trackingMessage,
          codAmount: Number.isFinite(codAmount) ? codAmount : undefined,
          deliveryCharge,
          updatedAt,
        }),
      )
      .digest('hex');

    const existingHistory = (order as any).courierStatusHistory || [];
    if (existingHistory.some((event: any) => event.eventKey === eventKey)) {
      return;
    }

    const receivedAt = new Date();
    const historyEvent = {
      eventKey,
      notificationType,
      status: rawStatus,
      trackingMessage,
      updatedAt,
      receivedAt,
    };
    const currentUpdatedAt = (order as any).courierStatus?.updatedAt;
    const incomingTimestamp = Date.parse(updatedAt.replace(' ', 'T'));
    const currentTimestamp = currentUpdatedAt
      ? Date.parse(String(currentUpdatedAt).replace(' ', 'T'))
      : NaN;
    const isCurrentEvent =
      !currentUpdatedAt ||
      (Number.isFinite(incomingTimestamp) && Number.isFinite(currentTimestamp)
        ? incomingTimestamp >= currentTimestamp
        : updatedAt >= currentUpdatedAt);
    const update: any = {
      $push: {
        courierStatusHistory: {
          $each: [historyEvent],
          $slice: -20,
        },
      },
    };

    if (isCurrentEvent) {
      const currentStatus = (order as any).courierStatus?.status;
      update.$set = {
        'courierStatus.status': rawStatus || currentStatus || 'in_review',
        'courierStatus.notificationType': notificationType,
        'courierStatus.trackingMessage':
          trackingMessage ||
          (order as any).courierStatus?.trackingMessage ||
          '',
        'courierStatus.updatedAt': updatedAt,
        'courierStatus.receivedAt': receivedAt,
      };
      if (Number.isFinite(codAmount)) {
        update.$set['courierStatus.codAmount'] = codAmount;
      }
      if (deliveryCharge !== undefined) {
        update.$set['courierStatus.deliveryCharge'] = deliveryCharge;
        update.$unset = {
          ...(update.$unset || {}),
          'courierStatus.chargeLookupError': 1,
        };
      }
    }

    await this.orderModel.updateOne(
      {
        _id: order._id,
        'courierStatusHistory.eventKey': { $ne: eventKey },
      },
      update,
    );
  }

  async backfillSteadfastStatus(body: {
    limit?: number;
    retryFailed?: boolean;
  }): Promise<ResponsePayload> {
    if (this.steadfastBackfillRunning) {
      throw new ConflictException(
        'Another Steadfast backfill batch is already running.',
      );
    }
    this.steadfastBackfillRunning = true;
    try {
      return await this.runSteadfastStatusBackfillBatch(body);
    } finally {
      this.steadfastBackfillRunning = false;
    }
  }

  async syncSteadfastInReview(): Promise<ResponsePayload> {
    if (this.steadfastInReviewSyncRunning) {
      throw new ConflictException(
        'A Steadfast In Review sync is already running.',
      );
    }
    if (
      this.steadfastInReviewSyncResult &&
      Date.now() - this.steadfastInReviewSyncCompletedAt < 45000
    ) {
      return {
        ...this.steadfastInReviewSyncResult,
        data: {
          ...(this.steadfastInReviewSyncResult.data as any),
          cached: true,
        },
      } as ResponsePayload;
    }

    this.steadfastInReviewSyncRunning = true;
    try {
      const result = await this.runSteadfastInReviewSync();
      this.steadfastInReviewSyncResult = result;
      this.steadfastInReviewSyncCompletedAt = Date.now();
      return result;
    } finally {
      this.steadfastInReviewSyncRunning = false;
    }
  }

  private async runSteadfastInReviewSync(): Promise<ResponsePayload> {
    const setting = await this.settingModel
      .findOne()
      .select('courierMethods -_id');
    const courierMethod = (setting?.courierMethods || []).find(
      (courier: any) =>
        courier.status === 'active' &&
        courier.providerName === 'Steadfast Courier',
    );
    if (!courierMethod?.apiKey || !courierMethod?.secretKey) {
      throw new BadRequestException(
        'Active Steadfast API credentials are not configured.',
      );
    }

    const inReviewQuery = {
      'courierData.providerName': 'Steadfast Courier',
      'courierData.consignmentId': { $exists: true, $nin: [null, ''] },
      'courierStatus.status': 'in_review',
    };
    // Orders can enter in_review without a webhook firing (missed/late webhook,
    // or a status change that predates the webhook being configured). Checking
    // only orders already labeled in_review can never recover those, so the
    // sync candidates also include every non-terminal status.
    const syncCandidatesQuery = {
      'courierData.providerName': 'Steadfast Courier',
      'courierData.consignmentId': { $exists: true, $nin: [null, ''] },
      'courierStatus.status': {
        $nin: ['delivered', 'partial_delivered', 'cancelled'],
      },
    };
    const inReviewOrders: any[] = await this.orderModel
      .find(syncCandidatesQuery)
      .sort({ 'courierStatus.lastSyncedAt': 1, createdAt: 1 })
      .limit(50)
      .select('orderId courierData courierStatus');
    const orders = inReviewOrders;
    const courierApiConfig: CourierApiConfig = {
      providerName: courierMethod.providerName,
      apiKey: courierMethod.apiKey,
      secretKey: courierMethod.secretKey,
      merchantCode: courierMethod.merchantCode,
      pickMerchantThana: courierMethod.thana,
      pickMerchantDistrict: courierMethod.district,
      pickMerchantAddress: courierMethod.address,
      pickMerchantName: courierMethod.merchant_name,
      pickupMerchantPhone: courierMethod.contact_number,
    };
    const results: Array<{
      id: string;
      orderId: string;
      success: boolean;
      status?: string;
      moved?: boolean;
      entered?: boolean;
      chargeUpdated?: boolean;
      error?: string;
    }> = [];

    // Eight concurrent requests keep the visible queue responsive while staying
    // far below the legacy scheduler's 100-request batches.
    for (let index = 0; index < orders.length; index += 8) {
      const chunk = orders.slice(index, index + 8);
      const chunkResults = await Promise.all(
        chunk.map(async (order: any) => {
          const syncedAt = new Date();
          try {
            const response =
              await this.courierService.getOrderStatusFormCourier(
                courierApiConfig,
                order.courierData.consignmentId,
                order.orderId,
              );
            if (
              response?.status !== 200 ||
              typeof response?.delivery_status !== 'string'
            ) {
              throw new Error(
                response?.details ||
                  response?.message ||
                  'Steadfast returned no delivery status.',
              );
            }

            const status = response.delivery_status.trim().toLowerCase();
            const previousStatus = String(
              order.courierStatus?.status || '',
            ).toLowerCase();
            const statusChanged = status !== previousStatus;
            const moved =
              previousStatus === 'in_review' && status !== 'in_review';
            const entered =
              previousStatus !== 'in_review' && status === 'in_review';
            const deliveryCharge = this.getSteadfastDeliveryCharge(response);
            const needsCharge =
              order.courierStatus?.deliveryCharge === null ||
              order.courierStatus?.deliveryCharge === undefined;
            const update: any = {
              $set: { 'courierStatus.lastSyncedAt': syncedAt },
              $unset: { 'courierStatus.lastSyncError': 1 },
            };
            if (needsCharge) {
              update.$set['courierStatus.chargeLookupAttemptedAt'] = syncedAt;
              if (deliveryCharge !== undefined) {
                update.$set['courierStatus.deliveryCharge'] = deliveryCharge;
                update.$unset['courierStatus.chargeLookupError'] = 1;
              } else {
                update.$set['courierStatus.chargeLookupError'] =
                  'Steadfast status response did not include delivery charge.';
              }
            }
            if (statusChanged) {
              const trackingMessage = 'Live status reconciled with Steadfast.';
              const updatedAt = syncedAt.toISOString();
              const eventKey = crypto
                .createHash('sha256')
                .update(
                  `live_in_review_sync:${order.courierData.consignmentId}:${status}:${updatedAt}`,
                )
                .digest('hex');
              update.$set = {
                ...update.$set,
                'courierStatus.status': status,
                'courierStatus.notificationType': 'live_in_review_sync',
                'courierStatus.trackingMessage': trackingMessage,
                'courierStatus.updatedAt': updatedAt,
                'courierStatus.receivedAt': syncedAt,
              };
              update.$push = {
                courierStatusHistory: {
                  $each: [
                    {
                      eventKey,
                      notificationType: 'live_in_review_sync',
                      status,
                      trackingMessage,
                      updatedAt,
                      receivedAt: syncedAt,
                    },
                  ],
                  $slice: -20,
                },
              };
            }
            await this.orderModel.updateOne({ _id: order._id }, update);
            return {
              id: String(order._id),
              orderId: order.orderId,
              success: true,
              status,
              moved,
              entered,
              chargeUpdated: needsCharge && deliveryCharge !== undefined,
            };
          } catch (error) {
            const message = String(
              error?.message || 'Steadfast status lookup failed.',
            ).slice(0, 300);
            await this.orderModel.updateOne(
              { _id: order._id },
              {
                $set: {
                  'courierStatus.lastSyncedAt': syncedAt,
                  'courierStatus.lastSyncError': message,
                  ...(order.courierStatus?.deliveryCharge === null ||
                  order.courierStatus?.deliveryCharge === undefined
                    ? {
                        'courierStatus.chargeLookupAttemptedAt': syncedAt,
                        'courierStatus.chargeLookupError': message,
                      }
                    : {}),
                },
              },
            );
            return {
              id: String(order._id),
              orderId: order.orderId,
              success: false,
              error: message,
            };
          }
        }),
      );
      results.push(...chunkResults);
    }

    const currentCount = await this.orderModel.countDocuments(inReviewQuery);
    void this.syncSteadfastMissingCharges().catch((error) => {
      this.logger.warn(
        `Steadfast missing-charge background batch failed: ${
          error?.message || error
        }`,
      );
    });
    const moved = results.filter((result) => result.moved);
    const entered = results.filter((result) => result.entered);
    const chargesUpdated = results.filter(
      (result) => result.chargeUpdated,
    ).length;
    const failed = results.filter((result) => !result.success);
    return {
      success: true,
      message: 'Steadfast In Review queue synchronized.',
      data: {
        checked: results.length,
        moved: moved.length,
        entered: entered.length,
        chargesUpdated,
        failed: failed.length,
        currentCount,
        movedOrderIds: moved.map((result) => result.id),
        enteredOrderIds: entered.map((result) => result.id),
        failures: failed.slice(0, 10),
      },
    } as ResponsePayload;
  }

  private async syncSteadfastMissingCharges(): Promise<void> {
    if (
      this.steadfastMissingChargeSyncRunning ||
      Date.now() - this.steadfastMissingChargeSyncCompletedAt < 5 * 60 * 1000
    ) {
      return;
    }
    this.steadfastMissingChargeSyncRunning = true;
    try {
      const setting = await this.settingModel
        .findOne()
        .select('courierMethods -_id');
      const courierMethod = (setting?.courierMethods || []).find(
        (courier: any) =>
          courier.status === 'active' &&
          courier.providerName === 'Steadfast Courier',
      );
      if (!courierMethod?.apiKey || !courierMethod?.secretKey) return;

      const retryChargeBefore = new Date(Date.now() - 6 * 60 * 60 * 1000);
      const findMissingChargeOrders = async (
        statuses: string[],
        limit: number,
        excludedIds: any[] = [],
      ): Promise<any[]> =>
        this.orderModel
          .find({
            'courierData.providerName': 'Steadfast Courier',
            'courierData.consignmentId': {
              $exists: true,
              $nin: [null, ''],
            },
            'courierStatus.status': { $in: statuses },
            $and: [
              {
                $or: [
                  { 'courierStatus.deliveryCharge': { $exists: false } },
                  { 'courierStatus.deliveryCharge': null },
                ],
              },
              {
                $or: [
                  {
                    'courierStatus.chargeLookupAttemptedAt': {
                      $exists: false,
                    },
                  },
                  {
                    'courierStatus.chargeLookupAttemptedAt': {
                      $lt: retryChargeBefore,
                    },
                  },
                ],
              },
            ],
            _id: { $nin: excludedIds },
          })
          .sort({ 'courierStatus.chargeLookupAttemptedAt': 1, createdAt: -1 })
          .limit(limit)
          .select('orderId courierData courierStatus');

      // Prioritize completed deliveries, then use remaining capacity for active
      // consignments. This batch is deliberately independent of the visible queue.
      const deliveredOrders = await findMissingChargeOrders(
        [
          'delivered',
          'partial_delivered',
          'delivered_approval_pending',
          'partial_delivered_approval_pending',
        ],
        20,
      );
      const otherOrders = await findMissingChargeOrders(
        [
          'pending',
          'hold',
          'cancelled',
          'cancelled_approval_pending',
          'unknown',
          'unknown_approval_pending',
        ],
        20 - deliveredOrders.length,
        deliveredOrders.map((order) => order._id),
      );
      const orders = [...deliveredOrders, ...otherOrders];
      const courierApiConfig: CourierApiConfig = {
        providerName: courierMethod.providerName,
        apiKey: courierMethod.apiKey,
        secretKey: courierMethod.secretKey,
        merchantCode: courierMethod.merchantCode,
        pickMerchantThana: courierMethod.thana,
        pickMerchantDistrict: courierMethod.district,
        pickMerchantAddress: courierMethod.address,
        pickMerchantName: courierMethod.merchant_name,
        pickupMerchantPhone: courierMethod.contact_number,
      };

      for (let index = 0; index < orders.length; index += 5) {
        await Promise.all(
          orders.slice(index, index + 5).map(async (order: any) => {
            const attemptedAt = new Date();
            try {
              const response =
                await this.courierService.getOrderStatusFormCourier(
                  courierApiConfig,
                  order.courierData.consignmentId,
                  order.orderId,
                );
              if (response?.status !== 200) {
                throw new Error(
                  response?.details ||
                    response?.message ||
                    'Steadfast status lookup failed.',
                );
              }
              const deliveryCharge = this.getSteadfastDeliveryCharge(response);
              await this.orderModel.updateOne(
                { _id: order._id },
                deliveryCharge === undefined
                  ? {
                      $set: {
                        'courierStatus.chargeLookupAttemptedAt': attemptedAt,
                        'courierStatus.chargeLookupError':
                          'Steadfast status response did not include delivery charge.',
                      },
                    }
                  : {
                      $set: {
                        'courierStatus.deliveryCharge': deliveryCharge,
                        'courierStatus.chargeLookupAttemptedAt': attemptedAt,
                      },
                      $unset: { 'courierStatus.chargeLookupError': 1 },
                    },
              );
            } catch (error) {
              const message = String(
                error?.message || 'Steadfast charge lookup failed.',
              ).slice(0, 300);
              await this.orderModel.updateOne(
                { _id: order._id },
                {
                  $set: {
                    'courierStatus.chargeLookupAttemptedAt': attemptedAt,
                    'courierStatus.chargeLookupError': message,
                  },
                },
              );
            }
          }),
        );
      }
    } finally {
      this.steadfastMissingChargeSyncRunning = false;
      this.steadfastMissingChargeSyncCompletedAt = Date.now();
    }
  }

  private async runSteadfastStatusBackfillBatch(body: {
    limit?: number;
    retryFailed?: boolean;
  }): Promise<ResponsePayload> {
    const requestedLimit = Number(body?.limit) || 15;
    const limit = Math.min(Math.max(Math.floor(requestedLimit), 1), 25);
    const retryFailed = body?.retryFailed === true;
    const setting = await this.settingModel
      .findOne()
      .select('courierMethods -_id');
    const courierMethod = (setting?.courierMethods || []).find(
      (courier: any) =>
        courier.status === 'active' &&
        courier.providerName === 'Steadfast Courier',
    );
    if (!courierMethod?.apiKey || !courierMethod?.secretKey) {
      throw new BadRequestException(
        'Active Steadfast API credentials are not configured.',
      );
    }

    const missingStatusQuery = () => ({
      'courierData.providerName': 'Steadfast Courier',
      'courierData.consignmentId': { $exists: true, $nin: [null, ''] },
      $or: [
        { 'courierStatus.status': { $exists: false } },
        { 'courierStatus.status': null },
        { 'courierStatus.status': '' },
      ],
    });
    const candidateQuery: any = {
      $and: [
        missingStatusQuery(),
        retryFailed
          ? { 'courierStatus.backfillAttemptedAt': { $exists: true } }
          : { 'courierStatus.backfillAttemptedAt': { $exists: false } },
      ],
    };
    const orders: any[] = await this.orderModel
      .find(candidateQuery)
      .sort(
        retryFailed
          ? { 'courierStatus.backfillAttemptedAt': 1 }
          : { createdAt: 1 },
      )
      .limit(limit)
      .select('orderId courierData courierStatus');

    const courierApiConfig: CourierApiConfig = {
      providerName: courierMethod.providerName,
      apiKey: courierMethod.apiKey,
      secretKey: courierMethod.secretKey,
      merchantCode: courierMethod.merchantCode,
      pickMerchantThana: courierMethod.thana,
      pickMerchantDistrict: courierMethod.district,
      pickMerchantAddress: courierMethod.address,
      pickMerchantName: courierMethod.merchant_name,
      pickupMerchantPhone: courierMethod.contact_number,
    };
    const results: Array<{
      orderId: string;
      success: boolean;
      error?: string;
    }> = [];

    // Three concurrent requests keeps batches quick without flooding Steadfast.
    for (let index = 0; index < orders.length; index += 3) {
      const chunk = orders.slice(index, index + 3);
      const chunkResults = await Promise.all(
        chunk.map(async (order: any) => {
          const attemptedAt = new Date();
          try {
            const response =
              await this.courierService.getOrderStatusFormCourier(
                courierApiConfig,
                order.courierData.consignmentId,
                order.orderId,
              );
            if (
              response?.status !== 200 ||
              typeof response?.delivery_status !== 'string'
            ) {
              throw new Error(
                response?.details ||
                  response?.message ||
                  'Steadfast returned no delivery status.',
              );
            }

            const status = response.delivery_status.trim().toLowerCase();
            const deliveryCharge = this.getSteadfastDeliveryCharge(response);
            const eventKey = crypto
              .createHash('sha256')
              .update(
                `historical_backfill:${order.courierData.consignmentId}:${status}`,
              )
              .digest('hex');
            const statusSet: any = {
              'courierStatus.status': status,
              'courierStatus.notificationType': 'historical_backfill',
              'courierStatus.trackingMessage':
                'Historical status retrieved from Steadfast.',
              'courierStatus.updatedAt': attemptedAt.toISOString(),
              'courierStatus.receivedAt': attemptedAt,
              'courierStatus.backfillAttemptedAt': attemptedAt,
              'courierStatus.chargeLookupAttemptedAt': attemptedAt,
            };
            const statusUnset: any = {
              'courierStatus.backfillError': 1,
            };
            if (deliveryCharge !== undefined) {
              statusSet['courierStatus.deliveryCharge'] = deliveryCharge;
              statusUnset['courierStatus.chargeLookupError'] = 1;
            } else {
              statusSet['courierStatus.chargeLookupError'] =
                'Steadfast status response did not include delivery charge.';
            }
            await this.orderModel.updateOne(
              { _id: order._id },
              {
                $set: statusSet,
                $unset: statusUnset,
                $push: {
                  courierStatusHistory: {
                    $each: [
                      {
                        eventKey,
                        notificationType: 'historical_backfill',
                        status,
                        trackingMessage:
                          'Historical status retrieved from Steadfast.',
                        updatedAt: attemptedAt.toISOString(),
                        receivedAt: attemptedAt,
                      },
                    ],
                    $slice: -20,
                  },
                },
              },
            );
            return { orderId: order.orderId, success: true };
          } catch (error) {
            const message = String(
              error?.message || 'Steadfast status lookup failed.',
            ).slice(0, 300);
            await this.orderModel.updateOne(
              { _id: order._id },
              {
                $set: {
                  'courierStatus.backfillAttemptedAt': attemptedAt,
                  'courierStatus.backfillError': message,
                },
              },
            );
            return {
              orderId: order.orderId,
              success: false,
              error: message,
            };
          }
        }),
      );
      results.push(...chunkResults);
    }

    const [remaining, failedTotal] = await Promise.all([
      this.orderModel.countDocuments({
        $and: [
          missingStatusQuery(),
          { 'courierStatus.backfillAttemptedAt': { $exists: false } },
        ],
      }),
      this.orderModel.countDocuments({
        $and: [
          missingStatusQuery(),
          { 'courierStatus.backfillAttemptedAt': { $exists: true } },
        ],
      }),
    ]);
    const updated = results.filter((result) => result.success).length;
    const failed = results.length - updated;

    return {
      success: true,
      message: 'Steadfast historical status batch completed.',
      data: {
        checked: results.length,
        updated,
        failed,
        remaining,
        failedTotal,
        failures: results.filter((result) => !result.success).slice(0, 10),
      },
    } as ResponsePayload;
  }

  /**
   * Sends one server-side Meta Purchase for an authenticated manual order.
   * The database claim prevents repeat submissions while the stable event ID
   * gives Meta a second deduplication layer if a network retry is ambiguous.
   */
  private async sendManualOrderToMeta(
    saveData: any,
    manualOrderSource: ManualOrderSource,
  ): Promise<void> {
    if (process.env.AMOL_DISABLE_TRACKING === '1') return;
    if (await this.isDuplicateMetaPurchase(saveData)) return;

    const eventId = `order_${saveData.orderId}`;
    const staleSendingBefore = new Date(Date.now() - 10 * 60 * 1000);
    const claimedOrder: any = await this.orderModel.findOneAndUpdate(
      {
        _id: saveData._id,
        $or: [
          { metaPurchaseStatus: { $exists: false } },
          { metaPurchaseStatus: 'failed' },
          {
            metaPurchaseStatus: 'sending',
            metaPurchaseLastAttemptAt: { $lt: staleSendingBefore },
          },
        ],
      },
      {
        $set: {
          manualOrderSource,
          metaPurchaseStatus: 'sending',
          metaPurchaseEventId: eventId,
          metaPurchaseLastAttemptAt: new Date(),
        },
        $inc: { metaPurchaseAttemptCount: 1 },
        $unset: { metaPurchaseError: 1 },
      },
      { new: true },
    );

    if (!claimedOrder) {
      this.logger.log(
        `Manual-order CAPI Purchase already claimed/sent for order ${saveData.orderId}`,
      );
      return;
    }

    let tagiooError = '';
    let tagiooAccepted = false;
    try {
      const hash = (value: string) =>
        crypto
          .createHash('sha256')
          .update(String(value).trim().toLowerCase())
          .digest('hex');
      const normalizedPhone = this.normalizedBdPhone(claimedOrder.phoneNo);
      const nameParts = String(claimedOrder.name || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);

      const trackableItems = (claimedOrder.orderedItems || []).filter(
        (item: any) => item?._id,
      );
      const contents = trackableItems.map((item: any) => ({
        id: String(item._id),
        quantity: Math.max(1, Number(item.quantity) || 1),
        item_price: Number(item.unitPrice ?? item.salePrice ?? 0),
      }));
      // Clamped, because createdAt on a manual order is when an admin typed it.
      // A chat from four days ago entered today must still land inside the
      // window Meta ingests instead of being rejected outright.
      const eventTimeSeconds = this.metaEventTime(claimedOrder.createdAt);
      const contentIds = contents.map((item: any) => item.id);
      // The district picked at checkout (DeliveryZoneService) is the best town for Meta.
      const city =
        claimedOrder.deliveryLocation?.metaCity ||
        this.metaLocationName(
          claimedOrder.city ||
            claimedOrder.area?.name ||
            claimedOrder.zone?.name,
        );
      const region =
        claimedOrder.deliveryLocation?.metaRegion ||
        this.metaLocationName(claimedOrder.division?.name);
      const tagiooUserData: any = {
        address: { country_code: 'BD' },
      };
      const attributionTouch =
        claimedOrder.attribution?.lastTouch ||
        claimedOrder.attribution?.firstTouch ||
        {};
      const attributionFbc =
        attributionTouch.fbc ||
        (attributionTouch.fbclid
          ? `fb.1.${new Date(
              attributionTouch.capturedAt ||
                claimedOrder.createdAt ||
                Date.now(),
            ).getTime()}.${attributionTouch.fbclid}`
          : undefined);
      let externalId = `manual_${String(claimedOrder._id)}`;
      if (claimedOrder.user) {
        externalId = `user_${String(claimedOrder.user)}`;
      } else if (claimedOrder.attribution?.anonymousId) {
        externalId = String(claimedOrder.attribution.anonymousId);
      } else if (normalizedPhone.length > 2) {
        externalId = `customer_${hash(normalizedPhone)}`;
      } else if (claimedOrder.email) {
        externalId = `customer_${hash(claimedOrder.email)}`;
      }
      // The existing Web GTM Data Tag sends customer_id as user_id. Match that
      // server-container data model so its Meta tag emits external_id.
      tagiooUserData.user_id = externalId;
      if (normalizedPhone.length > 2) {
        tagiooUserData.sha256_phone_number = hash(normalizedPhone);
      }
      if (claimedOrder.email) {
        tagiooUserData.sha256_email_address = hash(claimedOrder.email);
      }
      if (nameParts[0]) {
        tagiooUserData.address.sha256_first_name = hash(nameParts[0]);
      }
      if (nameParts.length > 1) {
        tagiooUserData.address.sha256_last_name = hash(
          nameParts.slice(1).join(''),
        );
      }
      if (city) tagiooUserData.address.sha256_city = hash(city);
      if (region) tagiooUserData.address.sha256_region = hash(region);
      if (attributionFbc) tagiooUserData.fbc = attributionFbc;
      if (attributionTouch.fbp) tagiooUserData.fbp = attributionTouch.fbp;
      if (claimedOrder.attribution?.clientIpAddress) {
        tagiooUserData.client_ip_address =
          claimedOrder.attribution.clientIpAddress;
      }
      if (claimedOrder.attribution?.clientUserAgent) {
        tagiooUserData.client_user_agent =
          claimedOrder.attribution.clientUserAgent;
      }

      try {
        const tagiooResult =
          await this.analyticsService.trackServerContainerEvent('purchase', {
            client_id: `admin.${String(claimedOrder._id)}`,
            event_id: eventId,
            event_time: eventTimeSeconds,
            transaction_id: String(claimedOrder.orderId),
            order_id: String(claimedOrder.orderId),
            currency: 'BDT',
            value: Number(claimedOrder.grandTotal || 0),
            content_type: 'product',
            content_ids: contentIds,
            contents,
            meta_content_ids: contentIds,
            meta_contents: contents,
            items: trackableItems.map((item: any) => ({
              item_id: String(item._id),
              item_name: String(item.name || item._id),
              price: Number(item.unitPrice ?? item.salePrice ?? 0),
              quantity: Math.max(1, Number(item.quantity) || 1),
            })),
            user_data: tagiooUserData,
            user_id: tagiooUserData.user_id,
            phone_number: tagiooUserData.sha256_phone_number,
            email_address: tagiooUserData.sha256_email_address,
            first_name: tagiooUserData.address.sha256_first_name,
            last_name: tagiooUserData.address.sha256_last_name,
            city: tagiooUserData.address.sha256_city,
            region: tagiooUserData.address.sha256_region,
            country: hash('bd'),
            action_source: this.metaActionSource(manualOrderSource),
            page_hostname: 'amolbooks.com',
            page_location: 'https://amolbooks.com/',
            page_path: '/',
            manual_order_source: manualOrderSource,
            // Stape's Data Client fills ip_override and user_agent from this
            // server-to-server request (the API host) when they are missing.
            // The installed Meta tag reads the click and browser IDs only from
            // _fbc/_fbp (and invents a random _fbp when that is absent).
            ip_override: tagiooUserData.client_ip_address,
            user_agent: tagiooUserData.client_user_agent,
            _fbc: tagiooUserData.fbc,
            _fbp: tagiooUserData.fbp,
          });

        if (!tagiooResult?.accepted) {
          throw new Error('Tagioo did not accept the server event');
        }

        tagiooAccepted = true;
        await this.orderModel.updateOne(
          { _id: saveData._id, metaPurchaseEventId: eventId },
          {
            $set: {
              tagiooPurchaseEventId: eventId,
            },
            $unset: { tagiooPurchaseError: 1 },
          },
        );
        this.logger.log(
          `Manual-order Purchase accepted by Tagioo for order ${saveData.orderId}`,
        );
      } catch (error) {
        tagiooError = String(error?.message || error).slice(0, 500);
        this.logger.warn(
          `Tagioo Purchase failed for order ${saveData.orderId}; continuing with authoritative direct Meta delivery: ${tagiooError}`,
        );
      }

      const fSetting = await this.settingModel.findOne().select('analytics');
      const analytics: any = fSetting?.analytics;
      if (tagiooAccepted && analytics?.IsManageFbPixelByTagManager) {
        await this.orderModel.updateOne(
          { _id: saveData._id, metaPurchaseEventId: eventId },
          {
            $set: {
              metaPurchaseStatus: 'sent',
              metaPurchaseSentAt: new Date(),
              metaPurchaseDeliveryChannel: 'tagioo',
              tagiooPurchaseEventId: eventId,
            },
            $unset: { metaPurchaseError: 1, tagiooPurchaseError: 1 },
          },
        );
        this.logger.log(
          `Manual-order Purchase delivered through GTM-managed Tagioo for order ${saveData.orderId}`,
        );
        return;
      }
      if (!analytics?.facebookPixelId || !analytics?.facebookPixelAccessToken) {
        throw new Error('Meta Pixel ID or access token is not configured');
      }

      const userData: any = {};
      userData.external_id = externalId;
      if (normalizedPhone.length > 2) userData.ph = hash(normalizedPhone);
      if (claimedOrder.email) userData.em = hash(claimedOrder.email);
      if (nameParts[0]) userData.fn = hash(nameParts[0]);
      if (nameParts.length > 1) {
        userData.ln = hash(nameParts.slice(1).join(''));
      }
      if (city) userData.ct = hash(city);
      if (region) userData.st = hash(region);
      userData.country = hash('bd');
      if (attributionFbc) userData.fbc = attributionFbc;
      if (attributionTouch.fbp) userData.fbp = attributionTouch.fbp;
      if (claimedOrder.attribution?.clientIpAddress) {
        userData.client_ip_address = claimedOrder.attribution.clientIpAddress;
      }
      if (claimedOrder.attribution?.clientUserAgent) {
        userData.client_user_agent = claimedOrder.attribution.clientUserAgent;
      }
      if (!userData.ph && !userData.em) {
        throw new Error('Manual order has no phone or email for Meta matching');
      }

      const payload: any = {
        event_name: 'Purchase',
        event_time: eventTimeSeconds,
        action_source: this.metaActionSource(manualOrderSource),
        event_id: eventId,
        custom_data: {
          currency: 'BDT',
          value: Number(claimedOrder.grandTotal || 0),
          content_type: 'product',
          content_ids: contentIds,
          contents,
          order_id: String(claimedOrder.orderId),
        },
        user_data: userData,
      };
      // Orders created by real customers/admins are production conversions.
      // A saved Test Events code must never divert these automatic Purchases
      // into Meta's test stream.
      const requestData = { data: [payload] };

      let result: any = null;
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        result = await this.analyticsService.trackFbConversionEventClient(
          analytics.facebookPixelId,
          analytics.facebookPixelAccessToken,
          requestData,
        );
        if (result && Number(result.events_received) >= 1) break;
        if (attempt < 3) {
          await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
        }
      }
      if (!result || Number(result.events_received) < 1) {
        throw new Error(
          'Meta did not acknowledge the Purchase event after 3 attempts',
        );
      }

      await this.orderModel.updateOne(
        { _id: saveData._id, metaPurchaseEventId: eventId },
        {
          $set: {
            metaPurchaseStatus: 'sent',
            metaPurchaseSentAt: new Date(),
            metaPurchaseDeliveryChannel: 'direct_meta',
            ...(tagiooAccepted
              ? { tagiooPurchaseEventId: eventId }
              : { tagiooPurchaseError: tagiooError }),
          },
          $unset: { metaPurchaseError: 1 },
        },
      );
      this.logger.log(
        `Manual-order Purchase acknowledged by Meta for order ${saveData.orderId}`,
      );
    } catch (error) {
      const message = String(error?.message || error).slice(0, 500);
      await this.orderModel.updateOne(
        { _id: saveData._id, metaPurchaseEventId: eventId },
        {
          $set: {
            metaPurchaseStatus: 'failed',
            metaPurchaseError: message,
            ...(tagiooError ? { tagiooPurchaseError: tagiooError } : {}),
          },
        },
      );
      this.logger.warn(
        `Manual-order CAPI Purchase failed for order ${saveData.orderId}: ${message}`,
      );
    }
  }

  /**
   * Records that the storefront pushed purchase_stape for this order.
   * Public and deliberately forgiving: a beacon is best-effort telemetry and
   * must never surface an error to the buyer's browser.
   */
  async markBrowserPurchaseFired(body: {
    orderId?: string;
    transaction_id?: string;
    eventId?: string;
  }): Promise<ResponsePayload> {
    const orderId = String(body?.orderId || body?.transaction_id || '').trim();
    if (!orderId || orderId.length > 40) {
      return { success: false, message: 'Missing order id' } as ResponsePayload;
    }

    const eventId = String(body?.eventId || '')
      .trim()
      .slice(0, 120);
    const updated = await this.orderModel.updateOne(
      { orderId, browserPurchaseFiredAt: { $exists: false } },
      {
        $set: {
          browserPurchaseFiredAt: new Date(),
          ...(eventId ? { browserPurchaseEventId: eventId } : {}),
        },
      },
    );

    return {
      success: true,
      message: updated.modifiedCount
        ? 'Browser purchase recorded'
        : 'Already recorded',
    } as ResponsePayload;
  }

  /**
   * Retries website Purchases whose immediate API delivery failed or got stuck.
   * Browser and server use the same event ID, so a late browser copy is safe.
   */
  private scheduleWebsitePurchaseGapFill(): void {
    if (this.isGapFillDisabled()) {
      this.logger.warn(
        'Website purchase gap-fill is disabled by META_GAP_FILL_DISABLED.',
      );
      return;
    }

    const run = () => {
      this.fillMissingWebsitePurchases().catch((error) => {
        this.logger.error(
          'Website purchase gap-fill job failed:',
          error?.message || error,
        );
      });
    };

    setTimeout(run, 20000);
    schedule.scheduleJob('*/5 * * * *', run);
  }

  /**
   * Kill switch for both scheduled website retries and operational rollback.
   */
  private isGapFillDisabled(): boolean {
    return String(process.env.META_GAP_FILL_DISABLED || '') === 'true';
  }

  private async fillMissingWebsitePurchases(): Promise<void> {
    if (this.isGapFillDisabled()) return;
    if (this.websitePurchaseGapFillRunning) return;
    this.websitePurchaseGapFillRunning = true;
    try {
      const now = Date.now();
      const candidates: any[] = await this.orderModel
        .find({
          orderFrom: 'Website',
          createdAt: {
            $gte: new Date(now - META_EVENT_MAX_AGE_MS),
            $lte: new Date(now - WEBSITE_PURCHASE_GRACE_MS),
          },
          $or: [
            {
              collectionCheckoutRequestId: { $exists: true },
              paymentType: 'online_payment',
              paymentStatus: 'paid',
              metaPurchaseStatus: { $exists: false },
            },
            {
              metaPurchaseStatus: 'failed',
              metaPurchaseAttemptCount: { $lt: 3 },
            },
            {
              metaPurchaseStatus: 'sending',
              metaPurchaseAttemptCount: { $lt: 3 },
              metaPurchaseLastAttemptAt: {
                $lt: new Date(now - 10 * 60 * 1000),
              },
            },
          ],
        })
        .sort({ createdAt: 1 })
        .limit(50);

      if (!candidates.length) return;
      this.logger.log(
        `Website Purchase retry: ${candidates.length} failed/stuck order(s).`,
      );
      for (const order of candidates) {
        await this.sendWebsiteOrderToMeta(order);
      }
    } finally {
      this.websitePurchaseGapFillRunning = false;
    }
  }

  /**
   * Sends the authoritative server-side Purchase for a website order. Browser
   * and Tagioo copies use the same event ID and Meta deduplicates them.
   */
  async sendWebsiteOrderToMeta(order: any): Promise<void> {
    // Inline collection purchases are confirmed at COD placement or verified online payment.
    if (order?.collectionCheckoutRequestId && order.paymentType === 'online_payment' && order.paymentStatus !== 'paid') return;
    if (process.env.AMOL_DISABLE_TRACKING === '1') return;
    if (this.isGapFillDisabled()) return;
    const eventId = `order_${order.orderId}`;
    const staleSendingBefore = new Date(Date.now() - 10 * 60 * 1000);
    const claimedOrder: any = await this.orderModel.findOneAndUpdate(
      {
        _id: order._id,
        $or: [
          { metaPurchaseStatus: { $exists: false } },
          { metaPurchaseStatus: 'failed' },
          {
            metaPurchaseStatus: 'sending',
            metaPurchaseLastAttemptAt: { $lt: staleSendingBefore },
          },
        ],
      },
      {
        $set: {
          metaPurchaseStatus: 'sending',
          metaPurchaseEventId: eventId,
          metaPurchaseLastAttemptAt: new Date(),
        },
        $inc: { metaPurchaseAttemptCount: 1 },
        $unset: { metaPurchaseError: 1 },
      },
      { new: true },
    );

    if (!claimedOrder) return;

    let tagiooError = '';
    let tagiooAccepted = false;
    try {
      const touch =
        claimedOrder.attribution?.lastTouch ||
        claimedOrder.attribution?.firstTouch ||
        {};
      const userData = this.buildMetaUserDataFromOrder(claimedOrder);
      userData.client_ip_address =
        claimedOrder.attribution?.clientIpAddress || undefined;
      userData.client_user_agent =
        claimedOrder.attribution?.clientUserAgent || undefined;
      if (touch.fbc) userData.fbc = touch.fbc;
      if (touch.fbp) userData.fbp = touch.fbp;
      // A stored fbclid is still usable when the _fbc cookie itself was missed.
      if (!userData.fbc && touch.fbclid) {
        const clickedAt = touch.capturedAt
          ? new Date(touch.capturedAt).getTime()
          : new Date(claimedOrder.createdAt || Date.now()).getTime();
        userData.fbc = `fb.1.${clickedAt}.${touch.fbclid}`;
      }

      const trackableItems = (claimedOrder.orderedItems || []).filter(
        (item: any) => item?._id,
      );
      const contents = trackableItems.map((item: any) => ({
        id: String(item._id),
        quantity: Math.max(1, Number(item.quantity) || 1),
        item_price: Number(item.unitPrice ?? item.salePrice ?? 0),
      }));

      const contentIds = contents.map((item: any) => item.id);
      const eventTime = this.metaEventTime(claimedOrder.createdAt);
      const eventSourceUrl = touch.landingPage || 'https://amolbooks.com/';
      const tiktok = this.buildTiktokUserData(claimedOrder, userData.external_id);

      try {
        const tagiooUserData: any = {
          address: { country_code: 'BD' },
        };
        if (userData.external_id) tagiooUserData.user_id = userData.external_id;
        if (userData.ph) tagiooUserData.sha256_phone_number = userData.ph;
        if (userData.em) tagiooUserData.sha256_email_address = userData.em;
        if (userData.fn) tagiooUserData.address.sha256_first_name = userData.fn;
        if (userData.ln) tagiooUserData.address.sha256_last_name = userData.ln;
        if (userData.ct) tagiooUserData.address.sha256_city = userData.ct;
        if (userData.st) tagiooUserData.address.sha256_region = userData.st;
        if (userData.fbc) tagiooUserData.fbc = userData.fbc;
        if (userData.fbp) tagiooUserData.fbp = userData.fbp;
        if (userData.client_ip_address) {
          tagiooUserData.client_ip_address = userData.client_ip_address;
        }
        if (userData.client_user_agent) {
          tagiooUserData.client_user_agent = userData.client_user_agent;
        }

        const tagiooResult =
          await this.analyticsService.trackServerContainerEvent('purchase', {
            client_id:
              claimedOrder.attribution?.gaClientId ||
              claimedOrder.attribution?.anonymousId ||
              `website.${String(claimedOrder._id)}`,
            session_id:
              claimedOrder.attribution?.gaSessionId ||
              String(Math.max(1, eventTime)),
            engagement_time_msec: 1,
            event_id: eventId,
            event_time: eventTime,
            transaction_id: String(claimedOrder.orderId),
            order_id: String(claimedOrder.orderId),
            currency: 'BDT',
            value: Number(claimedOrder.grandTotal || 0),
            content_type: 'product',
            content_ids: contentIds,
            contents,
            meta_content_ids: contentIds,
            meta_contents: contents,
            items: trackableItems.map((item: any) => ({
              item_id: String(item._id),
              item_name: String(item.name || item._id),
              price: Number(item.unitPrice ?? item.salePrice ?? 0),
              quantity: Math.max(1, Number(item.quantity) || 1),
            })),
            user_data: tagiooUserData,
            user_id: tagiooUserData.user_id,
            phone_number: tagiooUserData.sha256_phone_number,
            email_address: tagiooUserData.sha256_email_address,
            first_name: tagiooUserData.address.sha256_first_name,
            last_name: tagiooUserData.address.sha256_last_name,
            city: tagiooUserData.address.sha256_city,
            region: tagiooUserData.address.sha256_region,
            country: userData.country,
            action_source: 'website',
            page_hostname: 'amolbooks.com',
            page_location: eventSourceUrl,
            page_path: '/',
            order_source: 'website',
            // Stape's Data Client fills ip_override and user_agent from this
            // server-to-server request (the API host) when they are missing.
            // The installed Meta tag reads the click and browser IDs only from
            // _fbc/_fbp (and invents a random _fbp when that is absent).
            ip_override: userData.client_ip_address,
            user_agent: userData.client_user_agent,
            _fbc: userData.fbc,
            _fbp: userData.fbp,
            ...tiktok,
          }, { _ttp: touch.ttp });

        if (!tagiooResult?.accepted) {
          throw new Error('Tagioo did not accept the server event');
        }

        tagiooAccepted = true;
        await this.orderModel.updateOne(
          { _id: claimedOrder._id, metaPurchaseEventId: eventId },
          {
            $set: {
              tagiooPurchaseEventId: eventId,
            },
            $unset: { tagiooPurchaseError: 1 },
          },
        );
        this.logger.log(
          `Website-order Purchase accepted by Tagioo for order ${claimedOrder.orderId}`,
        );
      } catch (error) {
        tagiooError = String(error?.message || error).slice(0, 500);
        this.logger.warn(
          `Tagioo Purchase failed for website order ${claimedOrder.orderId}; continuing with authoritative direct Meta delivery: ${tagiooError}`,
        );
      }

      const fSetting = await this.settingModel.findOne().select('analytics');
      const analytics: any = fSetting?.analytics;
      if (tagiooAccepted && analytics?.IsManageFbPixelByTagManager) {
        await this.orderModel.updateOne(
          { _id: claimedOrder._id, metaPurchaseEventId: eventId },
          {
            $set: {
              metaPurchaseStatus: 'sent',
              metaPurchaseSentAt: new Date(),
              metaPurchaseDeliveryChannel: 'tagioo',
              tagiooPurchaseEventId: eventId,
            },
            $unset: { metaPurchaseError: 1, tagiooPurchaseError: 1 },
          },
        );
        this.logger.log(
          `Website-order Purchase delivered through GTM-managed Tagioo for order ${claimedOrder.orderId}`,
        );
        return;
      }
      if (!analytics?.facebookPixelId || !analytics?.facebookPixelAccessToken) {
        throw new Error('Meta Pixel ID or access token is not configured');
      }
      const payload: any = {
        event_name: 'Purchase',
        event_time: eventTime,
        action_source: 'website',
        event_id: eventId,
        event_source_url: eventSourceUrl,
        custom_data: {
          currency: 'BDT',
          value: Number(claimedOrder.grandTotal || 0),
          content_type: 'product',
          content_ids: contentIds,
          contents,
          order_id: String(claimedOrder.orderId),
        },
        user_data: userData,
      };

      const result = await this.postMetaPurchase(analytics, payload);
      if (!result || Number(result.events_received) < 1) {
        throw new Error('Meta did not acknowledge the website Purchase event');
      }

      await this.orderModel.updateOne(
        { _id: claimedOrder._id, metaPurchaseEventId: eventId },
        {
          $set: {
            metaPurchaseStatus: 'sent',
            metaPurchaseSentAt: new Date(),
            metaPurchaseDeliveryChannel: 'direct_meta',
            ...(tagiooAccepted
              ? { tagiooPurchaseEventId: eventId }
              : { tagiooPurchaseError: tagiooError }),
          },
          $unset: { metaPurchaseError: 1 },
        },
      );
      this.logger.log(
        `Website-order Purchase acknowledged by Meta for order ${claimedOrder.orderId}`,
      );
    } catch (error) {
      const message = String(error?.message || error).slice(0, 500);
      await this.orderModel.updateOne(
        { _id: claimedOrder._id, metaPurchaseEventId: eventId },
        {
          $set: {
            metaPurchaseStatus: 'failed',
            metaPurchaseError: message,
            ...(tagiooError ? { tagiooPurchaseError: tagiooError } : {}),
          },
        },
      );
      this.logger.warn(
        `Gap-fill Purchase failed for website order ${claimedOrder.orderId}: ${message}`,
      );
    }
  }

  private metaHash(value: string): string {
    return crypto
      .createHash('sha256')
      .update(String(value).trim().toLowerCase())
      .digest('hex');
  }

  /**
   * Checkout location labels often contain both English and Bangla (for
   * example, "Dhaka >> ঢাকা"). Meta matches the English portion more
   * consistently, while a Bangla-only label remains valid and is preserved.
   */
  private metaLocationName(value: any): string {
    const raw = String(value?.name || value || '').trim();
    if (!raw) return '';
    const parts = raw
      .split(/\s*(?:>>|>|\||—|–)\s*/)
      .map((part) => part.trim())
      .filter(Boolean);
    const english = parts.find((part) => /[A-Za-z]/.test(part));
    return english || parts[0] || raw;
  }

  private normalizedBdPhone(phoneNo: any): string {
    const digits = String(phoneNo || '').replace(/\D/g, '');
    if (digits.length < 3) return '';
    if (digits.startsWith('880')) return digits;
    if (digits.length === 10 && digits.startsWith('1')) return `880${digits}`;
    if (digits.length === 11 && digits.startsWith('0')) return `88${digits}`;
    return digits.startsWith('88') ? digits : `88${digits}`;
  }

  /**
   * Browser autofill can put a saved number in as "+880 1750-250123" (also
   * 0088..., Bengali digits). Keep the local 01XXXXXXXXX form when the number
   * is recognisable; anything else is kept as it came.
   */
  private checkoutLocalPhone(phoneNo: any): any {
    if (typeof phoneNo !== 'string') return phoneNo;
    let local = phoneNo
      .replace(/[০-৯]/g, (digit) => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)))
      .replace(/\D/g, '');
    if (local.startsWith('0088')) local = local.slice(4);
    else if (local.startsWith('88')) local = local.slice(2);
    if (/^1[3-9]\d{8}$/.test(local)) local = `0${local}`;
    return /^01[3-9]\d{8}$/.test(local) ? local : phoneNo.trim();
  }

  /**
   * Clamps an order's timestamp into the window Meta accepts, so a purchase
   * entered days after the fact is still ingested instead of rejected.
   */
  private metaEventTime(createdAt: any): number {
    const now = Date.now();
    const raw = new Date(createdAt || now).getTime();
    const usable = Number.isFinite(raw) ? raw : now;
    const floor = now - META_EVENT_MAX_AGE_MS;
    return Math.floor(Math.min(Math.max(usable, floor), now) / 1000);
  }

  /**
   * TikTok's own copy of the buyer's details, under names no other tag reads:
   * the server container hides the Meta ones from the TikTok tag. TikTok hashes
   * a phone number with its leading +, Meta without it.
   */
  private buildTiktokUserData(order: any, externalId?: string): any {
    const phone = this.normalizedBdPhone(order.phoneNo);
    const email = String(order.email || '').trim();
    const touch =
      order.attribution?.lastTouch || order.attribution?.firstTouch || {};
    return {
      tiktok_sha256_phone: /^8801\d{9}$/.test(phone)
        ? this.metaHash(`+${phone}`)
        : undefined,
      tiktok_sha256_email: email.includes('@')
        ? this.metaHash(email)
        : undefined,
      tiktok_external_id: externalId ? this.metaHash(externalId) : undefined,
      ttclid: touch.ttclid || undefined,
    };
  }
  private buildMetaUserDataFromOrder(order: any): any {
    const userData: any = {};
    const phone = this.normalizedBdPhone(order.phoneNo);
    const nameParts = String(order.name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    if (order.attribution?.anonymousId) {
      userData.external_id = String(order.attribution.anonymousId);
    } else if (order.user) {
      userData.external_id = `user_${String(order.user)}`;
    } else if (phone) {
      userData.external_id = `customer_${this.metaHash(phone)}`;
    }
    if (phone) userData.ph = this.metaHash(phone);
    if (order.email) userData.em = this.metaHash(order.email);
    if (nameParts[0]) userData.fn = this.metaHash(nameParts[0]);
    if (nameParts.length > 1) {
      userData.ln = this.metaHash(nameParts.slice(1).join(''));
    }
    // The district picked at checkout (DeliveryZoneService) is the best town for Meta.
    const city =
      order.deliveryLocation?.metaCity ||
      this.metaLocationName(
        order.city || order.area?.name || order.zone?.name,
      );
    const region =
      order.deliveryLocation?.metaRegion ||
      this.metaLocationName(order.division?.name);
    if (city) userData.ct = this.metaHash(city);
    if (region) userData.st = this.metaHash(region);
    userData.country = this.metaHash('bd');
    return userData;
  }

  private async getMetaAnalyticsSettings(): Promise<any> {
    const fSetting = await this.settingModel.findOne().select('analytics');
    const analytics: any = fSetting?.analytics;
    if (!analytics?.facebookPixelId || !analytics?.facebookPixelAccessToken) {
      throw new Error('Meta Pixel ID or access token is not configured');
    }
    return analytics;
  }

  private async postMetaPurchase(analytics: any, payload: any): Promise<any> {
    // This helper is only used for automatic real-order delivery. Test Events
    // must use an explicit diagnostic path, never a persisted global switch.
    const requestData = { data: [payload] };

    let result: any = null;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      result = await this.analyticsService.trackFbConversionEventClient(
        analytics.facebookPixelId,
        analytics.facebookPixelAccessToken,
        requestData,
      );
      if (result && Number(result.events_received) >= 1) break;
      if (attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
      }
    }
    return result;
  }

  /**
   * True when this manual order looks like a re-entry of a purchase Meta has
   * already been told about — same phone, same total, inside a day. Guards the
   * case where a customer chats on WhatsApp and also completes checkout on the
   * site, which would otherwise report one sale twice under two order IDs.
   */
  private async isDuplicateMetaPurchase(order: any): Promise<boolean> {
    const phone = this.normalizedBdPhone(order.phoneNo);
    if (!phone) return false;
    const digits = phone.replace(/^88/, '');
    const since = new Date(
      new Date(order.createdAt || Date.now()).getTime() - 24 * 60 * 60 * 1000,
    );

    const twin = await this.orderModel
      .findOne({
        _id: { $ne: order._id },
        phoneNo: { $regex: `${digits}$` },
        grandTotal: order.grandTotal,
        createdAt: { $gte: since },
        $or: [
          { metaPurchaseStatus: 'sent' },
          { browserPurchaseFiredAt: { $exists: true } },
        ],
      })
      .select('orderId')
      .lean();

    if (twin) {
      this.logger.warn(
        `Order ${
          order.orderId
        } skipped for Meta: same phone and total as already-reported order ${
          (twin as any).orderId
        }`,
      );
    }
    return !!twin;
  }

  private normalizeManualOrderSource(
    value: any,
    fallback: ManualOrderSource = 'other',
  ): ManualOrderSource {
    const allowed: ManualOrderSource[] = [
      'whatsapp',
      'whatsapp_ad',
      'phone',
      'facebook',
      'instagram',
      'email',
      'walk_in',
      'other',
    ];
    return allowed.includes(value) ? value : fallback;
  }

  private manualOrderLabel(source: ManualOrderSource): string {
    const labels: Record<ManualOrderSource, string> = {
      whatsapp: 'WhatsApp',
      whatsapp_ad: 'WhatsApp Ad',
      phone: 'Phone',
      facebook: 'Facebook',
      instagram: 'Instagram',
      email: 'Email',
      walk_in: 'Walk-in',
      other: 'Manual',
    };
    return labels[source];
  }

  private metaActionSource(source: ManualOrderSource): string {
    if (source === 'whatsapp_ad') return 'business_messaging';
    if (source === 'phone') return 'phone_call';
    if (source === 'email') return 'email';
    if (source === 'walk_in') return 'physical_store';
    if (
      source === 'whatsapp' ||
      source === 'facebook' ||
      source === 'instagram'
    ) {
      return 'chat';
    }
    return 'other';
  }

  /**
   * Recover recent manual purchases after transient Meta/network errors or a
   * process restart between saving the order and starting its CAPI task.
   */
  private scheduleManualMetaPurchaseRetries(): void {
    const retry = () => {
      this.retryPendingManualMetaPurchases().catch((error) => {
        this.logger.error(
          'Manual-order CAPI recovery job failed:',
          error?.message || error,
        );
      });
    };

    setTimeout(retry, 5000);
    schedule.scheduleJob('*/5 * * * *', retry);
  }

  private async retryPendingManualMetaPurchases(): Promise<void> {
    const recentOrderCutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const staleSendingBefore = new Date(Date.now() - 10 * 60 * 1000);
    const orders: any[] = await this.orderModel
      .find({
        manualOrderSource: { $exists: true, $ne: null },
        createdAt: { $gte: recentOrderCutoff },
        $and: [
          {
            $or: [
              { metaPurchaseStatus: { $exists: false } },
              { metaPurchaseStatus: 'failed' },
              {
                metaPurchaseStatus: 'sending',
                metaPurchaseLastAttemptAt: { $lt: staleSendingBefore },
              },
            ],
          },
          {
            $or: [
              { metaPurchaseAttemptCount: { $exists: false } },
              { metaPurchaseAttemptCount: { $lt: 5 } },
            ],
          },
        ],
      })
      .select('_id orderId manualOrderSource')
      .sort({ createdAt: 1 })
      .limit(25)
      .lean();

    for (const order of orders) {
      await this.sendManualOrderToMeta(
        order,
        this.normalizeManualOrderSource(order.manualOrderSource),
      );
    }
  }

  private normalizeAdminOrderData(orderData: any): any {
    const orderedItems = this.normalizeOrderItems(
      orderData?.orderedItems || [],
    );

    if (!orderedItems.length) {
      throw new BadRequestException('Please select product on cart');
    }

    const deliveryCharge = this.toFiniteNumber(orderData?.deliveryCharge, 0);
    const subTotalFromItems = orderedItems.reduce(
      (sum, item) => sum + item.regularPrice * item.quantity,
      0,
    );
    const saleTotalFromItems = orderedItems.reduce(
      (sum, item) => sum + item.salePrice * item.quantity,
      0,
    );
    const subTotal = this.toFiniteNumber(
      orderData?.subTotal,
      subTotalFromItems,
    );
    const discount = this.toFiniteNumber(
      orderData?.discount,
      Math.max(subTotal - saleTotalFromItems, 0),
    );
    const grandTotal = this.toFiniteNumber(
      orderData?.grandTotal,
      saleTotalFromItems + deliveryCharge,
    );

    return {
      ...orderData,
      orderedItems,
      deliveryCharge,
      subTotal,
      discount,
      grandTotal,
    };
  }

  /**
   * Decrement manual stock for ordered items. Only products with a non-null
   * `stock` field are touched. Fire-and-forget; never blocks order flow.
   */
  /**
   * Decrement `stock` for tracked products (stock !== null) on order creation.
   * Returns true if the bulk write ran (used by the caller to mark the order
   * as `stockDecremented`, which gates restock-on-cancel below). Fire-and-
   * forget style preserved: never throws, only logs.
   */
  private async decreaseProductStock(
    orderId: string,
    items: any[],
  ): Promise<boolean> {
    try {
      if (!Array.isArray(items) || !items.length) return false;
      const parsed = items
        .map((it) => {
          const id = it?._id || it?.product || it?.productId;
          const qty = Math.max(1, Math.floor(Number(it?.quantity)) || 1);
          if (!id) return null;
          return { id, qty };
        })
        .filter(Boolean) as { id: string; qty: number }[];
      if (!parsed.length) return false;

      const ops = parsed.map(({ id, qty }) => ({
        updateOne: {
          filter: { _id: id, stock: { $ne: null } },
          update: { $inc: { stock: -qty } },
        },
      }));
      await this.productModel.bulkWrite(ops as any);

      // Only tracked products (stock !== null) actually matched the update
      // above; re-fetch to log a movement solely for those, with the
      // post-decrement stock value.
      const trackedIds = parsed.map((p) => p.id);
      const trackedProducts = await this.productModel
        .find({ _id: { $in: trackedIds } })
        .select('sku stock')
        .lean();
      const trackedById = new Map(
        trackedProducts.map((p: any) => [String(p._id), p]),
      );

      const movements = parsed
        .filter(({ id }) => trackedById.has(String(id)))
        .map(({ id, qty }) => {
          const product = trackedById.get(String(id));
          return {
            product: id,
            sku: product?.sku,
            qtyChange: -qty,
            stockAfter: product?.stock,
            reason: 'order',
            referenceType: 'order',
            referenceId: orderId,
          };
        });
      if (movements.length) {
        try {
          await this.stockMovementModel.insertMany(movements);
        } catch (err) {
          this.logger.warn(
            `Failed to log stock movements for order ${orderId}: ${
              err?.message || err
            }`,
          );
        }
      }
      return true;
    } catch (err) {
      this.logger.warn(`decreaseProductStock failed: ${err?.message || err}`);
      return false;
    }
  }

  private async reconcileEditedOrderStock(
    orderId: string,
    previousItems: any[],
    nextItems: any[],
    admin: Admin,
  ): Promise<void> {
    try {
      const quantities = (items: any[]) => {
        const result = new Map<string, number>();
        (items || []).forEach((item) => {
          const id = String(item?._id || item?.product || item?.productId || '');
          if (!ObjectId.isValid(id)) return;
          const qty = Math.max(1, Math.floor(Number(item?.quantity)) || 1);
          result.set(id, (result.get(id) || 0) + qty);
        });
        return result;
      };
      const previous = quantities(previousItems);
      const next = quantities(nextItems);
      const ids = Array.from(new Set([...previous.keys(), ...next.keys()]));
      const changes = ids
        .map((id) => ({
          id,
          qtyChange: (previous.get(id) || 0) - (next.get(id) || 0),
        }))
        .filter((change) => change.qtyChange !== 0);
      if (!changes.length) return;

      await this.productModel.bulkWrite(
        changes.map(({ id, qtyChange }) => ({
          updateOne: {
            filter: { _id: id, stock: { $ne: null } },
            update: { $inc: { stock: qtyChange } },
          },
        })) as any,
      );
      const products: any[] = await this.productModel
        .find({
          _id: { $in: changes.map((change) => change.id) },
          stock: { $ne: null },
        })
        .select('sku stock')
        .lean();
      const byId = new Map(
        products.map((product) => [String(product._id), product]),
      );
      const movements = changes
        .filter(({ id }) => byId.has(id))
        .map(({ id, qtyChange }) => ({
          product: id,
          sku: byId.get(id)?.sku,
          qtyChange,
          stockAfter: byId.get(id)?.stock,
          reason: 'manual_adjustment',
          referenceType: 'order',
          referenceId: orderId,
          note: 'Order items edited',
          adminId: admin?._id,
          adminName: admin?.name,
        }));
      if (movements.length) {
        await this.stockMovementModel.insertMany(movements);
      }
    } catch (error) {
      this.logger.warn(
        `Order ${orderId} updated, but stock reconciliation failed: ${
          error?.message || error
        }`,
      );
    }
  }

  /**
   * Reverse `decreaseProductStock` when an order is cancelled/refunded/
   * returned. Mirrors the tracked-only filter so untracked products are
   * silently skipped, same as on the way down.
   */
  private async restockProducts(
    orderId: string, items: any[], reason: 'cancel_restock' | 'return_restock',
  ): Promise<boolean> {
    try {
      // Store an opaque retry key on products, never expose customer order IDs through catalogue data.
      let ledger: any = await this.orderModel.findOneAndUpdate({ _id: orderId, inventoryRestockKey: { $exists: false } },
        { $set: { inventoryRestockKey: crypto.randomBytes(16).toString('hex') } }, { new: true }).select('+inventoryRestockKey').lean();
      if (!ledger) ledger = await this.orderModel.findById(orderId).select('+inventoryRestockKey').lean();
      if (!ledger?.inventoryRestockKey) return false;
      const restockKey = ledger.inventoryRestockKey;
      const quantities = new Map<string, number>();
      for (const item of items || []) {
        const id = String(item?._id || item?.product || item?.productId || '');
        const quantity = Math.floor(Number(item?.quantity));
        if (!ObjectId.isValid(id) || !Number.isFinite(quantity) || quantity <= 0) continue;
        quantities.set(id, (quantities.get(id) || 0) + quantity);
      }
      for (const [id, quantity] of quantities) {
        const product: any = await this.productModel.findOneAndUpdate({
          _id: id, stock: { $ne: null }, inventoryRestockKeys: { $ne: restockKey },
        }, { $inc: { stock: quantity }, $addToSet: { inventoryRestockKeys: restockKey } },
        { new: true }).select('sku stock').lean();
        if (!product) continue;
        try {
          await this.stockMovementModel.create({ product: id, sku: product.sku, qtyChange: quantity,
            stockAfter: product.stock, reason, referenceType: 'order', referenceId: orderId });
        } catch (_) { this.logger.warn(`Stock restored for order ${orderId}; movement log unavailable`); }
      }
      return true;
    } catch (_) {
      this.logger.error(`Stock restoration pending for order ${orderId}`);
      return false;
    }
  }

  private async restoreCustomerCancellationStock(order: any): Promise<void> {
    if (!order.customerCancelledAt || !order.stockDecremented || order.customerRestockCompletedAt) return;
    if (await this.restockProducts(String(order._id), order.orderedItems, 'cancel_restock')) {
      await this.orderModel.updateOne({ _id: order._id, customerCancelledAt: { $exists: true } },
        { $set: { stockRestocked: true, customerRestockCompletedAt: new Date() } });
    }
  }

  async reconcileCustomerCancellationStock(): Promise<void> {
    const orders = await this.orderModel.find({ customerCancelledAt: { $exists: true },
      stockDecremented: true, customerRestockCompletedAt: { $exists: false } }).limit(20).lean();
    for (const order of orders) await this.restoreCustomerCancellationStock(order);
  }

  async cancelVerifiedCustomerOrder(id: string, phone: string, reason = ''): Promise<ResponsePayload> {
    if (!/^[a-f0-9]{24}$/i.test(id)) throw new NotFoundException('অর্ডারটি পাওয়া যায়নি');
    const ownership = { _id: id, phoneNo: { $in: orderPhoneAliases(phone) } };
    const order: any = await this.orderModel.findOne(ownership).lean();
    if (!order) throw new NotFoundException('অর্ডারটি পাওয়া যায়নি');
    if (order.customerCancelledAt) {
      await this.restoreCustomerCancellationStock(order);
      return { success: true, message: 'অর্ডারটি ইতিমধ্যে বাতিল হয়েছে' };
    }
    const now = new Date();
    const cleanReason = String(reason || '').replace(/[\r\n]/g, ' ').trim().slice(0, 300);
    const cancelled: any = await this.orderModel.findOneAndUpdate({
      ...ownership, ...unbookedOrderFilter(), orderStatus: { $in: [1, 2, 3] },
      ...(order.updatedAt ? { updatedAt: order.updatedAt } : {}),
    }, { $set: {
      orderStatus: OrderStatus.CANCEL, customerCancelledAt: now, hasOrderTimeline: true,
      customerCancellationPhone: phone, customerCancellationReason: cleanReason,
      orderTimeline: { ...(order.orderTimeline || {}), canceled: { success: true, date: now, expectedDate: null } },
      adminNote: `${order.adminNote || ''}\nCustomer cancelled after phone verification: ${now.toISOString()}. ${cleanReason}`.trim(),
    } }, { new: true }).lean();
    if (!cancelled) {
      const latest: any = await this.orderModel.findOne(ownership).lean();
      if (latest?.customerCancelledAt) {
        await this.restoreCustomerCancellationStock(latest);
        return { success: true, message: 'অর্ডারটি ইতিমধ্যে বাতিল হয়েছে' };
      }
      throw new ConflictException('অর্ডারটির অবস্থা বদলেছে অথবা কুরিয়ার প্রক্রিয়া শুরু হয়েছে। আবার দেখুন বা সহায়তায় যোগাযোগ করুন');
    }
    await this.restoreCustomerCancellationStock(cancelled);
    return { success: true, message: 'আপনার অর্ডারটি বাতিল হয়েছে',
      data: { orderId: cancelled.orderId, refundReviewRequired: Boolean(cancelled.paymentStatus === 'paid' || (cancelled.paymentType && cancelled.paymentType !== 'cash_on_delivery')) } };
  }

  private async claimCourierBooking(id: string): Promise<any> {
    const order = await this.orderModel.findOneAndUpdate({
      _id: id, ...unbookedOrderFilter(), orderStatus: { $in: [1, 2, 3, 4, 8, 10] },
    }, { $set: { courierBookingStartedAt: new Date() } }, { new: true });
    // Keep this marker on uncertain failures: never send a cancelled order or blindly rebook a parcel.
    if (!order) throw new ConflictException('Order cancelled, already booked, or processing. Check its current status.');
    return order;
  }

  private normalizeOrderItems(items: any[]): any[] {
    if (!Array.isArray(items)) {
      return [];
    }

    return items
      .map((item) => this.normalizeOrderItem(item))
      .filter((item) => Boolean(item));
  }

  private async attachCostSnapshots(items: any[]): Promise<any[]> {
    if (!Array.isArray(items) || !items.length) return [];

    const ids = items
      .map((item) => item?._id || item?.product || item?.productId)
      .filter((id) => id && ObjectId.isValid(id));
    const products = ids.length
      ? await this.productModel
          .find({ _id: { $in: ids } })
          .select('_id costPrice')
          .maxTimeMS(5000)
          .lean()
      : [];
    const catalogCost = new Map(
      products.map((product: any) => [
        String(product._id),
        this.optionalNonNegativeNumber(product.costPrice),
      ]),
    );

    return items.map((item) => {
      const itemCost = this.optionalNonNegativeNumber(item?.costPriceAtOrder);
      const fallback = catalogCost.get(
        String(item?._id || item?.product || item?.productId || ''),
      );
      const costPriceAtOrder = itemCost ?? fallback;
      return costPriceAtOrder === undefined
        ? { ...item }
        : { ...item, costPriceAtOrder };
    });
  }

  private optionalNonNegativeNumber(value: any): number | undefined {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
  }

  private getProductUnitCostSnapshot(product: any): number | undefined {
    const directCost = this.optionalNonNegativeNumber(product?.costPrice);
    if (directCost !== undefined) return directCost;

    if (!Array.isArray(product?.products)) return undefined;
    let complete = true;
    const packageCost = product.products.reduce((sum: number, entry: any) => {
      const itemCost = this.optionalNonNegativeNumber(
        entry?.product?.costPrice,
      );
      if (itemCost === undefined) {
        complete = false;
        return sum;
      }
      return sum + itemCost * Math.max(1, Number(entry?.quantity) || 1);
    }, 0);
    return complete ? packageCost : undefined;
  }

  private normalizeAttribution(value: any): any {
    if (!value || typeof value !== 'object') return undefined;
    const text = (input: any, max = 500) => {
      if (input === undefined || input === null) return undefined;
      return String(input).trim().slice(0, max) || undefined;
    };
    const touch = (input: any) => {
      if (!input || typeof input !== 'object') return undefined;
      return {
        source: text(input.source, 120),
        medium: text(input.medium, 120),
        campaign: text(input.campaign, 200),
        campaignId: text(input.campaignId, 120),
        adSet: text(input.adSet, 200),
        adSetId: text(input.adSetId, 120),
        ad: text(input.ad, 200),
        adId: text(input.adId, 120),
        landingPage: text(input.landingPage),
        referrer: text(input.referrer),
        fbclid: text(input.fbclid, 300),
        ttclid: text(input.ttclid, 1000),
        gclid: text(input.gclid, 300),
        wbraid: text(input.wbraid, 300),
        gbraid: text(input.gbraid, 300),
        // Meta click/browser cookies, forwarded by the storefront snippet.
        // These are what make a server-side Purchase attributable at ad level,
        // so they must survive normalization.
        fbc: text(input.fbc, 300),
        fbp: text(input.fbp, 300),
        ttp: text(input.ttp, 300),
        capturedAt: input.capturedAt ? new Date(input.capturedAt) : undefined,
      };
    };
    return {
      anonymousId: text(value.anonymousId, 120),
      gaClientId: text(value.gaClientId, 120),
      gaSessionId: text(value.gaSessionId, 120),
      firstTouch: touch(value.firstTouch),
      lastTouch: touch(value.lastTouch),
      clientUserAgent: text(value.clientUserAgent, 500),
      clientIpAddress: text(value.clientIpAddress, 60),
    };
  }

  private normalizeOrderItem(item: any): any {
    const product = this.getOrderItemProduct(item);
    const productId = this.getOrderItemProductId(item, product);

    if (!productId) {
      this.logger.warn(
        `Skipping incomplete order item without product id: ${JSON.stringify(
          item,
        )}`,
      );
      return null;
    }

    const quantity = Math.max(
      1,
      this.toFiniteNumber(item?.quantity ?? item?.selectedQty ?? item?.qty, 1),
    );
    const salePrice = this.toFiniteNumber(
      item?.unitPrice ??
        item?.salePrice ??
        product?.salePrice ??
        product?.price ??
        product?.regularPrice,
      0,
    );
    const regularPrice = this.toFiniteNumber(
      item?.regularPrice ??
        item?.costPrice ??
        product?.regularPrice ??
        product?.price ??
        salePrice,
      salePrice,
    );
    const image = this.getOrderItemImage(item, product);

    return {
      _id: productId,
      name: item?.name ?? product?.name,
      nameEn: item?.nameEn ?? product?.nameEn,
      slug: item?.slug ?? product?.slug,
      image,
      author: this.normalizeOrderItemRef(item?.author ?? product?.author),
      category: this.normalizeOrderItemRef(item?.category ?? product?.category),
      subCategory: this.normalizeOrderItemRef(
        item?.subCategory ?? product?.subCategory,
      ),
      publisher: this.normalizeOrderItemRef(
        item?.publisher ?? product?.publisher,
      ),
      brand: this.normalizeOrderItemRef(item?.brand ?? product?.brand),
      regularPrice,
      unitPrice: salePrice,
      salePrice,
      costPriceAtOrder:
        this.optionalNonNegativeNumber(item?.costPriceAtOrder) ??
        this.optionalNonNegativeNumber(product?.costPrice),
      quantity,
      orderType: item?.orderType ?? 'regular',
      discountAmount: this.toFiniteNumber(item?.discountAmount, 0),
      discountType: item?.discountType ?? null,
      unit: item?.unit ?? product?.unit ?? null,
    };
  }

  private getOrderItemProduct(item: any): any {
    if (item?.product && typeof item.product === 'object') {
      return item.product;
    }
    if (item?.productId && typeof item.productId === 'object') {
      return item.productId;
    }
    if (item?.productData && typeof item.productData === 'object') {
      return item.productData;
    }
    return item || {};
  }

  private getOrderItemProductId(item: any, product: any): string | null {
    const candidates = [
      product?._id,
      product?.id,
      typeof item?.product === 'string' ? item.product : null,
      typeof item?.productId === 'string' ? item.productId : null,
      item?._id,
      item?.id,
    ];
    const id = candidates.find((candidate) => ObjectId.isValid(candidate));
    return id ? String(id) : null;
  }

  private getOrderItemImage(item: any, product: any): string | null {
    if (item?.image) {
      return item.image;
    }
    if (Array.isArray(item?.images) && item.images.length) {
      return item.images[0];
    }
    if (Array.isArray(product?.images) && product.images.length) {
      return product.images[0];
    }
    return product?.image ?? null;
  }

  private normalizeOrderItemRef(value: any): any {
    if (!value || typeof value !== 'object') {
      return undefined;
    }

    return {
      _id: ObjectId.isValid(value?._id) ? value._id : undefined,
      name: value?.name,
      slug: value?.slug,
    };
  }

  private toFiniteNumber(value: any, fallback = 0): number {
    const numberValue = Number(value);
    return Number.isFinite(numberValue) ? numberValue : fallback;
  }

  // Staff attribution is bookkeeping only: it never fails or blocks an order action.
  /**
   * The customer tapped a button on the WhatsApp order message: "অর্ডার কনফার্ম", "একই ডেলিভারি চার্জে আরও বই নিবো"
   * (template order_confirm_v2) or "পরিবর্তন চাই" (first template). Only from the order's own number.
   * Confirm only records customerConfirmation ("Customer confirmed" on the Orders page) for an open
   * order (Pending/Processing, not booked or cancelled); the status stays as it is, staff confirm
   * themselves (owner, 2026-11-13; it used to switch to Confirmed). That later staff confirm sends no
   * confirmation SMS: the customer already got the WhatsApp answer. "More books" / "change" mark the order for staff
   * (customerRequest) until it is booked with the courier. The answer decides the reply.
   */
  async handleWhatsappReply(reply: { action: 'confirm' | 'change' | 'more'; orderId: string; from: string; messageId?: string }): Promise<{ status: 'confirmed' | 'already' | 'change' | 'more' | 'closed' | 'unknown'; orderId?: string }> {
    const order: any = await this.orderModel.findById(reply.orderId).select('orderId phoneNo orderStatus customerCancelledAt courierData').lean();
    if (!order || WhatsappService.toWhatsappNumber(order.phoneNo) !== String(reply.from)) return { status: 'unknown' };
    const orderId = String(order.orderId || '');
    const status = Number(order.orderStatus);
    const OPEN = [OrderStatus.NONE, OrderStatus.PENDING, OrderStatus.PROCESSING];
    const booked = !!order.customerCancelledAt || !!order.courierData?.consignmentId;
    const by = { at: new Date(), via: 'whatsapp', messageId: reply.messageId };
    if (reply.action === 'change' || reply.action === 'more') {
      // Books can be added or changed until the order is booked (a confirmed order too).
      if (booked || ![...OPEN, OrderStatus.CONFIRM].includes(status)) return { status: 'closed', orderId };
      await this.orderModel.updateOne({ _id: order._id }, { $set: { customerRequest: { kind: reply.action, ...by } } });
      return { status: reply.action, orderId };
    }
    if (booked || !OPEN.includes(status)) {
      const moving = [OrderStatus.CONFIRM, OrderStatus.SHIPPING, OrderStatus.DELIVERED, OrderStatus.Courier].includes(status);
      return { status: moving ? 'already' : 'closed', orderId };
    }
    // One tap confirms; a second tap (or a staff confirm in between) only gets "already confirmed".
    const claim = await this.orderModel.updateOne(
      { _id: order._id, orderStatus: { $in: OPEN }, 'customerConfirmation.status': { $ne: 'confirmed' } },
      { $set: { customerConfirmation: { status: 'confirmed', ...by } } },
    );
    if (!claim.modifiedCount) return { status: 'already', orderId };
    return { status: 'confirmed', orderId };
  }

  /**
   * Books the customer picked from the WhatsApp book list, or the undo of such an add (owner,
   * 2026-12-29). Only from the order's own number and only until the order is booked. Every write
   * carries its own conditions, so a repeated webhook, two quick messages or a booking in the same
   * second can never add a book twice or change a parcel that is on its way.
   */
  async changeWhatsappBooks(request: WhatsappBooksRequest): Promise<WhatsappBooksResult> {
    if (!ObjectId.isValid(request.order)) return { status: 'staff' };
    const order: any = await this.orderModel
      .findById(request.order)
      .select('orderId phoneNo orderStatus customerCancelledAt courierBookingStartedAt courierData courierLink paymentType paymentStatus paidAmount orderedItems grandTotal whatsappAdds')
      .lean();
    if (!order || WhatsappService.toWhatsappNumber(order.phoneNo) !== String(request.from)) return { status: 'staff' };
    const orderId = String(order.orderId || '');
    const open: any = { _id: order._id, orderStatus: { $in: WHATSAPP_BOOK_STATUSES }, ...unbookedOrderFilter() };
    if (!(await this.orderModel.exists(open))) return { status: 'closed', orderId };
    // Money already paid or on its way for the old total: staff settle the difference.
    if (order.paymentType === 'online_payment' || order.paymentStatus === 'paid' || Number(order.paidAmount) > 0) {
      return { status: 'staff', orderId };
    }
    return request.undo
      ? this.undoWhatsappBooks(order, open, request.undo)
      : this.addWhatsappBooks(order, open, request);
  }

  private async addWhatsappBooks(order: any, open: any, request: WhatsappBooksRequest): Promise<WhatsappBooksResult> {
    const orderId = String(order.orderId || '');
    if (request.messageId && (order.whatsappAdds || []).some((add: any) => add.messageId === request.messageId)) {
      return { status: 'repeat', orderId };
    }
    const inOrder = new Set((order.orderedItems || []).map((item: any) => String(item?._id)));
    const wanted = (request.books || []).filter((book) => ObjectId.isValid(book._id));
    const had = wanted.filter((book) => inOrder.has(String(book._id))).map((book) => book.name);
    const fresh = wanted.filter((book) => !inOrder.has(String(book._id)));
    if (!fresh.length) return had.length ? { status: 'already', orderId, names: had } : { status: 'staff', orderId };

    const products: any[] = await this.productModel
      .find({ _id: { $in: fresh.map((book) => book._id) }, status: 'publish' })
      .select('name nameEn slug images category author publisher subCategory brand salePrice costPrice discountType discountAmount trackQuantity quantity hasVariations')
      .lean();
    const lines = fresh.map((book) => {
      const product = products.find((item) => String(item._id) === String(book._id));
      const price = WhatsappService.shopPrice(product);
      // Not for sale just now (or a choice of versions): staff tell the customer.
      if (!product || !(price > 0) || WhatsappService.soldOut(product) || product.hasVariations) return null;
      const named = (value: any) => ({ _id: value?._id, name: value?.name, slug: value?.slug });
      return {
        _id: product._id,
        name: product.name,
        nameEn: product.nameEn,
        slug: product.slug,
        image: product.images?.[0] || null,
        category: named(product.category),
        author: named(product.author),
        publisher: named(product.publisher),
        subCategory: named(product.subCategory),
        brand: named(product.brand),
        discountType: product.discountType,
        discountAmount: product.discountAmount,
        regularPrice: Math.floor(Number(product.salePrice)),
        unitPrice: price,
        salePrice: price,
        costPriceAtOrder: this.getProductUnitCostSnapshot(product),
        quantity: book.quantity,
        orderType: 'regular',
      };
    });
    if (lines.some((line) => !line)) return { status: 'staff', orderId };

    const id = crypto.randomBytes(6).toString('hex');
    const { regular, price } = this.whatsappBookSums(lines);
    const updated: any = await this.orderModel.findOneAndUpdate(
      {
        ...open,
        'orderedItems._id': { $nin: lines.map((line) => line._id) },
        ...(request.messageId ? { 'whatsappAdds.messageId': { $ne: request.messageId } } : {}),
      },
      {
        $push: {
          orderedItems: { $each: lines },
          whatsappAdds: {
            id,
            at: new Date(),
            messageId: request.messageId,
            items: lines.map((line) => ({ _id: line._id, name: line.name, quantity: line.quantity, price: line.salePrice, regularPrice: line.regularPrice })),
          },
        },
        // The delivery charge stays as it is: that is what the message promises.
        $inc: { subTotal: regular, discount: regular - price, grandTotal: price },
      } as any,
      { new: true },
    ).lean();
    if (!updated) {
      // Booked, or changed by another message, in between.
      if (!(await this.orderModel.exists(open))) return { status: 'closed', orderId };
      const now: any = await this.orderModel.findById(order._id).select('whatsappAdds').lean();
      const repeat = (now?.whatsappAdds || []).some((add: any) => add.messageId === request.messageId);
      return repeat ? { status: 'repeat', orderId } : { status: 'already', orderId, names: fresh.map((book) => book.name) };
    }
    await this.orderModel.updateOne(
      { _id: order._id, 'customerRequest.kind': 'more', 'customerRequest.doneAt': { $exists: false } },
      { $set: { 'customerRequest.doneAt': new Date(), 'customerRequest.doneBy': 'Automatic (WhatsApp)' } },
    );
    await this.whatsappBooksBookkeeping(updated, [], lines);
    return { status: 'added', orderId, id, total: Math.round(Number(updated.grandTotal) || 0), names: lines.map(WHATSAPP_BOOK_LINE), had };
  }

  private async undoWhatsappBooks(order: any, open: any, id: string): Promise<WhatsappBooksResult> {
    const orderId = String(order.orderId || '');
    const add = (order.whatsappAdds || []).find((item: any) => item.id === id);
    if (!add) return { status: 'staff', orderId };
    if (add.undoneAt) return { status: 'repeat', orderId };
    // Staff changed one of these lines since: they sort it out with the customer.
    const lines = (add.items || []).map((item: any) =>
      (order.orderedItems || []).find((line: any) =>
        String(line._id) === String(item._id) && Number(line.quantity) === Number(item.quantity) && Number(line.salePrice) === Number(item.price)));
    if (!lines.length || lines.some((line: any) => !line) || order.orderedItems.length <= lines.length) return { status: 'staff', orderId };
    const { regular, price } = this.whatsappBookSums(add.items.map((item: any) => ({ ...item, salePrice: item.price })));
    const updated: any = await this.orderModel.findOneAndUpdate(
      {
        ...open,
        whatsappAdds: { $elemMatch: { id, undoneAt: { $exists: false } } },
        orderedItems: {
          $all: add.items.map((item: any) => ({ $elemMatch: { _id: item._id, quantity: item.quantity, salePrice: item.price } })),
        },
      },
      {
        $pull: { orderedItems: { _id: { $in: add.items.map((item: any) => item._id) } } },
        $inc: { subTotal: -regular, discount: price - regular, grandTotal: -price },
        $set: { 'whatsappAdds.$[add].undoneAt': new Date() },
      } as any,
      { new: true, arrayFilters: [{ 'add.id': id }] },
    ).lean();
    if (!updated) {
      if (!(await this.orderModel.exists(open))) return { status: 'closed', orderId };
      const now: any = await this.orderModel.findById(order._id).select('whatsappAdds').lean();
      return { status: (now?.whatsappAdds || []).some((item: any) => item.id === id && item.undoneAt) ? 'repeat' : 'staff', orderId };
    }
    await this.whatsappBooksBookkeeping(updated, lines, []);
    return { status: 'undone', orderId, total: Math.round(Number(updated.grandTotal) || 0), names: add.items.map(WHATSAPP_BOOK_LINE) };
  }

  private whatsappBookSums(lines: any[]): { regular: number; price: number } {
    return lines.reduce(
      (sum, line) => ({
        regular: sum.regular + Number(line.regularPrice) * Number(line.quantity),
        price: sum.price + Number(line.salePrice) * Number(line.quantity),
      }),
      { regular: 0, price: 0 },
    );
  }

  /** Stock already taken for this order follows the change; staff get no points for books they did not add. */
  private async whatsappBooksBookkeeping(order: any, removed: any[], added: any[]): Promise<void> {
    if (order.stockDecremented === true && !order.stockRestocked) {
      await this.reconcileEditedOrderStock(String(order._id), removed, added, { name: 'WhatsApp (customer)' } as any);
    }
    const copies = (lines: any[]) => lines.reduce((sum, line) => sum + Number(line.quantity), 0);
    await this.orderModel.updateOne(
      { _id: order._id, 'staffCredit.items.base': { $type: 'number' } },
      { $inc: { 'staffCredit.items.base': copies(added) - copies(removed) } },
    );
  }

  /**
   * An order page opened before the customer added a book still shows the old list; saving it would
   * silently drop the book. The first such save is refused with the reason, the next one counts.
   */
  private async guardWhatsappBooks(order: any, items: any): Promise<void> {
    if (!Array.isArray(items)) return;
    const kept = new Set(items.map((item) => String(item?._id || item?.product || item?.productId || '')));
    const has = new Set((order.orderedItems || []).map((item: any) => String(item?._id)));
    const lost = (order.whatsappAdds || []).filter((add: any) =>
      !add.undoneAt && !add.warnedAt && new Date(add.at).getTime() > Date.now() - WHATSAPP_BOOK_GUARD_MS &&
      (add.items || []).some((item: any) => has.has(String(item._id)) && !kept.has(String(item._id))));
    if (!lost.length) return;
    await this.orderModel.updateOne(
      { _id: order._id },
      { $set: { 'whatsappAdds.$[add].warnedAt': new Date() } },
      { arrayFilters: [{ 'add.id': { $in: lost.map((add: any) => add.id) } }] },
    );
    const names = lost.flatMap((add: any) => add.items.map((item: any) => item.name)).join(', ');
    throw new ConflictException(
      `The customer added a book on WhatsApp: ${names}. Reload the order to see it. To save without it, press save again.`,
    );
  }

  /**
   * Added by staff (Orders page, Customer Manager, Incomplete Orders): the customer already agreed
   * the order with staff, so no WhatsApp order message and the SMS goes out as before (owner, 2026-11-10).
   */
  private staffAddedOrder(order: any): boolean {
    return ['admin', 'incomplete'].includes(String(order?.orderOrigin || '')) || !!order?.manualOrderSource;
  }

  /** True when the order SMS now waits for the WhatsApp message (WhatsappService.holdOrderSms). */
  private async holdOrderSmsForWhatsapp(order: any): Promise<boolean> {
    if (!this.whatsappService || this.staffAddedOrder(order)) return false;
    try {
      return await this.whatsappService.holdOrderSms(order);
    } catch (error) {
      this.logger.warn(`WhatsApp SMS hold failed for order ${order?.orderId}: ${error?.message || error}`);
      return false;
    }
  }

  /** True when the WhatsApp order message waits for the customer's SMS code (WhatsappService.holdOrderMessage). */
  private async holdWhatsappForOtp(order: any): Promise<boolean> {
    if (!this.whatsappService) return false;
    try {
      return await this.whatsappService.holdOrderMessage(order);
    } catch (error) {
      this.logger.warn(`WhatsApp hold failed for order ${order?.orderId}: ${error?.message || error}`);
      return false;
    }
  }

  /** The WhatsApp order message was not delivered in time: send the order SMS that was held back. */
  private async sendHeldOrderSms(orderId: string): Promise<void> {
    const order: any = await this.orderModel.findById(orderId).select('orderId phoneNo').lean();
    if (order) await this.sendOrderPlacedNotifications(order, { email: false });
  }

  /** WhatsApp order message (shared/whatsapp); never holds up or fails the order flow. */
  private notifyWhatsapp(kind: 'order_placed' | 'order_shipped', order: any, courierData?: any): void {
    if (!this.whatsappService || !order) return;
    this.whatsappService.notifyOrder(kind, order, courierData).catch((error) =>
      this.logger.warn(`WhatsApp ${kind} failed for order ${order?.orderId}: ${error?.message || error}`),
    );
  }

  private async trackStaff(
    task: (staff: StaffActivityService) => Promise<any>,
  ): Promise<void> {
    if (!this.staffActivityService) return;
    try {
      await task(this.staffActivityService);
    } catch (error) {
      this.logger.warn(`Staff attribution failed: ${error?.message || error}`);
    }
  }

  /** Verified admin from a guarded route, or from an optional admin token. */
  private async staffActor(admin?: any, token?: string): Promise<any> {
    let actor = null;
    await this.trackStaff(async (staff) => {
      actor = admin
        ? await staff.resolveActor(admin)
        : await staff.actorFromToken(token);
    });
    return actor;
  }

  /** Attribution fields are server-owned; never accept them from a request body. */
  private stripStaffStamps<T>(data: T): T {
    if (data && typeof data === 'object') {
      for (const key of ['adminNoteBy', 'adminNotes', 'courierSentBy', 'convertedBy', 'staffCredit', 'whatsappAdds', 'customerConfirmation']) {
        delete (data as any)[key];
      }
    }
    return data;
  }

  private async markIncompleteOrderConverted(
    incompleteOrderId: string,
    orderId: string,
  ): Promise<void> {
    if (!ObjectId.isValid(incompleteOrderId)) {
      this.logger.warn(`Invalid incomplete order id: ${incompleteOrderId}`);
      return;
    }

    await this.incompleteOrderModel.findByIdAndUpdate(incompleteOrderId, {
      $set: {
        status: 'converted',
        orderId,
      },
    });
  }

  private async cleanupIncompleteOrdersForPlacedOrder(
    saveData: any,
    exceptIncompleteOrderId?: string,
  ): Promise<void> {
    if (!saveData?.phoneNo) {
      return;
    }

    // A real order now exists for this phone, so any abandoned checkout for it
    // is no longer abandoned — DELETE it (it should not appear on the incomplete
    // page at all). The single record that was converted from the incomplete
    // page (exceptIncompleteOrderId) is kept and marked 'converted' separately.
    const createdAt = saveData.createdAt || new Date();
    const match: any = {
      phoneNo: saveData.phoneNo,
      createdAt: { $lte: createdAt },
    };
    if (exceptIncompleteOrderId && ObjectId.isValid(exceptIncompleteOrderId)) {
      match._id = { $ne: new ObjectId(exceptIncompleteOrderId) };
    }
    await this.incompleteOrderModel.deleteMany(match);
  }

  async addOrderByUser(
    addOrderDto: AddOrderDto,
    user: User,
    req?: any,
  ): Promise<ResponsePayload> {
    // Add user ID on order dto
    if (user) {
      addOrderDto.user = user._id;
    }
    return this.addOrder(addOrderDto, req);
  }

  async addOrderByAnonymous(
    addOrderDto: AddOrderDto,
    req?: any,
  ): Promise<ResponsePayload> {
    // Add user ID on order dto
    // if (user) {
    //   addOrderDto.user = user._id;
    // }
    return this.addOrder(addOrderDto, req);
  }

  async updateDate(): Promise<ResponsePayload> {
    try {
      const data = await this.orderModel.find();

      if (data) {
        data.forEach(async (f) => {
          const date = this.utilsService.getDateString(f.preferredDate);
          // console.log('updateDate', date);
          await this.orderModel.findByIdAndUpdate(f._id, {
            $set: { preferredDateString: date },
            // $unset: {preferredDate: ''}
          });
        });
      }

      return {
        success: true,
        message: 'Date updated successfully!',
        data: null,
      };
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  async checkFraudSpy(phoneNo: string): Promise<ResponsePayload> {
    try {
      const fraudData = await this.courierService.checkFraudOrder(phoneNo);
      return {
        success: true,
        message: 'Fraud check completed',
        data: fraudData,
      };
    } catch (err) {
      this.logger.error('Fraud check failed: ' + err.message);
      throw new InternalServerErrorException(err.message);
    }
  }

  async getRepeatCustomers(): Promise<ResponsePayload> {
    try {
      const data = await this.orderModel.aggregate([
        { $group: { _id: '$phoneNo', count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 }, _id: { $nin: [null, ''] } } },
        { $project: { _id: 0, phoneNo: '$_id', count: 1 } },
      ]);
      return { success: true, message: 'Success', data } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  /**
   * getRecentBuyersByProduct
   * Public, privacy-capped feed for the product-page social-proof ticker.
   * Returns ONLY first name + purchase time of recent buyers of a product.
   * No full name, phone, email, or address is ever exposed.
   */
  async getRecentBuyersByProduct(slug: string): Promise<ResponsePayload> {
    try {
      if (!slug) {
        return {
          success: true,
          message: 'No slug',
          data: [],
        } as ResponsePayload;
      }

      // Serve from cache when fresh — protects DB under high pageview volume.
      const cached = recentBuyersCache.get(slug);
      if (cached && Date.now() - cached.at < RECENT_BUYERS_TTL_MS) {
        return {
          success: true,
          message: 'Success',
          data: cached.data,
        } as ResponsePayload;
      }

      const limit = 12;
      const orders = await this.orderModel
        .find({ 'orderedItems.slug': slug }, { name: 1, createdAt: 1 })
        .sort({ createdAt: -1 })
        .limit(limit)
        .maxTimeMS(2000) // abort a runaway query instead of piling up connections
        .lean();

      const data = (orders || [])
        .map((o: any) => {
          const firstName = (o?.name || '').toString().trim().split(/\s+/)[0];
          if (!firstName) return null;
          return { firstName, purchasedAt: o?.createdAt ?? null };
        })
        .filter(Boolean);

      recentBuyersCache.set(slug, { at: Date.now(), data });
      return { success: true, message: 'Success', data } as ResponsePayload;
    } catch (err) {
      // Public, non-critical feed. Never 500 a product page over it — degrade
      // to an empty list (the ticker then shows the urgency line only).
      this.logger.warn('getRecentBuyersByProduct failed: ' + err.message);
      return { success: true, message: 'Success', data: [] } as ResponsePayload;
    }
  }

  private async buildInvoicePayload(fOrderData: any) {
    const fShopInfo = await this.shopInformationModel.findOne({});

    return {
      _id: fOrderData._id,
      shopLogo: fShopInfo?.navLogo,
      signatureImage: null,
      shopName: fShopInfo?.siteName,
      shopPhoneNo: fShopInfo?.phones?.length
        ? fShopInfo?.phones[0]?.value
        : '-',
      shopWhatsappNo: fShopInfo?.phones?.length
        ? fShopInfo?.phones[0]?.value
        : '-',
      shopAddress: fShopInfo?.addresses?.length
        ? fShopInfo?.addresses[0]?.value
        : '-',
      shopEmail: fShopInfo?.emails?.length ? fShopInfo?.emails[0]?.value : '-',
      orderId: fOrderData.orderId,
      customerId: null,
      name: fOrderData.name,
      phoneNo: fOrderData.phoneNo,
      address: fOrderData.addresses,
      additionalDiscount: fOrderData.additionalDiscount,
      division: fOrderData.division?.name,
      area: fOrderData.area?.name,
      shippingAddress: fOrderData.shippingAddress,
      date: fOrderData?.checkoutDate,
      paymentStatus: fOrderData?.paymentStatus,
      subTotal: fOrderData.subTotal,
      discount: fOrderData.discount,
      deliveryCharge: fOrderData.deliveryCharge,
      giftWrapCharge: fOrderData.giftWrapCharge || 0,
      weightBasedDeliveryCharge: fOrderData.weightBasedDeliveryCharge || 0,
      grandTotal: fOrderData.grandTotal,
      items: fOrderData.orderedItems,
      couponDiscount: fOrderData.couponDiscount,
      deliveryNote: fOrderData.deliveryNote,
      paymentType: fOrderData.paymentType,
      paidAmount: fOrderData.paidAmount,
      advancePaymentStatus: fOrderData.advancePaymentStatus,
      advancePayment: fOrderData.advancePayment,
      trackingId: fOrderData.trackingId ?? null,
      customerNotes: fOrderData.customerNotes ?? null,
    };
  }

  async generateInvoicesByIds(ids: string[]): Promise<ResponsePayload> {
    try {
      const objectIds = ids.map((id) => new Types.ObjectId(id));
      const orders = await this.orderModel.find({ _id: { $in: objectIds } });

      // না পাওয়া গেলে খালি
      if (!orders?.length) {
        return { success: true, message: 'No orders found', data: [] };
      }

      // payloads
      const payloads = [];
      for (const order of orders) {
        const plain = JSON.parse(JSON.stringify(order));
        const invoice = await this.buildInvoicePayload(plain);
        payloads.push(invoice);
      }

      return {
        success: true,
        message: 'Success',
        data: payloads,
      } as ResponsePayload;
    } catch (err) {
      console.log(err);
      throw new InternalServerErrorException(err.message);
    }
  }

  /**
   * Invoice Methods
   * generateInvoiceById()
   */

  async generateInvoiceById(
    shop: string,
    id: string,
  ): Promise<ResponsePayload> {
    try {
      const fShopInfo = await this.shopInformationModel.findOne({
        shop: shop,
      });

      const fOrderData = JSON.parse(
        JSON.stringify(await this.orderModel.findById(id)),
      );

      const invoiceData = {
        _id: fOrderData._id,
        shopLogo: fShopInfo.navLogo,
        signatureImage: null,
        shopName: fShopInfo.siteName,
        shopPhoneNo: fShopInfo.phones.length ? fShopInfo.phones[0].value : '-',
        shopWhatsappNo: fShopInfo.phones.length
          ? fShopInfo.phones[0].value
          : '-',
        shopAddress: fShopInfo.addresses.length
          ? fShopInfo.addresses[0].value
          : '-',
        shopEmail: fShopInfo.emails.length ? fShopInfo.emails[0].value : '-',
        orderId: fOrderData.orderId,
        customerId: null,
        name: fOrderData.name,
        phoneNo: fOrderData.phoneNo,
        sku: fOrderData.sku,
        address: fOrderData.addresses,
        additionalDiscount: fOrderData.additionalDiscount,
        shippingAddress: fOrderData.shippingAddress,
        date: fOrderData?.checkoutDate,
        paymentStatus: fOrderData?.paymentStatus,
        subTotal: fOrderData.subTotal,
        discount: fOrderData.discount,
        deliveryCharge: fOrderData.deliveryCharge,
        giftWrapCharge: fOrderData.giftWrapCharge || 0,
        weightBasedDeliveryCharge: fOrderData.weightBasedDeliveryCharge || 0,
        grandTotal: fOrderData.grandTotal,
        items: fOrderData.orderedItems.map((item) => ({
          ...item,
          sku: item.variation?.sku ?? item.sku ?? null,
        })),
        couponDiscount: fOrderData.couponDiscount,
        deliveryNote: fOrderData.deliveryNote,
        paymentType: fOrderData.paymentType,
        paidAmount: fOrderData.paidAmount,
        advancePaymentStatus: fOrderData.advancePaymentStatus,
        advancePayment: fOrderData?.advancePayment,
        postCode: fOrderData?.postCode,
        trackingId: fOrderData?.courierData
          ? fOrderData.courierData.providerName === 'Pathao Courier'
            ? (fOrderData.courierData.consignmentId ??
              fOrderData.courierData.trackingId ??
              null)
            : (fOrderData.courierData.consignmentId ??
              fOrderData.courierData.trackingId ??
              null)
          : null,
        providerName: fOrderData?.courierData?.providerName ?? null,
      };

      return {
        success: true,
        message: 'Success',
        data: invoiceData,
      } as ResponsePayload;
    } catch (err) {
      console.log(err);
      throw new InternalServerErrorException(err.message);
    }
  }

  /**
   * Public, and order numbers can be counted through: new orders only, without the customer's
   * details or the _id that opens the full order.
   */
  async getOrderByOrderId(orderId: string): Promise<ResponsePayload> {
    try {
      const data = await this.orderModel
        .findOne({
          orderId: String(orderId),
          createdAt: { $gte: new Date(Date.now() - 60 * 60 * 1000) },
        })
        .select('orderId orderedItems grandTotal -_id');
      return {
        success: true,
        message: 'Success! Order fetch successfully.',
        data,
      } as ResponsePayload;
    } catch (err) {
      console.log(err);
      throw new InternalServerErrorException(err.message);
    }
  }

  async insertManyOrder(
    addOrdersDto: AddOrderDto[],
    optionOrderDto: OptionOrderDto,
  ): Promise<ResponsePayload> {
    const { deleteMany } = optionOrderDto;
    if (deleteMany) {
      await this.orderModel.deleteMany({});
    }
    const mData = await Promise.all(
      addOrdersDto.map(async (m: any) => {
        return {
          ...m,
          orderedItems: await this.attachCostSnapshots(m.orderedItems || []),
          attribution: this.normalizeAttribution(m.attribution),
          orderOrigin:
            m.orderOrigin ||
            (String(m.orderFrom || '').toLowerCase() === 'website'
              ? 'website'
              : 'admin'),
          ...{
            slug: this.utilsService.transformToSlug(m.name),
          },
        };
      }),
    );
    try {
      const saveData = await this.orderModel.insertMany(mData);
      return {
        success: true,
        message: `${
          saveData && saveData.length ? saveData.length : 0
        }  Data Added Success`,
      } as ResponsePayload;
    } catch (error) {
      // console.log(error);
      if (error?.code && error?.code?.toString() === ErrorCodes?.UNIQUE_FIELD) {
        throw new ConflictException('Slug Must be Unique');
      } else {
        throw new InternalServerErrorException(error?.message);
      }
    }
  }

  /**
   * getAllOrders
   * getOrderById
   */
  private async getPublicationOrderFilter(publisherId: string) {
    if (!/^[a-f\d]{24}$/i.test(publisherId)) {
      throw new BadRequestException('Invalid publication');
    }
    const publisher = new ObjectId(publisherId);
    const products = await this.productModel
      .find({ 'publisher._id': publisher })
      .select('_id')
      .lean();
    const productIds = products.map((product) => product._id);
    const packages = productIds.length
      ? await this.specialPackageModel
          .find({ 'products.product': { $in: productIds } })
          .select('_id')
          .lean()
      : [];
    const itemIds = [...productIds, ...packages.map((item) => item._id)];
    // Keep historical snapshots, even when a book is no longer in the catalogue.
    return {
      $or: [
        { 'orderedItems.publisher._id': { $in: [publisher, publisherId] } },
        { 'orderedItems._id': { $in: [...itemIds, ...itemIds.map(String)] } },
      ],
    };
  }

  async getAllOrders(
    filterOrderDto: FilterAndPaginationOrderDto,
    searchQuery?: string,
  ): Promise<ResponsePayload> {
    const { filter } = filterOrderDto;
    const { pagination } = filterOrderDto;
    const { sort } = filterOrderDto;
    const { select } = filterOrderDto;

    // Calculations
    const aggregateStagesCalculation = [];
    // Essential Variables
    const aggregateStages = [];
    let mFilter = {};
    let mSort = {};
    let mSelect = {};
    let mPagination = {};

    // Match
    if (filter) {
      mFilter = { ...mFilter, ...filter };
    }

    // Coerce YYYY-MM-DD string date filters to Date objects (timestamps: true stores Date)
    const mf = mFilter as any;
    const coerceDate = (dateStr: string, endOfDay: boolean): Date => {
      const iso = endOfDay
        ? dateStr + 'T23:59:59.999+06:00'
        : dateStr + 'T00:00:00.000+06:00';
      return new Date(iso);
    };
    if (mf.createdAt && typeof mf.createdAt === 'object') {
      if (mf.createdAt.$gte && typeof mf.createdAt.$gte === 'string')
        mf.createdAt.$gte = coerceDate(mf.createdAt.$gte, false);
      if (mf.createdAt.$lte && typeof mf.createdAt.$lte === 'string')
        mf.createdAt.$lte = coerceDate(mf.createdAt.$lte, true);
    }

    if (searchQuery) {
      // The whole parcel ID or tracking code, as scanned from the courier label.
      const parcelCode = String(searchQuery).trim();
      mFilter = {
        $and: [
          mFilter,
          {
            $or: [
              { orderId: { $regex: searchQuery, $options: 'i' } },
              { phoneNo: { $regex: searchQuery, $options: 'i' } },
              { name: { $regex: searchQuery, $options: 'i' } },
              { 'courierData.consignmentId': parcelCode },
              {
                'courierData.trackingId': {
                  $regex: '^' + parcelCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$',
                  $options: 'i',
                },
              },
            ],
          },
        ],
      };
    }
    if (filterOrderDto.publisherId) {
      mFilter = {
        $and: [mFilter, await this.getPublicationOrderFilter(filterOrderDto.publisherId)],
      };
    }
    // Sort
    if (sort) {
      mSort = sort;
    } else {
      mSort = { createdAt: -1 };
    }

    // Select
    if (select) {
      mSelect = { ...select };
    } else {
      mSelect = { name: 1 };
    }

    // Finalize
    if (Object.keys(mFilter).length) {
      aggregateStages.push({ $match: mFilter });
      const group = {
        $group: {
          _id: null,
          grandTotal: { $sum: '$grandTotal' },
          // totalPaid: { $sum: '$paidAmount' },
          // totalDiscount: { $sum: '$discount' },
        },
      };
      aggregateStagesCalculation.push({ $match: mFilter });
      aggregateStagesCalculation.push(group);
    } else {
      const group = {
        $group: {
          _id: null,
          grandTotal: { $sum: '$grandTotal' },
          // totalPaid: { $sum: '$paidAmount' },
          // totalDiscount: { $sum: '$discount' },
        },
      };
      aggregateStagesCalculation.push(group);
    }

    if (Object.keys(mSort).length) {
      aggregateStages.push({ $sort: mSort });
    }

    if (!pagination) {
      aggregateStages.push({ $project: mSelect });
    }

    // Pagination
    if (pagination) {
      if (Object.keys(mSelect).length) {
        mPagination = {
          $facet: {
            metadata: [{ $count: 'total' }],
            data: [
              {
                $skip: pagination.pageSize * pagination.currentPage,
              } /* IF PAGE START FROM 0 OR (pagination.currentPage - 1) IF PAGE 1*/,
              { $limit: pagination.pageSize },
              { $project: mSelect },
            ],
          },
        };
      } else {
        mPagination = {
          $facet: {
            metadata: [{ $count: 'total' }],
            data: [
              {
                $skip: pagination.pageSize * pagination.currentPage,
              } /* IF PAGE START FROM 0 OR (pagination.currentPage - 1) IF PAGE 1*/,
              { $limit: pagination.pageSize },
            ],
          },
        };
      }

      aggregateStages.push(mPagination);

      aggregateStages.push({
        $project: {
          data: 1,
          count: { $arrayElemAt: ['$metadata.total', 0] },
        },
      });
    }

    try {
      const dataAggregates = await this.orderModel.aggregate(aggregateStages);
      const calculateAggregates = await this.orderModel.aggregate(
        aggregateStagesCalculation,
      );
      if (pagination) {
        return {
          ...{ ...dataAggregates[0] },
          ...{
            calculation: calculateAggregates[0],
            success: true,
            message: 'Success',
          },
        } as ResponsePayload;
      } else {
        return {
          data: dataAggregates,
          //
          success: true,
          message: 'Success',
          count: dataAggregates.length,
        } as ResponsePayload;
      }
    } catch (err) {
      this.logger.error(err);
      if (
        err?.code &&
        err?.code?.toString() === ErrorCodes?.PROJECTION_MISMATCH
      ) {
        throw new BadRequestException('Error! Projection mismatch');
      } else {
        throw new InternalServerErrorException();
      }
    }
  }

  async getCustomerBundleInsights(): Promise<ResponsePayload> {
    const cleanPhone = (input: any) =>
      [' ', '-', '+', '(', ')'].reduce<any>(
        (value, find) => ({
          $replaceAll: { input: value, find, replacement: '' },
        }),
        { $ifNull: [input, ''] },
      );

    const [data] = await this.orderModel.aggregate([
      {
        $match: {
          orderStatus: {
            $nin: [
              OrderStatus.CANCEL,
              OrderStatus.REFUND,
              OrderStatus.RETURN,
              OrderStatus.HOLD,
            ],
          },
        },
      },
      { $set: { cleanedPhone: cleanPhone('$phoneNo') } },
      {
        $set: {
          normalizedPhone: {
            $cond: [
              {
                $and: [
                  { $eq: [{ $strLenCP: '$cleanedPhone' }, 13] },
                  { $eq: [{ $substrCP: ['$cleanedPhone', 0, 2] }, '88'] },
                ],
              },
              { $substrCP: ['$cleanedPhone', 2, 11] },
              '$cleanedPhone',
            ],
          },
          products: {
            $filter: {
              input: { $ifNull: ['$orderedItems', []] },
              as: 'item',
              cond: {
                $and: [
                  { $ne: ['$$item.isGift', true] },
                  { $ne: ['$$item._id', null] },
                ],
              },
            },
          },
        },
      },
      {
        $facet: {
          repeatCustomers: [
            { $match: { normalizedPhone: { $ne: '' } } },
            { $sort: { createdAt: -1 } },
            {
              $group: {
                _id: '$normalizedPhone',
                name: { $first: '$name' },
                orderCount: { $sum: 1 },
                itemCount: {
                  $sum: {
                    $sum: {
                      $map: {
                        input: '$products',
                        as: 'item',
                        in: { $ifNull: ['$$item.quantity', 1] },
                      },
                    },
                  },
                },
                totalSpent: { $sum: { $ifNull: ['$grandTotal', 0] } },
                lastOrderAt: { $max: '$createdAt' },
              },
            },
            { $match: { orderCount: { $gte: 2 } } },
            { $sort: { orderCount: -1, totalSpent: -1 } },
            {
              $project: {
                _id: 0,
                phoneNo: '$_id',
                name: 1,
                orderCount: 1,
                itemCount: 1,
                totalSpent: 1,
                lastOrderAt: 1,
              },
            },
          ],
          multiItemOrders: [
            { $match: { 'products.1': { $exists: true } } },
            {
              $project: {
                _id: 0,
                orderId: 1,
                createdAt: 1,
                products: {
                  $map: {
                    input: '$products',
                    as: 'item',
                    in: {
                      id: { $toString: '$$item._id' },
                      name: { $ifNull: ['$$item.name', '$$item.nameEn'] },
                    },
                  },
                },
              },
            },
          ],
        },
      },
    ]);

    type BundleProduct = { id: string; name: string };
    type BundleResult = {
      products: BundleProduct[];
      orderCount: number;
      recentOrderCount: number;
      lastOrderAt: Date;
    };

    const normalizedOrders = (data?.multiItemOrders || [])
      .map((order: any) => {
        const products = new Map<string, BundleProduct>();
        (order.products || []).forEach((product: BundleProduct) => {
          if (product.id) {
            products.set(product.id, {
              id: product.id,
              name: product.name || 'Unknown book',
            });
          }
        });
        return {
          orderId: order.orderId,
          createdAt: order.createdAt,
          products: Array.from(products.values()).sort((a, b) =>
            a.id.localeCompare(b.id),
          ),
        };
      })
      .filter((order: any) => order.products.length > 1);

    const fullPackages = new Map<string, BundleResult>();
    const recommendations = new Map<string, BundleResult>();
    const recommendationWindowDays = 90;
    const recentCutoff = Date.now() - recommendationWindowDays * 24 * 60 * 60 * 1000;
    const newerDate = (next: Date, current: Date) =>
      new Date(next).getTime() > new Date(current).getTime() ? next : current;

    normalizedOrders.forEach((order: any) => {
      const isRecent = new Date(order.createdAt).getTime() >= recentCutoff;
      const fullKey = order.products.map((product: BundleProduct) => product.id).join('|');
      const existingPackage = fullPackages.get(fullKey);
      fullPackages.set(fullKey, {
        products: order.products,
        orderCount: (existingPackage?.orderCount || 0) + 1,
        recentOrderCount: (existingPackage?.recentOrderCount || 0) + (isRecent ? 1 : 0),
        lastOrderAt: existingPackage
          ? newerDate(order.createdAt, existingPackage.lastOrderAt)
          : order.createdAt,
      });

      const addCombinations = (
        size: number,
        start = 0,
        selected: BundleProduct[] = [],
      ) => {
        if (selected.length === size) {
          const key = selected.map((product) => product.id).join('|');
          const existing = recommendations.get(key);
          recommendations.set(key, {
            products: selected.slice(),
            orderCount: (existing?.orderCount || 0) + 1,
            recentOrderCount: (existing?.recentOrderCount || 0) + (isRecent ? 1 : 0),
            lastOrderAt: existing
              ? newerDate(order.createdAt, existing.lastOrderAt)
              : order.createdAt,
          });
          return;
        }
        for (
          let index = start;
          index <= order.products.length - (size - selected.length);
          index += 1
        ) {
          addCombinations(size, index + 1, [...selected, order.products[index]]);
        }
      };

      for (let size = 3; size <= Math.min(4, order.products.length); size += 1) {
        addCombinations(size);
      }
    });

    const sortPackages = (a: BundleResult, b: BundleResult) =>
      b.orderCount - a.orderCount ||
      b.products.length - a.products.length ||
      new Date(b.lastOrderAt).getTime() - new Date(a.lastOrderAt).getTime();
    const sortRecommendations = (a: BundleResult, b: BundleResult) =>
      b.recentOrderCount - a.recentOrderCount || sortPackages(a, b);

    const orderBundles = Array.from(fullPackages.values()).sort(sortPackages).slice(0, 100);
    const bundleSuggestions = Array.from(recommendations.values())
      .filter((bundle) => bundle.recentOrderCount > 1)
      .sort(sortRecommendations)
      .slice(0, 12);

    return {
      success: true,
      message: 'Success',
      data: {
        repeatCustomers: data?.repeatCustomers || [],
        multiItemOrderCount: normalizedOrders.length,
        recommendationWindowDays,
        orderBundles,
        bundleSuggestions,
      },
    } as ResponsePayload;
  }

  /**
   * Get Sales Statistics by Publisher or Category
   * getSalesStatsByFilter()
   */
  async getSalesStatsByFilter(
    filterType: 'publisher' | 'category',
    filterId: string,
  ): Promise<ResponsePayload> {
    try {
      // Get today's date range
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);

      // Convert filterId to ObjectId
      const filterObjectId = new Types.ObjectId(filterId);

      // Build match condition based on filter type
      const matchCondition =
        filterType === 'publisher'
          ? { 'orderedItems.publisher._id': filterObjectId }
          : { 'orderedItems.category._id': filterObjectId };

      // Aggregate query for today's sales
      const todayStats = await this.orderModel.aggregate([
        {
          $match: {
            checkoutDate: {
              $gte: today,
              $lt: tomorrow,
            },
            orderStatus: { $ne: 6 }, // Exclude cancelled orders
          },
        },
        {
          $unwind: '$orderedItems',
        },
        {
          $match: matchCondition,
        },
        {
          $group: {
            _id: null,
            todayBooksSold: { $sum: '$orderedItems.quantity' },
            todaySalesAmount: {
              $sum: {
                $multiply: [
                  '$orderedItems.unitPrice',
                  '$orderedItems.quantity',
                ],
              },
            },
          },
        },
      ]);

      // Aggregate query for all-time sales (with total amount)
      const allTimeStats = await this.orderModel.aggregate([
        {
          $match: {
            orderStatus: { $ne: 6 }, // Exclude cancelled orders
          },
        },
        {
          $unwind: '$orderedItems',
        },
        {
          $match: matchCondition,
        },
        {
          $group: {
            _id: null,
            totalBooksSold: { $sum: '$orderedItems.quantity' },
            totalSalesAmount: {
              $sum: {
                $multiply: [
                  '$orderedItems.unitPrice',
                  '$orderedItems.quantity',
                ],
              },
            },
          },
        },
      ]);

      const result = {
        todayBooksSold: todayStats[0]?.todayBooksSold || 0,
        todaySalesAmount: todayStats[0]?.todaySalesAmount || 0,
        totalBooksSold: allTimeStats[0]?.totalBooksSold || 0,
        totalSalesAmount: allTimeStats[0]?.totalSalesAmount || 0,
      };

      return {
        success: true,
        message: 'Sales statistics retrieved successfully',
        data: result,
      } as ResponsePayload;
    } catch (error) {
      this.logger.error('Error getting sales stats:', error);
      throw new InternalServerErrorException(error.message);
    }
  }

  async getOrdersByUser(
    user: User,
    filterOrderDto: FilterAndPaginationOrderDto,
    searchQuery?: string,
  ): Promise<ResponsePayload> {
    const { filter } = filterOrderDto;

    let mFilter;

    if (filter) {
      mFilter = { ...{ user: new ObjectId(user._id) }, ...filter };
    } else {
      mFilter = { user: new ObjectId(user._id) };
    }

    filterOrderDto.filter = mFilter;

    return this.getAllOrders(filterOrderDto, searchQuery);
  }

  async getOrderById(id: string, select: string): Promise<ResponsePayload> {
    try {
      const data = await this.orderModel.findById(id).select(select);
      return {
        success: true,
        message: 'Success',
        data,
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  /**
   * updateOrderById
   * updateMultipleOrderById
   */
  async updateOrderById(
    id: string,
    updateOrderDto: UpdateOrderDto,
    adminToken?: string,
  ): Promise<ResponsePayload> {
    this.stripStaffStamps(updateOrderDto);
    const { name, orderStatus } = updateOrderDto;
    let data;
    try {
      data = await this.orderModel.findById(id);
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
    if (!data) {
      throw new NotFoundException('No Data found!');
    }
    // This route has no admin guard: a note change needs a live admin login, so a
    // note is never saved without its writer (an expired login would drop the name).
    const staffActor = await this.staffActor(null, adminToken);
    if (
      this.staffActivityService &&
      !staffActor &&
      typeof updateOrderDto.adminNote === 'string' &&
      updateOrderDto.adminNote.trim() !== String(data.adminNote || '').trim()
    ) {
      throw new UnauthorizedException(
        'Login expired. Please log in again to save the note.',
      );
    }
    try {
      const updated = await this.orderModel.findOneAndUpdate(
        { _id: id, customerCancelledAt: { $exists: false } },
        {
          $set: updateOrderDto,
        },
        { strict: false },
      );
      if (!updated) throw new ConflictException('Customer-cancelled orders cannot be reopened');
      await this.trackStaff(async (staff) => {
        if (orderStatus !== undefined) {
          await staff.statusChanged(data, orderStatus, staffActor);
        }
        await staff.adminNoteChanged(
          'order',
          data,
          updateOrderDto.adminNote,
          staffActor,
        );
        await staff.itemsChanged(
          data,
          (updateOrderDto as any).orderedItems,
          staffActor,
        );
      });

      // Setting Data
      const fSetting: any = await this.settingModel
        .findOne()
        .select(
          'smsSendingOption currency smsMethods orderSetting courierMethods -_id',
        );

      // Product Setting Providers
      const fProductSetting = fSetting?.productSetting ?? {};
      // Courier Providers
      const fCourierMethods = fSetting?.courierMethods ?? [];
      const courierMethod = fCourierMethods.find(
        (f: any) => f.status === 'active',
      );

      // Sms Providers
      const fSmsMethods = fSetting?.smsMethods ?? [];
      const smsMethod = fSmsMethods.find((f) => f.status === 'active');
      const smsSendingOption = fSetting?.smsSendingOption;

      if (orderStatus) {
        // await this.adjustDataOnOrderStatusUpdate({
        //   order_id: id,
        //   orderStatus: orderStatus,
        //   smsMethod: smsMethod,
        //   smsSendingOption: smsSendingOption,
        //   fProductSetting: fProductSetting,
        // });

        // Courier Manage
        await this.addSingleOrderToCourier({
          orderStatus: orderStatus,
          courierMethod: courierMethod,
          id: id,
          actor: staffActor,
        });
      }
      return {
        success: true,
        message: 'Order updated successfully',
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  async updateOrderByAdmin(
    id: string,
    updateOrderDto: UpdateIncompleteOrderDto,
    admin: Admin,
  ): Promise<ResponsePayload> {
    const order: any = await this.orderModel.findById(id);
    if (!order) throw new NotFoundException('No Data found!');
    await this.guardWhatsappBooks(order, updateOrderDto.orderedItems);

    let updateData: any = this.stripStaffStamps({ ...updateOrderDto });
    if (Array.isArray(updateOrderDto.orderedItems)) {
      updateData = this.normalizeAdminOrderData(updateData);
      updateData.orderedItems = await this.attachCostSnapshots(
        updateData.orderedItems,
      );
    }

    const updated = await this.orderModel.findOneAndUpdate(
      { _id: id, customerCancelledAt: { $exists: false } },
      { $set: updateData },
      { strict: false },
    );
    if (!updated) throw new ConflictException('Customer-cancelled orders cannot be edited');
    const staffActor = await this.staffActor(admin);
    await this.trackStaff(async (staff) => {
      if (updateData.orderStatus !== undefined) {
        await staff.statusChanged(order, updateData.orderStatus, staffActor);
      }
      await staff.adminNoteChanged(
        'order',
        order,
        updateData.adminNote,
        staffActor,
      );
      await staff.itemsChanged(order, updateData.orderedItems, staffActor);
    });

    if (
      Array.isArray(updateData.orderedItems) &&
      order.stockDecremented === true &&
      !order.stockRestocked
    ) {
      await this.reconcileEditedOrderStock(
        id,
        order.orderedItems || [],
        updateData.orderedItems,
        admin,
      );
    }

    return {
      success: true,
      message: 'Order updated successfully',
    } as ResponsePayload;
  }

  async updateMultipleOrderById(
    ids: string[],
    updateOrderDto: UpdateOrderDto,
    admin?: Admin,
  ): Promise<ResponsePayload> {
    this.stripStaffStamps(updateOrderDto);
    const { orderStatus } = updateOrderDto;
    const mIds = ids.map((m) => new ObjectId(m));

    // const orderStatusRaw = updateOrderDto?.orderStatus
    //   ? String(updateOrderDto.orderStatus).trim()
    //   : '';

    // const hasOrderStatus = !!orderStatusRaw;

    try {
      const staffActor = await this.staffActor(admin);
      const before: any[] =
        this.staffActivityService &&
        (orderStatus !== undefined || updateOrderDto.adminNote !== undefined)
          ? await this.orderModel
              .find({
                _id: { $in: mIds },
                customerCancelledAt: { $exists: false },
              })
              .select('orderId orderStatus adminNote')
              .lean()
          : [];
      await this.orderModel.updateMany(
        { _id: { $in: mIds }, customerCancelledAt: { $exists: false } },
        { $set: updateOrderDto },
      );
      await this.trackStaff(async (staff) => {
        for (const order of before) {
          if (orderStatus !== undefined) {
            await staff.statusChanged(order, orderStatus, staffActor);
          }
          await staff.adminNoteChanged(
            'order',
            order,
            updateOrderDto.adminNote,
            staffActor,
          );
        }
      });
      const fSetting = await this.settingModel
        .findOne()
        .select(
          'smsSendingOption currency smsMethods productSetting courierMethods -_id',
        );
      // Courier Providers
      const fCourierMethods = fSetting?.courierMethods ?? [];
      const courierMethod = fCourierMethods.find(
        (f: any) => f.status === 'active',
      );
      // Sms Providers
      const fSmsMethods = fSetting?.smsMethods ?? [];
      const smsMethod = fSmsMethods.find((f) => f.status === 'active');
      const smsSendingOption = fSetting?.smsSendingOption;

      // if (hasOrderStatus) {
      // Courier Manage
      await this.addMultipleOrderToCourier({
        orderStatus: orderStatus,
        courierMethod: courierMethod,
        mIds: mIds,
        actor: staffActor,
      });
      // // console.log('mIds', mIds);
      // for (const id of mIds) {
      //   await this.adjustDataOnOrderStatusUpdate({
      //     order_id: id,
      //     orderStatus: orderStatus,
      //     smsMethod: smsMethod,
      //     smsSendingOption: smsSendingOption,
      //     fProductSetting: fProductSetting,
      //   });
      // }
      // }

      return {
        success: true,
        message: 'Success',
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  async sendToCourier(id: string, admin?: Admin): Promise<ResponsePayload> {
    try {
      const fSetting = await this.settingModel.findOne();
      const courierMethods = fSetting?.courierMethods ?? [];
      const courierMethod = courierMethods.find(
        (f: any) => f.status === 'active',
      );
      const staffActor = await this.staffActor(admin);
      await this.addSingleOrderToCourier({
        orderStatus: 8,
        courierMethod,
        id,
        actor: staffActor,
      });
      const before = await this.orderModel.findByIdAndUpdate(id, {
        $set: { orderStatus: 2 },
      });
      await this.trackStaff((staff) =>
        staff.statusChanged(before, 2, staffActor),
      );
      return {
        success: true,
        message: 'Order sent to courier successfully',
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  /**
   * Courier Methods
   * addSingleOrderToCourier()
   * addMultipleOrderToCourier()
   */

  private async createSteadfastOrder(
    order: any,
    config: CourierApiConfig,
    payload: SteadfastCourierPayload,
  ) {
    const response = await this.courierService.createOrderWithProvider(config, payload);
    if (response?.status === 200 && response?.consignment?.consignment_id) return response;
    if (response?.bookingRejected === true) {
      // Release only our claim after explicit field validation; uncertain outcomes stay locked.
      await this.orderModel.updateOne({
        _id: order._id,
        ...unbookedOrderFilter(),
        courierBookingStartedAt: order.courierBookingStartedAt,
      }, { $unset: { courierBookingStartedAt: 1 } });
      throw new BadRequestException(`Steadfast rejected the order: ${response.message}`);
    }
    throw new ConflictException(
      `Steadfast booking could not be confirmed for invoice ${order.orderId}. ` +
      'Check this invoice in Steadfast before retrying. ' +
      (response?.message || ''),
    );
  }

  private async addSingleOrderToCourier(data: {
    orderStatus: any;
    courierMethod: any;
    id: string;
    actor?: any;
  }) {
    const { orderStatus, courierMethod, id, actor } = data;
    if (orderStatus === 8 && courierMethod) {
      const fOrder = await this.claimCourierBooking(id);
      const courierApiConfig: CourierApiConfig = {
        providerName: courierMethod?.providerName,
        apiKey: courierMethod?.apiKey,
        secretKey: courierMethod?.secretKey,
        merchantCode: courierMethod?.merchantCode,
        pickMerchantThana: courierMethod?.thana,
        pickMerchantDistrict: courierMethod?.district,
        pickMerchantAddress: courierMethod?.address,
        pickMerchantName: courierMethod?.merchant_name,
        pickupMerchantPhone: courierMethod?.contact_number,
        username: courierMethod?.username,
        password: courierMethod?.password,
        specialInstruction: courierMethod?.specialInstruction,
        storeId: courierMethod?.storeId,
      };
      const mdata = {};
      if (courierMethod?.providerName === 'Steadfast Courier') {
        if (fOrder?.courierData && fOrder?.courierData?.consignmentId) {
        } else {
          const getFullAddress = () => {
            const parts: string[] = [];
            if (fOrder?.division?.name) parts.push(fOrder.division.name);
            const area =
              typeof fOrder?.area === 'object'
                ? fOrder?.area?.name
                : fOrder?.area;
            if (area) parts.push(area);
            if (fOrder?.zone?.name) parts.push(fOrder.zone.name);
            if (fOrder?.shippingAddress) parts.push(fOrder.shippingAddress);
            return parts.join(', ');
          };

          const cashOnDeliveryAmount = () => {
            if (fOrder?.paymentStatus === 'paid') {
              return 0;
            } else {
              return fOrder?.grandTotal ?? 0;
            }
          };
          const payload: SteadfastCourierPayload = {
            invoice: fOrder?.orderId,
            recipient_name: fOrder?.name,
            recipient_phone: fOrder?.phoneNo,
            recipient_email: fOrder?.email ?? null,
            recipient_address: getFullAddress(),
            cod_amount: cashOnDeliveryAmount(),
            item_description:
              fOrder?.orderedItems
                ?.map((i: any) => `${i.name} x${i.quantity || 1}`)
                .join(', ') || '',
            note: fOrder?.deliveryNote
              ? `${fOrder.deliveryNote} (${
                  courierMethod?.specialInstruction || ''
                })`
              : courierMethod?.specialInstruction || '',
          };

          // console.log('payload', payload);

          const courierResponse =
            await this.createSteadfastOrder(
              fOrder,
              courierApiConfig,
              payload,
            );

          if (courierResponse.status === 200) {
            // console.log('courierResponse', courierResponse);

            const orderCourierData = {
              providerName: 'Steadfast Courier',
              consignmentId: courierResponse?.consignment?.consignment_id,
              trackingId: courierResponse?.consignment?.tracking_code,
              createdAt: this.utilsService.getDateString(new Date()),
            };
            await this.orderModel.findByIdAndUpdate(id, {
              $set: {
                courierData: orderCourierData,
                courierStatus: {
                  status: courierResponse?.consignment?.status || 'in_review',
                  notificationType: 'order_created',
                  trackingMessage: 'Order is waiting for courier review.',
                  updatedAt:
                    courierResponse?.consignment?.updated_at ||
                    new Date().toISOString(),
                  receivedAt: new Date(),
                  ...(this.getSteadfastDeliveryCharge(courierResponse) !==
                  undefined
                    ? {
                        deliveryCharge:
                          this.getSteadfastDeliveryCharge(courierResponse),
                      }
                    : {}),
                },
              },
            });
            await this.trackStaff((staff) =>
              staff.courierSent(fOrder, orderCourierData, actor),
            );
            this.notifyWhatsapp('order_shipped', fOrder, orderCourierData);
          }
        }
      }

      if (courierMethod?.providerName === 'Pathao Courier') {
        // if (courierMethod) {
        if (fOrder?.courierData && fOrder?.courierData?.consignmentId) {
        } else {
          console.log('fOrder', fOrder);
          const courierResponse =
            await this.courierService.createOrderWithProvider(
              courierApiConfig,
              fOrder,
            );

          console.log('courierResponse', courierResponse);

          if (courierResponse.code === 200) {
            const orderCourierData = {
              providerName: courierMethod?.providerName,
              consignmentId: courierResponse?.data?.consignment_id,
              trackingId: courierResponse?.data?.merchant_order_id,
              createdAt: this.utilsService.getDateString(new Date()),
            };
            await this.orderModel.findByIdAndUpdate(id, {
              $set: {
                courierData: orderCourierData,
              },
            });
            await this.trackStaff((staff) =>
              staff.courierSent(fOrder, orderCourierData, actor),
            );
            this.notifyWhatsapp('order_shipped', fOrder, orderCourierData);
          }
        }
      }
      if (courierMethod?.providerName === 'Paperfly Courier') {
        if (fOrder?.courierData && fOrder?.courierData?.consignmentId) {
        } else {
          const getFullAddress = () => {
            return `${fOrder?.division?.name}, ${fOrder?.area?.name}, ${fOrder?.shippingAddress}`;
          };

          const cashOnDeliveryAmount = () => {
            if (fOrder?.paymentStatus === 'paid') {
              return 0;
            } else {
              return fOrder?.grandTotal ?? 0;
            }
          };
          const payload = {
            merOrderRef: fOrder?.orderId,
            custname: fOrder.name,
            custPhone: fOrder.phoneNo,
            custaddress: getFullAddress(), // Provide a fallback
            customerThana: fOrder.area?.name ?? 'Mirpur',
            customerDistrict: fOrder.division?.name,
            productSizeWeight: 'standard', // Adjust if needed
            productBrief:
              this.getOrderItemProductNames(fOrder?.orderedItems) ||
              'No description',
            packagePrice: fOrder?.grandTotal, // Total price
            max_weight: 1, // Adjust based on requirements
            deliveryOption: 'regular',
            merchantCode: courierMethod?.merchantCode,
            pickMerchantThana: courierMethod?.thana,
            pickMerchantDistrict: courierMethod?.district,
            pickMerchantAddress: courierMethod?.address,
            pickMerchantName: courierMethod?.merchant_name,
            pickupMerchantPhone: courierMethod?.contact_number,
            special_instruction: courierMethod?.specialInstruction ?? '',
          };

          const courierResponse =
            await this.courierService.createOrderWithProvider(
              courierApiConfig,
              payload,
            );
          if (courierResponse.response_code === 200) {
            const orderCourierData = {
              providerName: 'Paperfly Courier',
              trackingId: courierResponse?.success?.tracking_number,
              consignmentId: courierResponse?.success?.tracking_number,
              createdAt: this.utilsService.getDateString(new Date()),
            };
            await this.orderModel.findByIdAndUpdate(id, {
              $set: {
                courierData: orderCourierData,
              },
            });
            await this.trackStaff((staff) =>
              staff.courierSent(fOrder, orderCourierData, actor),
            );
            this.notifyWhatsapp('order_shipped', fOrder, orderCourierData);
          }
        }
      }
    }
  }

  getOrderItemProductNames(orderItems: any[]): string {
    // Extract product names and join them with a comma
    return orderItems
      .map((item: any) => item?.name || '') // Safely access 'name' and handle missing values
      .filter((name) => name) // Remove empty or undefined names
      .join(',');
  }

  private async addMultipleOrderToCourier(data: {
    orderStatus: any;
    courierMethod: any;
    mIds: any[];
    actor?: any;
  }) {
    const { orderStatus, courierMethod, mIds, actor } = data;
    if (orderStatus === 8 && courierMethod) {
      const courierApiConfig: CourierApiConfig = {
        providerName: courierMethod?.providerName,
        apiKey: courierMethod?.apiKey,
        secretKey: courierMethod?.secretKey,
        merchantCode: courierMethod?.merchantCode,
        pickMerchantThana: courierMethod?.thana,
        pickMerchantDistrict: courierMethod?.district,
        pickMerchantAddress: courierMethod?.address,
        pickMerchantName: courierMethod?.merchant_name,
        pickupMerchantPhone: courierMethod?.contact_number,
        username: courierMethod?.username,
        password: courierMethod?.password,
        specialInstruction: courierMethod?.specialInstruction ?? '',
        storeId: courierMethod?.storeId,
      };
      for (const id of mIds) {
        let fOrder: any;
        try { fOrder = await this.claimCourierBooking(String(id)); }
        catch (error) { if (error instanceof ConflictException) continue; throw error; }

        if (courierMethod?.providerName === 'Steadfast Courier') {
          if (fOrder?.courierData && fOrder?.courierData?.consignmentId) {
          } else {
            const getFullAddress = () => {
              const parts: string[] = [];
              if (fOrder?.division?.name) parts.push(fOrder.division.name);
              const area =
                typeof fOrder?.area === 'object'
                  ? fOrder?.area?.name
                  : fOrder?.area;
              if (area) parts.push(area);
              if (fOrder?.zone?.name) parts.push(fOrder.zone.name);
              if (fOrder?.shippingAddress) parts.push(fOrder.shippingAddress);
              return parts.join(', ');
            };

            const cashOnDeliveryAmount = () => {
              if (fOrder?.paymentStatus === 'paid') {
                return 0;
              } else {
                return fOrder?.grandTotal ?? 0;
              }
            };
            const payload: SteadfastCourierPayload = {
              invoice: fOrder?.orderId,
              recipient_name: fOrder?.name,
              recipient_phone: fOrder?.phoneNo,
              recipient_address: getFullAddress(),
              cod_amount: cashOnDeliveryAmount(),
              item_description:
                fOrder?.orderedItems
                  ?.map((i: any) => `${i.name} x${i.quantity || 1}`)
                  .join(', ') || '',
              note: fOrder?.deliveryNote
                ? `${fOrder.deliveryNote} (${
                    courierMethod?.specialInstruction || ''
                  })`
                : courierMethod?.specialInstruction || '',
            };

            // console.log('payload', payload);

            const courierResponse =
              await this.createSteadfastOrder(
                fOrder,
                courierApiConfig,
                payload,
              );
            if (courierResponse.status === 200) {
              // console.log('courierResponse', courierResponse);
              const orderCourierData = {
                providerName: 'Steadfast Courier',
                consignmentId: courierResponse?.consignment?.consignment_id,
                trackingId: courierResponse?.consignment?.tracking_code,
                createdAt: this.utilsService.getDateString(new Date()),
              };
              await this.orderModel.findByIdAndUpdate(id, {
                $set: {
                  courierData: orderCourierData,
                  courierStatus: {
                    status: courierResponse?.consignment?.status || 'in_review',
                    notificationType: 'order_created',
                    trackingMessage: 'Order is waiting for courier review.',
                    updatedAt:
                      courierResponse?.consignment?.updated_at ||
                      new Date().toISOString(),
                    receivedAt: new Date(),
                    ...(this.getSteadfastDeliveryCharge(courierResponse) !==
                    undefined
                      ? {
                          deliveryCharge:
                            this.getSteadfastDeliveryCharge(courierResponse),
                        }
                      : {}),
                  },
                },
              });
              await this.trackStaff((staff) =>
                staff.courierSent(fOrder, orderCourierData, actor),
              );
              this.notifyWhatsapp('order_shipped', fOrder, orderCourierData);
            }
          }
        }

        if (courierMethod?.providerName === 'Pathao Courier') {
          // if (courierMethod) {
          if (fOrder?.courierData && fOrder?.courierData?.consignmentId) {
          } else {
            const courierResponse =
              await this.courierService.createOrderWithProvider(
                courierApiConfig,
                fOrder,
              );

            if (courierResponse.code === 200) {
              const orderCourierData = {
                providerName: courierMethod?.providerName,
                consignmentId: courierResponse?.data?.consignment_id,
                trackingId: courierResponse?.data?.merchant_order_id,
                createdAt: this.utilsService.getDateString(new Date()),
              };
              await this.orderModel.findByIdAndUpdate(id, {
                $set: {
                  courierData: orderCourierData,
                },
              });
              await this.trackStaff((staff) =>
                staff.courierSent(fOrder, orderCourierData, actor),
              );
              this.notifyWhatsapp('order_shipped', fOrder, orderCourierData);
            }
          }
        }
        if (courierMethod?.providerName === 'Paperfly Courier') {
          if (fOrder?.courierData && fOrder?.courierData?.consignmentId) {
          } else {
            const getFullAddress = () => {
              return `${fOrder?.division?.name}, ${fOrder?.area?.name}, ${fOrder?.shippingAddress}`;
            };

            const cashOnDeliveryAmount = () => {
              if (fOrder?.paymentStatus === 'paid') {
                return 0;
              } else {
                return fOrder?.grandTotal ?? 0;
              }
            };
            const payload = {
              merOrderRef: fOrder?.orderId,
              custname: fOrder.name,
              custPhone: fOrder.phoneNo,
              custaddress: getFullAddress(), // Provide a fallback
              // customerThana: fOrder.area,
              customerThana: fOrder.area?.name ?? 'Mirpur',
              customerDistrict: fOrder.division?.name,
              productSizeWeight: 'standard', // Adjust if needed
              productBrief:
                this.getOrderItemProductNames(fOrder?.orderedItems) ||
                'No description',
              packagePrice: fOrder?.grandTotal, // Total price
              max_weight: 1, // Adjust based on requirements
              deliveryOption: 'regular',
              merchantCode: courierMethod?.merchantCode,
              pickMerchantThana: courierMethod?.thana,
              pickMerchantDistrict: courierMethod?.district,
              pickMerchantAddress: courierMethod?.address,
              pickMerchantName: courierMethod?.merchant_name,
              pickupMerchantPhone: courierMethod?.contact_number,
              special_instruction: courierMethod?.specialInstruction ?? '',
            };

            const courierResponse =
              await this.courierService.createOrderWithProvider(
                courierApiConfig,
                payload,
              );
            if (courierResponse.response_code === 200) {
              const orderCourierData = {
                providerName: 'Paperfly Courier',
                trackingId: courierResponse?.success?.tracking_number,
                consignmentId: courierResponse?.success?.tracking_number,
                createdAt: this.utilsService.getDateString(new Date()),
              };
              await this.orderModel.findByIdAndUpdate(id, {
                $set: {
                  courierData: orderCourierData,
                },
              });
              await this.trackStaff((staff) =>
                staff.courierSent(fOrder, orderCourierData, actor),
              );
              this.notifyWhatsapp('order_shipped', fOrder, orderCourierData);
            }
          }
        }
      }
    }
  }

  async updateOrderSessionKey(
    id: string,
    updateOrderDto: any,
  ): Promise<ResponsePayload> {
    try {
      // Public checkout route: it may store the payment session key only. Before, any
      // field could be set here (e.g. paymentStatus: 'paid').
      const sslSessionId =
        typeof updateOrderDto?.sslSessionId === 'string'
          ? updateOrderDto.sslSessionId.slice(0, 200)
          : '';
      if (sslSessionId) {
        await this.orderModel.findByIdAndUpdate(id, {
          $set: { sslSessionId },
        });
      }

      return {
        success: true,
        message: 'Order updated successfully',
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException();
    }
  }

  async changeOrderStatus(
    id: string,
    updateOrderStatusDto: UpdateOrderStatusDto,
    admin?: Admin,
    // skipConfirmSms: the customer confirmed on WhatsApp and got the answer there.
    options: { skipConfirmSms?: boolean } = {},
  ): Promise<ResponsePayload> {
    const { orderStatus } = updateOrderStatusDto;

    let data;
    try {
      data = await this.orderModel.findById(id);
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
    if (!data) {
      throw new NotFoundException('No Data found!');
    }
    try {
      // console.log('updateOrderStatusDto', updateOrderStatusDto);
      let deliveryDate;
      let deliveryDateString;
      // console.log('orderStatus', orderStatus);
      if (orderStatus === 5) {
        deliveryDate = this.utilsService.getLocalDateTime();
        deliveryDateString = this.utilsService.getDateString(
          this.utilsService.getLocalDateTime(),
        );
      } else {
        deliveryDate = null;
        deliveryDateString = null;
      }

      // console.log('data', data);
      let orderTimeline;
      if (data.hasOrderTimeline) {
        orderTimeline = data.orderTimeline;
        if (orderStatus === OrderStatus.CONFIRM) {
          orderTimeline.confirmed = {
            success: true,
            date: this.utilsService.getLocalDateTime(),
            expectedDate: null,
          };
        } else if (orderStatus === OrderStatus.PROCESSING) {
          orderTimeline.processed = {
            success: true,
            date: this.utilsService.getLocalDateTime(),
            expectedDate: data.orderTimeline.processed.expectedDate,
          };
        } else if (orderStatus === OrderStatus.SHIPPING) {
          orderTimeline.shipped = {
            success: true,
            date: this.utilsService.getLocalDateTime(),
            expectedDate: data.orderTimeline.shipped.expectedDate,
          };
        } else if (orderStatus === OrderStatus.DELIVERED) {
          orderTimeline.delivered = {
            success: true,
            date: this.utilsService.getLocalDateTime(),
            expectedDate: data.orderTimeline.delivered.expectedDate,
          };
          if (!orderTimeline.confirmed.success) {
            orderTimeline.confirmed = {
              success: true,
              date: this.utilsService.getLocalDateTime(),
              expectedDate: null,
            };
          }
          if (!orderTimeline.processed.success) {
            orderTimeline.processed = {
              success: true,
              date: this.utilsService.getLocalDateTime(),
              expectedDate: data.orderTimeline.processed.expectedDate,
            };
          }
          if (!orderTimeline.shipped.success) {
            orderTimeline.shipped = {
              success: true,
              date: this.utilsService.getLocalDateTime(),
              expectedDate: data.orderTimeline.shipped.expectedDate,
            };
          }
        } else if (orderStatus === OrderStatus.CANCEL) {
          orderTimeline.canceled = {
            success: true,
            date: this.utilsService.getLocalDateTime(),
            expectedDate: null,
          };
        } else if (orderStatus === OrderStatus.REFUND) {
          orderTimeline.refunded = {
            success: true,
            date: this.utilsService.getLocalDateTime(),
            expectedDate: null,
          };
        }
      } else {
        orderTimeline = null;
      }

      // Restock: only if stock was actually decremented for this order and
      // it hasn't already been restocked (idempotent — toggling the status
      // back and forth won't double-restock).
      const isRestockStatus = [
        OrderStatus.CANCEL,
        OrderStatus.REFUND,
        OrderStatus.RETURN,
      ].includes(orderStatus);
      const shouldRestock =
        isRestockStatus &&
        data.stockDecremented === true &&
        !data.stockRestocked;

      const mData: any = {
        courierLink: updateOrderStatusDto.courierLink,
        orderStatus: orderStatus,
        orderTimeline: orderTimeline,
        paymentStatus:
          orderStatus === OrderStatus.DELIVERED ? 'paid' : data.paymentStatus,
        deliveryDate: deliveryDate,
        deliveryDateString: deliveryDateString,
      };
      if (shouldRestock) {
        mData.stockRestocked = true;
      }
      const updated = await this.orderModel.findOneAndUpdate({ _id: id, ...(orderStatus === OrderStatus.REFUND ? {} : { customerCancelledAt: { $exists: false } }) }, {
        $set: mData,
      });
      if (!updated) throw new ConflictException('Customer-cancelled orders cannot be reopened');
      const staffActor = await this.staffActor(admin);
      await this.trackStaff((staff) =>
        staff.statusChanged(data, orderStatus, staffActor),
      );

      if (shouldRestock) {
        const restockReason =
          orderStatus === OrderStatus.RETURN
            ? 'return_restock'
            : 'cancel_restock';
        await this.restockProducts(id, data['orderedItems'], restockReason);
      }

      // No SMS when the customer already confirmed on WhatsApp (they got the answer there). One who
      // confirmed with the SMS code (via 'otp') still gets it: nobody calls them.
      if (orderStatus === 2 && !options.skipConfirmSms && (data?.customerConfirmation?.status !== 'confirmed' || data.customerConfirmation.via === 'otp')) {
        const message = `আপনার অর্ডার আইডি ${data?.orderId} নিশ্চিত করা হয়েছে। ডেলিভারি সময়: ঢাকার ভিতরে ১–২ কার্যদিবস, ঢাকার বাইরে ৩–৬ কার্যদিবস। আমল বুকসের সঙ্গে থাকার জন্য ধন্যবাদ।`;
        //const message = `Your order No: ${data?.orderId} has been Shipped. Total Amount ${data?.grandTotal} Tk. Thanks from amolbooks.com`;
        // const message = `Hi ${data.name} \nwe just confirmed your order from amolbooks.com. Your order is estimated to arrive in 1-2 business days.`;
        // const message = `অভিনন্দন! ${updateOrderStatusDto.name} আপনি সফলভাবে অর্ডারটি সম্পূর্ণ করেছেন।`;
        this.bulkSmsService.sentSingleSms(data.phoneNo, message);
        // console.log('orderStatus', data.phoneNo);
      }

      // if (orderStatus === 5) {
      //   const message = `Your order No: ${data?.orderId} has been Delivered. Total Amount ${data?.grandTotal} Tk. Thanks from amolbooks.com`;
      //   // const message = `অভিনন্দন! ${updateOrderStatusDto.name} আপনি সফলভাবে অর্ডারটি সম্পূর্ণ করেছেন।`;
      //   this.bulkSmsService.sentSingleSms(data.phoneNo, message);
      //   // console.log('orderStatus', data.phoneNo);
      // }

      // if (orderStatus === 4) {
      //   //const message = `Your order No: ${data?.orderId} has been Shipped. Total Amount ${data?.grandTotal} Tk. Thanks from amolbooks.com`;
      //   const message = `Hi ${data.name} \nwe just shipped your order from amolbooks.com. Your order is estimated to arrive in 1-2 business days.`;
      //   // const message = `অভিনন্দন! ${updateOrderStatusDto.name} আপনি সফলভাবে অর্ডারটি সম্পূর্ণ করেছেন।`;
      //   this.bulkSmsService.sentSingleSms(data.phoneNo, message);
      //   // console.log('orderStatus', data.phoneNo);
      // }

      // NOTE: previously this block re-decremented the legacy `quantity`
      // field and re-incremented `totalSold` again on DELIVERED — both
      // already happen once at order creation (see `addOrderAdmin`'s
      // orderedItems loop). Removed as part of unifying stock accounting
      // onto the single `stock` field + StockMovement log; keeping it would
      // have double-counted totalSold and kept legacy `quantity` drifting.

      return {
        success: true,
        message: 'Order updated successfully',
      } as ResponsePayload;
    } catch (err) {
      console.log(err);
      throw new InternalServerErrorException();
    }
  }

  /**
   * deleteOrderById
   * deleteMultipleOrderById
   */
  async deleteOrderById(
    id: string,
    checkUsage: boolean,
  ): Promise<ResponsePayload> {
    let data;
    try {
      data = await this.orderModel.findById(id);
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
    if (!data) {
      throw new NotFoundException('No Data found!');
    }
    try {
      await this.orderModel.findByIdAndDelete(id);
      return {
        success: true,
        message: 'Success',
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  /**
   * Trash button on the Amolbooks Orders page (owner, 2026-11-08). Deletes the
   * order for good. Its books go back to stock when stock was taken and the
   * parcel has not left for the courier (same restock as a cancel, at most once).
   */
  async deleteOrderByAdmin(id: string, admin: Admin): Promise<ResponsePayload> {
    const order: any = await this.orderModel.findById(id).lean();
    if (!order) throw new NotFoundException('Order not found.');
    const courier = order.courierData || {};
    const leftForCourier =
      [OrderStatus.SHIPPING, OrderStatus.DELIVERED, OrderStatus.Courier].includes(order.orderStatus) ||
      Boolean(courier.consignmentId || courier.trackingCode || courier.trackingId);
    let restocked = false;
    if (order.stockDecremented === true && !order.stockRestocked && !leftForCourier) {
      restocked = await this.restockProducts(String(order._id), order.orderedItems, 'cancel_restock');
    }
    const deleted = await this.orderModel.deleteOne({ _id: order._id });
    if (!deleted.deletedCount) throw new NotFoundException('Order not found.');
    this.logger.log(
      `Order ${order.orderId || order._id} deleted from the Orders page by ` +
        `${admin?.username || admin?._id || 'staff'}${restocked ? '; books back in stock' : ''}`,
    );
    return {
      success: true,
      message: 'Order deleted',
      data: { orderId: order.orderId, restocked },
    } as ResponsePayload;
  }

  async deleteMultipleOrderById(
    ids: string[],
    checkUsage: boolean,
  ): Promise<ResponsePayload> {
    try {
      await this.orderModel.deleteMany({ _id: ids });
      return {
        success: true,
        message: 'Success',
      } as ResponsePayload;
    } catch (err) {
      throw new InternalServerErrorException(err.message);
    }
  }

  // New Order Make
  private async newOrderMake(orderData: any) {
    const giftDetails = giftOrderDetails(orderData);
    let cartItems: any[] = [];

    // Card Data Get
    if (!orderData?.user) {
      const fProducts = JSON.parse(
        JSON.stringify(
          await this.productModel.find({
            _id: { $in: orderData.carts.map((m) => new ObjectId(m)) },
          }),
        ),
      );

      // Fetch special package data if cartType is 1
      const fSpecialPackages = orderData.cartData
        .filter((item) => item.cartType === 1)
        .map((item) => item.specialPackage);

      const specialPackages = fSpecialPackages.length
        ? JSON.parse(
            JSON.stringify(
              await this.specialPackageModel
                .find({
                  _id: { $in: fSpecialPackages.map((id) => new ObjectId(id)) },
                })
                .populate(
                  'products.product',
                  'salePrice costPrice discountType discountAmount variationsOptions hasVariations',
                ),
            ),
          )
        : [];

      if ((fProducts && fProducts.length) || specialPackages) {
        cartItems = orderData.cartData.map((t1) => {
          const productFromFProducts = fProducts.find(
            (t2) => t2._id === t1.product,
          );
          const productFromSpecialPackages = specialPackages.find(
            (t2) => String(t2._id) === String(t1.specialPackage || t1.product),
          );
          return {
            ...t1,
            product: { ...productFromFProducts },
            specialPackage: { ...productFromSpecialPackages },
          };
        });
      }
    } else {
      cartItems = JSON.parse(
        JSON.stringify(
          await this.cartModel
            .find({ user: orderData.user })
            .populate(
              'product',
              'name nameEn slug author description publisher salePrice costPrice sku tax discountType discountAmount images quantity trackQuantity category subCategory brand tags unit',
            )
            .populate({
              path: 'specialPackage',
              populate: {
                path: 'products.product',
                select:
                  'salePrice costPrice discountType discountAmount variationsOptions hasVariations',
              },
            }),
        ),
      );
    }

    const finalData = cartItems
      .map((item: any) => {
        if (item.cartType === 1) {
          if (item.specialPackage) {
            const images = [item.specialPackage.image];
            const specialPackage = withCalculatedSpecialPackageSubtotal(
              item.specialPackage,
            );
            return {
              ...item,
              product: { ...specialPackage, images },
            };
          }
          return null;
        }
        return item;
      })
      .filter((item) => item !== null);

    // Order Items

    const products: any = finalData.map((m) => ({
      _id: m.product._id,
      name: m.product.name,
      nameEn: m.product.nameEn,
      slug: m.product.slug,
      image: m.product.images?.[0] || null,
      category: {
        _id: m.product.category?._id,
        name: m.product.category?.name,
        slug: m.product.category?.slug,
      },
      author: {
        _id: m.product.author?._id,
        name: m.product.author?.name,
        slug: m.product.author?.slug,
      },
      publisher: {
        _id: m.product.publisher?._id,
        name: m.product.publisher?.name,
        slug: m.product.publisher?.slug,
      },
      subCategory: {
        _id: m.product.subCategory?._id,
        name: m.product.subCategory?.name,
        slug: m.product.subCategory?.slug,
      },
      brand: {
        _id: m.product.brand?._id,
        name: m.product.brand?.name,
        slug: m.product.brand?.slug,
      },
      discountType: m.product.discountType,
      discountAmount: m.product.discountAmount,
      regularPrice: this.utilsService.transform(m.product, 'regularPrice'),
      unitPrice: this.utilsService.transform(m.product, 'salePrice'),
      salePrice: this.utilsService.transform(m.product, 'salePrice'),
      costPriceAtOrder: this.getProductUnitCostSnapshot(m.product),
      quantity: m.selectedQty,
      orderType: 'regular',
    }));

    // Cart SubTotal
    const cartSubTotal = finalData.reduce(
      (acc, t) =>
        acc +
        this.utilsService.transform(t.product, 'regularPrice', t.selectedQty),
      0,
    );
    // Free-gift (notebook) — zero-prices the gift line if eligible. If the
    // gift product is already a cart line (customer added the notebook
    // themselves, e.g. from the checkout-page "claim" widget), that line is
    // re-priced to 0 in place; otherwise a new zero-price line is appended.
    // Added/adjusted in orderedItems only; does NOT affect subtotal/discount/
    // grandTotal (those are computed above from finalData/cartSubTotal,
    // unaffected by whatever evaluateGiftLine does to `products`).
    const giftLine = await this.evaluateGiftLine(products, finalData);
    if (giftLine) products.push(giftLine);

    // Cart Discount Amount
    const cartDiscountAmount = finalData.reduce(
      (acc, t) =>
        acc +
        this.utilsService.transform(t.product, 'discountAmount', t.selectedQty),
      0,
    );

    // Coupon Discount
    const couponDiscount = await this.calculateCouponDiscount(
      cartSubTotal,
      orderData?.coupon,
    );

    // Order Discount
    const orderDiscount =
      cartSubTotal > 0
        ? await this.calculateOrderDiscount(
            cartSubTotal,
            orderData?.user,
            orderData.orderFrom,
          )
        : 0;

    // Calculate Weight-Based Delivery Charge (for record-keeping only)
    // Note: Frontend already includes weight charge in deliveryCharge, so we don't add it again to grandTotal
    const weightBasedDeliveryCharge = this.calculateWeightBasedDeliveryCharge(
      finalData,
      orderData?.division?.name,
      orderData?.area?.name,
      orderData?.zone?.name,
    );

    // Only trust resolved package/product records, never a client-supplied free-delivery flag.
    const freeDelivery = hasFreeDelivery(finalData);
    // The district the customer picked at checkout sets the charge (inside / outside Dhaka city,
    // by weight); orders sent without one keep the charge they came with.
    const deliveryLocation = await this.deliveryZoneService?.forOrder(
      orderData,
      finalData,
      freeDelivery,
      cartSubTotal - cartDiscountAmount,
    );
    const deliveryCharge = freeDelivery
      ? 0
      : deliveryLocation
        ? deliveryLocation.charge
        : Number(orderData?.deliveryCharge || 0);

    // Grand Total
    // Note: orderData?.deliveryCharge already includes weight-based charge from frontend
    // So we don't add weightBasedDeliveryCharge again to avoid double counting
    const grandTotal =
      cartSubTotal +
      deliveryCharge -
      couponDiscount -
      cartDiscountAmount -
      orderDiscount +
      giftDetails.giftWrapCharge;

    // New Order Data
    const newOrderData = {
      ...giftDetails,
      name: orderData?.name,
      phoneNo: orderData?.phoneNo,
      shippingAddress: deliveryLocation
        ? deliveryLocation.shippingAddress
        : orderData?.shippingAddress,
      division: orderData?.division,
      note: giftFulfilmentNote(giftDetails, orderData?.note),
      area: orderData?.area,
      zone: orderData?.zone,
      city: deliveryLocation ? deliveryLocation.city : orderData?.city,
      deliveryLocation: deliveryLocation?.record,
      orderFrom: orderData?.orderFrom || 'Website',
      orderOrigin: orderData?.orderOrigin || 'website',
      manualOrderSource: orderData?.manualOrderSource,
      paymentType: orderData?.paymentType,
      country: orderData?.country,
      paymentStatus: 'unpaid',
      orderStatus: OrderStatus.PENDING,
      orderedItems: products,
      subTotal: cartSubTotal,
      deliveryCharge,
      weightBasedDeliveryCharge: weightBasedDeliveryCharge,
      discount: cartDiscountAmount.toFixed(2),
      totalSave: cartDiscountAmount,
      grandTotal,
      discountTypes: [{ productDiscount: cartDiscountAmount.toFixed(2) }],
      checkoutDate: this.utilsService.getDateString(new Date()),
      user: orderData?.user || null,
      email: orderData?.email || null,
      coupon: orderData?.coupon ?? null,
      couponDiscount,
      hasOrderTimeline: true,
      orderTimeline: orderData?.orderTimeline,
      attribution: this.normalizeAttribution(orderData?.attribution),
    };

    return newOrderData;
  }

  /**
   * evaluateGiftLine
   * Decides whether a free gift (notebook) should be attached to the order.
   * Config lives on the single OrderOffer doc. Two independent triggers:
   *   A) global   : sale-price subtotal (EXCLUDING the gift product's own
   *                 line) >= giftMinAmount  (any other products)
   *   B) this book: a line with slug === giftBuyXProductSlug and qty >= giftBuyXQty
   *
   * Trigger A deliberately excludes the gift product's own price from the
   * qualifying subtotal — otherwise a customer could add the notebook itself
   * to cross the configured threshold and "earn" a discount on a purchase that
   * never contained that amount of other books. Mutates `products`
   * in place if the gift product is already a cart line (customer added it
   * themselves, e.g. via the checkout-page auto-add widget), re-pricing it
   * to 0 instead of charging it and instead of skipping the discount — the
   * old behavior did both of those wrong things. Returns a new zero-price
   * ordered-item to be appended by the caller when the gift product isn't
   * already a line, or null (nothing to append — either not eligible, or
   * already handled in place).
   */
  private async evaluateGiftLine(
    products: any[],
    finalData: any[],
  ): Promise<any | null> {
    try {
      const cfg = JSON.parse(
        JSON.stringify(await this.orderOfferModel.findOne({})),
      );
      if (
        !cfg ||
        !cfg.giftEnabled ||
        !cfg.giftProduct ||
        !cfg.giftProduct._id
      ) {
        return null;
      }

      const giftId = String(cfg.giftProduct._id);
      // Hard guard: a malformed gift id would throw on order .save() and fail
      // the customer's checkout. Never let gift config break an order.
      if (!Types.ObjectId.isValid(giftId)) {
        this.logger.error(
          'evaluateGiftLine: invalid giftProduct._id ' + giftId,
        );
        return null;
      }

      const collectionSlugs = JAHANGIR_CHECKOUT_SLUGS;
      // These editions are excluded from both spending and book-trigger notebook offers.
      const notebookExcludedIds = ['699306ee0d6f5e6e26335390', '699309020d6f5e6e263353ea', '69d4b8c8f87b62b239b68b19'];
      const eligibleCart = finalData.filter((item) => !notebookExcludedIds.includes(String(item.product?._id)) && !((item.collectionSource === 'abdullah-jahangir' && collectionSlugs.includes(item.product?.slug)) || (item.collectionSource === 'sahabi-series' && SAHABI_COLLECTION_SLUGS.includes(item.product?.slug)) || (item.collectionSource === 'seerat-sunnah' && SEERAT_COLLECTION_SLUGS.includes(item.product?.slug)) || (item.collectionSource === 'poro-series' && PORO_COLLECTION_SLUGS.includes(item.product?.slug)) || (item.collectionSource === 'dua-bishwokosh' && (item.product?.slug === DUA_UPSELL_SLUG || DUA_SHELF_SLUGS.includes(item.product?.slug)))));
      const eligibleIds = new Set(eligibleCart.map((item) => String(item.product?._id)));
      const giftProducts = products.filter((product) => eligibleIds.has(String(product._id)));
      const giftEligibleSubTotal = eligibleCart.reduce((acc, t) => {
        if (String(t.product?._id) === giftId) return acc; // exclude gift's own price
        return (
          acc +
          this.utilsService.transform(t.product, 'salePrice', t.selectedQty)
        );
      }, 0);

      let eligible = false;
      if (
        cfg.giftMinAmount &&
        giftEligibleSubTotal >= Number(cfg.giftMinAmount)
      ) {
        eligible = true;
      }
      if (!eligible && cfg.giftBuyXProductSlug && cfg.giftBuyXQty) {
        const match = giftProducts.find((p) => p.slug === cfg.giftBuyXProductSlug);
        if (match && Number(match.quantity) >= Number(cfg.giftBuyXQty)) {
          eligible = true;
        }
      }

      if (!eligible) {
        eligible = (cfg.giftBookOffers || []).some((offer) =>
          offer.enabled && Number(offer.quantity) >= 1 &&
          giftProducts.filter((p) => p.slug === offer.bookSlug && String(p._id) !== giftId)
            .reduce((sum, p) => sum + Number(p.quantity || 0), 0) >= Number(offer.quantity),
        );
      }
      const existing = products.find((p) => String(p._id) === giftId);

      if (!eligible) {
        // Not eligible: if the customer manually added the notebook, it
        // stays a normal purchased line at its real price. Nothing to do.
        return null;
      }

      if (existing) {
        // Already a cart line — re-price it to free in place rather than
        // appending a duplicate.
        existing.regularPrice = 0;
        existing.unitPrice = 0;
        existing.salePrice = 0;
        existing.discountType = undefined;
        existing.discountAmount = 0;
        existing.orderType = 'gift';
        existing.isGift = true;
        return null;
      }

      // The picture as the notebook has it now: the copy in the offer can point to a deleted file.
      // No picture is no reason to lose the gift.
      const notebook: any = await this.productModel.findOne({ _id: giftId }).select('images').lean().catch(() => null);
      return {
        _id: cfg.giftProduct._id,
        name: cfg.giftProduct.name || cfg.giftLabel || 'উপহার',
        nameEn: cfg.giftProduct.nameEn || 'Free Gift',
        slug: cfg.giftProduct.slug || null,
        image: notebook?.images?.[0] || cfg.giftProduct.image || null,
        regularPrice: 0,
        unitPrice: 0,
        salePrice: 0,
        quantity: 1,
        orderType: 'gift',
        isGift: true,
      };
    } catch (err) {
      // Never block order creation because of the gift step.
      this.logger.error('evaluateGiftLine failed: ' + err.message);
      return null;
    }
  }

  // Calculate Coupon Discount
  async calculateCouponDiscount(
    cartSubTotal: number,
    couponId: any,
  ): Promise<ResponsePayload | any> {
    // Coupon data
    const coupon = JSON.parse(
      JSON.stringify(await this.couponModel.findOne({ _id: couponId })),
    );

    if (!coupon) {
      return 0;
    }

    const discount =
      coupon.discountType === DiscountTypeEnum.PERCENTAGE
        ? Math.floor((coupon.discountAmount / 100) * cartSubTotal)
        : Math.floor(coupon.discountAmount);

    return discount;
  }

  // Calculate Order Discount
  async calculateOrderDiscount(
    cartSubTotal: number,
    userId: any,
    orderFrom: any,
  ): Promise<ResponsePayload | any> {
    // Order Offer Data

    const fOrderOfferData = await this.orderOfferModel.findOne({});

    const orderOfferData = JSON.parse(JSON.stringify(fOrderOfferData));
    let finalData: any;
    let orderDiscount = 0;
    let orderDiscountFromApps = 0;

    // Order Offer Data

    if (orderOfferData) {
      // Order Count
      const orderCount = await this.orderModel.countDocuments({
        user: new ObjectId(userId),
      });
      const currentMonth = this.utilsService.getDateMonth(false, new Date());
      const currentYear = this.utilsService.getDateYear(new Date());

      // Order In Month
      const orderInMonth = await this.orderModel.find({
        user: new ObjectId(userId),
        month: currentMonth,
        year: currentYear,
      });
      const jOrderInMonth = JSON.parse(JSON.stringify(orderInMonth));

      let hasMonthDiscount = false;

      for (const data of jOrderInMonth) {
        if (data.hasMonthDiscount) {
          hasMonthDiscount = true;
        }
      }

      const orderInMonthAmount = jOrderInMonth
        .map((m: any) => m.grandTotal)
        .reduce((acc: number, value: number) => acc + value, 0);

      if (orderCount === 0) {
        finalData = {
          ...orderOfferData,
          ...{
            hasFirstOrderDiscount: true,
          },
        };
      } else {
        finalData = {
          ...orderOfferData,
          ...{
            hasFirstOrderDiscount: false,
            orderInMonthAmount: hasMonthDiscount ? 0 : orderInMonthAmount,
          },
        };
      }
    } else {
      finalData = {
        ...orderOfferData,
        ...{
          hasFirstOrderDiscount: false,
          orderInMonthAmount: null,
        },
      };
    }

    // Final Data
    if (finalData) {
      if (
        cartSubTotal >= finalData.amount3OrderMinAmount &&
        cartSubTotal < finalData.monthOrderMinAmount
      ) {
        if (
          finalData.amount3OrderDiscountType === DiscountTypeEnum.PERCENTAGE
        ) {
          orderDiscount = this.utilsService.roundNumber(
            (finalData.amount3OrderDiscountAmount / 100) * cartSubTotal,
          );
        } else {
          orderDiscount = this.utilsService.roundNumber(
            finalData.amount3OrderDiscountAmount,
          );
        }
      } else if (
        cartSubTotal >= finalData.amount3OrderMinAmount &&
        finalData.monthOrderMinAmount! >= 0
      ) {
        if (
          finalData.amount3OrderDiscountType === DiscountTypeEnum.PERCENTAGE
        ) {
          orderDiscount = this.utilsService.roundNumber(
            (finalData.amount3OrderDiscountAmount / 100) * cartSubTotal,
          );
        } else {
          orderDiscount = this.utilsService.roundNumber(
            finalData.amount3OrderDiscountAmount,
          );
        }
      } else if (
        cartSubTotal >= finalData.amount2OrderMinAmount &&
        cartSubTotal < finalData.amount3OrderMinAmount
      ) {
        if (
          finalData.amount2OrderDiscountType === DiscountTypeEnum.PERCENTAGE
        ) {
          orderDiscount = this.utilsService.roundNumber(
            (finalData.amount2OrderDiscountAmount / 100) * cartSubTotal,
          );
        } else {
          orderDiscount = this.utilsService.roundNumber(
            finalData.amount2OrderDiscountAmount,
          );
        }
      } else if (
        cartSubTotal >= finalData.amountOrderMinAmount &&
        cartSubTotal < finalData.amount2OrderMinAmount
      ) {
        if (finalData.amountOrderDiscountType === DiscountTypeEnum.PERCENTAGE) {
          orderDiscount = this.utilsService.roundNumber(
            (finalData.amountOrderDiscountAmount / 100) * cartSubTotal,
          );
        } else {
          orderDiscount = this.utilsService.roundNumber(
            finalData.amountOrderDiscountAmount,
          );
        }
      } else if (
        finalData.hasFirstOrderDiscount &&
        cartSubTotal >= finalData.firstOrderDiscountAmount &&
        cartSubTotal < finalData.amountOrderMinAmount
      ) {
        if (finalData.firstOrderDiscountType === DiscountTypeEnum.PERCENTAGE) {
          orderDiscount = this.utilsService.roundNumber(
            (finalData.firstOrderDiscountAmount / 100) * cartSubTotal,
          );
        } else {
          orderDiscount = this.utilsService.roundNumber(
            finalData.firstOrderDiscountAmount,
          );
        }
      } else if (
        finalData.orderInMonthAmount >= finalData.monthOrderValue &&
        finalData.monthOrderMinAmount <= cartSubTotal
      ) {
        if (finalData.monthOrderDiscountType === DiscountTypeEnum.PERCENTAGE) {
          orderDiscount = this.utilsService.roundNumber(
            (finalData.monthOrderDiscountAmount / 100) * cartSubTotal,
          );
        } else {
          orderDiscount = this.utilsService.roundNumber(
            finalData.monthOrderDiscountAmount,
          );
        }
      }

      // Order Discount From Apps

      if (orderFrom && orderFrom === 'Apps') {
        if (
          finalData.appsOrderMinAmount &&
          cartSubTotal >= finalData.appsOrderMinAmount
        ) {
          if (finalData.appsOrderDiscountType === DiscountTypeEnum.PERCENTAGE) {
            orderDiscountFromApps = this.utilsService.roundNumber(
              (finalData.appsOrderDiscountAmount / 100) * cartSubTotal,
            );
          } else {
            orderDiscountFromApps = this.utilsService.roundNumber(
              finalData.appsOrderDiscountAmount,
            );
          }
        }
      }

      return orderDiscount + orderDiscountFromApps;
    }
  }

  // Calculate Weight-Based Delivery Charge
  private calculateWeightBasedDeliveryCharge(
    cartItems: any[],
    division?: string,
    area?: string,
    zone?: string,
  ): number {
    // List of Dhaka areas that should NOT have weight charges (use outsideDhaka charge but no weight charge)
    const dhakaOutsideAreas = [
      'Savar >> সাভার',
      'Dohar — দোহার',
      'Nawabganj — নবাবগঞ্জ',
      'Keraniganj — কেরানীগঞ্জ',
      'Dhamrai — ধামরাই',
    ];

    // Check if division is Dhaka (with different possible formats)
    const isDhakaDivision =
      division === 'Dhaka > ঢাকা' ||
      division === 'Dhaka >> ঢাকা' ||
      division === 'Dhaka >ঢাকা';

    // Skip weight charge for:
    // 1. Dhaka division (all areas in Dhaka except specific outside areas)
    // 2. Specific areas in Dhaka that use outsideDhaka charge (Savar, Dohar, etc.)
    if (isDhakaDivision) {
      // If it's one of the specific outside areas, still skip weight charge
      // (they use outsideDhaka base charge but no weight-based charge)
      if (area && dhakaOutsideAreas.includes(area)) {
        return 0;
      }
      // For all other Dhaka areas, skip weight charge
      return 0;
    }

    // Calculate total weight of all items in the cart
    const totalWeight = cartItems.reduce((totalWeight, item) => {
      const itemWeight = item.product?.weight || 0; // Get weight from product, default to 0
      const quantity = item.selectedQty || 1;
      return totalWeight + itemWeight * quantity;
    }, 0);

    // If total weight is above 2000 grams (2 kg), calculate additional delivery charge
    // This only applies to areas outside Dhaka
    if (totalWeight > 2000) {
      const excessWeight = totalWeight - 2000; // Weight above 2000 grams
      const additionalKg = Math.ceil(excessWeight / 1000); // Convert to kg and round up
      const additionalCharge = additionalKg * 15; // 15 taka per kg
      return additionalCharge;
    }

    return 0; // No additional charge if weight is 2000 grams or less
  }

  // Job Scheduler For Courier Status
  private async checkAndUpdateCourierStatus() {
    // schedule.scheduleJob('*/1 * * * *', async () => {
    schedule.scheduleJob('0 */6 * * *', async () => {
      // schedule.scheduleJob('*/20 * * * *', async () => {
      console.log('Get All Courier Status And Update Start...');
      await this.getAllCourierStatusAndUpdate();
    });
  }

  // get All Courier Status And Update

  async getAllCourierStatusAndUpdate(): Promise<void> {
    const last3Days = new Date(
      this.utilsService.getNextDateString(new Date(), -15),
    );
    const formattedDate = last3Days.toISOString().split('T')[0];

    const orders = await this.orderModel.find({
      'courierData.createdAt': { $gte: formattedDate },
      courierData: { $exists: true, $ne: null },
    });

    if (orders.length === 0) {
      console.log('No orders found for the last 3 days with courierData.');
      return;
    }

    let courierMethods: any[] = [];

    // Step 1: Prepare courier methods per shop
    try {
      const fSetting = await this.settingModel
        .findOne()
        .select('courierMethods -_id');

      courierMethods = (fSetting?.courierMethods ?? []).filter(
        (courier: any) => courier.status === 'active',
      );
    } catch (err) {
      console.error(`Failed to fetch courier setting`, err);
    }

    // Step 2: Batch process orders
    const BATCH_SIZE = 100;
    for (let i = 0; i < orders.length; i += BATCH_SIZE) {
      const batch = orders.slice(i, i + BATCH_SIZE);

      const batchPromises = batch.map(async (order) => {
        const matchedCourier = courierMethods.find(
          (courier: any) =>
            courier.providerName === order.courierData?.providerName,
        );

        if (matchedCourier) {
          try {
            await this.getAndUpdateOrderStatusFromCourier(
              order,
              matchedCourier,
            );
          } catch (err) {
            console.error(
              `Failed to update order ${order._id}`,
              err?.response?.data || err.message,
            );
          }
        }
      });

      // Wait for all promises in the batch to finish (even if some fail)
      await Promise.allSettled(batchPromises);
      console.log(`✅ Processed batch ${i / BATCH_SIZE + 1}`);
    }

    console.log('🎉 All courier status updates complete.');
  }

  async getAndUpdateOrderStatusFromCourier(order: any, courierMethod: any) {
    // Implement your logic here
    let orderStatus: any;
    // Courier Api Config
    const courierApiConfig: CourierApiConfig = {
      providerName: courierMethod?.providerName,
      apiKey: courierMethod?.apiKey,
      merchantCode: courierMethod?.merchantCode,
      pickMerchantThana: courierMethod?.thana,
      pickMerchantDistrict: courierMethod?.district,
      pickMerchantAddress: courierMethod?.address,
      pickMerchantName: courierMethod?.merchant_name,
      pickupMerchantPhone: courierMethod?.contact_number,
      secretKey: courierMethod?.secretKey,
      username: courierMethod?.username,
      password: courierMethod?.password,
    };

    if (order.courierData.consignmentId) {
      const courierResponse =
        await this.courierService.getOrderStatusFormCourier(
          courierApiConfig,
          order.courierData.consignmentId,
          order?.orderId,
        );

      switch (courierResponse && courierMethod?.providerName) {
        case 'Steadfast Courier':
          if (courierResponse.status === 200) {
            const receivedAt = new Date();
            const deliveryCharge =
              this.getSteadfastDeliveryCharge(courierResponse);
            const statusSet: any = {
              'courierStatus.status': String(
                courierResponse.delivery_status || 'unknown',
              ).toLowerCase(),
              'courierStatus.notificationType': 'status_poll',
              'courierStatus.trackingMessage':
                order.courierStatus?.trackingMessage || '',
              'courierStatus.updatedAt': receivedAt.toISOString(),
              'courierStatus.receivedAt': receivedAt,
              'courierStatus.lastSyncedAt': receivedAt,
            };
            const statusUnset: any = {
              'courierStatus.lastSyncError': 1,
            };
            if (
              order.courierStatus?.deliveryCharge === null ||
              order.courierStatus?.deliveryCharge === undefined
            ) {
              statusSet['courierStatus.chargeLookupAttemptedAt'] = receivedAt;
              if (deliveryCharge !== undefined) {
                statusSet['courierStatus.deliveryCharge'] = deliveryCharge;
                statusUnset['courierStatus.chargeLookupError'] = 1;
              } else {
                statusSet['courierStatus.chargeLookupError'] =
                  'Steadfast status response did not include delivery charge.';
              }
            }
            await this.orderModel.findByIdAndUpdate(order.id, {
              $set: statusSet,
              $unset: statusUnset,
            });
          }
          break;
        case 'Pathao Courier':
          if (courierResponse.code === 200) {
            console.log(
              'courierResponse.data.order_status',
              courierResponse.data.order_status,
            );
            switch (courierResponse.data.order_status) {
              case 'Delivered':
                orderStatus = 'delivered';
                break;
              case 'Cancelled':
                orderStatus = 'cancelled';
                break;
              case 'Cancel':
                orderStatus = 'cancelled';
                break;
              case 'Return':
                orderStatus = 'refunded';
                break;
              case 'Pending':
                orderStatus = 'Pathao Checking';
                break;

              // case 'Pending':
              //   console.log('Pending');
              //   orderStatus = 'confirmed';
              //   break;
              default:
                orderStatus = courierResponse.data.order_status; // default রাখবে
                break;
            }

            await this.orderModel.findByIdAndUpdate(order.id, {
              $set: {
                orderStatus: orderStatus,
              },
            });
          }
          break;

        case 'Paperfly Courier':
          if (
            courierResponse.response_code === 200 &&
            courierResponse.success?.trackingStatus?.length > 0
          ) {
            const statusObj = courierResponse.success.trackingStatus[0]; // array-এর প্রথম object

            // সবগুলা টাইম বের করে latest খুঁজে বের করি
            const statusKeys = [
              'Pick',
              'inTransit',
              'ReceivedAtPoint',
              'PickedForDelivery',
              'Delivered',
              'Returned',
              'Partial',
              'onHoldSchedule',
              'close',
              'Cancelled',
              'Cancel',
              'Not yet picked',
            ];

            let latestStatus = null;
            let latestTime = null;

            for (const key of statusKeys) {
              const timeKey = key + 'Time';
              const timeStr = statusObj[timeKey];
              if (timeStr) {
                const t = new Date(timeStr);
                if (!latestTime || t > latestTime) {
                  latestTime = t;
                  latestStatus = key;
                }
              }
            }

            let orderStatus: string;

            switch (latestStatus) {
              case 'Delivered':
                orderStatus = 'delivered';
                break;
              case 'Cancelled':
              case 'Cancel':
                orderStatus = 'cancelled';
                break;
              case 'inTransit':
                orderStatus = 'Order is in the processing';
                break;
              case 'ReceivedAtPoint':
                orderStatus = 'Order has been received at point';
                break;
              case 'Pick':
                orderStatus = 'Order has been picked';
                break;
              case 'PickedForDelivery':
                orderStatus = 'Picked for delivery';
                break;
              case 'Returned':
                orderStatus = 'Order has been returned';
                break;
              // default:
              //   orderStatus = latestStatus ?? 'unknown';
              //   break;
            }

            await this.orderModel.findByIdAndUpdate(order.id, {
              $set: {
                orderStatus,
              },
            });
          }
          break;
      }
    }
  }

  /**
   * Incomplete Order Methods
   */
  // A single abandoned checkout fires several "add" calls: the compiled
  // storefront posts on every debounced form change and only switches to the
  // update route once the first response comes back with an _id. Every extra
  // post used to create its own row holding whatever was typed at that instant
  // (usually phone only, address still blank), so one customer produced several
  // rows and the real address landed on whichever row won the race. Merge those
  // posts into the newest still-open row for the same phone instead.
  private static readonly INCOMPLETE_ORDER_MERGE_WINDOW_MS = 6 * 60 * 60 * 1000;

  private static readonly INCOMPLETE_ORDER_MERGE_FIELDS = [
    'orderId',
    'name',
    'phoneNo',
    'email',
    'city',
    'shippingAddress',
    'division',
    'area',
    'zone',
    'paymentType',
    'paymentStatus',
    'grandTotal',
    'subTotal',
    'discount',
    'deliveryCharge',
    'orderedItems',
    'note',
    'checkoutDate',
    'user',
    'attribution',
    'deliveryLocation',
  ];

  // Only fill in values that actually carry information. A later post must never
  // blank out an address/name the customer already typed, and a 0 total from an
  // empty-cart snapshot must never replace a real total.
  // The district the customer picked at checkout (gtm-snippets/checkout-location.js): kept only
  // when it is a district we know, described, and as the row's city (English, e.g. "Feni").
  private applyIncompleteDeliveryLocation(input: any): void {
    // With the district box off the checkout (2026-11-16) the place is read from the address.
    const hasAddress = typeof input?.shippingAddress === 'string' && input.shippingAddress.trim().length > 0;
    if (!input || !(Object.prototype.hasOwnProperty.call(input, 'deliveryLocation') || hasAddress)) return;
    const record = this.deliveryZoneService?.describe(
      input.deliveryLocation,
      input.shippingAddress,
    );
    if (record) {
      input.deliveryLocation = record;
      input.city = record.districtEn;
    } else {
      delete input.deliveryLocation;
    }
  }

  // An abandoned checkout with a district keeps that district's delivery charge (the storefront
  // may have saved it before the district was set); the total follows. Free delivery (0) stays.
  private async syncIncompleteDeliveryCharge(id: any): Promise<void> {
    if (!this.deliveryZoneService || !id) return;
    try {
      const row: any = await this.incompleteOrderModel
        .findById(id)
        .select('deliveryLocation deliveryCharge grandTotal subTotal discount orderedItems status')
        .lean();
      if (!row?.deliveryLocation?.district || row.status === 'converted') return;
      const current = Number(row.deliveryCharge || 0);
      const charge = await this.deliveryZoneService.chargeForSaved(
        row.deliveryLocation,
        row.orderedItems,
        current,
        // Books' price after product discounts (small orders outside Dhaka pay at least ৳100).
        Number(row.subTotal) > 0 ? Number(row.subTotal) - (Number(row.discount) || 0) : undefined,
      );
      if (charge == null || charge === current) return;
      await this.incompleteOrderModel.updateOne(
        { _id: id },
        {
          $set: {
            deliveryCharge: charge,
            grandTotal: Number(row.grandTotal || 0) - current + charge,
          },
        },
      );
    } catch (error) {
      this.logger.warn(`Incomplete order charge not synced: ${error?.message || error}`);
    }
  }

  private buildIncompleteOrderMergePatch(
    addIncompleteOrderDto: AddIncompleteOrderDto,
  ): Record<string, any> {
    const dto = addIncompleteOrderDto as Record<string, any>;
    const pricedFreeDelivery = dto.deliveryCharge === 0 && Number(dto.subTotal) > 0 && Number(dto.grandTotal) > 0 && Array.isArray(dto.orderedItems) && dto.orderedItems.length > 0;
    return OrderService.INCOMPLETE_ORDER_MERGE_FIELDS.reduce(
      (patch, field) => {
        const incoming = dto?.[field];
        if (incoming === undefined || incoming === null) return patch;
        if (typeof incoming === 'string' && !incoming.trim()) return patch;
        if (
          typeof incoming === 'number' &&
          (!Number.isFinite(incoming) || (incoming === 0 && !(field === 'deliveryCharge' && pricedFreeDelivery)))
        )
          return patch;
        if (Array.isArray(incoming) && !incoming.length) return patch;
        patch[field] = incoming;
        return patch;
      },
      {} as Record<string, any>,
    );
  }

  async addIncompleteOrder(
    addIncompleteOrderDto: AddIncompleteOrderDto,
    req?: any,
  ): Promise<ResponsePayload> {
    try {
      const incompleteInput: any = { ...addIncompleteOrderDto };
      // Autofill can send +880/0088 forms: keep the local 01XXXXXXXXX number.
      if (incompleteInput.phoneNo) {
        incompleteInput.phoneNo = this.checkoutLocalPhone(incompleteInput.phoneNo);
      }
      this.applyIncompleteDeliveryLocation(incompleteInput);
      incompleteInput.attribution = this.normalizeAttribution({
        ...(incompleteInput.attribution || {}),
        clientUserAgent:
          incompleteInput.attribution?.clientUserAgent ||
          req?.headers?.['user-agent'],
        clientIpAddress:
          incompleteInput.attribution?.clientIpAddress ||
          (req ? this.utilsService.getClientIp(req) : undefined),
      });
      const phoneNo = String(incompleteInput.phoneNo || '').trim();
      if (phoneNo) {
        const existing = await this.incompleteOrderModel
          .findOne({
            phoneNo,
            status: { $ne: 'converted' },
            createdAt: {
              $gte: new Date(
                Date.now() - OrderService.INCOMPLETE_ORDER_MERGE_WINDOW_MS,
              ),
            },
          })
          .sort({ createdAt: -1 })
          .select({ _id: 1 });

        if (existing) {
          const patch = this.buildIncompleteOrderMergePatch(incompleteInput);
          if (Object.keys(patch).length) {
            await this.incompleteOrderModel.updateOne(
              { _id: existing._id },
              { $set: patch },
            );
          }
          if (patch.deliveryLocation) await this.syncIncompleteDeliveryCharge(existing._id);
          return {
            success: true,
            message: 'Incomplete order saved successfully',
            data: { _id: existing._id },
          } as ResponsePayload;
        }
      }

      const newData = new this.incompleteOrderModel(incompleteInput);
      const saveData = await newData.save();
      if (incompleteInput.deliveryLocation) await this.syncIncompleteDeliveryCharge(saveData._id);

      // Auto-run fraud check the moment an abandoned checkout arrives, so the
      // result is already populated when admin opens the Incomplete Orders page.
      // Fire-and-forget: never block / fail the save on a fraud-API hiccup.
      if (saveData.phoneNo) {
        this.runIncompleteOrderFraudCheck(
          String(saveData._id),
          saveData.phoneNo,
        ).catch((error) => {
          this.logger.warn(
            `Auto fraud check failed for incomplete order ${saveData._id}:`,
            error?.message || error,
          );
        });
      }

      return {
        success: true,
        message: 'Incomplete order saved successfully',
        data: { _id: saveData._id },
      } as ResponsePayload;
    } catch (err) {
      this.logger.error(err);
      throw new InternalServerErrorException(err.message);
    }
  }

  private async runIncompleteOrderFraudCheck(
    incompleteOrderId: string,
    phoneNo: string,
  ): Promise<void> {
    const fraudCheckerData = await this.courierService.checkFraudOrder(phoneNo);
    if (fraudCheckerData) {
      await this.incompleteOrderModel.updateOne(
        { _id: incompleteOrderId },
        { $set: { fraudChecker: fraudCheckerData } },
      );
    }
  }

  async getAllIncompleteOrders(
    filterDto: FilterAndPaginationIncompleteOrderDto,
    searchQuery?: string,
  ): Promise<ResponsePayload> {
    const { filter, pagination, sort, select } = filterDto;

    const aggregateStages: any[] = [];
    let mFilter: any = {};
    let mSort: any = { createdAt: -1 };
    let mSelect: any = {};
    let mPagination: any = {};

    if (filter) {
      mFilter = { ...mFilter, ...filter };
    }

    // Coerce YYYY-MM-DD string date filters to Date objects (timestamps: true stores Date)
    const mf = mFilter as any;
    const coerceDate = (dateStr: string, endOfDay: boolean): Date => {
      const iso = endOfDay
        ? dateStr + 'T23:59:59.999+06:00'
        : dateStr + 'T00:00:00.000+06:00';
      return new Date(iso);
    };
    if (mf.createdAt && typeof mf.createdAt === 'object') {
      if (mf.createdAt.$gte && typeof mf.createdAt.$gte === 'string')
        mf.createdAt.$gte = coerceDate(mf.createdAt.$gte, false);
      if (mf.createdAt.$lte && typeof mf.createdAt.$lte === 'string')
        mf.createdAt.$lte = coerceDate(mf.createdAt.$lte, true);
    }

    if (searchQuery) {
      mFilter = {
        $and: [
          mFilter,
          {
            $or: [
              { name: { $regex: searchQuery, $options: 'i' } },
              { phoneNo: { $regex: searchQuery, $options: 'i' } },
              { orderId: { $regex: searchQuery, $options: 'i' } },
            ],
          },
        ],
      };
    }

    if (sort) {
      mSort = sort;
    }

    if (select) {
      mSelect = { ...select };
    }

    if (Object.keys(mFilter).length) {
      aggregateStages.push({ $match: mFilter });
    }

    aggregateStages.push(
      {
        $lookup: {
          from: 'orders',
          let: {
            incompletePhoneNo: '$phoneNo',
            incompleteCreatedAt: '$createdAt',
          },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$phoneNo', '$$incompletePhoneNo'] },
                    { $gte: ['$createdAt', '$$incompleteCreatedAt'] },
                  ],
                },
              },
            },
            { $limit: 1 },
          ],
          as: 'placedOrders',
        },
      },
      {
        // Hide records where the customer placed the order themselves on the
        // website (a matching order exists) — those are not abandoned. But keep
        // admin-converted records (status 'converted') so they stay on this page
        // marked converted, even though a real order now exists for them.
        $match: {
          $or: [{ status: 'converted' }, { placedOrders: { $size: 0 } }],
        },
      },
    );

    if (Object.keys(mSort).length) {
      aggregateStages.push({ $sort: mSort });
    }

    let pageSize = 25;
    let currentPage = 1;
    if (pagination) {
      pageSize =
        pagination.pageSize && Number(pagination.pageSize) > 0
          ? Number(pagination.pageSize)
          : 25;
      currentPage =
        pagination.currentPage && Number(pagination.currentPage) > 0
          ? Number(pagination.currentPage)
          : 1;
      mPagination = {
        skip: pageSize * (currentPage - 1),
        limit: pageSize,
      };
    }

    // Run data/count/grandTotal in ONE pass via $facet — the $lookup above is
    // the expensive stage (scans `orders` per incomplete-order doc); running
    // the pipeline 3x (data, count, calculation) tripled that cost for nothing.
    const dataPipeline: any[] = [
      { $skip: mPagination.skip || 0 },
      { $limit: mPagination.limit || pageSize },
    ];
    if (Object.keys(mSelect).length) {
      dataPipeline.push({ $project: mSelect });
    }

    aggregateStages.push({
      $facet: {
        data: dataPipeline,
        count: [{ $count: 'count' }],
        calculation: [
          { $group: { _id: null, grandTotal: { $sum: '$grandTotal' } } },
        ],
      },
    });

    try {
      const [result] =
        await this.incompleteOrderModel.aggregate(aggregateStages);
      const data = result?.data || [];
      const count = result?.count?.[0]?.count || 0;
      const calculation = {
        grandTotal: result?.calculation?.[0]?.grandTotal || 0,
      };
      return {
        success: true,
        message: 'Incomplete orders retrieved successfully',
        data,
        count,
        calculation,
      } as ResponsePayload;
    } catch (err) {
      this.logger.error(err);
      throw new InternalServerErrorException(err.message);
    }
  }

  async getIncompleteOrderById(id: string): Promise<ResponsePayload> {
    try {
      const data = await this.incompleteOrderModel
        .findById(id)
        .populate('user', 'name email phoneNo');
      if (!data) {
        throw new NotFoundException('Incomplete order not found');
      }
      return {
        success: true,
        message: 'Incomplete order retrieved successfully',
        data,
      } as ResponsePayload;
    } catch (err) {
      this.logger.error(err);
      throw new InternalServerErrorException(err.message);
    }
  }

  async updateIncompleteOrderById(
    id: string,
    updateIncompleteOrderDto: UpdateIncompleteOrderDto,
    req?: any,
  ): Promise<ResponsePayload> {
    // The compiled checkout creates an incomplete order as soon as a phone
    // number is valid, then uses this route to add the address and later form
    // changes. Keep this public for that storefront flow, but never accept
    // admin-only fields here.
    const incompleteInput: any = { ...updateIncompleteOrderDto };
    if (incompleteInput.phoneNo) {
      incompleteInput.phoneNo = this.checkoutLocalPhone(incompleteInput.phoneNo);
    }
    this.applyIncompleteDeliveryLocation(incompleteInput);
    if (incompleteInput.attribution || req) {
      incompleteInput.attribution = this.normalizeAttribution({
        ...(incompleteInput.attribution || {}),
        clientUserAgent:
          incompleteInput.attribution?.clientUserAgent ||
          req?.headers?.['user-agent'],
        clientIpAddress:
          incompleteInput.attribution?.clientIpAddress ||
          (req ? this.utilsService.getClientIp(req) : undefined),
      });
    }
    const result = await this.updateIncompleteOrderFields(
      id,
      incompleteInput,
      [
        'name',
        'phoneNo',
        'email',
        'city',
        'shippingAddress',
        'division',
        'area',
        'zone',
        'paymentType',
        'paymentStatus',
        'deliveryCharge',
        'subTotal',
        'discount',
        'grandTotal',
        'orderedItems',
        'note',
        'attribution',
        'deliveryLocation',
      ],
      false,
    );
    if (incompleteInput.deliveryLocation) await this.syncIncompleteDeliveryCharge(id);
    return result;
  }

  async updateIncompleteOrderByAdmin(
    id: string,
    updateIncompleteOrderDto: UpdateIncompleteOrderDto,
    admin?: Admin,
  ): Promise<ResponsePayload> {
    const before: any =
      this.staffActivityService &&
      typeof updateIncompleteOrderDto?.adminNote === 'string'
        ? await this.incompleteOrderModel.findById(id).select('adminNote').lean()
        : null;
    const result = await this.updateIncompleteOrderFields(id, updateIncompleteOrderDto, [
      'name',
      'phoneNo',
      'email',
      'city',
      'shippingAddress',
      'division',
      'area',
      'zone',
      'paymentType',
      'paymentStatus',
      'deliveryCharge',
      'subTotal',
      'discount',
      'grandTotal',
      'orderedItems',
      'note',
      'adminNote',
      'fraudChecker',
    ]);
    if (before) {
      const staffActor = await this.staffActor(admin);
      await this.trackStaff((staff) =>
        staff.adminNoteChanged(
          'incomplete',
          before,
          updateIncompleteOrderDto.adminNote,
          staffActor,
        ),
      );
    }
    return result;
  }

  private async updateIncompleteOrderFields(
    id: string,
    updateIncompleteOrderDto: UpdateIncompleteOrderDto,
    editableFields: string[],
    allowConverted = true,
  ): Promise<ResponsePayload> {
    try {
      const dto = updateIncompleteOrderDto as Record<string, any>;
      const updateData = editableFields.reduce(
        (result, field) => {
          if (!Object.prototype.hasOwnProperty.call(dto || {}, field)) {
            return result;
          }
          const value = dto[field];
          // The storefront re-posts the whole form on every debounced change, so a
          // snapshot taken before the customer finished typing would otherwise wipe
          // fields that are already filled in. Admin edits (allowConverted) may
          // still clear a field on purpose.
          if (
            !allowConverted &&
            typeof value === 'string' &&
            !value.trim() &&
            field !== 'adminNote' &&
            field !== 'note'
          ) {
            return result;
          }
          result[field] = value;
          return result;
        },
        {} as Record<string, any>,
      );

      const match = allowConverted
        ? { _id: id }
        : { _id: id, status: { $ne: 'converted' } };
      const data = await this.incompleteOrderModel.findOneAndUpdate(
        match,
        { $set: updateData },
        { new: true, runValidators: true },
      );
      if (!data) {
        throw new NotFoundException('Incomplete order not found');
      }
      return {
        success: true,
        message: 'Incomplete order updated successfully',
        data,
      } as ResponsePayload;
    } catch (err) {
      this.logger.error(err);
      throw new InternalServerErrorException(err.message);
    }
  }

  async deleteMultipleIncompleteOrderById(
    ids: string[],
  ): Promise<ResponsePayload> {
    try {
      await this.incompleteOrderModel.deleteMany({
        _id: { $in: ids },
      });
      return {
        success: true,
        message: 'Incomplete orders deleted successfully',
      } as ResponsePayload;
    } catch (err) {
      this.logger.error(err);
      throw new InternalServerErrorException(err.message);
    }
  }
}
