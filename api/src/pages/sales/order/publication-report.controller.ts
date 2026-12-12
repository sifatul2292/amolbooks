import {
  Body,
  Controller,
  Post,
  Res,
  UseGuards,
  Version,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { Response } from 'express';
import { AdminMetaRoles } from '../../../decorator/admin-roles.decorator';
import { AdminRoles } from '../../../enum/admin-roles.enum';
import { AdminJwtAuthGuard } from '../../../guards/admin-jwt-auth.guard';
import { AdminRolesGuard } from '../../../guards/admin-roles.guard';
import { PublicationReportService } from './publication-report.service';

@Controller('order/publication-report')
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
export class PublicationReportController {
  constructor(private readonly reports: PublicationReportService) {}

  @Post()
  @Version(VERSION_NEUTRAL)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  report(@Body() body: { publisherId?: string; date?: string }) {
    return this.reports.report(body);
  }

  @Post('pdf')
  @Version(VERSION_NEUTRAL)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  async pdf(
    @Body() body: { publisherId?: string; date?: string; section?: string },
    @Res() response: Response,
  ) {
    const { buffer, filename } = await this.reports.pdf(body);
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader(
      'Content-Disposition',
      'attachment; filename="' + filename + '"',
    );
    response.setHeader('Cache-Control', 'no-store');
    return response.send(buffer);
  }
}
