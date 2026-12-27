import { AMOL_COLLECTION_SLUGS, AMOL_UPSELL_SLUGS } from '../shared/utils/amol-collection.util';
import {
  ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsNotEmpty,
  IsInt, IsNumber, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min,
} from 'class-validator';
import { JAHANGIR_CHECKOUT_SLUGS, SEERAT_COLLECTION_SLUGS } from '../shared/utils/package-free-delivery.util';
import { SAHABI_COLLECTION_SLUGS } from '../shared/utils/sahabi-collection.util';
import { DUA_COLLECTION_CHECKOUT_SLUGS } from '../shared/utils/dua-collection.util';
import { PORO_COLLECTION_SLUGS } from '../shared/utils/poro-collection.util';

export class CollectionQuoteDto {
  @IsOptional()
  @IsIn(['abdullah-jahangir', 'sahabi-series', 'seerat-sunnah', 'poro-series', 'dua-bishwokosh', 'amol-bissokosh'])
  collection?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(11)
  @ArrayUnique()
  @IsIn([...JAHANGIR_CHECKOUT_SLUGS, ...SAHABI_COLLECTION_SLUGS, ...SEERAT_COLLECTION_SLUGS, ...PORO_COLLECTION_SLUGS, ...DUA_COLLECTION_CHECKOUT_SLUGS, ...AMOL_COLLECTION_SLUGS, ...AMOL_UPSELL_SLUGS], { each: true })
  bookSlugs: string[];

  // Copy count of the main Dua or Amol book; other collections retain one copy per title.
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  quantity?: number;

  @IsString()
  @MaxLength(1000)
  shippingAddress: string;

  @IsIn(['1', '2'])
  deliveryOptions: string;
}

export class CollectionCheckoutDto extends CollectionQuoteDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(25)
  phoneNo: string;

  @IsNotEmpty()
  shippingAddress: string;

  @IsIn(['cash_on_delivery', 'online_payment'])
  paymentType: string;

  @IsString()
  @Matches(/^collection_[A-Za-z0-9_-]{16,80}$/)
  requestId: string;

  @IsNumber()
  @Min(0)
  expectedTotal: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsOptional()
  @IsObject()
  attribution?: any;
}
