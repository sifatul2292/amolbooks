import {
  ArrayMaxSize,
  ArrayMinSize, ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn, IsMongoId,
  IsNotEmpty,
  IsNotEmptyObject,
  IsNumber,
  IsObject,
  MaxLength,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationDto } from './pagination.dto';
import { OrderStatus } from '../enum/order.enum';

export class GiftOrderDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  senderName: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  senderPhone: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  occasion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  occasionDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  recipientAlternativePhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  message?: string;
}

export class AddOrderDto {
  @IsOptional()
  @IsBoolean()
  isGiftOrder?: boolean;

  @IsOptional()
  @IsBoolean()
  giftWrap?: boolean;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => GiftOrderDto)
  gift?: GiftOrderDto;

  @IsNotEmpty()
  @IsString()
  name: string;

  @IsNotEmpty()
  @IsString()
  phoneNo: string;

  @IsOptional()
  @IsString()
  email: string;

  @IsOptional()
  @IsString()
  orderId: string;

  @IsOptional()
  @IsString()
  city: string;

  @IsOptional()
  @IsString()
  paymentType: string;

  @IsNotEmpty()
  @IsString()
  shippingAddress: string;

  @IsOptional()
  @IsString()
  user: string;

  @IsOptional()
  @IsString()
  coupon: string;

  @IsOptional()
  @IsString()
  incompleteOrderId: string;

  @IsOptional()
  @IsObject()
  attribution: any;

  @IsOptional()
  @IsString()
  @IsIn([
    'whatsapp',
    'whatsapp_ad',
    'phone',
    'facebook',
    'instagram',
    'email',
    'walk_in',
    'other',
  ])
  manualOrderSource: string;

  @IsOptional()
  @IsString()
  manualOrderRequestId: string;

  @IsOptional()
  @IsNumber()
  actualCourierCost: number;

  @IsOptional()
  @IsNumber()
  packagingCost: number;

  @IsOptional()
  @IsNumber()
  paymentFee: number;

  @IsOptional()
  @IsNumber()
  refundAmount: number;

  @IsOptional()
  @IsNumber()
  returnLoss: number;
}

export class FilterOrderDto {
  @IsOptional()
  @IsString()
  name: string;

  @IsOptional()
  @IsBoolean()
  visibility: boolean;

  @IsOptional()
  @IsNumber()
  quantity: number;

  @IsOptional()
  @IsNumber()
  price: number;
}

export class OptionOrderDto {
  @IsOptional()
  @IsBoolean()
  deleteMany: boolean;
}

export class UpdateOrderDto {
  @IsOptional()
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsOptional()
  @IsNotEmpty()
  @IsString()
  phoneNo: string;

  @IsOptional()
  fraudChecker: any;

  @IsOptional()
  @IsString()
  adminNote: string;

  @IsOptional()
  orderStatus: any;

  @IsOptional()
  // @IsNotEmpty()
  @IsString()
  city: string;

  @IsOptional()
  @IsNotEmpty()
  @IsString()
  shippingAddress: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  ids: string[];
}

export class UpdateOrderStatusDto {
  @IsNotEmpty()
  @IsNumber()
  @IsIn([
    OrderStatus.PENDING,
    OrderStatus.CONFIRM,
    OrderStatus.PROCESSING,
    OrderStatus.SHIPPING,
    OrderStatus.DELIVERED,
    OrderStatus.CANCEL,
    OrderStatus.REFUND,
    OrderStatus.Courier,
    OrderStatus.RETURN,
    OrderStatus.HOLD,
  ])
  orderStatus: number;

  @IsOptional()
  @IsString()
  courierLink: string;

  @IsOptional()
  @IsString()
  orderId: string;

  @IsOptional()
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  phoneNo: string;
}

export class GenerateInvoicesDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsMongoId({ each: true })
  ids: string[];
}

export class FilterAndPaginationOrderDto {
  @IsOptional()
  @IsMongoId()
  publisherId?: string;

  @IsOptional()
  @IsNotEmptyObject()
  @IsObject()
  @ValidateNested()
  @Type(() => FilterOrderDto)
  filter: FilterOrderDto;

  @IsOptional()
  @IsNotEmptyObject()
  @IsObject()
  @ValidateNested()
  @Type(() => PaginationDto)
  pagination: PaginationDto;

  @IsOptional()
  @IsNotEmptyObject()
  @IsObject()
  sort: object;

  @IsOptional()
  @IsNotEmptyObject()
  @IsObject()
  select: any;
}
