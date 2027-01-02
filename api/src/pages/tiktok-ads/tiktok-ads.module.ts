import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GoogleAdSettingSchema } from '../google-ads/google-ads.schema';
import { TiktokAdsController } from './tiktok-ads.controller';
import { TiktokAdDaySchema, TiktokAdSettingSchema } from './tiktok-ads.schema';
import { TiktokAdsService } from './tiktok-ads.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: 'TiktokAdDay', schema: TiktokAdDaySchema },
      { name: 'TiktokAdSetting', schema: TiktokAdSettingSchema },
      { name: 'GoogleAdSetting', schema: GoogleAdSettingSchema },
    ]),
  ],
  controllers: [TiktokAdsController],
  providers: [TiktokAdsService],
  exports: [TiktokAdsService],
})
export class TiktokAdsModule {}
