import {
  ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsNotEmpty,
  IsNumber, IsObject, IsOptional, IsString, Matches, MaxLength, Min,
} from 'class-validator';
import { JAHANGIR_COLLECTION_SLUGS } from '../shared/utils/package-free-delivery.util';
import { SAHABI_COLLECTION_SLUGS } from '../shared/utils/sahabi-collection.util';

export class CollectionQuoteDto {
  @IsOptional()
  @IsIn(['abdullah-jahangir', 'sahabi-series'])
  collection?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(6)
  @ArrayUnique()
  @IsIn([...JAHANGIR_COLLECTION_SLUGS, ...SAHABI_COLLECTION_SLUGS], { each: true })
  bookSlugs: string[];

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
