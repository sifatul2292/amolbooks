import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { join } from 'path';
import { CatalogImages } from './tiktok-catalog-images';
import { CatalogItem, ORIGIN, productFields, renderFeed } from './tiktok-catalog-data';

const REFRESH = 5 * 60 * 1000;
const MAX_AGE = 15 * 60 * 1000;
const SELECT = '_id status name nameEn slug shortDescription description seoDescription salePrice afterDiscountPrice discountType discountAmount quantity stock isPreOrder hasVariations images publisher brand category sku isbn';

@Injectable()
export class TiktokCatalogService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TiktokCatalogService.name);
  readonly enabled = process.env.TIKTOK_CATALOG_ENABLED === 'true';
  readonly images = new CatalogImages(join(__dirname, '../../../upload/images'), join(__dirname, '../../../.tiktok-catalog-cache'));
  private timer: NodeJS.Timeout;
  private stopped = false;
  private snapshot: { xml: string; createdAt: number };

  constructor(@InjectModel('Product') private readonly products: Model<any>) {}

  onModuleInit() {
    if (this.enabled) this.timer = setTimeout(() => void this.refreshLoop(), 1000);
  }
  onModuleDestroy() { this.stopped = true; clearTimeout(this.timer); }

  get feed() {
    return this.enabled && this.snapshot && Date.now() - this.snapshot.createdAt <= MAX_AGE ? this.snapshot.xml : undefined;
  }

  private async refreshLoop() {
    try { await this.refresh(); }
    catch { this.logger.error('catalog refresh failed; previous snapshot retained until expiry'); }
    finally {
      if (!this.stopped) this.timer = setTimeout(() => void this.refreshLoop(), REFRESH);
    }
  }

  async refresh() {
    const start = Date.now();
    await this.images.prepare();
    const items: CatalogItem[] = [];
    const keys = new Set<string>();
    const ids = new Set<string>();
    let skipped = 0;
    let warnings = 0;
    let imageFailures = 0;
    const report = (id: string, code: string) => {
      warnings++;
      this.logger.warn('catalog product ' + (/^[a-f0-9]{24}$/.test(id) ? id : '(invalid id)') + ': ' + code);
    };
    const cursor = this.products.find({ status: 'publish' }).select(SELECT).sort({ _id: 1 }).lean().cursor();
    try {
      for await (const p of cursor) {
        const id = String(p._id ?? '');
        try {
          const item = productFields(p, code => report(id, code));
          if (ids.has(id)) throw new Error('duplicate-id');
          // Only use the actual primary cover, never a placeholder or unrelated image.
          let filename: string;
          try { filename = await this.images.convert(p.images?.[0]); }
          catch (error) {
            imageFailures++;
            const known = ['missing-image','invalid-image-url','non-local-image','unsupported-image-path','invalid-image-name','invalid-image-size','source-changed','cache-capacity-exceeded'];
            report(id, known.includes(error.message) ? error.message : error.code === 'ENOENT' ? 'source-image-not-found' : 'image-decode-or-storage-error');
            throw new Error('primary-image-unavailable-or-invalid');
          }
          item.image_link = ORIGIN + '/api/tiktok-images/' + filename;
          keys.add(filename);
          ids.add(id);
          items.push(item);
        } catch (error) {
          skipped++;
          report(id, ['invalid-id','unpublished','variant-pricing-not-verified','invalid-slug','missing-title-description-or-brand','invalid-price','invalid-discount','invalid-stored-sale-price','invalid-effective-price','invalid-storefront-quantity','duplicate-id','primary-image-unavailable-or-invalid'].includes(error.message) ? error.message : 'invalid-product');
        }
      }
    } finally { await cursor.close(); }
    // Do not publish a misleading empty feed following a systemic image/DB failure.
    if (!items.length) throw new Error('empty-catalog');
    // A widespread storage fault must not replace a healthy catalog with a tiny subset.
    if (this.snapshot && imageFailures > items.length) throw new Error('widespread-image-failure');
    this.snapshot = { xml: renderFeed(items), createdAt: Date.now() };
    try { await this.images.prune(keys); }
    catch { this.logger.warn('catalog cache cleanup failed'); }
    this.logger.log('catalog refreshed: ' + items.length + ' included, ' + skipped + ' skipped, ' + warnings + ' warnings, ' + (Date.now() - start) + 'ms');
  }
}
