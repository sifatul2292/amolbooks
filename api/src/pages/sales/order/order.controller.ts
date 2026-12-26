import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Logger,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
  Version,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { Request } from 'express';
import { AdminMetaRoles } from '../../../decorator/admin-roles.decorator';
import { AdminRoles } from '../../../enum/admin-roles.enum';
import { AdminRolesGuard } from '../../../guards/admin-roles.guard';
import { AdminMetaPermissions } from '../../../decorator/admin-permissions.decorator';
import { AdminPermissions } from '../../../enum/admin-permission.enum';
import { AdminPermissionGuard } from '../../../guards/admin-permission.guard';
import { AdminJwtAuthGuard } from '../../../guards/admin-jwt-auth.guard';
import {
  AddOrderDto,
  FilterAndPaginationOrderDto,
  GenerateInvoicesDto,
  OptionOrderDto,
  UpdateOrderDto,
  UpdateOrderStatusDto,
} from '../../../dto/order.dto';
import {
  AddIncompleteOrderDto,
  DeleteMultipleIncompleteOrderDto,
  FilterAndPaginationIncompleteOrderDto,
  UpdateIncompleteOrderDto,
} from '../../../dto/incomplete-order.dto';
import { ResponsePayload } from '../../../interfaces/core/response-payload.interface';
import { MongoIdValidationPipe } from '../../../pipes/mongo-id-validation.pipe';
import { OrderService } from './order.service';
import { CollectionQuoteDto, CollectionCheckoutDto } from '../../../dto/collection-checkout.dto';
import { UserJwtAuthGuard } from '../../../guards/user-jwt-auth.guard';
import { GetTokenUser } from '../../../decorator/get-token-user.decorator';
import { User } from '../../../interfaces/user/user.interface';
import { GetAdmin } from '../../../decorator/get-admin.decorator';
import { Admin } from '../../../interfaces/admin/admin.interface';

@Controller('order')
export class OrderController {
  private logger = new Logger(OrderController.name);

  constructor(private orderService: OrderService) {}

  @Post('/courier-webhook/steadfast')
  @HttpCode(200)
  async receiveSteadfastWebhook(
    @Headers('authorization') authorization: string,
    @Body() body: any,
  ): Promise<{ status: string; message: string }> {
    await this.orderService.receiveSteadfastWebhook(authorization, body);
    return {
      status: 'success',
      message: 'Webhook received successfully.',
    };
  }

  /**
   * Public beacon from the storefront purchase snippet. Fired the instant the
   * browser pushes purchase_stape to the dataLayer. This is delivery telemetry;
   * the API independently sends every Purchase using the same event ID.
   */
  @Version(VERSION_NEUTRAL)
  @Post('/purchase-fired')
  @HttpCode(200)
  async markBrowserPurchaseFired(
    @Body()
    body: { orderId?: string; transaction_id?: string; eventId?: string },
  ): Promise<ResponsePayload> {
    return await this.orderService.markBrowserPurchaseFired(body);
  }

  @Post('/backfill-steadfast-status')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  @UseGuards(AdminRolesGuard)
  @UseGuards(AdminJwtAuthGuard)
  async backfillSteadfastStatus(
    @Body() body: { limit?: number; retryFailed?: boolean },
  ): Promise<ResponsePayload> {
    return await this.orderService.backfillSteadfastStatus(body);
  }

  @Post('/sync-steadfast-in-review')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  @UseGuards(AdminRolesGuard)
  @UseGuards(AdminJwtAuthGuard)
  async syncSteadfastInReview(): Promise<ResponsePayload> {
    return await this.orderService.syncSteadfastInReview();
  }

  /**
   * addOrder
   * insertManyOrder
   */
  @Post('/add')
  @UsePipes(ValidationPipe)
  @AdminMetaRoles(
    AdminRoles.SUPER_ADMIN,
    AdminRoles.ADMIN,
    AdminRoles.EDITOR,
    AdminRoles.Collector,
    AdminRoles.SALESMAN,
  )
  @UseGuards(AdminRolesGuard)
  @AdminMetaPermissions(AdminPermissions.CREATE)
  @UseGuards(AdminPermissionGuard)
  @UseGuards(AdminJwtAuthGuard)
  async addOrder(
    @Body()
    addOrderDto: AddOrderDto,
    @GetAdmin() admin: Admin,
  ): Promise<ResponsePayload> {
    return await this.orderService.addOrderAdmin(admin, addOrderDto);
  }

  @Post('/track-manual-meta/:id')
  @UseGuards(AdminJwtAuthGuard)
  async trackManualOrderMeta(
    @Param('id', MongoIdValidationPipe) id: string,
    @Body() body: { manualOrderSource?: string },
    @GetAdmin() admin: Admin,
  ): Promise<ResponsePayload> {
    return await this.orderService.trackManualOrderMetaAdmin(
      admin,
      id,
      body?.manualOrderSource,
    );
  }

  @Post('/add-ai-assist')
  @UsePipes(ValidationPipe)
  @UseGuards(AdminJwtAuthGuard)
  async addAiAssistOrder(
    @Body() addOrderDto: AddOrderDto,
    @GetAdmin() admin: Admin,
  ): Promise<ResponsePayload> {
    return await this.orderService.addAiAssistOrderAdmin(admin, addOrderDto);
  }

  @Get('/manual-request-status/:requestId')
  @UseGuards(AdminJwtAuthGuard)
  async getManualOrderRequestStatus(
    @Param('requestId') requestId: string,
    @GetAdmin() admin: Admin,
  ): Promise<ResponsePayload> {
    return this.orderService.getManualOrderRequestStatusAdmin(
      admin,
      requestId,
    );
  }

  @Put('/updateDate')
  @UseGuards(AdminJwtAuthGuard)
  // @UsePipes(ValidationPipe)
  // @AdminMetaRoles(AdminRoles.SUPER_ADMIN)
  // @UseGuards(AdminRolesGuard)
  // @AdminMetaPermissions(AdminPermissions.CREATE)
  // @UseGuards(AdminPermissionGuard)
  // @UseGuards(AdminJwtAuthGuard)
  async updateDate(): Promise<ResponsePayload> {
    return await this.orderService.updateDate();
  }

  @Version(VERSION_NEUTRAL)
  @Post('/check-fraud-spy')
  @UseGuards(AdminJwtAuthGuard)
  async checkFraudSpy(
    @Body() body: { phone: string },
  ): Promise<ResponsePayload> {
    return await this.orderService.checkFraudSpy(body.phone);
  }

  @Version(VERSION_NEUTRAL)
  @Get('/recent-buyers/:slug')
  async getRecentBuyersByProduct(
    @Param('slug') slug: string,
  ): Promise<ResponsePayload> {
    return await this.orderService.getRecentBuyersByProduct(slug);
  }

  @Version(VERSION_NEUTRAL)
  @Post('/repeat-customers')
  @UseGuards(AdminJwtAuthGuard)
  async getRepeatCustomers(): Promise<ResponsePayload> {
    return await this.orderService.getRepeatCustomers();
  }

  @Post('/add-order-by-user')
  @UsePipes(ValidationPipe)
  @UseGuards(UserJwtAuthGuard)
  async addOrderByUser(
    @Body()
    addOrderDto: AddOrderDto,
    @GetTokenUser() user: User,
    @Req() req: Request,
  ): Promise<ResponsePayload> {
    return await this.orderService.addOrderByUser(addOrderDto, user, req);
  }

  @Version(VERSION_NEUTRAL)
  @Post('/collection-quote')
  @UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
  async collectionQuote(@Body() body: CollectionQuoteDto): Promise<ResponsePayload> {
    return this.orderService.quoteCollection(body);
  }

  @Version(VERSION_NEUTRAL)
  @Post('/collection-checkout')
  @UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
  async collectionCheckout(@Body() body: CollectionCheckoutDto, @Req() req: Request): Promise<ResponsePayload> {
    return this.orderService.checkoutCollection(body, req);
  }

  @Post('/add-order-by-anonymous')
  @UsePipes(ValidationPipe)
  // @UseGuards(UserJwtAuthGuard)
  async addOrderByAnonymous(
    @Body()
    addOrderDto: AddOrderDto,
    // @GetTokenUser() user: User,
    @Req() req: Request,
  ): Promise<ResponsePayload> {
    return await this.orderService.addOrderByAnonymous(addOrderDto, req);
  }

  @Post('/insert-many')
  @UsePipes(ValidationPipe)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN)
  @UseGuards(AdminRolesGuard)
  @AdminMetaPermissions(AdminPermissions.CREATE)
  @UseGuards(AdminPermissionGuard)
  @UseGuards(AdminJwtAuthGuard)
  async insertManyOrder(
    @Body()
    body: {
      data: AddOrderDto[];
      option: OptionOrderDto;
    },
  ): Promise<ResponsePayload> {
    return await this.orderService.insertManyOrder(body.data, body.option);
  }

  /**
   *Multiple Invoice Method
   * generateInvoices()
   */

  @Post('/generate-invoices')
  @UseGuards(AdminJwtAuthGuard)
  @UsePipes(ValidationPipe)
  async generateInvoices(
    @Body() dto: GenerateInvoicesDto,
  ): Promise<ResponsePayload> {
    return this.orderService.generateInvoicesByIds(dto.ids);
  }

  /**
   * getAllOrders
   * getOrderById
   */
  @Version(VERSION_NEUTRAL)
  @Post('/get-all')
  @UseGuards(AdminJwtAuthGuard)
  @UsePipes(ValidationPipe)
  async getAllOrders(
    @Body() filterOrderDto: FilterAndPaginationOrderDto,
    @Query('q') searchString: string,
  ): Promise<ResponsePayload> {
    return this.orderService.getAllOrders(filterOrderDto, searchString);
  }

  @Version(VERSION_NEUTRAL)
  @Get('/customer-bundle-insights')
  @UseGuards(AdminJwtAuthGuard)
  async getCustomerBundleInsights(): Promise<ResponsePayload> {
    return this.orderService.getCustomerBundleInsights();
  }

  @Post('/get-orders-by-user')
  @UsePipes(ValidationPipe)
  @UseGuards(UserJwtAuthGuard)
  async getOrdersByUser(
    @GetTokenUser() user: User,
    @Body() filterOrderDto: FilterAndPaginationOrderDto,
    @Query('q') searchString: string,
  ): Promise<ResponsePayload> {
    return await this.orderService.getOrdersByUser(
      user,
      filterOrderDto,
      searchString,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Get('/sales-stats/:filterType/:filterId')
  @UseGuards(AdminJwtAuthGuard)
  async getSalesStatsByFilter(
    @Param('filterType') filterType: 'publisher' | 'category',
    @Param('filterId', MongoIdValidationPipe) filterId: string,
  ): Promise<ResponsePayload> {
    return await this.orderService.getSalesStatsByFilter(filterType, filterId);
  }

  @Version(VERSION_NEUTRAL)
  @Get('/:id')
  async getOrderById(
    @Param('id', MongoIdValidationPipe) id: string,
    @Query() select: string,
  ): Promise<ResponsePayload> {
    return await this.orderService.getOrderById(id, select);
  }

  /**
   * updateOrderById
   * updateMultipleOrderById
   */
  @Version(VERSION_NEUTRAL)
  @Put('/update/:id')
  @UsePipes(ValidationPipe)
  @UseGuards(AdminJwtAuthGuard)
  // @AdminMetaRoles(AdminRoles.SUPER_ADMIN)
  // @UseGuards(AdminRolesGuard)
  // @AdminMetaPermissions(AdminPermissions.EDIT)
  // @UseGuards(AdminPermissionGuard)
  // @UseGuards(AdminJwtAuthGuard)
  async updateOrderById(
    @Param('id', MongoIdValidationPipe) id: string,
    @Body() updateOrderDto: UpdateOrderDto,
    @Headers('administrator') adminToken: string,
  ): Promise<ResponsePayload> {
    // Admin authentication protects order totals and payment state; the same token records staff attribution.
    return await this.orderService.updateOrderById(
      id,
      updateOrderDto,
      adminToken,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Put('/update-order-admin/:id')
  @UsePipes(ValidationPipe)
  @UseGuards(AdminJwtAuthGuard)
  async updateOrderByAdmin(
    @Param('id', MongoIdValidationPipe) id: string,
    @Body() updateOrderDto: UpdateIncompleteOrderDto,
    @GetAdmin() admin: Admin,
  ): Promise<ResponsePayload> {
    return await this.orderService.updateOrderByAdmin(id, updateOrderDto, admin);
  }

  @Version(VERSION_NEUTRAL)
  @Put('/update-multiple')
  @UsePipes(ValidationPipe)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN)
  @UseGuards(AdminRolesGuard)
  @AdminMetaPermissions(AdminPermissions.EDIT)
  @UseGuards(AdminPermissionGuard)
  @UseGuards(AdminJwtAuthGuard)
  async updateMultipleOrderById(
    @Body() updateOrderDto: UpdateOrderDto,
    @GetAdmin() admin: Admin,
  ): Promise<ResponsePayload> {
    return await this.orderService.updateMultipleOrderById(
      updateOrderDto.ids,
      updateOrderDto,
      admin,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Put('/update-order-session-key/:id')
  @UsePipes(ValidationPipe)
  async updateOrderSessionKey(
    @Param('id') id: string,
    @Body() updateOrderDto: any,
  ): Promise<ResponsePayload> {
    return await this.orderService.updateOrderSessionKey(id, updateOrderDto);
  }

  @Version(VERSION_NEUTRAL)
  @Post('/send-to-courier/:id')
  @UseGuards(AdminJwtAuthGuard)
  async sendToCourier(
    @Param('id', MongoIdValidationPipe) id: string,
    @GetAdmin() admin: Admin,
  ): Promise<ResponsePayload> {
    return await this.orderService.sendToCourier(id, admin);
  }

  @Version(VERSION_NEUTRAL)
  @Put('/change-status/:id')
  @UsePipes(ValidationPipe)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.SALESMAN)
  @UseGuards(AdminRolesGuard)
  @AdminMetaPermissions(AdminPermissions.EDIT)
  @UseGuards(AdminPermissionGuard)
  @UseGuards(AdminJwtAuthGuard)
  async changeOrderStatus(
    @Param('id', MongoIdValidationPipe) id: string,
    @Body() updateOrderStatusDto: UpdateOrderStatusDto,
    @GetAdmin() admin: Admin,
  ): Promise<ResponsePayload> {
    return await this.orderService.changeOrderStatus(
      id,
      updateOrderStatusDto,
      admin,
    );
  }

  /**
   * Invoice Method
   * generateInvoiceById()
   */
  @Get('/generate-invoice/:id')
  @UseGuards(AdminJwtAuthGuard)
  @UsePipes(ValidationPipe)
  // @UseGuards(VendorAuthGuard)
  async generateInvoiceById(
    @Param('id', MongoIdValidationPipe) id: string,
    @Query('shop', MongoIdValidationPipe) shop: string,
  ): Promise<ResponsePayload> {
    return this.orderService.generateInvoiceById(shop, id);
  }

  // The shop reads this once, right after an order is placed.
  @Get('/get-order-by-order-id/:orderId')
  async getOrderByOrderId(
    @Param('orderId') orderId: string,
  ): Promise<ResponsePayload> {
    return await this.orderService.getOrderByOrderId(orderId);
  }
  /**
   * deleteOrderById
   * deleteMultipleOrderById
   */
  @Version(VERSION_NEUTRAL)
  @Delete('/delete/:id')
  @UseGuards(AdminJwtAuthGuard)
  @UsePipes(ValidationPipe)
  // @AdminMetaRoles(AdminRoles.SUPER_ADMIN)
  // @UseGuards(AdminRolesGuard)
  // @AdminMetaPermissions(AdminPermissions.DELETE)
  // @UseGuards(AdminPermissionGuard)
  // @UseGuards(AdminJwtAuthGuard)
  async deleteOrderById(
    @Param('id', MongoIdValidationPipe) id: string,
    @Query('checkUsage') checkUsage: boolean,
  ): Promise<ResponsePayload> {
    return await this.orderService.deleteOrderById(id, Boolean(checkUsage));
  }

  /** Trash button on the Amolbooks Orders page: Super Admin and Admin only. */
  @Version(VERSION_NEUTRAL)
  @Delete('/admin-delete/:id')
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN, AdminRoles.ADMIN)
  @UseGuards(AdminRolesGuard)
  @UseGuards(AdminJwtAuthGuard)
  async deleteOrderByAdmin(
    @Param('id', MongoIdValidationPipe) id: string,
    @GetAdmin() admin: Admin,
  ): Promise<ResponsePayload> {
    return await this.orderService.deleteOrderByAdmin(id, admin);
  }

  @Version(VERSION_NEUTRAL)
  @Post('/delete-multiple')
  @UsePipes(ValidationPipe)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN)
  @UseGuards(AdminRolesGuard)
  @AdminMetaPermissions(AdminPermissions.DELETE)
  @UseGuards(AdminPermissionGuard)
  @UseGuards(AdminJwtAuthGuard)
  async deleteMultipleOrderById(
    @Body() data: { ids: string[] },
    @Query('checkUsage') checkUsage: boolean,
  ): Promise<ResponsePayload> {
    return await this.orderService.deleteMultipleOrderById(
      data.ids,
      Boolean(checkUsage),
    );
  }

  /**
   * Incomplete Order Endpoints
   */
  @Version(VERSION_NEUTRAL)
  @Post('/add-incomplete-order-by-user')
  @UsePipes(ValidationPipe)
  async addIncompleteOrderByUser(
    @Body() addIncompleteOrderDto: AddIncompleteOrderDto,
    @Req() req: Request,
  ): Promise<ResponsePayload> {
    return await this.orderService.addIncompleteOrder(
      addIncompleteOrderDto,
      req,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Post('/add-incomplete-order-by-anonymous')
  @UsePipes(ValidationPipe)
  async addIncompleteOrderByAnonymous(
    @Body() addIncompleteOrderDto: AddIncompleteOrderDto,
    @Req() req: Request,
  ): Promise<ResponsePayload> {
    return await this.orderService.addIncompleteOrder(
      addIncompleteOrderDto,
      req,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Post('/get-all-incomplete-orders')
  @UsePipes(ValidationPipe)
  @UseGuards(AdminJwtAuthGuard)
  async getAllIncompleteOrders(
    @Body() filterDto: FilterAndPaginationIncompleteOrderDto,
    @Query('q') searchString: string,
  ): Promise<ResponsePayload> {
    return await this.orderService.getAllIncompleteOrders(filterDto, searchString);
  }

  @Version(VERSION_NEUTRAL)
  @Get('/incomplete/:id')
  @UseGuards(AdminJwtAuthGuard)
  async getIncompleteOrderById(
    @Param('id', MongoIdValidationPipe) id: string,
  ): Promise<ResponsePayload> {
    return await this.orderService.getIncompleteOrderById(id);
  }

  @Version(VERSION_NEUTRAL)
  @Put('/update-incomplete-order-by-id/:id')
  @UsePipes(ValidationPipe)
  async updateIncompleteOrderById(
    @Param('id', MongoIdValidationPipe) id: string,
    @Body() updateIncompleteOrderDto: UpdateIncompleteOrderDto,
    @Req() req: Request,
  ): Promise<ResponsePayload> {
    return await this.orderService.updateIncompleteOrderById(
      id,
      updateIncompleteOrderDto,
      req,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Put('/update-incomplete-order-admin/:id')
  @UsePipes(ValidationPipe)
  @UseGuards(AdminJwtAuthGuard)
  async updateIncompleteOrderByAdmin(
    @Param('id', MongoIdValidationPipe) id: string,
    @Body() updateIncompleteOrderDto: UpdateIncompleteOrderDto,
    @GetAdmin() admin: Admin,
  ): Promise<ResponsePayload> {
    return await this.orderService.updateIncompleteOrderByAdmin(
      id,
      updateIncompleteOrderDto,
      admin,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Post('/delete-multiple-incomplete-orders')
  @UsePipes(ValidationPipe)
  @UseGuards(AdminJwtAuthGuard)
  async deleteMultipleIncompleteOrderById(
    @Body() deleteDto: DeleteMultipleIncompleteOrderDto,
  ): Promise<ResponsePayload> {
    return await this.orderService.deleteMultipleIncompleteOrderById(deleteDto.ids);
  }
}
