import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProductSchema } from '../../schema/product.schema';
import { BookGuidesService } from './book-guides.service';

@Module({
  imports: [MongooseModule.forFeature([{ name: 'Product', schema: ProductSchema }])],
  providers: [BookGuidesService],
  exports: [BookGuidesService],
})
export class BookGuidesModule {}
