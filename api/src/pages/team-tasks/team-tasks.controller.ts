import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
  Version,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { AdminMetaRoles } from '../../decorator/admin-roles.decorator';
import { GetAdmin } from '../../decorator/get-admin.decorator';
import { AdminRoles } from '../../enum/admin-roles.enum';
import { AdminJwtAuthGuard } from '../../guards/admin-jwt-auth.guard';
import { AdminRolesGuard } from '../../guards/admin-roles.guard';
import { Admin } from '../../interfaces/admin/admin.interface';
import { TeamBooksService } from './team-books.service';
import { TeamTasksReportService } from './team-tasks-report.service';
import { TeamTasksService } from './team-tasks.service';

const ALL_STAFF = Object.values(AdminRoles);

// `as` says which owner (Sifat or Ridom) is using the shared owner account;
// it is ignored for every other account.
@Controller('team-tasks')
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
export class TeamTasksController {
  constructor(
    private readonly tasks: TeamTasksService,
    private readonly reports: TeamTasksReportService,
    private readonly workBooks: TeamBooksService,
  ) {}

  /** One day's list. Open pages refresh it and the office shares one address, so no per-address limit. */
  @Version(VERSION_NEUTRAL)
  @SkipThrottle()
  @Get()
  @AdminMetaRoles(...ALL_STAFF)
  day(@Query('date') date: string, @GetAdmin() admin: Admin, @Query('as') as: string) {
    return this.tasks.day(date, admin, as);
  }

  @Version(VERSION_NEUTRAL)
  @Get('books')
  @AdminMetaRoles(...ALL_STAFF)
  books(@Query('q') q: string) {
    return this.tasks.searchBooks(q);
  }

  @Version(VERSION_NEUTRAL)
  @Get('month')
  @AdminMetaRoles(...ALL_STAFF)
  month(@Query('month') month: string, @GetAdmin() admin: Admin, @Query('as') as: string) {
    return this.reports.month(month, admin, as);
  }

  @Version(VERSION_NEUTRAL)
  @Post()
  @HttpCode(200)
  @AdminMetaRoles(...ALL_STAFF)
  create(@Body() body: any, @GetAdmin() admin: Admin, @Query('as') as: string) {
    return this.tasks.create(body, admin, as);
  }

  /** Which books the team works on: next, working on it now, done. */
  @Version(VERSION_NEUTRAL)
  @SkipThrottle()
  @Get('working-books')
  @AdminMetaRoles(...ALL_STAFF)
  workingBooks(@GetAdmin() admin: Admin, @Query('as') as: string) {
    return this.workBooks.list(admin, as);
  }

  @Version(VERSION_NEUTRAL)
  @Post('working-books')
  @HttpCode(200)
  @AdminMetaRoles(...ALL_STAFF)
  addWorkingBook(@Body() body: any, @GetAdmin() admin: Admin, @Query('as') as: string) {
    return this.workBooks.create(body, admin, as);
  }

  @Version(VERSION_NEUTRAL)
  @Put('working-books/:id')
  @AdminMetaRoles(...ALL_STAFF)
  updateWorkingBook(@Param('id') id: string, @Body() body: any, @GetAdmin() admin: Admin, @Query('as') as: string) {
    return this.workBooks.update(id, body, admin, as);
  }

  @Version(VERSION_NEUTRAL)
  @Delete('working-books/:id')
  @AdminMetaRoles(...ALL_STAFF)
  removeWorkingBook(@Param('id') id: string, @GetAdmin() admin: Admin, @Query('as') as: string) {
    return this.workBooks.remove(id, admin, as);
  }

  /** Owners decide which employees see everyone's tasks. */
  @Version(VERSION_NEUTRAL)
  @Put('access/:adminId')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN)
  setAccess(@Param('adminId') adminId: string, @Body() body: any) {
    return this.tasks.setAccess(adminId, body?.seeAll);
  }

  @Version(VERSION_NEUTRAL)
  @Put(':id/status')
  @AdminMetaRoles(...ALL_STAFF)
  setStatus(@Param('id') id: string, @Body() body: any, @GetAdmin() admin: Admin, @Query('as') as: string) {
    return this.tasks.setStatus(id, body, admin, as);
  }

  @Version(VERSION_NEUTRAL)
  @Put(':id/date')
  @AdminMetaRoles(...ALL_STAFF)
  move(@Param('id') id: string, @Body() body: any, @GetAdmin() admin: Admin, @Query('as') as: string) {
    return this.tasks.move(id, body, admin, as);
  }

  @Version(VERSION_NEUTRAL)
  @Put(':id/steps/:step')
  @AdminMetaRoles(...ALL_STAFF)
  setStep(@Param('id') id: string, @Param('step') step: string, @Body() body: any, @GetAdmin() admin: Admin, @Query('as') as: string) {
    return this.tasks.setStep(id, step, body, admin, as);
  }

  @Version(VERSION_NEUTRAL)
  @Put(':id')
  @AdminMetaRoles(...ALL_STAFF)
  update(@Param('id') id: string, @Body() body: any, @GetAdmin() admin: Admin, @Query('as') as: string) {
    return this.tasks.update(id, body, admin, as);
  }

  /** `stop=1` also ends a repeating task. */
  @Version(VERSION_NEUTRAL)
  @Delete(':id')
  @AdminMetaRoles(...ALL_STAFF)
  remove(@Param('id') id: string, @Query('stop') stop: string, @GetAdmin() admin: Admin, @Query('as') as: string) {
    return this.tasks.remove(id, stop === '1', admin, as);
  }
}
