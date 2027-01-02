import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { MetaAdsController } from './meta-ads.controller';
import { MetaAdsService } from './meta-ads.service';
import { CampaignProductService } from './campaign-product.service';
import { CampaignProductSchema } from './schema/campaign-product.schema';
import { OrderSchema } from '../../schema/order.schema';
import { ProductSchema } from '../../schema/product.schema';
import { SpecialPackageSchema } from '../../schema/special-package.schema';
import { GoogleAdDaySchema } from '../google-ads/google-ads.schema';
import { TiktokAdsModule } from '../tiktok-ads/tiktok-ads.module';
import { MetaAdSpendSchema, MetaTokenSchema } from './schema/meta-ad-spend.schema';

@Module({
  imports: [
    HttpModule,
    TiktokAdsModule,
    MongooseModule.forFeature([
      { name: 'MetaAdSpend', schema: MetaAdSpendSchema },
      { name: 'MetaToken', schema: MetaTokenSchema },
      { name: 'CampaignProduct', schema: CampaignProductSchema },
      { name: 'Order', schema: OrderSchema },
      { name: 'Product', schema: ProductSchema },
      { name: 'SpecialPackage', schema: SpecialPackageSchema },
      { name: 'GoogleAdDay', schema: GoogleAdDaySchema },
    ]),
  ],
  controllers: [MetaAdsController],
  providers: [MetaAdsService, CampaignProductService],
  exports: [MetaAdsService, CampaignProductService],
})
export class MetaAdsModule {}
