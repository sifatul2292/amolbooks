import { DUA_COLLECTION_SLUGS } from '../../shared/utils/dua-collection.util';
import { DUA_LANDING_PATH } from './dua-landing-seo.utils';
// src/sitemap/sitemap.service.ts
import { Injectable } from '@nestjs/common';
import { SitemapStream, streamToPromise } from 'sitemap';
import { ProductService } from '../product/product.service';
import { BlogService } from '../blog/blog/blog.service';
import { SpecialPackageService } from '../offers/special-package/special-package.service';
import { CatalogueSeoService } from './catalogue-seo.service';
import { routePart } from '../product/product-seo.utils';

const STOREFRONT_ORIGIN = 'https://www.amolbooks.com';

@Injectable()
export class SitemapService {
  constructor(
    private readonly productService: ProductService,
    private readonly blogService: BlogService,
    private readonly specialPackageService: SpecialPackageService,
    private readonly catalogueSeoService: CatalogueSeoService,
  ) {}

  async generateSitemapXml(): Promise<string> {
    const smStream = new SitemapStream({ hostname: STOREFRONT_ORIGIN });

    smStream.write({ url: '/', changefreq: 'daily', priority: 1.0 });
    smStream.write({ url: '/product-list', changefreq: 'daily', priority: 0.9 });
    smStream.write({ url: '/category-list', changefreq: 'weekly', priority: 0.7 });
    smStream.write({ url: '/author-list', changefreq: 'weekly', priority: 0.7 });
    smStream.write({ url: '/publisher-list', changefreq: 'weekly', priority: 0.7 });
    smStream.write({ url: '/blogs', changefreq: 'weekly', priority: 0.7 });
    smStream.write({ url: '/offers', changefreq: 'daily', priority: 0.8 });
    smStream.write({ url: '/contact-us', changefreq: 'monthly', priority: 0.5 });

    const products = await this.productService.findAllPublished();
    products.forEach((product) =>
      smStream.write({
        url: `/product-details/${routePart(product.slug)}`,
        lastmod: product.updatedAt,
        changefreq: 'weekly',
        priority: 0.9,
        img: product.images?.[0]
          ? [{ url: product.images[0], title: product.name }]
          : undefined,
      }),
    );

    const dua = products.find((product) => product.slug === DUA_COLLECTION_SLUGS[0]);
    if (dua) smStream.write({ url: DUA_LANDING_PATH, lastmod: dua.updatedAt, changefreq: 'weekly', priority: 0.8 });

    const specialPackages = await this.specialPackageService.findAllForSitemap();
    specialPackages.forEach((specialPackage) =>
      smStream.write({
        url: `/special-package-details/${specialPackage._id}`,
        lastmod: specialPackage.updatedAt,
        changefreq: 'weekly',
        priority: 0.8,
        img: specialPackage.image
          ? [{ url: specialPackage.image, title: specialPackage.name }]
          : undefined,
      }),
    );

    // Author pages and the book lists of publishers and categories that have published books.
    const catalogue = await this.catalogueSeoService.sitemapEntries();
    catalogue.forEach((entry) =>
      smStream.write({
        url: entry.url,
        lastmod: entry.lastmod,
        changefreq: 'weekly',
        priority: 0.7,
        img: entry.image ? [{ url: entry.image, title: entry.name }] : undefined,
      }),
    );

    const blogs = await this.blogService.findAllPublished();
    blogs.forEach((blog) =>
      smStream.write({
        url: `/blogs/blog-details/${blog._id}`,
        lastmod: blog.updatedAt,
        changefreq: 'monthly',
        priority: 0.6,
      }),
    );

    smStream.end();
    const xml = await streamToPromise(smStream);
    return xml.toString();
  }

  async generateFbFeedXml(): Promise<string> {
    return this.productService.getMetaFeedXml();
  }
}
