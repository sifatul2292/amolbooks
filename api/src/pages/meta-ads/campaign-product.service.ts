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
const selectedProducts = (mapping: any) => mapping?.products?.length
  ? mapping.products : mapping?.productId ? [mapping] : [];

@Injectable()
export class CampaignProductService {
  constructor(
    @InjectModel('CampaignProduct') private readonly mappings: Model<any>,
    @InjectModel('MetaAdSpend') private readonly spend: Model<any>,
    @InjectModel('Order') private readonly orders: Model<any>,
    @InjectModel('Product') private readonly products: Model<any>,
    @InjectModel('SpecialPackage') private readonly packages: Model<any>,
  ) {}

  async pair(input: { campaignId?: string; productId?: string | null; productIds?: string[] }) {
    const { campaignId, productId, productIds } = input || {};
    if (typeof campaignId !== 'string' || !/^\d{1,40}$/.test(campaignId))
      throw new BadRequestException('Select a synced campaign.');
    const multiple = productIds !== undefined;
    const selection = multiple ? productIds : productId === null ? [] : [productId];
    if (!Array.isArray(selection) || (multiple && productId !== undefined) ||
        selection.some((id) => typeof id !== 'string' || !/^[a-f\d]{24}$/i.test(id)))
      throw new BadRequestException('Select valid products, or clear the pairing.');
    const ids = Array.from(new Set(selection.map(key)));
    if (!await this.spend.exists({ 'breakdown.campaignId': campaignId }))
      throw new NotFoundException('Campaign not found. Sync Meta spend first.');
    const existing: any = await this.mappings.findOne({ campaignId }).lean();
    if (!multiple && existing?.products?.length > 1)
      throw new BadRequestException('Reload the panel to edit a multi-product pairing.');
    if (!ids.length) {
      await this.mappings.deleteOne({ campaignId });
    } else {
      const [products, packages]: any[][] = await Promise.all([
        this.products.find({ _id: { $in: ids } }).select('name').lean(),
        this.packages.find({ _id: { $in: ids } }).select('name').lean(),
      ]);
      const found = new Map<string, any>();
      packages.forEach((pack) => found.set(key(pack._id), { productId: pack._id, productName: pack.name, kind: 'package' }));
      products.forEach((product) => found.set(key(product._id), { productId: product._id, productName: product.name, kind: 'product' }));
      selectedProducts(existing).forEach((product) => {
        if (!found.has(key(product.productId))) found.set(key(product.productId), {
          productId: product.productId, productName: product.productName, kind: product.kind,
        });
      });
      if (ids.some((id) => !found.has(id))) throw new NotFoundException('Product not found.');
      const selected = ids.map((id) => found.get(id));
      await this.mappings.findOneAndUpdate(
        { campaignId },
        // Keep the original fields readable on rollback; the full selection is retained alongside them.
        { $set: { ...selected[0], products: selected } },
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
    mappings.flatMap(selectedProducts).forEach((mapping) => {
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
          productIds: selectedProducts(byCampaign.get(row.campaignId)).map((product) => key(product.productId)),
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
    const groups = new Set<any>();
    const productGroups = new Map<string, any>();
    campaignRows.forEach((campaign) => {
      if (!campaign.productIds.length) return;
      const shared = new Set<any>(campaign.productIds.map((id) => productGroups.get(id)).filter(Boolean));
      const row = shared.values().next().value || {
        productIds: [], campaignIds: [], spend: 0, orders: 0, units: 0,
        deliveredOrders: 0, deliveredRevenue: 0, revenue: 0, revenueAvailable: true, unitsAvailable: true,
      };
      // Connected campaigns share one product group so no spend or product revenue is repeated.
      shared.forEach((other) => {
        if (other === row) return;
        row.productIds.push(...other.productIds);
        row.campaignIds.push(...other.campaignIds);
        row.spend += other.spend;
        groups.delete(other);
      });
      row.productIds = Array.from(new Set([...row.productIds, ...campaign.productIds]));
      row.productIds.forEach((id) => productGroups.set(id, row));
      row.spend += campaign.spend;
      row.campaignIds.push(campaign.campaignId);
      groups.add(row);
    });
    const ids = Array.from(productGroups.keys());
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
      for (const row of new Set<any>(lines.filter((line) => !line.gift && productGroups.has(line.id)).map((line) => productGroups.get(line.id)))) {
        const selected = lines.filter((line) => !line.gift && productGroups.get(line.id) === row);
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
    const grouped = Array.from(groups);
    const pairedSpend = grouped.reduce((sum, row) => sum + row.spend, 0);
    const revenue = grouped.every((row) => row.revenueAvailable)
      ? grouped.reduce((sum, row) => sum + row.revenue, 0) : null;
    return { success: true, data: {
      startDate, endDate, complete, coveredDays: coveredDates.size, expectedDays,
      campaigns: campaignRows, products: Array.from(options.values()),
      summary: {
        totalAdSpend: round(spendDays.reduce((sum, day) => sum + (amount(day.spend) ?? 0), 0)),
        pairedAdSpend: round(pairedSpend), revenue: revenue === null ? null : round(revenue),
        averageRoas: complete && pairedSpend > 0 && revenue !== null ? round(revenue / pairedSpend) : null,
        unpairedCampaigns: campaignRows.filter((campaign) => !campaign.productIds.length).length,
      },
      results: grouped.map((row) => ({
        ...row, spend: round(row.spend), units: row.unitsAvailable ? row.units : null,
        products: row.productIds.map((id) => options.get(id)),
        productId: row.productIds[0],
        name: row.productIds.map((id) => options.get(id).name).join(' + '),
        kind: row.productIds.length === 1 ? options.get(row.productIds[0]).kind : 'group',
        revenue: row.revenueAvailable ? round(row.revenue) : null,
        deliveredRevenue: row.revenueAvailable ? round(row.deliveredRevenue) : null,
        roas: complete && row.spend > 0 && row.revenueAvailable ? round(row.revenue / row.spend) : null,
        deliveredRoas: complete && row.spend > 0 && row.revenueAvailable ? round(row.deliveredRevenue / row.spend) : null,
        costPerOrder: complete && row.orders > 0 ? round(row.spend / row.orders) : null,
      })).sort((a, b) => b.spend - a.spend),
    } };
  }
}
