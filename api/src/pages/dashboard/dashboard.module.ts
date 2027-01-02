import { Module } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { DashboardController } from './dashboard.controller';
import { MongooseModule } from '@nestjs/mongoose';
import { UserSchema } from '../../schema/user.schema';
import { AdminSchema } from '../../schema/admin.schema';
import { ProductSchema } from '../../schema/product.schema';
import { OrderSchema } from '../../schema/order.schema';
import { ManualSaleSchema } from '../../schema/manual-sale.schema';
import { HttpModule } from '@nestjs/axios';
import { DecisionDashboardService } from './decision-dashboard.service';
import { AnalyticsActionSchema } from './schema/analytics-action.schema';
import { MetaAdSpendSchema } from '../meta-ads/schema/meta-ad-spend.schema';
import { GoogleAdDaySchema } from '../google-ads/google-ads.schema';
import { TiktokAdsModule } from '../tiktok-ads/tiktok-ads.module';
import { MetaTrackingHealthService } from './meta-tracking-health.service';
import { SpecialPackageSchema } from '../../schema/special-package.schema';

@Module({
  imports: [
    HttpModule,
    TiktokAdsModule,
    MongooseModule.forFeature([
      { name: 'Admin', schema: AdminSchema },
      { name: 'User', schema: UserSchema },
      { name: 'Product', schema: ProductSchema },
      { name: 'Order', schema: OrderSchema },
      { name: 'ManualSale', schema: ManualSaleSchema },
      { name: 'MetaAdSpend', schema: MetaAdSpendSchema },
      { name: 'GoogleAdDay', schema: GoogleAdDaySchema },
      { name: 'AnalyticsAction', schema: AnalyticsActionSchema },
      { name: 'SpecialPackage', schema: SpecialPackageSchema },
    ]),
  ],
  providers: [
    DashboardService,
    DecisionDashboardService,
    MetaTrackingHealthService,
  ],
  controllers: [DashboardController],
})
export class DashboardModule {}
