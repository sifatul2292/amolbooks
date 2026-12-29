import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { NextFunction, Request, Response, text } from 'express';
import { AuthorSchema } from '../../schema/author.schema';
import { BlogSchema } from '../../schema/blog.schema';
import { OrderSchema } from '../../schema/order.schema';
import { ProductSchema } from '../../schema/product.schema';
import { SpecialPackageSchema } from '../../schema/special-package.schema';
import { GoogleAdDaySchema } from '../google-ads/google-ads.schema';
import { MetaAdSpendSchema } from '../meta-ads/schema/meta-ad-spend.schema';
import { JourneysService } from './journeys.service';
import { LiveVisitorsController } from './live-visitors.controller';
import { LiveVisitorSettingSchema, ShopVisitSchema } from './live-visitors.schema';
import { LiveVisitorsService } from './live-visitors.service';

// Who is in the shop now, where they came from and how far today's visits got.
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: 'ShopVisit', schema: ShopVisitSchema },
      { name: 'LiveVisitorSetting', schema: LiveVisitorSettingSchema },
      { name: 'Order', schema: OrderSchema },
      { name: 'Product', schema: ProductSchema },
      { name: 'SpecialPackage', schema: SpecialPackageSchema },
      { name: 'Author', schema: AuthorSchema },
      { name: 'Blog', schema: BlogSchema },
      { name: 'MetaAdSpend', schema: MetaAdSpendSchema },
      { name: 'GoogleAdDay', schema: GoogleAdDaySchema },
    ]),
  ],
  controllers: [LiveVisitorsController],
  providers: [LiveVisitorsService, JourneysService],
})
export class LiveVisitorsModule implements NestModule {
  // Plain text, so the browser needs no extra question (CORS preflight) before each message.
  configure(consumer: MiddlewareConsumer) {
    const read = text({ type: 'text/plain', limit: '3kb' });
    consumer.apply((req: Request, res: Response, next: NextFunction) =>
      // Anybody can send here: a message that is too long gets a short answer, not a line in the error log.
      read(req, res, (error?: any) => (error ? res.status(error.status || 400).end() : next())),
    ).forRoutes({ path: 'live-visitors/here', method: RequestMethod.POST });
  }
}
