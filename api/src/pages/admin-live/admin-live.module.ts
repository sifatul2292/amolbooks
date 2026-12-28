import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IncompleteOrderSchema } from '../../schema/incomplete-order.schema';
import { OrderSchema } from '../../schema/order.schema';
import { WhatsappChatSchema } from '../../shared/whatsapp/whatsapp-chat.schema';
import { TeamTasksModule } from '../team-tasks/team-tasks.module';
import { AdminLiveController } from './admin-live.controller';
import { AdminLiveService } from './admin-live.service';

// Live numbers for the admin menu and the order list.
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: 'Order', schema: OrderSchema },
      { name: 'IncompleteOrder', schema: IncompleteOrderSchema },
      { name: 'WhatsappChat', schema: WhatsappChatSchema },
    ]),
    TeamTasksModule,
  ],
  controllers: [AdminLiveController],
  providers: [AdminLiveService],
})
export class AdminLiveModule {}
