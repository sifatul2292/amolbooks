import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as moment from 'moment-timezone';
import { createHash } from 'crypto';
import { google } from 'googleapis';
import { OrderStatus } from '../../enum/order.enum';
import { AdDay, googlePeriodState, GoogleState, joinAdDays } from '../google-ads/google-ads.util';
import { knownSource } from '../live-visitors/live-visitors.util';
import { TiktokAdsService, TiktokState } from '../tiktok-ads/tiktok-ads.service';

const DASHBOARD_TIME_ZONE = 'Asia/Dhaka';
const DEFAULT_PACKAGING_COST = 2.5;
const COD_FEE_RATE = 0.01;
const LOSS_STATUSES = [
  OrderStatus.CANCEL,
  OrderStatus.REFUND,
  OrderStatus.RETURN,
];
const ACTIVE_STATUSES = [
  OrderStatus.PENDING,
  OrderStatus.CONFIRM,
  OrderStatus.PROCESSING,
  OrderStatus.SHIPPING,
  OrderStatus.Courier,
  OrderStatus.HOLD,
];

type MoneyBasis = 'actual' | 'estimated' | 'allocated' | 'unavailable';

interface CostResult {
  amount: number;
  snapshotItems: number;
  fallbackItems: number;
  missingItems: number;
  totalItems: number;
}

@Injectable()
export class DecisionDashboardService {
  private readonly logger = new Logger(DecisionDashboardService.name);

  constructor(
    @InjectModel('Order') private readonly orderModel: Model<any>,
    @InjectModel('Product') private readonly productModel: Model<any>,
    @InjectModel('ManualSale') private readonly manualSaleModel: Model<any>,
    @InjectModel('MetaAdSpend') private readonly metaSpendModel: Model<any>,
    @InjectModel('AnalyticsAction') private readonly analyticsActionModel: Model<any>,
    private readonly configService: ConfigService,
    @InjectModel('SpecialPackage') private readonly specialPackageModel: Model<any>,
    @InjectModel('GoogleAdDay') private readonly googleAdDays: Model<any>,
    private readonly tiktokAds: TiktokAdsService,
  ) {}

  async getDecisionAnalytics(startDate: string, endDate: string): Promise<any> {
    const selected = this.parseRange(startDate, endDate);
    const previous = this.previousRange(selected.startMoment, selected.endMoment);

    const [orders, previousOrders, manualSales, previousManualSales, spendRows, previousSpendRows, google, tiktok, analytics] =
      await Promise.all([
        this.getOrders(selected.start, selected.end),
        this.getOrders(previous.start, previous.end),
        this.getManualSales(startDate, endDate),
        this.getManualSales(previous.startDate, previous.endDate),
        this.getSpendRows(startDate, endDate),
        this.getSpendRows(previous.startDate, previous.endDate),
        this.googleState(startDate, endDate),
        this.tiktokState(startDate, endDate),
        // Never rejects; run beside the database so Google does not add its own wait.
        this.getGa4Analytics(selected.start, selected.end),
      ]);

    const productIds = Array.from(
      new Set(
        orders
          .concat(previousOrders)
          .flatMap((order) => order.orderedItems || [])
          .map((item) => String(item?._id || ''))
          .filter(Boolean),
      ),
    );
    const products = productIds.length
      ? await this.productModel
          .find({ _id: { $in: productIds } })
          .select('_id name images stock quantity totalSold costPrice publisher.name')
          .lean()
      : [];
    const productMap = new Map(products.map((product: any) => [String(product._id), product]));
    const packageIds = productIds.filter((id) => !productMap.has(id));
    const packages = packageIds.length
      ? await this.specialPackageModel
          .find({ _id: { $in: packageIds } })
          .select('_id name image products')
          .populate('products.product', 'costPrice')
          .lean()
      : [];
    // Legacy package lines store the package ID, not an individual product ID.
    packages.forEach((specialPackage: any) => {
      productMap.set(String(specialPackage._id), {
        ...specialPackage,
        costPrice: this.packageCatalogCost(specialPackage),
      });
    });

    const phones = Array.from(new Set(orders.map((order) => order.phoneNo).filter(Boolean)));
    const customerHistory = await this.getCustomerHistory(phones, selected.end);

    const current = this.buildPeriod(
      orders,
      manualSales,
      spendRows,
      productMap,
      selected.days,
      analytics,
      customerHistory,
      google,
      tiktok,
    );
    const prior = this.buildPeriod(
      previousOrders,
      previousManualSales,
      previousSpendRows,
      productMap,
      selected.days,
      { available: false, reason: 'Comparison funnel is not queried.', funnel: {}, products: {} },
      new Map(),
    );
    await this.attachExperimentState(current.opportunities, current.summary);

    return {
      success: true,
      version: 2,
      generatedAt: new Date().toISOString(),
      timeZone: DASHBOARD_TIME_ZONE,
      range: {
        startDate,
        endDate,
        days: selected.days,
        comparisonStartDate: previous.startDate,
        comparisonEndDate: previous.endDate,
      },
      data: {
        summary: current.summary,
        profitBridge: current.profitBridge,
        comparison: this.buildComparison(current.summary, prior.summary),
        trend: current.trend,
        productPerformance: current.productPerformance,
        sourcePerformance: current.sourcePerformance,
        adChannels: current.adChannels,
        orderQuality: current.orderQuality,
        funnel: current.funnel,
        opportunities: current.opportunities,
        dataQuality: current.dataQuality,
      },
    };
  }

  async saveOrderCosts(orderId: string, body: any): Promise<any> {
    const allowedFields = [
      'actualCourierCost',
      'packagingCost',
      'paymentFee',
      'refundAmount',
      'returnLoss',
    ];
    const update: Record<string, number> = {};
    allowedFields.forEach((field) => {
      if (body[field] === '' || body[field] === null || body[field] === undefined) return;
      const value = Number(body[field]);
      if (!Number.isFinite(value) || value < 0) {
        throw new BadRequestException(`${field} must be a non-negative number`);
      }
      update[field] = value;
    });
    if (!Object.keys(update).length) {
      throw new BadRequestException('Enter at least one order cost');
    }

    const lookup: any = this.validObjectId(orderId)
      ? { $or: [{ orderId }, { _id: orderId }] }
      : { orderId };
    const order = await this.orderModel.findOneAndUpdate(
      lookup,
      { $set: update },
      { new: true },
    );
    if (!order) throw new NotFoundException('Order not found');
    return { success: true, data: { orderId: order.orderId, ...update } };
  }

  async markRecommendationActedOn(body: any): Promise<any> {
    const opportunity = body?.opportunity || {};
    const title = String(opportunity.title || '').trim().slice(0, 180);
    const type = String(opportunity.type || '').trim().slice(0, 40);
    const action = String(opportunity.action || '').trim().slice(0, 80);
    this.parseRange(body?.rangeStart, body?.rangeEnd);
    if (!title || !type || !action) {
      throw new BadRequestException('Opportunity title, type, and action are required');
    }
    const opportunityKey = this.opportunityKey(opportunity);
    const baseline = this.sanitizeSummarySnapshot(body?.baseline);
    const saved = await this.analyticsActionModel.create({
      opportunityKey,
      type,
      title,
      action,
      targetId: String(opportunity.productId || opportunity.campaignId || '').slice(0, 120),
      rangeStart: String(body.rangeStart),
      rangeEnd: String(body.rangeEnd),
      baseline,
      note: String(body?.note || '').trim().slice(0, 500),
      actedOnAt: new Date(),
    });
    return {
      success: true,
      data: {
        opportunityKey,
        actedOnAt: saved.actedOnAt,
        baseline,
      },
    };
  }

  private parseRange(startDate: string, endDate: string): any {
    const startMoment = moment.tz(startDate, 'YYYY-MM-DD', true, DASHBOARD_TIME_ZONE);
    const endMoment = moment.tz(endDate, 'YYYY-MM-DD', true, DASHBOARD_TIME_ZONE);
    if (!startMoment.isValid() || !endMoment.isValid()) {
      throw new BadRequestException('startDate and endDate must use YYYY-MM-DD');
    }
    if (endMoment.isBefore(startMoment, 'day')) {
      throw new BadRequestException('endDate must not be before startDate');
    }
    const days = endMoment.diff(startMoment, 'days') + 1;
    if (days > 366) throw new BadRequestException('Date range cannot exceed 366 days');
    return {
      startMoment,
      endMoment,
      start: startMoment.clone().startOf('day').toDate(),
      end: endMoment.clone().endOf('day').toDate(),
      days,
    };
  }

  private previousRange(start: moment.Moment, end: moment.Moment): any {
    const days = end.diff(start, 'days') + 1;
    const previousEnd = start.clone().subtract(1, 'day').endOf('day');
    const previousStart = previousEnd.clone().subtract(days - 1, 'days').startOf('day');
    return {
      start: previousStart.toDate(),
      end: previousEnd.toDate(),
      startDate: previousStart.format('YYYY-MM-DD'),
      endDate: previousEnd.format('YYYY-MM-DD'),
    };
  }

  private async getOrders(start: Date, end: Date): Promise<any[]> {
    return this.orderModel
      .find({ createdAt: { $gte: start, $lte: end } })
      .select(
        'orderId phoneNo city createdAt grandTotal deliveryCharge actualCourierCost packagingCost paymentFee refundAmount returnLoss orderStatus paymentType paymentStatus orderFrom orderOrigin manualOrderSource attribution division area zone orderedItems courierStatus',
      )
      .lean();
  }

  private async getManualSales(startDate: string, endDate: string): Promise<any[]> {
    return await this.manualSaleModel
      .find({ date: { $gte: startDate, $lte: endDate } })
      .lean();
  }

  /** Meta, Google and TikTok together, one row a day. */
  private async getSpendRows(startDate: string, endDate: string): Promise<AdDay[]> {
    const range = { date: { $gte: startDate, $lte: endDate } };
    const [meta, google, tiktok]: any[][] = await Promise.all([
      this.metaSpendModel.find(range).lean(),
      this.googleAdDays.find(range).lean(),
      this.tiktokAds.costDays(startDate, endDate),
    ]);
    return joinAdDays(meta, google, tiktok);
  }

  private tiktokState(startDate: string, endDate: string): Promise<TiktokState> {
    return this.tiktokAds.periodState(startDate, endDate);
  }

  private googleState(startDate: string, endDate: string): Promise<GoogleState> {
    return googlePeriodState(this.googleAdDays, startDate, endDate);
  }

  private async getCustomerHistory(phones: string[], end: Date): Promise<Map<string, any>> {
    if (!phones.length) return new Map();
    const rows = await this.orderModel.aggregate([
      {
        $match: {
          phoneNo: { $in: phones },
          createdAt: { $lte: end },
          orderStatus: { $nin: LOSS_STATUSES },
        },
      },
      { $sort: { createdAt: 1 } },
      {
        $group: {
          _id: '$phoneNo',
          firstOrderAt: { $min: '$createdAt' },
          totalOrders: { $sum: 1 },
          customerRevenue: { $sum: '$grandTotal' },
          orderDates: { $push: '$createdAt' },
        },
      },
    ]);
    return new Map(rows.map((row) => [String(row._id), row]));
  }

  private buildPeriod(
    orders: any[],
    manualSales: any[],
    spendRows: AdDay[],
    productMap: Map<string, any>,
    days: number,
    analytics: any,
    customerHistory: Map<string, any>,
    google: GoogleState = { used: false, missingDays: 0, noRate: false },
    tiktok: TiktokState = { connected: false, missingDays: 0, noRate: false, staleSince: null },
  ): any {
    const spend = spendRows.reduce((sum, row) => sum + this.number(row.spend), 0);
    const validOrders = orders.filter((order) => !this.isLossOrder(order));
    const deliveredOrders = orders.filter(
      (order) => this.isDeliveredOrder(order) && !this.isLossOrder(order),
    );
    const activeOrders = orders.filter(
      (order) =>
        !this.isDeliveredOrder(order) &&
        !this.isLossOrder(order) &&
        ACTIVE_STATUSES.includes(Number(order.orderStatus)),
    );
    const validManual = manualSales.filter((sale) => !['cancelled', 'refunded', 'returned'].includes(sale.outcome));
    const deliveredManual = manualSales.filter((sale) => sale.outcome === 'delivered');

    const quality = {
      snapshotItems: 0,
      fallbackItems: 0,
      missingItems: 0,
      totalItems: 0,
      actualCourierOrders: 0,
      completeOperationalOrders: 0,
      attributionOrders: 0,
      manualMissingCosts: 0,
      manualSales: manualSales.length,
    };

    manualSales.forEach((sale) => {
      if (!this.hasNumber(sale.cost)) quality.manualMissingCosts++;
    });

    const orderContribution = new Map<string, any>();
    orders.forEach((order) => {
      const cogs = this.orderCogs(order, productMap);
      quality.snapshotItems += cogs.snapshotItems;
      quality.fallbackItems += cogs.fallbackItems;
      quality.missingItems += cogs.missingItems;
      quality.totalItems += cogs.totalItems;
      if (this.hasActualCourierCost(order)) quality.actualCourierOrders++;
      if (
        this.hasActualCourierCost(order) &&
        this.hasNumber(order.packagingCost)
      ) {
        quality.completeOperationalOrders++;
      }
      if (order.attribution?.lastTouch?.source || order.attribution?.firstTouch?.source) {
        quality.attributionOrders++;
      }
      const courier = this.orderCourierCost(order);
      const packaging = this.orderPackagingCost(order);
      const paymentFee = this.orderPaymentFee(order);
      const amount =
        this.number(order.grandTotal) -
        cogs.amount -
        courier -
        packaging -
        paymentFee -
        this.number(order.refundAmount) -
        this.number(order.returnLoss);
      orderContribution.set(String(order._id), {
        amount,
        cogs,
        costs: {
          product: cogs.amount,
          delivery: courier,
          packaging,
          payment: paymentFee,
          losses:
            this.number(order.refundAmount) + this.number(order.returnLoss),
          deliveryEstimated: !this.hasActualCourierCost(order),
          packagingEstimated: !this.hasNumber(order.packagingCost),
          paymentEstimated: false,
        },
        basis:
          cogs.fallbackItems || cogs.missingItems || !this.hasActualCourierCost(order) ||
          !this.hasNumber(order.packagingCost)
            ? 'estimated'
            : 'actual',
      });
    });

    const manualContribution = (sale: any) =>
      this.number(sale.revenue) -
      this.number(sale.cost) -
      this.manualCourierCost(sale) -
      this.manualPackagingCost(sale) -
      this.manualPaymentFee(sale) -
      this.number(sale.refundAmount) -
      this.number(sale.returnLoss);

    const expectedRevenue =
      validOrders.reduce((sum, order) => sum + this.number(order.grandTotal), 0) +
      validManual.reduce((sum, sale) => sum + this.number(sale.revenue), 0);
    const expectedBeforeAds =
      validOrders.reduce((sum, order) => sum + orderContribution.get(String(order._id)).amount, 0) +
      validManual.reduce((sum, sale) => sum + manualContribution(sale), 0);
    const realizedRevenue =
      deliveredOrders.reduce((sum, order) => sum + this.number(order.grandTotal), 0) +
      deliveredManual.reduce((sum, sale) => sum + this.number(sale.revenue), 0);
    const realizedBeforeAds =
      deliveredOrders.reduce((sum, order) => sum + orderContribution.get(String(order._id)).amount, 0) +
      deliveredManual.reduce((sum, sale) => sum + manualContribution(sale), 0);
    const realizedAdAllocation = expectedRevenue > 0 ? spend * (realizedRevenue / expectedRevenue) : 0;
    const expectedContribution = expectedBeforeAds - spend;
    const realizedContribution = realizedBeforeAds - realizedAdAllocation;
    const validOrderCount =
      validOrders.length + validManual.reduce((sum, sale) => sum + this.number(sale.orders, 1), 0);
    const deliveredOrderCount =
      deliveredOrders.length + deliveredManual.reduce((sum, sale) => sum + this.number(sale.orders, 1), 0);
    const costCompleteness = orders.length
      ? quality.completeOperationalOrders / orders.length
      : 0;
    // Google alone is not enough: Meta is the larger cost and must be known for every day.
    const hasSpendCoverage = this.metaDays(spendRows) >= days;
    const adChannels = this.buildAdChannels(orders, spendRows, orderContribution, hasSpendCoverage, google.used, tiktok, days);
    // Orders from TikTok ads while their cost is not known: that profit is before a cost.
    const tiktokUnknown = !tiktok.connected && adChannels.some((row) => row.key === 'tiktok' && row.orders > 0);
    const otherAdsIncomplete = google.missingDays > 0 || google.noRate || tiktok.missingDays > 0 || tiktok.noRate || !!tiktok.staleSince || tiktokUnknown;
    const profitUnavailable = quality.missingItems > 0 || quality.manualMissingCosts > 0 || !hasSpendCoverage;
    const profitBasis: MoneyBasis =
      quality.fallbackItems || quality.missingItems || costCompleteness < 1 || !hasSpendCoverage || otherAdsIncomplete
        ? 'estimated'
        : 'actual';

    const profitBridge = this.buildProfitBridge(
      validOrders,
      deliveredOrders,
      validManual,
      deliveredManual,
      orderContribution,
      spend,
      realizedAdAllocation,
      profitUnavailable,
      profitBasis,
    );

    const summary = {
      expectedContribution: this.money(
        profitUnavailable ? null : expectedContribution,
        profitUnavailable ? 'unavailable' : profitBasis,
        this.profitMissingFields(quality, orders.length, hasSpendCoverage),
      ),
      realizedContribution: this.money(
        profitUnavailable ? null : realizedContribution,
        profitUnavailable ? 'unavailable' : realizedAdAllocation > 0 ? 'allocated' : profitBasis,
        this.profitMissingFields(quality, orders.length, hasSpendCoverage),
      ),
      netRevenue: this.money(expectedRevenue, 'actual'),
      deliveredOrders: { value: deliveredOrderCount, basis: 'actual' },
      placedOrders: { value: validOrderCount, basis: 'actual' },
      activeOrders: { value: activeOrders.length, basis: 'actual' },
      averageOrderValue: this.money(
        validOrderCount ? expectedRevenue / validOrderCount : 0,
        'actual',
      ),
      contributionMargin: {
        value: profitUnavailable
          ? null
          : expectedRevenue ? (expectedContribution / expectedRevenue) * 100 : 0,
        unit: 'percent',
        basis: profitUnavailable ? 'unavailable' : profitBasis,
      },
      adSpend: hasSpendCoverage
        ? this.money(spend, otherAdsIncomplete ? 'estimated' : 'actual')
        : this.money(null, 'unavailable', ['Meta spend is not connected or logged for this range.']),
      costPerDeliveredOrder: hasSpendCoverage && deliveredOrderCount
        ? this.money(spend / deliveredOrderCount, 'allocated')
        : this.money(null, 'unavailable', ['Spend or delivered-order data is unavailable.']),
    };

    const productPerformance = this.buildProductPerformance(
      orders,
      productMap,
      analytics.products || {},
      days,
    );
    const sourcePerformance = this.buildSourcePerformance(orders, manualSales);
    const orderQuality = this.buildOrderQuality(
      orders,
      manualSales,
      orderContribution,
      spendRows,
      customerHistory,
    );
    orderQuality.customerCohorts = this.buildCustomerCohorts(
      orders,
      orderContribution,
      customerHistory,
    );
    const funnel = this.buildFunnel(analytics, validOrderCount, deliveredOrderCount);
    const opportunities = this.buildOpportunities(
      productPerformance.rows,
      orderQuality,
      spendRows,
      orders,
      expectedBeforeAds,
      validOrderCount,
    );
    const trend = this.buildTrend(orders, manualSales, spendRows, orderContribution);
    const dataQuality = this.buildDataQuality(
      quality,
      orders.length,
      spendRows,
      analytics,
      days,
      google,
      tiktok,
      tiktokUnknown,
    );

    return {
      summary,
      productPerformance,
      sourcePerformance,
      adChannels,
      orderQuality,
      funnel,
      opportunities,
      trend,
      dataQuality,
      profitBridge,
    };
  }

  private buildProfitBridge(
    validOrders: any[],
    deliveredOrders: any[],
    validManual: any[],
    deliveredManual: any[],
    orderContribution: Map<string, any>,
    spend: number,
    realizedAdAllocation: number,
    profitUnavailable: boolean,
    profitBasis: MoneyBasis,
  ): any {
    const buildCohort = (
      orders: any[],
      manualSales: any[],
      adCost: number,
      adBasis: MoneyBasis,
    ) => {
      const costs = orders.reduce(
        (totals, order) => {
          const contribution = orderContribution.get(String(order._id));
          const row = contribution?.costs || {};
          totals.product += this.number(row.product);
          totals.delivery += this.number(row.delivery);
          totals.packaging += this.number(row.packaging);
          totals.payment += this.number(row.payment);
          totals.losses += this.number(row.losses);
          totals.fallbackItems += this.number(contribution?.cogs?.fallbackItems);
          totals.missingItems += this.number(contribution?.cogs?.missingItems);
          if (row.deliveryEstimated) totals.estimatedDelivery++;
          if (row.packagingEstimated) totals.estimatedPackaging++;
          if (row.paymentEstimated) totals.estimatedPayment++;
          return totals;
        },
        {
          product: 0,
          delivery: 0,
          packaging: 0,
          payment: 0,
          losses: 0,
          fallbackItems: 0,
          missingItems: 0,
          estimatedDelivery: 0,
          estimatedPackaging: 0,
          estimatedPayment: 0,
        },
      );
      manualSales.forEach((sale) => {
        if (this.hasNumber(sale.cost)) costs.product += this.number(sale.cost);
        else costs.missingItems++;
        costs.delivery += this.manualCourierCost(sale);
        costs.packaging += this.manualPackagingCost(sale);
        costs.payment += this.manualPaymentFee(sale);
        costs.losses +=
          this.number(sale.refundAmount) + this.number(sale.returnLoss);
        if (!this.hasNumber(sale.actualCourierCost)) costs.estimatedDelivery++;
        if (!this.hasNumber(sale.packagingCost)) costs.estimatedPackaging++;
      });

      const revenue =
        orders.reduce(
          (sum, order) => sum + this.number(order.grandTotal),
          0,
        ) +
        manualSales.reduce(
          (sum, sale) => sum + this.number(sale.revenue),
          0,
        );
      const beforeAds =
        revenue -
        costs.product -
        costs.delivery -
        costs.packaging -
        costs.payment -
        costs.losses;
      const productBasis: MoneyBasis = costs.missingItems
        ? 'unavailable'
        : costs.fallbackItems
          ? 'estimated'
          : 'actual';

      return {
        revenue: this.money(revenue, 'actual'),
        productCost: this.money(
          costs.missingItems ? null : costs.product,
          productBasis,
          costs.fallbackItems
            ? ['Some older orders use the current Cost Price from the product edit page.']
            : costs.missingItems
              ? ['One or more products have no Cost Price.']
              : [],
        ),
        deliveryCost: this.money(
          costs.delivery,
          costs.estimatedDelivery ? 'estimated' : 'actual',
          costs.estimatedDelivery
            ? ['Customer delivery charge is used where actual courier cost is missing.']
            : [],
        ),
        packagingCost: this.money(
          costs.packaging,
          costs.estimatedPackaging ? 'estimated' : 'actual',
          costs.estimatedPackaging
            ? [`Missing packaging entries use the ৳${DEFAULT_PACKAGING_COST} per-order estimate.`]
            : [],
        ),
        paymentAndLossCost: this.money(
          costs.payment + costs.losses,
          costs.estimatedPayment ? 'estimated' : 'actual',
          [],
        ),
        contributionBeforeAds: this.money(
          costs.missingItems ? null : beforeAds,
          productBasis === 'actual' &&
          !costs.estimatedDelivery &&
          !costs.estimatedPackaging &&
          !costs.estimatedPayment
            ? 'actual'
            : costs.missingItems
              ? 'unavailable'
              : 'estimated',
        ),
        adSpend: this.money(adCost, adBasis),
        profit: this.money(
          profitUnavailable ? null : beforeAds - adCost,
          profitUnavailable ? 'unavailable' : adBasis === 'allocated' ? 'allocated' : profitBasis,
        ),
      };
    };

    return {
      expected: buildCohort(validOrders, validManual, spend, 'actual'),
      realized: buildCohort(
        deliveredOrders,
        deliveredManual,
        realizedAdAllocation,
        realizedAdAllocation > 0 ? 'allocated' : 'actual',
      ),
    };
  }

  private packageCatalogCost(specialPackage: any): number | undefined {
    if (!specialPackage.products?.length) return undefined;
    let total = 0;
    for (const item of specialPackage.products) {
      const cost = this.optionalNumber(item.product?.costPrice);
      if (cost === undefined) return undefined;
      total += cost * Math.max(1, this.number(item.quantity, 1));
    }
    return total;
  }

  private orderCogs(
    order: any,
    productMap: Map<string, any>,
  ): CostResult {
    return (order.orderedItems || []).reduce(
      (result: CostResult, item: any) => {
        const quantity = Math.max(1, this.number(item.quantity, 1));
        const snapshot = this.optionalNumber(item.costPriceAtOrder);
        result.totalItems++;
        if (snapshot !== undefined) {
          result.amount += snapshot * quantity;
          result.snapshotItems++;
        } else {
          const catalogCost = this.optionalNumber(
            productMap.get(String(item?._id || ''))?.costPrice,
          );
          if (catalogCost !== undefined) {
            result.amount += catalogCost * quantity;
            result.fallbackItems++;
          } else {
            result.missingItems++;
          }
        }
        return result;
      },
      { amount: 0, snapshotItems: 0, fallbackItems: 0, missingItems: 0, totalItems: 0 },
    );
  }

  private buildProductPerformance(
    orders: any[],
    productMap: Map<string, any>,
    analyticsProducts: Record<string, any>,
    days: number,
  ): any {
    const rows = new Map<string, any>();
    const validOrders = orders.filter((order) => !this.isLossOrder(order));
    const qualifyingOrderCount = Math.max(validOrders.length, 1);
    orders.forEach((order) => {
      const isLoss = this.isLossOrder(order);
      const sourceLabel = this.orderSourceLabel(order);
      (order.orderedItems || []).forEach((item: any) => {
        const id = String(item._id || item.slug || item.name || 'unknown');
        if (!rows.has(id)) {
          const product = productMap.get(String(item._id));
          rows.set(id, {
            productId: String(item._id || ''),
            name: item.name || product?.name || 'Unknown product',
            publisher: this.publisherName(product?.publisher),
            image: product?.images?.[0] || product?.image || null,
            units: 0,
            orderIds: new Set<string>(),
            lossOrderIds: new Set<string>(),
            netSales: 0,
            cogs: 0,
            missingCost: false,
            sourceUnits: {} as Record<string, number>,
            stock: this.optionalNumber(product?.stock),
          });
        }
        const row = rows.get(id);
        if (!row.publisher) row.publisher = this.publisherName(item.publisher);
        const quantity = Math.max(1, this.number(item.quantity, 1));
        const itemRevenue = this.number(item.salePrice ?? item.unitPrice) * quantity;
        const snapshotCost = this.optionalNumber(item.costPriceAtOrder);
        const catalogCost = this.optionalNumber(productMap.get(String(item._id))?.costPrice);
        const unitCost = snapshotCost ?? catalogCost;
        row.orderIds.add(String(order._id));
        if (isLoss) row.lossOrderIds.add(String(order._id));
        if (!isLoss) {
          row.units += quantity;
          row.sourceUnits[sourceLabel] = (row.sourceUnits[sourceLabel] || 0) + quantity;
          row.netSales += itemRevenue;
          if (unitCost === undefined) row.missingCost = true;
          else {
            row.cogs += unitCost * quantity;
            if (snapshotCost === undefined) row.estimatedCost = true;
          }
        }
      });
    });

    const result = Array.from(rows.values()).filter((row) => row.units > 0).map((row) => {
      const analytics = analyticsProducts[row.productId] || {};
      const contribution = row.netSales - row.cogs;
      const margin = row.netSales ? (contribution / row.netSales) * 100 : 0;
      const dailyUnits = row.units / Math.max(days, 1);
      const stockCoverageDays = row.stock === undefined || dailyUnits <= 0
        ? null
        : row.stock / dailyUnits;
      const conversion = analytics.views
        ? (row.orderIds.size / analytics.views) * 100
        : null;
      const cancellationRate = row.orderIds.size
        ? (row.lossOrderIds.size / row.orderIds.size) * 100
        : 0;
      let recommendation = 'Monitor';
      if (row.stock !== undefined && (row.stock <= 0 || (stockCoverageDays !== null && stockCoverageDays < 14))) {
        recommendation = 'Restock';
      } else if (conversion !== null && analytics.views >= 20 && conversion < 1) {
        recommendation = 'Improve Page';
      } else if (cancellationRate >= 20) {
        recommendation = 'Reduce Promotion';
      } else if (!row.missingCost && margin >= 30 && row.orderIds.size >= Math.max(2, qualifyingOrderCount * 0.03)) {
        recommendation = 'Scale';
      } else if (!row.missingCost && row.units >= 3 && margin < 25) {
        recommendation = 'Bundle';
      }
      return {
        productId: row.productId,
        name: row.name,
        publisher: row.publisher,
        image: row.image,
        units: row.units,
        orders: row.orderIds.size,
        sourceMix: Object.entries(row.sourceUnits)
          .map(([label, units]) => ({ label, units }))
          .sort((a: any, b: any) => b.units - a.units || a.label.localeCompare(b.label)),
        netSales: this.money(row.netSales, 'actual'),
        contribution: row.missingCost
          ? this.money(null, 'unavailable', ['One or more product costs are unavailable.'])
          : this.money(
              contribution,
              row.estimatedCost ? 'estimated' : 'actual',
              row.estimatedCost
                ? ['Current product cost is used because the order has no historical cost snapshot.']
                : [],
            ),
        margin: {
          value: row.missingCost ? null : margin,
          unit: 'percent',
          basis: row.missingCost
            ? 'unavailable'
            : row.estimatedCost
              ? 'estimated'
              : 'actual',
        },
        views: analytics.views ?? null,
        addToCarts: analytics.carts ?? null,
        conversion: conversion === null
          ? { value: null, unit: 'percent', basis: 'unavailable' }
          : { value: conversion, unit: 'percent', basis: 'actual' },
        cancellationRate,
        stock: row.stock ?? null,
        stockCoverageDays,
        recommendation,
      };
    });
    result.sort((a, b) => {
      if (b.units !== a.units) return b.units - a.units;
      return b.netSales.amount - a.netSales.amount;
    });
    return {
      note: 'All products sold in valid orders. Product contribution excludes order-level fulfillment costs and allocated ad spend.',
      totalProducts: result.length,
      totalUnits: result.reduce((sum, row) => sum + row.units, 0),
      rows: result,
      bundles: this.buildProductPairs(validOrders),
    };
  }

  private buildProductPairs(orders: any[]): any[] {
    const pairs = new Map<string, any>();
    orders.forEach((order) => {
      const items = Array.from(
        new Map(
          (order.orderedItems || []).map((item: any) => [
            String(item._id || item.name),
            { id: String(item._id || ''), name: item.name || 'Unknown product' },
          ]),
        ).values(),
      ) as any[];
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const sorted = [items[i], items[j]].sort((a, b) => a.id.localeCompare(b.id));
          const key = `${sorted[0].id}|${sorted[1].id}`;
          if (!pairs.has(key)) pairs.set(key, { products: sorted, orders: 0 });
          pairs.get(key).orders++;
        }
      }
    });
    return Array.from(pairs.values())
      .filter((pair) => pair.orders >= 2)
      .sort((a, b) => b.orders - a.orders)
      .slice(0, 10);
  }

  private orderSourceLabel(order: any): string {
    const origin = String(order.orderOrigin || '').toLowerCase();
    const legacyOrderFrom = String(order.orderFrom || '').toLowerCase();
    const manualSource = String(order.manualOrderSource || '').toLowerCase();

    if (origin === 'incomplete' || (!origin && manualSource === 'phone')) {
      return 'Incomplete Order';
    }
    if (origin === 'admin' || (!origin && legacyOrderFrom && legacyOrderFrom !== 'website')) {
      return 'Admin';
    }

    return this.touchSource(order.attribution?.lastTouch || order.attribution?.firstTouch || {});
  }

  /**
   * Where the last click came from. The click itself is asked first: `fbc` is a Facebook cookie of
   * 90 days that is saved with every later click too, so it only decides when nothing else is known.
   */
  private touchSource(touch: any): string {
    const source = String(touch.source || '').trim();
    const normalized = source.toLowerCase();
    const none = !source || ['direct', '(direct)', 'none', '(none)'].includes(normalized);
    if (!none) {
      const known = knownSource(source);
      if (known) return known;
      if (normalized.includes('instagram')) return 'Instagram';
      if (normalized.includes('facebook')) return 'Facebook';
      if (normalized.includes('google')) return 'Google';
      if (normalized.includes('tiktok')) return 'TikTok';
      return source;
    }
    if (touch.gclid || touch.wbraid || touch.gbraid) return 'Google';
    if (touch.fbclid || touch.fbc) return 'Facebook';
    return source ? 'Direct' : 'Website';
  }

  /**
   * Meta, Google and TikTok side by side: what the ads cost and the orders whose last click was such
   * an ad. Orders from the same place that carry no sign of an ad are counted apart (`unmarked`).
   */
  private buildAdChannels(orders: any[], spendRows: AdDay[], contribution: Map<string, any>, metaKnown: boolean, googleUsed: boolean, tiktok: TiktokState, days: number): any[] {
    const row = (key: string, label: string) => ({ key, label, orders: 0, delivered: 0, lost: 0, revenue: 0, contribution: 0, costKnown: true, unmarked: 0 });
    const rows: Record<string, any> = { meta: row('meta', 'Meta'), google: row('google', 'Google'), tiktok: row('tiktok', 'TikTok') };
    const channelOf: Record<string, string> = { Facebook: 'meta', Instagram: 'meta', Google: 'google', TikTok: 'tiktok' };
    orders.forEach((order) => {
      const touch = order.attribution?.lastTouch;
      const channel = touch && rows[channelOf[this.touchSource(touch)]];
      if (!channel) return;
      const paid = !!(touch.campaign || touch.campaignId || touch.gclid || touch.wbraid || touch.gbraid) || /cpc|ppc|paid|(^|[^a-z])ads?([^a-z]|$)/i.test(String(touch.medium || ''));
      if (!paid) {
        if (!this.isLossOrder(order)) channel.unmarked++;
        return;
      }
      if (this.isLossOrder(order)) {
        channel.lost++;
        return;
      }
      const result = contribution.get(String(order._id));
      channel.orders++;
      channel.revenue += this.number(order.grandTotal);
      channel.contribution += result?.amount || 0;
      if (result?.cogs?.missingItems) channel.costKnown = false;
      if (this.isDeliveredOrder(order)) channel.delivered++;
    });
    const sum = (field: 'metaSpend' | 'googleSpend' | 'tiktokSpend' | 'views' | 'clicks' | 'tiktokViews' | 'tiktokClicks') => spendRows.reduce((total, day) => total + this.number(day[field]), 0);
    const reported = (channel: string) => spendRows.reduce((total, day) => total + day.breakdown.filter((ad) => ad.channel === channel).reduce((count, ad) => count + ad.purchases, 0), 0);
    Object.assign(rows.meta, { spend: metaKnown ? sum('metaSpend') : null, views: null, clicks: null, reported: reported('meta') });
    Object.assign(rows.google, { spend: googleUsed ? sum('googleSpend') : null, views: googleUsed ? sum('views') : null, clicks: googleUsed ? sum('clicks') : null, reported: googleUsed ? reported('google') : null });
    // A cost that is not known is never a zero.
    const tiktokUsed = tiktok.connected && tiktok.missingDays < days;
    Object.assign(rows.tiktok, { spend: tiktokUsed && !tiktok.noRate ? sum('tiktokSpend') : null, views: tiktokUsed ? sum('tiktokViews') : null, clicks: tiktokUsed ? sum('tiktokClicks') : null, reported: tiktokUsed ? reported('tiktok') : null, missingDays: tiktok.missingDays });
    return Object.values(rows)
      .filter((one) => one.key === 'meta' || one.spend || one.views || one.orders || one.unmarked || (one.key === 'google' && googleUsed) || (one.key === 'tiktok' && tiktok.connected))
      .map(({ costKnown, contribution: beforeAds, ...one }) => ({
        ...one,
        costPerOrder: one.spend !== null && one.orders ? one.spend / one.orders : null,
        profitAfterAds: one.spend !== null && costKnown ? beforeAds - one.spend : null,
      }));
  }

  private buildSourcePerformance(orders: any[], manualSales: any[]): any {
    const sources = new Map<string, any>();
    const rowFor = (label: string) => {
      if (!sources.has(label)) {
        sources.set(label, {
          label,
          orders: 0,
          validOrders: 0,
          delivered: 0,
          losses: 0,
          revenue: 0,
          units: 0,
        });
      }
      return sources.get(label);
    };

    orders.forEach((order) => {
      const row = rowFor(this.orderSourceLabel(order));
      const isLoss = this.isLossOrder(order);
      row.orders++;
      if (this.isDeliveredOrder(order)) row.delivered++;
      if (isLoss) {
        row.losses++;
        return;
      }
      row.validOrders++;
      row.revenue += this.number(order.grandTotal);
      row.units += (order.orderedItems || []).reduce(
        (sum: number, item: any) => sum + Math.max(1, this.number(item.quantity, 1)),
        0,
      );
    });

    manualSales.forEach((sale) => {
      const row = rowFor('Admin');
      const count = Math.max(1, this.number(sale.orders, 1));
      const isLoss = ['cancelled', 'refunded', 'returned'].includes(sale.outcome);
      row.orders += count;
      if (sale.outcome === 'delivered') row.delivered += count;
      if (isLoss) {
        row.losses += count;
        return;
      }
      row.validOrders += count;
      row.revenue += this.number(sale.revenue);
      row.units += (sale.products || []).reduce(
        (sum: number, item: any) => sum + Math.max(1, this.number(item.quantity, 1)),
        0,
      );
    });

    const rows = Array.from(sources.values());
    const totalOrders = rows.reduce((sum, row) => sum + row.orders, 0);
    const totalRevenue = rows.reduce((sum, row) => sum + row.revenue, 0);
    const totalUnits = rows.reduce((sum, row) => sum + row.units, 0);
    return {
      totalOrders,
      totalRevenue,
      totalUnits,
      rows: rows
        .map((row) => ({
          ...row,
          orderShare: totalOrders ? (row.orders / totalOrders) * 100 : 0,
          revenueShare: totalRevenue ? (row.revenue / totalRevenue) * 100 : 0,
          deliveryRate: row.orders ? (row.delivered / row.orders) * 100 : 0,
          lossRate: row.orders ? (row.losses / row.orders) * 100 : 0,
        }))
        .sort((a, b) => b.orders - a.orders || b.revenue - a.revenue),
    };
  }

  private buildOrderQuality(
    orders: any[],
    manualSales: any[],
    orderContribution: Map<string, any>,
    spendRows: AdDay[],
    customerHistory: Map<string, any>,
  ): any {
    const statusCounts: Record<string, number> = {
      placed: orders.length,
      active: 0,
      confirmed: 0,
      delivered: 0,
      cancelled: 0,
      refunded: 0,
      returned: 0,
    };
    orders.forEach((order) => {
      const status = Number(order.orderStatus);
      if (!this.isDeliveredOrder(order) && !this.isLossOrder(order) && ACTIVE_STATUSES.includes(status)) statusCounts.active++;
      if ([OrderStatus.CONFIRM, OrderStatus.PROCESSING, OrderStatus.SHIPPING, OrderStatus.Courier].includes(status)) statusCounts.confirmed++;
      if (this.isDeliveredOrder(order)) statusCounts.delivered++;
      if (status === OrderStatus.CANCEL || this.courierStatus(order) === 'cancelled') statusCounts.cancelled++;
      if (status === OrderStatus.REFUND) statusCounts.refunded++;
      if (status === OrderStatus.RETURN) statusCounts.returned++;
    });
    manualSales.forEach((sale) => {
      const count = this.number(sale.orders, 1);
      statusCounts.placed += count;
      if (sale.outcome === 'delivered') statusCounts.delivered += count;
      else if (sale.outcome === 'cancelled') statusCounts.cancelled += count;
      else if (sale.outcome === 'refunded') statusCounts.refunded += count;
      else if (sale.outcome === 'returned') statusCounts.returned += count;
      else statusCounts.active += count;
    });

    const segment = (
      keyFn: (order: any) => string,
      manualKeyFn?: (sale: any) => string,
    ) => {
      const map = new Map<string, any>();
      orders.forEach((order) => {
        const key = keyFn(order) || 'Unknown';
        if (!map.has(key)) map.set(key, { label: key, orders: 0, delivered: 0, losses: 0, revenue: 0 });
        const row = map.get(key);
        row.orders++;
        row.revenue += this.number(order.grandTotal);
        if (this.isDeliveredOrder(order)) row.delivered++;
        if (this.isLossOrder(order)) row.losses++;
      });
      if (manualKeyFn) {
        manualSales.forEach((sale) => {
          const key = manualKeyFn(sale) || 'Unknown';
          if (!map.has(key)) map.set(key, { label: key, orders: 0, delivered: 0, losses: 0, revenue: 0 });
          const row = map.get(key);
          const count = this.number(sale.orders, 1);
          row.orders += count;
          row.revenue += this.number(sale.revenue);
          if (sale.outcome === 'delivered') row.delivered += count;
          if (['cancelled', 'refunded', 'returned'].includes(sale.outcome)) row.losses += count;
        });
      }
      return Array.from(map.values())
        .map((row) => ({
          ...row,
          deliveryRate: row.orders ? (row.delivered / row.orders) * 100 : 0,
          lossRate: row.orders ? (row.losses / row.orders) * 100 : 0,
          revenueBasis: 'actual',
        }))
        .sort((a, b) => b.orders - a.orders)
        .slice(0, 12);
    };

    const campaignSpend = new Map<string, any>();
    spendRows.forEach((day) => {
      (day.breakdown || []).forEach((row: any) => {
        const key = row.campaignId || row.campaignName || 'unknown';
        if (!campaignSpend.has(key)) {
          campaignSpend.set(key, {
            campaignId: row.campaignId || '',
            campaignName: row.campaignName || 'Unknown campaign',
            channel: row.channel,
            spend: 0,
            reportedPurchases: 0,
            reportedPurchaseValue: 0,
          });
        }
        const campaign = campaignSpend.get(key);
        campaign.spend += this.number(row.spend);
        campaign.reportedPurchases += this.number(row.purchases);
        campaign.reportedPurchaseValue += this.number(row.purchaseValue);
      });
    });
    const campaignOrders = new Map<string, any>();
    const campaignKey = (value: any) => String(value || '').trim().toLowerCase();
    orders.forEach((order) => {
      const touch = order.attribution?.lastTouch || {};
      const key = campaignKey(touch.campaignId || touch.campaign);
      if (!key) return;
      if (!campaignOrders.has(key)) {
        campaignOrders.set(key, {
          orders: 0,
          delivered: 0,
          revenue: 0,
          contribution: 0,
        });
      }
      const row = campaignOrders.get(key);
      row.orders++;
      row.revenue += this.number(order.grandTotal);
      row.contribution += orderContribution.get(String(order._id))?.amount || 0;
      if (this.isDeliveredOrder(order)) row.delivered++;
    });
    const campaigns = Array.from(campaignSpend.entries()).map(([key, spendRow]) => {
      const outcome =
        campaignOrders.get(campaignKey(spendRow.campaignId)) ||
        campaignOrders.get(campaignKey(spendRow.campaignName)) ||
        campaignOrders.get(campaignKey(key)) ||
        { orders: 0, delivered: 0, revenue: 0, contribution: 0 };
      return {
        ...spendRow,
        ...outcome,
        costPerOrder: outcome.orders ? spendRow.spend / outcome.orders : null,
        costPerDeliveredOrder: outcome.delivered ? spendRow.spend / outcome.delivered : null,
        attributedContributionAfterAds: outcome.contribution - spendRow.spend,
        moneyBasis: {
          spend: 'actual',
          reportedPurchaseValue: 'actual',
          revenue: 'actual',
          contribution: 'estimated',
          costPerOrder: outcome.orders ? 'allocated' : 'unavailable',
          costPerDeliveredOrder: outcome.delivered ? 'allocated' : 'unavailable',
          attributedContributionAfterAds: 'estimated',
        },
      };
    }).sort((a, b) => b.spend - a.spend);

    return {
      status: {
        ...statusCounts,
        deliveryRate: statusCounts.placed ? (statusCounts.delivered / statusCounts.placed) * 100 : 0,
        cancellationRate: statusCounts.placed ? (statusCounts.cancelled / statusCounts.placed) * 100 : 0,
        refundRate: statusCounts.placed ? (statusCounts.refunded / statusCounts.placed) * 100 : 0,
        returnRate: statusCounts.placed ? (statusCounts.returned / statusCounts.placed) * 100 : 0,
      },
      bySource: segment(
        (order) => this.orderSourceLabel(order),
        () => 'Admin',
      ),
      byPayment: segment(
        (order) => order.paymentType || 'Unknown',
        (sale) => sale.paymentStatus || 'Unknown',
      ),
      byLocation: segment((order) => order.division?.name || order.city || 'Unknown'),
      byOrderValue: segment((order) => {
        const value = this.number(order.grandTotal);
        if (value < 500) return 'Under ৳500';
        if (value < 1000) return '৳500–999';
        if (value < 2000) return '৳1,000–1,999';
        return '৳2,000+';
      }),
      byCustomerType: segment((order) => {
        const history = customerHistory.get(String(order.phoneNo));
        if (!history) return 'Unknown';
        return moment(history.firstOrderAt).isSame(moment(order.createdAt)) ? 'New' : 'Repeat';
      }),
      campaigns,
    };
  }

  private buildCustomerCohorts(
    orders: any[],
    contribution: Map<string, any>,
    customerHistory: Map<string, any>,
  ): any {
    const validOrders = orders.filter((order) => !this.isLossOrder(order));
    const customers = new Map<string, any>();
    validOrders.forEach((order) => {
      const phone = String(order.phoneNo || '');
      if (!phone) return;
      const history = customerHistory.get(phone);
      const type = history && moment(history.firstOrderAt).isSame(moment(order.createdAt))
        ? 'new'
        : 'repeat';
      if (!customers.has(phone)) {
        customers.set(phone, { type, revenue: 0, contribution: 0, orders: 0 });
      }
      const customer = customers.get(phone);
      if (type === 'new') customer.type = 'new';
      customer.orders++;
      customer.revenue += this.number(order.grandTotal);
      customer.contribution += contribution.get(String(order._id))?.amount || 0;
    });
    const histories = Array.from(customerHistory.values());
    const reorderIntervals: number[] = [];
    histories.forEach((history: any) => {
      const dates = history.orderDates || [];
      for (let index = 1; index < dates.length; index++) {
        reorderIntervals.push(moment(dates[index]).diff(moment(dates[index - 1]), 'days', true));
      }
    });
    const rows = Array.from(customers.values());
    const aggregate = (type: string) => {
      const selected = rows.filter((row) => row.type === type);
      return {
        customers: selected.length,
        orders: selected.reduce((sum, row) => sum + row.orders, 0),
        revenue: this.money(selected.reduce((sum, row) => sum + row.revenue, 0), 'actual'),
        contribution: this.money(
          selected.reduce((sum, row) => sum + row.contribution, 0),
          'estimated',
        ),
      };
    };
    return {
      customersInRange: customers.size,
      new: aggregate('new'),
      repeat: aggregate('repeat'),
      secondPurchaseRate: histories.length
        ? (histories.filter((history: any) => this.number(history.totalOrders) >= 2).length / histories.length) * 100
        : null,
      averageReorderIntervalDays: reorderIntervals.length
        ? reorderIntervals.reduce((sum, value) => sum + value, 0) / reorderIntervals.length
        : null,
      lifetimeRevenueForCustomers: this.money(
        histories.reduce((sum: number, history: any) => sum + this.number(history.customerRevenue), 0),
        'actual',
      ),
    };
  }

  private buildFunnel(analytics: any, orders: number, delivered: number): any {
    const source = analytics.funnel || {};
    const stages = [
      { key: 'visitors', label: 'Visitors', value: source.page_view ?? null },
      { key: 'productViews', label: 'Product views', value: source.view_item ?? null },
      { key: 'addToCart', label: 'Add to cart', value: source.add_to_cart ?? null },
      { key: 'checkout', label: 'Checkout', value: source.begin_checkout ?? null },
      { key: 'orders', label: 'Orders', value: orders },
      { key: 'delivered', label: 'Delivered', value: delivered },
    ];
    let largestDrop = null;
    stages.forEach((stage: any, index) => {
      const previous = index ? stages[index - 1].value : null;
      stage.conversionFromPrevious = previous && stage.value !== null
        ? (stage.value / previous) * 100
        : null;
      if (previous && stage.value !== null) {
        const drop = previous - stage.value;
        if (!largestDrop || drop > largestDrop.lost) {
          largestDrop = {
            from: stages[index - 1].label,
            to: stage.label,
            lost: drop,
            conversion: stage.conversionFromPrevious,
          };
        }
      }
    });
    return {
      available: analytics.available,
      reason: analytics.reason || null,
      stages,
      largestDrop,
    };
  }

  private buildOpportunities(
    products: any[],
    orderQuality: any,
    spendRows: AdDay[],
    orders: any[],
    contributionBeforeAds: number,
    validOrderCount: number,
  ): any[] {
    const items: any[] = [];
    const priority: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
    products.forEach((product) => {
      if (product.recommendation === 'Restock') {
        items.push({
          type: 'stock',
          priority: product.stock <= 0 ? 'critical' : 'high',
          title: `Restock ${product.name}`,
          detail: product.stock <= 0
            ? 'This product is out of stock while demand exists.'
            : `Estimated stock cover is ${Math.round(product.stockCoverageDays)} days.`,
          action: 'Restock',
          productId: product.productId,
        });
      } else if (product.recommendation === 'Improve Page') {
        items.push({
          type: 'conversion',
          priority: 'high',
          title: `Improve ${product.name}`,
          detail: `${product.views} tracked viewers produced ${product.orders} orders.`,
          action: 'Improve Page',
          productId: product.productId,
        });
      } else if (product.recommendation === 'Scale') {
        items.push({
          type: 'growth',
          priority: 'medium',
          title: `Scale ${product.name}`,
          detail: `${Math.round(product.margin.value)}% product margin across ${product.orders} orders.`,
          action: 'Scale',
          productId: product.productId,
        });
      } else if (product.recommendation === 'Reduce Promotion') {
        items.push({
          type: 'quality',
          priority: 'high',
          title: `Review promotion for ${product.name}`,
          detail: `${Math.round(product.cancellationRate)}% of its orders ended as cancellation, refund, or return.`,
          action: 'Reduce Promotion',
          productId: product.productId,
        });
      }
    });

    const avgPreAdContribution = validOrderCount ? contributionBeforeAds / validOrderCount : 0;
    (orderQuality.campaigns || []).forEach((campaign) => {
      if (campaign.costPerDeliveredOrder !== null && avgPreAdContribution > 0 && campaign.costPerDeliveredOrder > avgPreAdContribution) {
        items.push({
          type: 'campaign',
          priority: 'critical',
          title: `Reduce spend on ${campaign.campaignName}`,
          detail: `Cost per delivered order is ৳${Math.round(campaign.costPerDeliveredOrder)}, above the average pre-ad contribution of ৳${Math.round(avgPreAdContribution)}.`,
          action: 'Reduce Promotion',
          campaignId: campaign.campaignId,
        });
      }
    });

    if (orderQuality.status.cancellationRate >= 15 && orders.length >= 10) {
      items.push({
        type: 'quality',
        priority: 'critical',
        title: 'Investigate cancelled orders',
        detail: `${Math.round(orderQuality.status.cancellationRate)}% of placed orders were cancelled in this range.`,
        action: 'Review Orders',
      });
    }
    if (!this.metaDays(spendRows)) {
      items.push({
        type: 'data',
        priority: 'high',
        title: 'Connect or log advertising spend',
        detail: 'Profit after advertising cannot be trusted without spend for the selected range.',
        action: 'Add Spend',
      });
    }
    return items
      .sort((a, b) => priority[b.priority] - priority[a.priority])
      .slice(0, 5)
      .map((item) => ({ ...item, key: this.opportunityKey(item) }));
  }

  private buildTrend(
    orders: any[],
    manualSales: any[],
    spendRows: AdDay[],
    contribution: Map<string, any>,
  ): any[] {
    const map = new Map<string, any>();
    const get = (date: string) => {
      if (!map.has(date)) {
        map.set(date, {
          date,
          revenue: 0,
          orders: 0,
          copies: 0,
          deliveredOrders: 0,
          realizedRevenue: 0,
          expectedContributionBeforeAds: 0,
          realizedContributionBeforeAds: 0,
          adSpend: null,
          profitUnavailable: false,
        });
      }
      return map.get(date);
    };
    orders.forEach((order) => {
      const date = moment(order.createdAt).tz(DASHBOARD_TIME_ZONE).format('YYYY-MM-DD');
      const row = get(date);
      if (!this.isLossOrder(order)) {
        row.revenue += this.number(order.grandTotal);
        row.orders++;
        // Counted like the books table: every line of a valid order.
        (order.orderedItems || []).forEach((item: any) => { row.copies += Math.max(1, this.number(item.quantity, 1)); });
        row.expectedContributionBeforeAds += contribution.get(String(order._id))?.amount || 0;
        if (contribution.get(String(order._id))?.cogs?.missingItems) row.profitUnavailable = true;
      }
      if (this.isDeliveredOrder(order)) {
        row.deliveredOrders++;
        row.realizedRevenue += this.number(order.grandTotal);
        row.realizedContributionBeforeAds += contribution.get(String(order._id))?.amount || 0;
      }
    });
    manualSales.forEach((sale) => {
      const row = get(sale.date);
      const manualContribution =
        this.number(sale.revenue) -
        this.number(sale.cost) -
        this.manualCourierCost(sale) -
        this.manualPackagingCost(sale) -
        this.manualPaymentFee(sale) -
        this.number(sale.refundAmount) -
        this.number(sale.returnLoss);
      if (!['cancelled', 'refunded', 'returned'].includes(sale.outcome)) {
        row.revenue += this.number(sale.revenue);
        row.orders += this.number(sale.orders, 1);
        row.expectedContributionBeforeAds += manualContribution;
        if (!this.hasNumber(sale.cost)) row.profitUnavailable = true;
      }
      if (sale.outcome === 'delivered') {
        row.deliveredOrders += this.number(sale.orders, 1);
        row.realizedRevenue += this.number(sale.revenue);
        row.realizedContributionBeforeAds += manualContribution;
      }
    });
    spendRows.forEach((spend) => {
      if (spend.metaKnown) get(spend.date).adSpend = this.number(spend.spend);
    });
    return Array.from(map.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((row) => ({
        ...row,
        expectedContribution: row.adSpend === null || row.profitUnavailable
          ? null
          : row.expectedContributionBeforeAds - row.adSpend,
        realizedContribution: row.adSpend === null || row.profitUnavailable
          ? null
          : row.realizedContributionBeforeAds - (
            row.revenue ? row.adSpend * (row.realizedRevenue / row.revenue) : 0
          ),
        moneyBasis: {
          revenue: 'actual',
          realizedRevenue: 'actual',
          adSpend: row.adSpend === null ? 'unavailable' : 'actual',
          expectedContributionBeforeAds: row.profitUnavailable ? 'unavailable' : 'estimated',
          realizedContributionBeforeAds: row.profitUnavailable ? 'unavailable' : 'estimated',
          expectedContribution: row.adSpend === null || row.profitUnavailable ? 'unavailable' : 'estimated',
          realizedContribution: row.adSpend === null || row.profitUnavailable ? 'unavailable' : 'allocated',
        },
      }));
  }

  private buildDataQuality(
    quality: any,
    orderCount: number,
    spendRows: AdDay[],
    analytics: any,
    days: number,
    google: GoogleState,
    tiktok: TiktokState,
    tiktokUnknown: boolean,
  ): any {
    const costRecords = quality.totalItems + quality.manualSales;
    const knownManualCosts = quality.manualSales - quality.manualMissingCosts;
    const cogsCoverage = costRecords
      ? ((quality.snapshotItems + quality.fallbackItems + knownManualCosts) / costRecords) * 100
      : 100;
    const historicalCogsCoverage = costRecords
      ? ((quality.snapshotItems + knownManualCosts) / costRecords) * 100
      : 100;
    const courierCoverage = orderCount ? (quality.actualCourierOrders / orderCount) * 100 : 100;
    const operationalCoverage = orderCount ? (quality.completeOperationalOrders / orderCount) * 100 : 100;
    const attributionCoverage = orderCount ? (quality.attributionOrders / orderCount) * 100 : 100;
    const spendCoverage = Math.min(100, (this.metaDays(spendRows) / Math.max(days, 1)) * 100);
    const score =
      cogsCoverage * 0.35 +
      courierCoverage * 0.2 +
      operationalCoverage * 0.15 +
      attributionCoverage * 0.15 +
      spendCoverage * 0.1 +
      (analytics.available ? 100 : 0) * 0.05;
    const warnings: string[] = [];
    if (quality.fallbackItems) warnings.push(`${quality.fallbackItems} line items use current catalog cost as an estimate.`);
    if (quality.missingItems) warnings.push(`${quality.missingItems} line items have no usable product cost.`);
    if (quality.manualMissingCosts) warnings.push(`${quality.manualMissingCosts} phone or WhatsApp entries have no product cost.`);
    if (courierCoverage < 100) warnings.push('Some orders use the customer delivery charge as a courier-cost estimate.');
    if (operationalCoverage < 100) warnings.push(`Some orders use the ৳${DEFAULT_PACKAGING_COST} packaging estimate.`);
    if (spendCoverage < 100) warnings.push(`Advertising spend covers ${Math.round(spendCoverage)}% of selected days.`);
    if (google.missingDays) warnings.push(`Google Ads cost is missing for ${google.missingDays} day${google.missingDays === 1 ? '' : 's'}, so profit is shown too high by that cost.`);
    if (google.noRate) warnings.push('Google Ads cost is not counted yet: enter the dollar rate in the Google ads menu.');
    const tiktokWarnings: string[] = [];
    if (tiktokUnknown) tiktokWarnings.push('TikTok ads brought orders, but their cost is not connected, so profit is shown too high by that cost.');
    if (tiktok.missingDays) tiktokWarnings.push(`TikTok ads cost is missing for ${tiktok.missingDays} day${tiktok.missingDays === 1 ? '' : 's'}, so profit is shown too high by that cost.`);
    if (tiktok.staleSince) tiktokWarnings.push(`TikTok ads cost last came in on ${moment(tiktok.staleSince).tz(DASHBOARD_TIME_ZONE).format('D MMMM [at] HH:mm')}. What was spent after that is not in the profit yet.`);
    if (tiktok.noRate) tiktokWarnings.push('TikTok ads cost is not counted yet: enter the dollar rate in the TikTok ads menu.');
    const typedTwice = spendRows.filter((row) => row.metaTyped && this.number(row.tiktokSpend) > 0).length;
    if (typedTwice) tiktokWarnings.push(`On ${typedTwice} day${typedTwice === 1 ? '' : 's'} the Meta cost was typed in by hand. If TikTok cost was part of that amount, it now counts twice: sync Meta for ${typedTwice === 1 ? 'that day' : 'those days'}.`);
    warnings.push(...tiktokWarnings);
    if (!analytics.available) warnings.push(analytics.reason || 'GA4 funnel data is unavailable.');
    return {
      score: Math.round(score),
      cogsCoverage: Math.round(cogsCoverage),
      historicalCogsCoverage: Math.round(historicalCogsCoverage),
      actualCourierCoverage: Math.round(courierCoverage),
      operationalCostCoverage: Math.round(operationalCoverage),
      attributionCoverage: Math.round(attributionCoverage),
      adSpendAvailable: spendCoverage === 100,
      adSpendCoverage: Math.round(spendCoverage),
      funnelAvailable: analytics.available,
      warnings,
      tiktokWarnings, // also shown next to the profit
    };
  }

  private metaDays(spendRows: AdDay[]): number {
    return spendRows.filter((row) => row.metaKnown).length;
  }

  private profitMissingFields(quality: any, orders: number, hasSpend: boolean): string[] {
    const missing: string[] = [];
    if (quality.fallbackItems) missing.push('Historical COGS is estimated for some line items.');
    if (quality.missingItems) missing.push('COGS is unavailable for some line items.');
    if (quality.manualMissingCosts) missing.push('Product cost is unavailable for some phone or WhatsApp entries.');
    if (quality.actualCourierOrders < orders) missing.push('Actual courier cost is missing for some orders.');
    if (quality.completeOperationalOrders < orders) missing.push(`Packaging uses the ৳${DEFAULT_PACKAGING_COST} per-order estimate where no value is saved.`);
    if (!hasSpend) missing.push('Advertising spend is unavailable.');
    return missing;
  }

  private opportunityKey(opportunity: any): string {
    const identity = [
      opportunity.type,
      opportunity.productId || opportunity.campaignId || '',
      opportunity.title,
      opportunity.action,
    ].join('|');
    return createHash('sha256').update(identity).digest('hex').slice(0, 20);
  }

  private sanitizeSummarySnapshot(summary: any): Record<string, number | null> {
    const keys = [
      'expectedContribution',
      'realizedContribution',
      'netRevenue',
      'deliveredOrders',
      'contributionMargin',
      'costPerDeliveredOrder',
    ];
    return keys.reduce((snapshot, key) => {
      const raw = summary?.[key];
      const value = typeof raw === 'number' ? raw : this.metricValue(raw);
      snapshot[key] = value === null || value === undefined || !Number.isFinite(Number(value))
        ? null
        : Math.round(Number(value) * 100) / 100;
      return snapshot;
    }, {} as Record<string, number | null>);
  }

  private async attachExperimentState(opportunities: any[], summary: any): Promise<void> {
    if (!opportunities.length) return;
    const keys = opportunities.map((item) => item.key);
    const actions = await this.analyticsActionModel
      .find({ opportunityKey: { $in: keys } })
      .sort({ actedOnAt: -1 })
      .lean();
    const latest = new Map<string, any>();
    actions.forEach((action: any) => {
      if (!latest.has(action.opportunityKey)) latest.set(action.opportunityKey, action);
    });
    const current = this.sanitizeSummarySnapshot(summary);
    opportunities.forEach((opportunity) => {
      const action = latest.get(opportunity.key);
      opportunity.actedOn = Boolean(action);
      if (!action) return;
      opportunity.actedOnAt = action.actedOnAt;
      opportunity.experiment = {
        rangeStart: action.rangeStart,
        rangeEnd: action.rangeEnd,
        note: action.note || '',
        baseline: action.baseline,
        change: Object.keys(current).reduce((result, key) => {
          const before = action.baseline?.[key];
          const after = current[key];
          result[key] = before === null || before === undefined || after === null
            ? null
            : Math.round((after - before) * 100) / 100;
          return result;
        }, {} as Record<string, number | null>),
      };
    });
  }

  private buildComparison(current: any, previous: any): any {
    const keys = [
      'expectedContribution',
      'realizedContribution',
      'netRevenue',
      'deliveredOrders',
      'placedOrders',
      'averageOrderValue',
      'contributionMargin',
      'adSpend',
      'costPerDeliveredOrder',
    ];
    return keys.reduce((result, key) => {
      const currentValue = this.metricValue(current[key]);
      const previousValue = this.metricValue(previous[key]);
      const changePct = currentValue === null || previousValue === null || previousValue === 0
        ? null
        : ((currentValue - previousValue) / Math.abs(previousValue)) * 100;
      result[key] = { current: currentValue, previous: previousValue, changePct };
      return result;
    }, {} as Record<string, any>);
  }

  private metricValue(metric: any): number | null {
    if (!metric) return null;
    if (metric.amount !== undefined) return metric.amount;
    if (metric.value !== undefined) return metric.value;
    return null;
  }

  private async getGa4Analytics(start: Date, end: Date): Promise<any> {
    const propertyId = this.configService.get<string>('GA4_PROPERTY_ID');
    const clientEmail = this.configService.get<string>('GA4_CLIENT_EMAIL');
    const rawPrivateKey = this.configService.get<string>('GA4_PRIVATE_KEY');
    if (!propertyId || !clientEmail || !rawPrivateKey) {
      return {
        available: false,
        reason: 'GA4_PROPERTY_ID, GA4_CLIENT_EMAIL, or GA4_PRIVATE_KEY is not configured.',
        funnel: {},
        products: {},
      };
    }
    // Dhaka midnight is still the previous day in UTC, so toISOString() would add a day.
    const startDate = moment(start).tz(DASHBOARD_TIME_ZONE).format('YYYY-MM-DD');
    const endDate = moment(end).tz(DASHBOARD_TIME_ZONE).format('YYYY-MM-DD');
    const funnelEvents = ['page_view', 'view_item', 'add_to_cart', 'begin_checkout'];
    const productEvents = ['view_item', 'add_to_cart'];
    try {
      const auth = new google.auth.JWT({
        email: clientEmail,
        key: rawPrivateKey.replace(/\\n/g, '\n'),
        scopes: ['https://www.googleapis.com/auth/analytics.readonly'],
      });
      const analyticsData = google.analyticsdata({ version: 'v1beta', auth });
      const property = `properties/${propertyId}`;
      const [funnelReport, productReport] = await Promise.all([
        analyticsData.properties.runReport({
          property,
          requestBody: {
            dateRanges: [{ startDate, endDate }],
            dimensions: [{ name: 'eventName' }],
            metrics: [{ name: 'totalUsers' }],
            dimensionFilter: {
              filter: { fieldName: 'eventName', inListFilter: { values: funnelEvents } },
            },
          },
        }),
        analyticsData.properties.runReport({
          property,
          requestBody: {
            dateRanges: [{ startDate, endDate }],
            dimensions: [{ name: 'itemId' }, { name: 'eventName' }],
            metrics: [{ name: 'eventCount' }],
            dimensionFilter: {
              filter: { fieldName: 'eventName', inListFilter: { values: productEvents } },
            },
          },
        }),
      ]);

      const funnel = (funnelReport.data.rows || []).reduce((map: any, row: any) => {
        const event = row.dimensionValues?.[0]?.value;
        map[event] = this.number(row.metricValues?.[0]?.value);
        return map;
      }, {});

      const products = (productReport.data.rows || []).reduce((map: any, row: any) => {
        const productId = row.dimensionValues?.[0]?.value;
        const event = row.dimensionValues?.[1]?.value;
        const count = this.number(row.metricValues?.[0]?.value);
        if (!productId) return map;
        if (!map[productId]) map[productId] = { views: 0, carts: 0 };
        if (event === 'view_item') map[productId].views = count;
        if (event === 'add_to_cart') map[productId].carts = count;
        return map;
      }, {});

      return { available: true, funnel, products };
    } catch (error) {
      this.logger.warn(`GA4 decision query failed: ${error?.message || error}`);
      return {
        available: false,
        reason: 'GA4 query failed; verify the property ID and service account credentials.',
        funnel: {},
        products: {},
      };
    }
  }

  private money(amount: number | null, basis: MoneyBasis, missing: string[] = []): any {
    return {
      amount: amount === null ? null : Math.round(amount * 100) / 100,
      currency: 'BDT',
      basis,
      missing,
    };
  }

  private number(value: any, fallback = 0): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  private courierStatus(order: any): string {
    return String(order?.courierStatus?.status || '').trim().toLowerCase();
  }

  private isDeliveredOrder(order: any): boolean {
    return (
      Number(order?.orderStatus) === OrderStatus.DELIVERED ||
      this.courierStatus(order) === 'delivered'
    );
  }

  private isLossOrder(order: any): boolean {
    return (
      LOSS_STATUSES.includes(Number(order?.orderStatus)) ||
      this.courierStatus(order) === 'cancelled'
    );
  }

  private hasActualCourierCost(order: any): boolean {
    return (
      this.hasNumber(order?.actualCourierCost) ||
      this.hasNumber(order?.courierStatus?.deliveryCharge)
    );
  }

  private orderCourierCost(order: any): number {
    if (this.hasNumber(order?.actualCourierCost)) {
      return this.number(order.actualCourierCost);
    }
    if (this.hasNumber(order?.courierStatus?.deliveryCharge)) {
      return this.number(order.courierStatus.deliveryCharge);
    }
    return this.number(order?.deliveryCharge);
  }

  private orderPackagingCost(order: any): number {
    return this.hasNumber(order?.packagingCost)
      ? this.number(order.packagingCost)
      : DEFAULT_PACKAGING_COST;
  }

  private isCodOrder(order: any): boolean {
    const paymentType = String(order?.paymentType || '')
      .toLowerCase()
      .replace(/[^a-z]/g, '');
    return paymentType === 'cod' || paymentType === 'cashondelivery';
  }

  private orderPaymentFee(order: any): number {
    if (this.hasNumber(order?.paymentFee)) return this.number(order.paymentFee);
    return this.isCodOrder(order)
      ? this.number(order?.grandTotal) * COD_FEE_RATE
      : 0;
  }

  private manualCourierCost(sale: any): number {
    return this.hasNumber(sale?.actualCourierCost)
      ? this.number(sale.actualCourierCost)
      : this.number(sale?.deliveryCharge);
  }

  private manualPackagingCost(sale: any): number {
    return this.hasNumber(sale?.packagingCost)
      ? this.number(sale.packagingCost)
      : DEFAULT_PACKAGING_COST * Math.max(1, this.number(sale?.orders, 1));
  }

  private manualPaymentFee(sale: any): number {
    if (this.hasNumber(sale?.paymentFee)) return this.number(sale.paymentFee);
    return String(sale?.paymentStatus || '').toLowerCase() === 'paid'
      ? 0
      : this.number(sale?.revenue) * COD_FEE_RATE;
  }

  private optionalNumber(value: any): number | undefined {
    const parsed = Number(value);
    return value !== null && value !== undefined && value !== '' && Number.isFinite(parsed) && parsed >= 0
      ? parsed
      : undefined;
  }

  private publisherName(publisher: any): string | null {
    const name = publisher && typeof publisher === 'object' ? publisher.name : null;
    return typeof name === 'string' && name.trim() ? name.trim() : null;
  }

  private hasNumber(value: any): boolean {
    return this.optionalNumber(value) !== undefined;
  }

  private validObjectId(value: string): boolean {
    return /^[a-f\d]{24}$/i.test(String(value || ''));
  }
}
