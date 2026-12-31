import { Body, Controller, Header, HttpCode, Param, Post, UsePipes, ValidationPipe } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { OrderOtpSendDto, OrderOtpVerifyDto } from './guest-orders.dto';
import { OrderOtpService } from './order-otp.service';

@Controller('order-otp')
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
export class OrderOtpController {
  constructor(private readonly service: OrderOtpService) {}

  // Many phones share one address on mobile internet, so the limits per order and per number do the work.
  @Post(':id/send')
  @HttpCode(200)
  @Throttle(20, 60)
  @Header('Cache-Control', 'no-store')
  send(@Param('id') id: string, @Body() dto: OrderOtpSendDto) {
    return this.service.send(id, dto.again === true);
  }

  @Post(':id/verify')
  @HttpCode(200)
  @Throttle(30, 60)
  @Header('Cache-Control', 'no-store')
  verify(@Param('id') id: string, @Body() dto: OrderOtpVerifyDto) {
    return this.service.verify(id, dto.code);
  }

  @Post(':id/skip')
  @HttpCode(200)
  @Throttle(30, 60)
  @Header('Cache-Control', 'no-store')
  skip(@Param('id') id: string) {
    return this.service.skip(id);
  }
}
