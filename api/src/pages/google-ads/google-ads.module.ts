import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OrderSchema } from '../../schema/order.schema';
import { GoogleAdsController } from './google-ads.controller';
import { GoogleAdDaySchema, GoogleAdSettingSchema } from './google-ads.schema';
import { GoogleAdsService } from './google-ads.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: 'GoogleAdDay', schema: GoogleAdDaySchema },
      { name: 'GoogleAdSetting', schema: GoogleAdSettingSchema },
      { name: 'Order', schema: OrderSchema },
    ]),
  ],
  controllers: [GoogleAdsController],
  providers: [GoogleAdsService],
})
export class GoogleAdsModule {}
