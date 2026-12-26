import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Logger,
  Param,
  Post,
  Query,
  UseGuards,
  UsePipes,
  ValidationPipe,
  Version,
  VERSION_NEUTRAL
} from "@nestjs/common";
import { DashboardService } from './dashboard.service';
import { DecisionDashboardService } from './decision-dashboard.service';
import { MetaTrackingHealthService } from './meta-tracking-health.service';
import { AdminRolesGuard } from '../../guards/admin-roles.guard';
import { AdminRoles } from '../../enum/admin-roles.enum';
import { AdminMetaRoles } from '../../decorator/admin-roles.decorator';
import { AdminJwtAuthGuard } from '../../guards/admin-jwt-auth.guard';
import { ResponsePayload } from '../../interfaces/core/response-payload.interface';
import { FilterAndPaginationOrderDto } from '../../dto/order.dto';

@Controller('dashboard')
export class DashboardController {
  private logger = new Logger(DashboardController.name);

  constructor(
    private dashboardService: DashboardService,
    private decisionDashboardService: DecisionDashboardService,
    private metaTrackingHealthService: MetaTrackingHealthService,
  ) {}

  /**
   * Per-day view of whether Meta actually received a Purchase for each order,
   * and by which path. Meta's own coverage stats cannot show lost events.
   */
  @Version(VERSION_NEUTRAL)
  @Get('meta-tracking-health')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  @UseGuards(AdminRolesGuard)
  @UseGuards(AdminJwtAuthGuard)
  async getMetaTrackingHealth(
    @Query('days') days: string,
  ): Promise<ResponsePayload> {
    return await this.metaTrackingHealthService.getMetaTrackingHealth(days);
  }

  /**
   * GET
   * getAdminDashboard()
   */

  @Version(VERSION_NEUTRAL)
  @Get('/admin-dashboard')
  @UseGuards(AdminJwtAuthGuard)
  // @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  // @UseGuards(AdminRolesGuard)
  // @UseGuards(AdminJwtAuthGuard)
  async getAdminDashboard(
    @Query('q') searchString: string,
  ): Promise<ResponsePayload> {
    // GET requests don't support body, so we pass empty filter object
    const filterOrderDto: FilterAndPaginationOrderDto = {
      filter: null,
      pagination: null,
      sort: null,
      select: null,
    };
    return await this.dashboardService.getAdminDashboard(
      filterOrderDto,
      searchString,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Get('/order-dashboard')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN, AdminRoles.EDITOR)
  @UseGuards(AdminRolesGuard)
  @UseGuards(AdminJwtAuthGuard)
  @UsePipes(ValidationPipe)
  async getOrderDashboard(): Promise<ResponsePayload> {
    return await this.dashboardService.getOrderDashboard();
  }

  @Get('/graph')
  @UseGuards(AdminJwtAuthGuard)
  async getSalesData(@Query('period') period: string) {
    return this.dashboardService.getSalesData(period);
  }

  @Get('sales')
  @UseGuards(AdminJwtAuthGuard)
  async getSales(@Query('period') period: string) {
    try {
      return await this.dashboardService.getSalesData(period);
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Version(VERSION_NEUTRAL)
  @Get('profit-analytics')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  @UseGuards(AdminRolesGuard)
  @UseGuards(AdminJwtAuthGuard)
  async getProfitAnalytics(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return await this.dashboardService.getProfitAnalytics(startDate, endDate);
  }

  @Version('2')
  @Get('decision-analytics')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  @UseGuards(AdminRolesGuard)
  @UseGuards(AdminJwtAuthGuard)
  async getDecisionAnalytics(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return this.decisionDashboardService.getDecisionAnalytics(startDate, endDate);
  }

  @Version('2')
  @Post('order-costs/:orderId')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  @UseGuards(AdminRolesGuard)
  @UseGuards(AdminJwtAuthGuard)
  async saveOrderCosts(@Param('orderId') orderId: string, @Body() body: any) {
    return this.decisionDashboardService.saveOrderCosts(orderId, body);
  }

  @Post('recommendation-actions')
  @Version('2')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  @UseGuards(AdminRolesGuard)
  @UseGuards(AdminJwtAuthGuard)
  markRecommendationActedOn(@Body() body: any): Promise<any> {
    return this.decisionDashboardService.markRecommendationActedOn(body);
  }

  @Version(VERSION_NEUTRAL)
  @Get('products-sold')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  @UseGuards(AdminRolesGuard)
  @UseGuards(AdminJwtAuthGuard)
  async getProductsSold(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return await this.dashboardService.getProductsSold(startDate, endDate);
  }

  @Version(VERSION_NEUTRAL)
  @Get('top-products')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  @UseGuards(AdminRolesGuard)
  @UseGuards(AdminJwtAuthGuard)
  async getTopProducts(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return await this.dashboardService.getTopProducts(startDate, endDate);
  }
  /* ── Manual Sales (WhatsApp / Phone orders) ── */

  @Version(VERSION_NEUTRAL)
  @Get('manual-sales')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  @UseGuards(AdminRolesGuard)
  @UseGuards(AdminJwtAuthGuard)
  async getManualSales(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return await this.dashboardService.getManualSales(startDate, endDate);
  }

  @Version(VERSION_NEUTRAL)
  @Post('manual-sales')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  @UseGuards(AdminRolesGuard)
  @UseGuards(AdminJwtAuthGuard)
  async addManualSale(@Body() body: any) {
    return await this.dashboardService.addManualSale(body);
  }

  @Version(VERSION_NEUTRAL)
  @Delete('manual-sales/:id')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  @UseGuards(AdminRolesGuard)
  @UseGuards(AdminJwtAuthGuard)
  async deleteManualSale(@Param('id') id: string) {
    return await this.dashboardService.deleteManualSale(id);
  }
}
