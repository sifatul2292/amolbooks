import { Body, Controller, Get, HttpCode, Post, UseGuards, Version, VERSION_NEUTRAL } from '@nestjs/common';
import { AdminMetaRoles } from '../../decorator/admin-roles.decorator';
import { AdminRoles } from '../../enum/admin-roles.enum';
import { AdminJwtAuthGuard } from '../../guards/admin-jwt-auth.guard';
import { AdminRolesGuard } from '../../guards/admin-roles.guard';
import { TiktokAdsService } from './tiktok-ads.service';

@Controller('tiktok-ads')
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
export class TiktokAdsController {
  constructor(private readonly tiktokAds: TiktokAdsService) {}

  // The roles stand on every route: AdminRolesGuard does not read them from the class.
  @Version(VERSION_NEUTRAL)
  @Get('status')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  status() {
    return this.tiktokAds.status();
  }

  @Version(VERSION_NEUTRAL)
  @Post('sync')
  @HttpCode(200)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  sync(@Body() body: any) {
    return this.tiktokAds.syncPeriod(body);
  }

  @Version(VERSION_NEUTRAL)
  @Post('rate')
  @HttpCode(200)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  saveRate(@Body() body: any) {
    return this.tiktokAds.saveRate(body);
  }
}
