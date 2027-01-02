import { GuestOrdersModule } from './pages/guest-orders/guest-orders.module';
import { CustomerManagerModule } from './pages/customer-manager/customer-manager.module';
import { TeamTasksModule } from './pages/team-tasks/team-tasks.module';
import { AdminLiveModule } from './pages/admin-live/admin-live.module';
import { LiveVisitorsModule } from './pages/live-visitors/live-visitors.module';
import { ProductModule } from './pages/product/product.module';
import { BannerCaroselModule } from './pages/customization/banner/banner-carosel.module';
import { CacheModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClientIpThrottlerGuard } from './guards/client-ip-throttler.guard';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { SeoBotMiddleware } from './middleware/seo-bot.middleware';
import { RedirectUrlMiddleware } from './middleware/redirect-url.middleware';
import { RedirectUrlSchema } from './schema/redirect-url.schema';
import { ConfigModule } from '@nestjs/config';
import configuration from './config/configuration';
import { MongooseModule } from '@nestjs/mongoose';
import { UserModule } from './pages/user/user.module';
import { AdminModule } from './pages/admin/admin.module';
import { UtilsModule } from './shared/utils/utils.module';
import { UploadModule } from './pages/upload/upload.module';
import { DbToolsModule } from './shared/db-tools/db-tools.module';
import { PromoOfferModule } from './pages/offers/promo-offer/promo-offer.module';
import { JobSchedulerModule } from './shared/job-scheduler/job-scheduler.module';
import { DashboardModule } from './pages/dashboard/dashboard.module';
import { CarouselModule } from './pages/customization/carousel/carousel.module';
import { CategoryModule } from './pages/catalog/category/category.module';
import { SubCategoryModule } from './pages/catalog/sub-category/sub-category.module';
import { PublisherModule } from './pages/catalog/publisher/publisher.module';
import { AuthorModule } from './pages/catalog/author/author.module';
import { BlogModule } from './pages/blog/blog/blog.module';
import { ContactModule } from './pages/contact/contact/contact.module';
import { NewsletterModule } from './pages/contact/newsletter/newsletter.module';
import { TagModule } from './pages/catalog/tag/tag.module';
import { BrandModule } from './pages/catalog/brand/brand.module';
import { ReviewModule } from './pages/review/review.module';
import { ProfileModule } from './pages/profile/profile/profile.module';
import { OrderModule } from './pages/sales/order/order.module';
import { CourierScheduleModule } from './pages/sales/courier-schedule/courier-schedule.module';
import { OrderAssistModule } from './pages/sales/order-assist/order-assist.module';
import { WhatsappModule } from './shared/whatsapp/whatsapp.module';
import { ReviewRequestModule } from './pages/review-request/review-request.module';
import { ShippingChargeModule } from './pages/sales/shipping-charge/shipping-charge.module';
import { CouponModule } from './pages/offers/coupon/coupon.module';
import { AdditionalPageModule } from './pages/additional-page/additional-page.module';
import { CartModule } from './pages/cart/cart.module';
import { WishListModule } from './pages/wish-list/wish-list.module';
import { MultiPromoOfferModule } from './pages/offers/multi-promo-offer/multi-Promo-offer.module';
import { DiscountPercentModule } from './pages/discount-percent/discount-percent.module';
import { FileFolderModule } from './pages/file-folder/file-folder.module';
import { GalleryModule } from './pages/gallery/gallery.module';
import { SpecialPackageModule } from './pages/offers/special-package/special-package.module';
import { ShopInformationModule } from './pages/customization/shop-information/shop-information.module';
import { ManuscriptModule } from './pages/manuscript/manuscript.module';
import { YoutubeVideoModule } from './pages/youtube-video/youtube-video.module';
import { AreaModule } from './pages/address/area/area.module';
import { ZoneModule } from './pages/address/zone/zone.module';
import { DivisionModule } from './pages/address/division/division.module';
import { PopupModule } from './pages/customization/popup/popup.module';
import { BlogCommentModule } from './pages/blog-comments/blog-comment.module';
import { PaymentModule } from './pages/payment/payment.module';
import { BulkSmsModule } from './shared/bulk-sms/bulk-sms.module';
import { EmailModule } from './shared/email/email.module';
import { SslcommerzModule } from './shared/sslcommerz/sslcommerz.module';
import { PraptisthanaModule } from './pages/praptisthana/praptisthana.module';
import { OtpModule } from './pages/otp/otp.module';
import { NotificationModule } from './pages/notification/notification.module';
import { OrderOfferModule } from './pages/offers/order-offer/order-offer.module';
import { ActivitiesModule } from './pages/activities/activities/activities.module';
import { ActivitiesCommentModule } from './pages/activities-comments/activities-comment.module';
import { SeoPageModule } from './pages/seo-page/seo-page.module';
import { join } from 'path';
import { ServeStaticModule } from '@nestjs/serve-static';
import { SitemapModule } from './pages/sitemap/sitemap.module';
import { TiktokCatalogModule } from './pages/tiktok-catalog/tiktok-catalog.module';
import { RedirectUrlModule } from './pages/redirect-url/redirect-url.module';
import { SettingModule } from './pages/customization/setting/setting.module';
import { FbCatalogModule } from './shared/fb-catalog/fb-catalog.module';
import { AnalyticsModule } from './shared/analytics/analytics.module';
import { PosthogModule } from './shared/posthog/posthog.module';
import { GtmModule } from './pages/gtm/gtm.module';
import { CourierModule } from './shared/courier/courier.module';
import { PreOrderModule } from './pages/pre-order/pre-order.module';
import { GoogleAdsModule } from './pages/google-ads/google-ads.module';
import { TiktokAdsModule } from './pages/tiktok-ads/tiktok-ads.module';
import { MetaAdsModule } from './pages/meta-ads/meta-ads.module';
@Module({
  imports: [
    CustomerManagerModule,
    TeamTasksModule,
    AdminLiveModule,
    LiveVisitorsModule,
    ServeStaticModule.forRoot(
      {
        rootPath: join(__dirname, '..', 'upload', 'invoice'),
        serveRoot: '/invoice',
      },
      // Serve the Angular SPA for all non-API routes.
      // Bots hitting product and special-package detail routes are intercepted
      // first by SeoBotMiddleware before reaching ServeStatic.
      {
        rootPath: join(__dirname, '..', '..', 'ui', 'dist', 'angular-ui', 'browser'),
        exclude: ['/api/(.*)'],
        serveStaticOptions: {
          index: false,
          setHeaders: (res: any, filePath: string) => {
            if (/\.(js|css|woff2?|ttf|eot|ico|svg|png|jpg|jpeg|gif|webp)$/.test(filePath)) {
              // Cache JS/CSS for 1 day (not immutable — we patch dist files without rebuilding)
              res.setHeader('Cache-Control', 'public, max-age=86400');
            } else {
              // index.html and other HTML — must revalidate so deploys take effect immediately
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            }
          },
        },
      },
    ),
    ThrottlerModule.forRoot({
      ttl: 60,    // 60-second window
      limit: 120, // 120 requests per 60s globally (generous for normal use)
    }),
    ConfigModule.forRoot({
      load: [configuration],
      isGlobal: true,
    }),
    MongooseModule.forRoot(configuration().mongoCluster, {
      maxPoolSize: 20,
      minPoolSize: 5,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      serverSelectionTimeoutMS: 8000,
      heartbeatFrequencyMS: 10000,
      retryWrites: true,
      retryReads: true,
    }),
    CacheModule.register({ ttl: 300, max: 500, isGlobal: true }),
    MongooseModule.forFeature([{ name: 'RedirectUrl', schema: RedirectUrlSchema }]),
    AdminModule,
    UserModule,
    UtilsModule,
    DbToolsModule,
    UploadModule,
    PromoOfferModule,
    JobSchedulerModule,
    DashboardModule,
    ProductModule,
    CarouselModule,
    BannerCaroselModule,
    CategoryModule,
    SubCategoryModule,
    PublisherModule,
    AuthorModule,
    BlogModule,
    ContactModule,
    NewsletterModule,
    TagModule,
    ReviewModule,
    ProfileModule,
    OrderModule,
    CourierScheduleModule,
    OrderAssistModule,
    WhatsappModule,
    ReviewRequestModule,
    GuestOrdersModule,
    ShippingChargeModule,
    CouponModule,
    AdditionalPageModule,
    BrandModule,
    CartModule,
    WishListModule,
    MultiPromoOfferModule,
    DiscountPercentModule,
    FileFolderModule,
    GalleryModule,
    SpecialPackageModule,
    ShopInformationModule,
    UserModule,
    ManuscriptModule,
    ContactModule,
    YoutubeVideoModule,
    DivisionModule,
    AreaModule,
    PopupModule,
    ZoneModule,
    BulkSmsModule,
    EmailModule,
    SslcommerzModule,
    PaymentModule,
    BlogCommentModule,
    PraptisthanaModule,
    OtpModule,
    NotificationModule,
    OrderOfferModule,
    ActivitiesModule,
    ActivitiesCommentModule,
    SeoPageModule,
    SitemapModule,
    TiktokCatalogModule,
    RedirectUrlModule,
    SettingModule,
    AnalyticsModule,
    PosthogModule,
    GtmModule,
    FbCatalogModule,
    CourierModule,
    PreOrderModule,
    GoogleAdsModule,
    TiktokAdsModule,
    MetaAdsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    SeoBotMiddleware,
    RedirectUrlMiddleware,
    { provide: APP_GUARD, useClass: ClientIpThrottlerGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Redirect middleware runs first for all non-API GET routes.
    // If a redirect rule matches the incoming path, it returns 301 immediately.
    consumer
      .apply(RedirectUrlMiddleware)
      .exclude('api/(.*)')
      .forRoutes({ path: '*', method: 0 });
    // Bot-detection middleware runs after redirect check.
    consumer
      .apply(SeoBotMiddleware)
      .exclude('api/(.*)')
      .forRoutes({ path: '*', method: 0 }); // 0 = RequestMethod.GET
  }
}
