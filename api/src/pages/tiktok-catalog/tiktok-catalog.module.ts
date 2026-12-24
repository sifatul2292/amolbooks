import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProductSchema } from '../../schema/product.schema';
import { TiktokCatalogController } from './tiktok-catalog.controller';
import { TiktokCatalogService } from './tiktok-catalog.service';

@Module({
  imports: [MongooseModule.forFeature([{ name: 'Product', schema: ProductSchema }])],
  controllers: [TiktokCatalogController],
  providers: [TiktokCatalogService],
})
export class TiktokCatalogModule {}
