import { Controller, Get, Query, UseGuards, Version, VERSION_NEUTRAL } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { AdminMetaRoles } from '../../decorator/admin-roles.decorator';
import { GetAdmin } from '../../decorator/get-admin.decorator';
import { AdminRoles } from '../../enum/admin-roles.enum';
import { AdminJwtAuthGuard } from '../../guards/admin-jwt-auth.guard';
import { AdminRolesGuard } from '../../guards/admin-roles.guard';
import { AdminLiveService } from './admin-live.service';

/** Open admin pages ask every few seconds, and the office shares one address: no per-address limit. */
@Controller('admin-live')
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
export class AdminLiveController {
  constructor(private readonly service: AdminLiveService) {}

  @Version(VERSION_NEUTRAL)
  @SkipThrottle()
  @Get()
  @AdminMetaRoles(...Object.values(AdminRoles))
  live(@GetAdmin() admin: any, @Query('as') as: string, @Query('fresh') fresh: string) {
    return this.service.live(admin, as, fresh === '1');
  }
}
