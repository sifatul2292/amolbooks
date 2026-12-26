import {
  Body,
  Controller,
  Get,
  Logger,
  Post,
  Query,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
  Version,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { AddSettingDto } from './dto/setting.dto';
import { SettingService } from './setting.service';
import { publicSettingSelect } from './public-setting';
import { AdminJwtAuthGuard } from '../../../guards/admin-jwt-auth.guard';
import { OptionalAdminJwtAuthGuard } from '../../../guards/optional-admin-jwt-auth.guard';
import { ResponsePayload } from '../../../interfaces/core/response-payload.interface';

@Controller('setting')
export class SettingController {
  private logger = new Logger(SettingController.name);

  constructor(private settingService: SettingService) {}

  /**
   * addSetting
   * insertManySetting
   */
  @Post('/add')
  @UsePipes(ValidationPipe)
  @UseGuards(AdminJwtAuthGuard)
  async addSetting(
    @Body()
    addSettingDto: AddSettingDto,
  ): Promise<ResponsePayload> {
    return await this.settingService.addSetting(addSettingDto);
  }

  @Version(VERSION_NEUTRAL)
  @Get('/get')
  @UseGuards(OptionalAdminJwtAuthGuard)
  async getSetting(
    @Query('select') select: string,
    @Req() req: any,
  ): Promise<ResponsePayload> {
    return await this.settingService.getSetting(
      req.user ? select : publicSettingSelect(select),
    );
  }

  @Version(VERSION_NEUTRAL)
  @Get('/get-chat-link')
  @UsePipes(ValidationPipe)
  async getChatLink(

  ): Promise<ResponsePayload> {
    return await this.settingService.getChatLink();
  }
}
