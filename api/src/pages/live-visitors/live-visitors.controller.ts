import { Body, Controller, Get, HttpCode, Post, Put, Query, Req, UseGuards, Version, VERSION_NEUTRAL } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { AdminMetaRoles } from '../../decorator/admin-roles.decorator';
import { GetAdmin } from '../../decorator/get-admin.decorator';
import { AdminRoles } from '../../enum/admin-roles.enum';
import { AdminJwtAuthGuard } from '../../guards/admin-jwt-auth.guard';
import { AdminRolesGuard } from '../../guards/admin-roles.guard';
import { LiveVisitorsService } from './live-visitors.service';

@Controller('live-visitors')
export class LiveVisitorsController {
  constructor(private readonly service: LiveVisitorsService) {}

  /**
   * A shopper's browser, every 30 seconds. Not part of the shop's limit per address: many shoppers
   * share one, and these messages must not use up what the checkout needs. The service has its own.
   */
  @Version(VERSION_NEUTRAL)
  @SkipThrottle()
  @Post('here')
  @HttpCode(200)
  here(@Req() req: any) {
    const headers = req.headers || {};
    const address = String(headers['cf-connecting-ip'] || String(headers['x-forwarded-for'] || '').split(',')[0] || req.ip || '').trim();
    return { on: this.service.hear(req.body, headers, address) ? 1 : 0 };
  }

  @Version(VERSION_NEUTRAL)
  @SkipThrottle()
  @Get()
  @UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN, AdminRoles.EDITOR, AdminRoles.ACCOUNTANT)
  report() {
    return this.service.report();
  }

  /** ?days=1, 7 or 30 */
  @Version(VERSION_NEUTRAL)
  @SkipThrottle()
  @Get('pages')
  @UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN, AdminRoles.EDITOR, AdminRoles.ACCOUNTANT)
  pages(@Query('days') days: string) {
    return this.service.pages(Number(days));
  }

  @Version(VERSION_NEUTRAL)
  @Put('on')
  @UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  setOn(@Body('on') on: any, @GetAdmin() admin: any) {
    return this.service.setOn(on === true, admin);
  }
}
