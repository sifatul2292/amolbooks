import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminSchema } from '../../schema/admin.schema';
import { OrderSchema } from '../../schema/order.schema';
import { ProductSchema } from '../../schema/product.schema';
import { SpecialPackageSchema } from '../../schema/special-package.schema';
import { MetaAdsModule } from '../meta-ads/meta-ads.module';
import { StaffActivityModule } from '../staff-activity/staff-activity.module';
import { TeamBookSchema, TeamRoutineSchema, TeamTaskAccessSchema, TeamTaskSchema } from './team-tasks.schema';
import { TeamBooksService } from './team-books.service';
import { TeamTasksController } from './team-tasks.controller';
import { TeamTasksReportService } from './team-tasks-report.service';
import { TeamTasksService } from './team-tasks.service';

// The team's to-do list and monthly report, for the admin "Team Tasks" page.
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: 'TeamTask', schema: TeamTaskSchema },
      { name: 'TeamRoutine', schema: TeamRoutineSchema },
      { name: 'TeamBook', schema: TeamBookSchema },
      { name: 'TeamTaskAccess', schema: TeamTaskAccessSchema },
      { name: 'Admin', schema: AdminSchema },
      { name: 'Order', schema: OrderSchema },
      { name: 'Product', schema: ProductSchema },
      { name: 'SpecialPackage', schema: SpecialPackageSchema },
    ]),
    StaffActivityModule,
    MetaAdsModule,
  ],
  controllers: [TeamTasksController],
  providers: [TeamTasksService, TeamBooksService, TeamTasksReportService],
  exports: [TeamTasksService],
})
export class TeamTasksModule {}
