import { Body, Controller, Get, Headers, HttpCode, Post, UseGuards, Version, VERSION_NEUTRAL } from '@nestjs/common';
import { AdminMetaRoles } from '../../decorator/admin-roles.decorator';
import { AdminRoles } from '../../enum/admin-roles.enum';
import { AdminJwtAuthGuard } from '../../guards/admin-jwt-auth.guard';
import { AdminRolesGuard } from '../../guards/admin-roles.guard';
import { GoogleAdsService } from './google-ads.service';

@Controller('google-ads')
export class GoogleAdsController {
  constructor(private readonly googleAds: GoogleAdsService) {}

  /** For the script in Google Ads; its key is the sign-in. */
  @Version(VERSION_NEUTRAL)
  @Post('cost')
  @HttpCode(200)
  receive(@Headers('x-amolbooks-key') key: string, @Body() body: any) {
    return this.googleAds.receive(key, body);
  }

  @Version(VERSION_NEUTRAL)
  @Get('status')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  @UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
  status() {
    return this.googleAds.status();
  }

  @Version(VERSION_NEUTRAL)
  @Post('script')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  @UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
  makeScript(@Body() body: any) {
    return this.googleAds.makeScript(body);
  }

  @Version(VERSION_NEUTRAL)
  @Post('rate')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  @UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
  saveRate(@Body() body: any) {
    return this.googleAds.saveRate(body);
  }
}
