import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { join } from 'path';
import { JAHANGIR_COLLECTION_SLUGS } from '../../../shared/utils/package-free-delivery.util';
import { publicationCost } from '../../../shared/utils/publication-cost.util';
import { calculateEffectiveProductPrice } from '../../../shared/utils/special-package-price.util';

const money = (value: number) => Math.round(value * 100) / 100;
const number = (value: any): number | null =>
  value === null ||
  value === undefined ||
  value === '' ||
  typeof value === 'boolean' ||
  !Number.isFinite(Number(value)) ||
  Number(value) < 0
    ? null
    : Number(value);
const quantityOf = (value: any): number | null =>
  number(value) !== null && Number.isInteger(Number(value)) && Number(value) > 0
    ? Number(value)
    : null;
const asSunnah = (name: string) =>
  /আসসুন্নাহ|আসসুন্নাত|assunnah/.test(
    String(name)
      .toLowerCase()
      .replace(/[\s\-–—_]/g, ''),
  );
const recipient = '8801730747001';

@Injectable()
export class PublicationReportService {
  constructor(
    @InjectModel('Order') private readonly orders: Model<any>,
    @InjectModel('Product') private readonly products: Model<any>,
    @InjectModel('SpecialPackage') private readonly packages: Model<any>,
    @InjectModel('Publisher') private readonly publishers: Model<any>,
  ) {}

  async report(input: { publisherId?: string; date?: string }) {
    const { publisherId, date } = input || {};
    if (typeof publisherId !== 'string' || !/^[a-f\d]{24}$/i.test(publisherId))
      throw new BadRequestException('Select a publication.');
    if (
      date !== undefined &&
      (typeof date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date)
    )
      throw new BadRequestException('Select a valid report date.');
    const publisher: any = await this.publishers
      .findById(publisherId)
      .select('name wholesaleDiscountPercent')
      .lean();
    if (!publisher) throw new NotFoundException('Publication not found.');
    // This is a current procurement estimate; immutable order cost snapshots are untouched.
    const discountPercent = asSunnah(publisher.name)
      ? 52
      : number(publisher.wholesaleDiscountPercent);
    const start = date ? new Date(date + 'T00:00:00+06:00') : null;
    const filter: any = { 'courierStatus.status': 'in_review' };
    if (start)
      filter.createdAt = {
        $gte: start,
        $lt: new Date(start.getTime() + 86400000),
      };
    const orders: any[] = await this.orders
      .find(filter)
      .select('orderId orderedItems courierData grandTotal deliveryCharge')
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    const ids = orders
      .flatMap((order) => (order.orderedItems || []).map((item) => item._id))
      .filter((id) => Types.ObjectId.isValid(id));
    const [products, packages]: any[] = await Promise.all([
      this.products
        .find({ _id: { $in: ids } })
        .select('name slug salePrice publisher discountType discountAmount')
        .lean(),
      this.packages
        .find({ _id: { $in: ids } })
        .select('name products')
        .populate(
          'products.product',
          'name slug salePrice publisher discountType discountAmount',
        )
        .lean(),
    ]);
    const productMap = new Map(
      products.map((product) => [String(product._id), product]),
    );
    const packageMap = new Map(
      packages.map((pack) => [String(pack._id), pack]),
    );
    const publisherOf = (reference: any) =>
      typeof reference === 'string' || reference instanceof Types.ObjectId
        ? String(reference)
        : String(reference?._id || '');
    const matches = (reference: any) =>
      publisherOf(reference).toLowerCase() === publisherId.toLowerCase();
    const warnings = new Set<string>();
    const rows = [];
    for (const order of orders) {
      const items = [];
      const otherItems = [];
      let allRevenue = 0;
      let invalidRevenue = false;
      for (const item of order.orderedItems || []) {
        const quantity = quantityOf(item.quantity);
        const unitRevenue = number(item.salePrice ?? item.unitPrice);
        const product: any = productMap.get(String(item._id));
        const pack: any = packageMap.get(String(item._id));
        const lineRevenue =
          quantity === null || unitRevenue === null
            ? null
            : money(quantity * unitRevenue);
        if (lineRevenue === null) invalidRevenue = true;
        else allRevenue += lineRevenue;
        if (pack) {
          const components = pack.products || [];
          if (!components.length)
            otherItems.push({
              name: String(item.name || pack.name),
              quantity,
              bundle: null,
              publisherName: null,
            });
          const weights = components.map((component) =>
            component.product &&
            number(component.product.salePrice) !== null &&
            quantityOf(component.quantity) !== null
              ? money(
                  calculateEffectiveProductPrice(component) *
                    component.quantity,
                )
              : null,
          );
          const totalWeight = weights.reduce(
            (total, weight) => total + (weight || 0),
            0,
          );
          const complete =
            weights.every((weight) => weight !== null) && components.length > 0;
          components.forEach((component, index) => {
            const book = component.product;
            const qty =
              quantity === null || quantityOf(component.quantity) === null
                ? null
                : quantity * component.quantity;
            if (!book || !matches(book.publisher)) {
              otherItems.push({
                name: String(book?.name || 'Unavailable bundle component'),
                quantity: qty,
                bundle: String(item.name || pack.name),
                publisherName: book?.publisher?.name || null,
              });
              return;
            }
            items.push({
              name: String(book.name || 'Untitled book'),
              slug: String(book.slug || ''),
              quantity: qty,
              bundle: String(item.name || pack.name),
              baseSalePrice: number(book.salePrice),
              revenue:
                complete && lineRevenue !== null
                  ? totalWeight > 0
                    ? money((lineRevenue * weights[index]) / totalWeight)
                    : lineRevenue === 0
                    ? 0
                    : null
                  : null,
            });
            if (!complete || (totalWeight === 0 && lineRevenue !== 0))
              warnings.add(
                'Some bundle components are unavailable or unpriced; affected profit is unavailable.',
              );
          });
        } else if (
          matches(
            publisherOf(item.publisher) ? item.publisher : product?.publisher,
          )
        ) {
          // Supplier discount applies to the product's Sale Price field before customer discount.
          const baseSalePrice = number(product?.salePrice);
          items.push({
            name: String(item.name || product?.name || 'Untitled book'),
            slug: String(product?.slug || item.slug || ''),
            quantity,
            bundle: null,
            baseSalePrice,
            revenue: lineRevenue,
          });
        } else {
          otherItems.push({
            name: String(item.name || product?.name || 'Untitled book'),
            quantity,
            bundle: null,
            publisherName: publisherOf(item.publisher)
              ? item.publisher?.name || null
              : product?.publisher?.name || null,
          });
        }
      }
      if (!items.length) continue;
      // Allocate the actual merchandise total, including coupons, across mixed orders.
      const grandTotal = number(order.grandTotal),
        deliveryCharge = number(order.deliveryCharge);
      const net =
        grandTotal !== null && deliveryCharge !== null
          ? money(grandTotal - deliveryCharge)
          : null;
      const factor =
        !invalidRevenue && net !== null && net >= 0 && allRevenue > 0
          ? net / allRevenue
          : allRevenue === 0 && net === 0
          ? 1
          : null;
      const revenue =
        factor !== null && items.every((item) => item.revenue !== null)
          ? money(
              items.reduce((total, item) => total + item.revenue, 0) * factor,
            )
          : null;
      const baseSaleTotal = items.every(
        (item) => item.baseSalePrice !== null && item.quantity !== null,
      )
        ? money(
            items.reduce(
              (total, item) => total + item.baseSalePrice * item.quantity,
              0,
            ),
          )
        : null;
      const cost =
        discountPercent !== null &&
        discountPercent <= 100 &&
        items.every(
          (item) => item.baseSalePrice !== null && item.quantity !== null,
        )
          ? money(
              items.reduce(
                (total, item) =>
                  total +
                  publicationCost(item.baseSalePrice, discountPercent) *
                    item.quantity,
                0,
              ),
            )
          : null;
      const provider = String(
        order.courierData?.providerName || '',
      ).toLowerCase();
      const steadfastId =
        (!provider || ['steadfast', 'steadfast courier'].includes(provider)) &&
        /^\d+$/.test(String(order.courierData?.consignmentId || ''))
          ? String(order.courierData.consignmentId)
          : null;
      rows.push({
        orderId: order.orderId,
        steadfastId,
        items,
        otherItems,
        mixed: otherItems.length > 0,
        baseSaleTotal,
        revenue,
        cost,
        profit:
          revenue !== null && cost !== null ? money(revenue - cost) : null,
      });
    }
    if (rows.some((row) => !row.steadfastId))
      warnings.add(
        'Some orders have no Steadfast ID. Sharing is blocked for the affected section until they are assigned.',
      );
    if (rows.some((row) => row.profit === null))
      warnings.add(
        'Some prices, quantities or order totals are missing. Total profit is unavailable, not zero.',
      );
    const sum = (field: string) =>
      rows.some((row) => row[field] === null)
        ? null
        : money(rows.reduce((total, row) => total + row[field], 0));
    const buildSection = (mixed: boolean) => {
      const sectionRows = rows.filter((row) => row.mixed === mixed);
      const title = mixed
        ? 'মিশ্র অর্ডার — অন্য প্রকাশনীর বইও আছে'
        : 'শুধু এই প্রকাশনীর বইয়ের অর্ডার';
      const groups = new Map<string, any>();
      for (const row of sectionRows) {
        const lines = row.items
          .map(
            (item) =>
              (item.bundle ? item.bundle + ' — ' : '') +
              item.name +
              ' × ' +
              (item.quantity ?? '?'),
          )
          .sort();
        const key = JSON.stringify(lines);
        const setCopies =
          asSunnah(publisher.name) &&
          row.items.length === JAHANGIR_COLLECTION_SLUGS.length &&
          JAHANGIR_COLLECTION_SLUGS.every((slug) =>
            row.items.some((item) => item.slug === slug),
          ) &&
          row.items.every((item) => item.quantity === row.items[0].quantity)
            ? row.items[0].quantity
            : 0;
        if (!groups.has(key))
          groups.set(key, { items: row.items, setCopies, ids: [] });
        groups
          .get(key)
          .ids.push(
            row.steadfastId || '[Steadfast ID missing: #' + row.orderId + ']',
          );
      }
      const units = sectionRows.reduce(
        (total, row) =>
          total +
          row.items.reduce((count, item) => count + (item.quantity || 0), 0),
        0,
      );
      const bn = (value: number) =>
        new Intl.NumberFormat('bn-BD', { useGrouping: false }).format(value);
      const supplierSections = [
        publisher.name +
          '\n' +
          title +
          '\nবই সরবরাহের তালিকা' +
          (date
            ? '\nঅর্ডারের তারিখ: ' +
              new Intl.DateTimeFormat('bn-BD', {
                timeZone: 'Asia/Dhaka',
                day: '2-digit',
                month: 'long',
                year: 'numeric',
              }).format(start)
            : '\nপরিসর: সব তারিখের In Review অর্ডার') +
          '\nমোট অর্ডার: ' +
          bn(sectionRows.length) +
          'টি | মোট বই: ' +
          bn(units) +
          ' কপি',
        ...Array.from(groups.values())
          .sort((a, b) => Number(b.setCopies > 0) - Number(a.setCopies > 0))
          .map((group, index) => {
            const fullSet = group.setCopies > 0;
            const title = fullSet
              ? bn(group.ids.length * group.setCopies) +
                ' সেট — ৬টি বইয়ের পূর্ণ বান্ডেল'
              : 'আলাদা বই — ' + bn(group.ids.length) + 'টি অর্ডার';
            const books = group.items
              .map(
                (item, bookIndex) =>
                  bn(bookIndex + 1) +
                  '. ' +
                  item.name +
                  (fullSet
                    ? ''
                    : ' — ' +
                      (item.quantity === null ? '?' : bn(item.quantity)) +
                      ' কপি'),
              )
              .join('\n');
            return (
              bn(index + 1) +
              ') ' +
              title +
              '\n' +
              (fullSet ? 'প্রতি সেটে ১ কপি করে:' : 'প্রতি অর্ডারে বইসমূহ:') +
              '\n' +
              books +
              '\n\n' +
              (group.ids.length === 1
                ? 'Steadfast ID: '
                : 'Steadfast IDs (' + bn(group.ids.length) + 'টি অর্ডার):\n') +
              group.ids.join('\n') +
              (fullSet ? '\nপ্রতি ID-তে ' + bn(group.setCopies) + ' সেট।' : '')
            );
          }),
      ];
      if (mixed)
        supplierSections[0] +=
          '\nনিচে শুধু এই প্রকাশনীর বই দেওয়া হয়েছে। এই অর্ডারগুলোতে অন্য প্রকাশনীর বইও আছে; একসাথে প্যাকিং প্রয়োজন।';
      return {
        key: mixed ? 'mixed' : 'publication',
        title,
        rows: sectionRows,
        orderCount: sectionRows.length,
        units,
        supplierSections,
        text: supplierSections.join('\n\n------------------------------\n\n'),
        shareable:
          sectionRows.length > 0 &&
          sectionRows.every(
            (row) =>
              row.steadfastId &&
              row.items.every((item) => item.quantity !== null),
          ),
      };
    };
    const sections = [buildSection(false), buildSection(true)];
    const supplierSections = sections
      .filter((section) => section.orderCount > 0)
      .flatMap((section) => section.supplierSections);
    const text = supplierSections.join(
      '\n\n------------------------------\n\n',
    );
    const isAsSunnah = asSunnah(publisher.name);
    return {
      success: true,
      data: {
        publisherId,
        publisherName: publisher.name,
        date: date || null,
        discountPercent,
        rows,
        sections,
        warnings: Array.from(warnings),
        orderCount: rows.length,
        units: rows.reduce(
          (sum, row) =>
            sum +
            row.items.reduce((count, item) => count + (item.quantity || 0), 0),
          0,
        ),
        baseSaleTotal: sum('baseSaleTotal'),
        revenue: sum('revenue'),
        cost: sum('cost'),
        profit: sum('profit'),
        text,
        supplierSections,
        shareable:
          rows.length > 0 &&
          rows.every(
            (row) =>
              row.steadfastId &&
              row.items.every((item) => item.quantity !== null),
          ),
        recipient: isAsSunnah ? recipient : null,
      },
    };
  }

  async pdf(input: { publisherId?: string; date?: string; section?: string }) {
    if (
      input?.section !== undefined &&
      !['publication', 'mixed'].includes(input.section)
    )
      throw new BadRequestException('Select a valid report section.');
    const { data } = await this.report(input);
    const selected = input.section
      ? data.sections.find((section) => section.key === input.section)
      : data;
    if (!selected.shareable)
      throw new BadRequestException(
        'No shareable orders. Check Steadfast IDs and book quantities.',
      );
    const PDFDocument = require('pdfkit');
    const font = join(
      __dirname,
      '../../../../../gtm-snippets/assets/fonts/NotoSansBengali.ttf',
    );
    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const document = new PDFDocument({
        size: 'A4',
        margin: 42,
        info: {
          Title:
            data.publisherName +
            ' — ' +
            (data.date || 'All In Review — all dates'),
          Author: 'Amolbooks',
        },
      });
      const chunks: Buffer[] = [];
      document.on('data', (chunk) => chunks.push(chunk));
      document.on('error', reject);
      document.on('end', () => resolve(Buffer.concat(chunks)));
      document.font(font).fontSize(10.5);
      selected.supplierSections.forEach((section, index) => {
        const height = document.heightOfString(section, { lineGap: 3 });
        if (
          index &&
          height < document.page.height - 84 &&
          document.y + height > document.page.height - 42
        )
          document.addPage();
        if (index) document.moveDown(0.7);
        const [heading, ...lines] = section.split('\n');
        document.fontSize(index ? 12 : 15).text(heading, { lineGap: 3 });
        document.fontSize(10.5).text(lines.join('\n'), { lineGap: 3 });
      });
      document.end();
    });
    return {
      buffer,
      filename:
        'supplier-orders-' +
        (input.section ? input.section + '-' : '') +
        (data.date || 'all-in-review') +
        '.pdf',
    };
  }
}
