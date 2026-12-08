import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as moment from 'moment-timezone';
import { OrderStatus } from '../../enum/order.enum';

const amount = (value: any): number | null =>
  value == null || value === '' || typeof value === 'boolean' ||
  !Number.isFinite(Number(value)) || Number(value) < 0 ? null : Number(value);
const round = (value: number) => Math.round(value * 100) / 100;
const key = (value: any) => String(value || '').toLowerCase();

@Injectable()
export class CampaignProductService {
  constructor(
    @InjectModel('CampaignProduct') private readonly mappings: Model<any>,
    @InjectModel('MetaAdSpend') private readonly spend: Model<any>,
    @InjectModel('Order') private readonly orders: Model<any>,
    @InjectModel('Product') private readonly products: Model<any>,
    @InjectModel('SpecialPackage') private readonly packages: Model<any>,
  ) {}

  async pair(input: { campaignId?: string; productId?: string | null }) {
    const { campaignId, productId } = input || {};
    if (typeof campaignId !== 'string' || !/^\d{1,40}$/.test(campaignId))
      throw new BadRequestException('Select a synced campaign.');
    if (productId !== null && (typeof productId !== 'string' || !/^[a-f\d]{24}$/i.test(productId)))
      throw new BadRequestException('Select a product, or clear the pairing.');
    if (!await this.spend.exists({ 'breakdown.campaignId': campaignId }))
      throw new NotFoundException('Campaign not found. Sync Meta spend first.');
    if (productId === null) {
      await this.mappings.deleteOne({ campaignId });
    } else {
      const product: any = await this.products.findById(productId).select('name').lean();
      const pack: any = product ? null : await this.packages.findById(productId).select('name').lean();
      if (!product && !pack) throw new NotFoundException('Product not found.');
      await this.mappings.findOneAndUpdate(
        { campaignId },
        { $set: { productId, productName: (product || pack).name, kind: product ? 'product' : 'package' } },
        { upsert: true, runValidators: true },
      );
    }
    return { success: true };
  }

  async report(startDate: string, endDate: string) {
    if (typeof startDate !== 'string' || typeof endDate !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate))
      throw new BadRequestException('Choose a valid date range.');
    const start = moment.tz(startDate, 'YYYY-MM-DD', true, 'Asia/Dhaka');
    const end = moment.tz(endDate, 'YYYY-MM-DD', true, 'Asia/Dhaka');
    if (!start.isValid() || !end.isValid() || start.isAfter(end))
      throw new BadRequestException('Choose a valid date range.');

    const [spendDays, mappings, products, packages]: any[][] = await Promise.all([
      this.spend.find({ date: { $gte: startDate, $lte: endDate } }).sort({ date: 1 }).lean(),
      this.mappings.find().lean(),
      this.products.find().select('_id name').sort({ name: 1 }).lean(),
      this.packages.find().select('_id name').sort({ name: 1 }).lean(),
    ]);
    const options = new Map<string, any>();
    products.forEach((product) => options.set(key(product._id), { productId: key(product._id), name: product.name, kind: 'product' }));
    packages.forEach((pack) => options.set(key(pack._id), { productId: key(pack._id), name: pack.name, kind: 'package' }));
    mappings.forEach((mapping) => {
      if (!options.has(key(mapping.productId))) options.set(key(mapping.productId), {
        productId: key(mapping.productId), name: mapping.productName, kind: mapping.kind, deleted: true,
      });
    });
    const byCampaign = new Map(mappings.map((mapping) => [mapping.campaignId, mapping]));
    const campaigns = new Map<string, any>();
    const coveredDates = new Set<string>();
    for (const day of spendDays) {
      const breakdown = day.breakdown || [];
      const dailyTotal = breakdown.reduce((sum, row) => sum + (amount(row.spend) ?? 0), 0);
      if (day.source === 'api' && Array.isArray(day.breakdown) &&
          day.currency === 'BDT' && amount(day.spend) !== null &&
          Math.abs(dailyTotal - Number(day.spend)) < 0.02 &&
          breakdown.every((row) => row.campaignId && amount(row.spend) !== null)) coveredDates.add(day.date);
      for (const row of breakdown) {
        if (!row.campaignId || amount(row.spend) === null) continue;
        if (!campaigns.has(row.campaignId)) campaigns.set(row.campaignId, {
          campaignId: row.campaignId, campaignName: row.campaignName || row.campaignId,
          spend: 0, productId: key(byCampaign.get(row.campaignId)?.productId) || null,
        });
        const campaign = campaigns.get(row.campaignId);
        campaign.spend += Number(row.spend);
        campaign.campaignName = row.campaignName || campaign.campaignName;
      }
    }
    const expectedDays = end.diff(start, 'days') + 1;
    const complete = coveredDates.size === expectedDays;
    const campaignRows = Array.from(campaigns.values()).map((row) => ({ ...row, spend: round(row.spend) }))
      .sort((a, b) => b.spend - a.spend);
    const result = new Map<string, any>();
    campaignRows.forEach((campaign) => {
      if (!campaign.productId) return;
      if (!result.has(campaign.productId)) result.set(campaign.productId, {
        ...options.get(campaign.productId), campaignIds: [], spend: 0, orders: 0, units: 0,
        deliveredOrders: 0, deliveredRevenue: 0, revenue: 0, revenueAvailable: true, unitsAvailable: true,
      });
      const row = result.get(campaign.productId);
      row.spend += campaign.spend;
      row.campaignIds.push(campaign.campaignId);
    });
    const ids = Array.from(result.keys());
    const orders: any[] = ids.length ? await this.orders.find({
      createdAt: { $gte: start.toDate(), $lt: end.clone().add(1, 'day').toDate() },
      'orderedItems._id': { $in: [...ids, ...ids.map((id) => new Types.ObjectId(id))] },
    }).select('orderedItems grandTotal deliveryCharge refundAmount orderStatus courierStatus.status').lean() : [];

    for (const order of orders) {
      const status = String(order.courierStatus?.status || '').trim().toLowerCase();
      if ([OrderStatus.CANCEL, OrderStatus.REFUND, OrderStatus.RETURN].includes(Number(order.orderStatus)) ||
          ['cancelled', 'canceled', 'returned', 'refunded'].includes(status)) continue;
      const delivered = Number(order.orderStatus) === OrderStatus.DELIVERED || status === 'delivered';
      const lines = (order.orderedItems || []).map((item) => {
        const qty = amount(item.quantity);
        const price = amount(item.salePrice ?? item.unitPrice);
        const validQty = qty !== null && Number.isInteger(qty) && qty > 0;
        return { id: key(item._id), gift: !!item.isGift, qty: validQty ? qty : null,
          weight: validQty && price !== null ? qty * price : null };
      });
      const totalWeight = lines.reduce((sum, line) => sum + (line.weight ?? 0), 0);
      const total = amount(order.grandTotal), shipping = amount(order.deliveryCharge);
      const refund = order.refundAmount == null ? 0 : amount(order.refundAmount);
      const net = total !== null && shipping !== null && refund !== null ? Math.max(0, total - shipping - refund) : null;
      const validRevenue = net !== null && lines.every((line) => line.weight !== null) && (totalWeight > 0 || net === 0);
      // Allocate the final merchandise total so mixed baskets and order discounts are respected.
      for (const id of new Set<string>(lines.filter((line) => !line.gift && result.has(line.id)).map((line) => line.id))) {
        const row = result.get(id);
        const selected = lines.filter((line) => !line.gift && line.id === id);
        row.orders++;
        if (delivered) row.deliveredOrders++;
        if (selected.some((line) => line.qty === null)) row.unitsAvailable = false;
        else row.units += selected.reduce((sum, line) => sum + line.qty, 0);
        if (!validRevenue) row.revenueAvailable = false;
        else {
          const revenue = totalWeight > 0 ? net * selected.reduce((sum, line) => sum + line.weight, 0) / totalWeight : 0;
          row.revenue += revenue;
          if (delivered) row.deliveredRevenue += revenue;
        }
      }
    }
    return { success: true, data: {
      startDate, endDate, complete, coveredDays: coveredDates.size, expectedDays,
      campaigns: campaignRows, products: Array.from(options.values()),
      results: Array.from(result.values()).map((row) => ({
        ...row, spend: round(row.spend), units: row.unitsAvailable ? row.units : null,
        revenue: row.revenueAvailable ? round(row.revenue) : null,
        deliveredRevenue: row.revenueAvailable ? round(row.deliveredRevenue) : null,
        roas: complete && row.spend > 0 && row.revenueAvailable ? round(row.revenue / row.spend) : null,
        deliveredRoas: complete && row.spend > 0 && row.revenueAvailable ? round(row.deliveredRevenue / row.spend) : null,
        costPerOrder: complete && row.orders > 0 ? round(row.spend / row.orders) : null,
      })).sort((a, b) => b.spend - a.spend),
    } };
  }
}
