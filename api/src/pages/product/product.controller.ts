import {
  Body,
  Controller,
  Delete,
  Get,
  Logger,
  Optional,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
  UsePipes,
  ValidationPipe,
  Version,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { AdminMetaRoles } from '../../decorator/admin-roles.decorator';
import { AdminRoles } from '../../enum/admin-roles.enum';
import { AdminRolesGuard } from '../../guards/admin-roles.guard';
import { AdminMetaPermissions } from '../../decorator/admin-permissions.decorator';
import { AdminPermissions } from '../../enum/admin-permission.enum';
import { AdminPermissionGuard } from '../../guards/admin-permission.guard';
import { AdminJwtAuthGuard } from '../../guards/admin-jwt-auth.guard';
import { ResponsePayload } from '../../interfaces/core/response-payload.interface';
import { ProductService } from './product.service';
import { SearchInsightsService } from '../search-insights/search-insights.service';
import {
  AddProductDto,
  FilterAndPaginationProductDto,
  GetProductByIdsDto,
  OptionProductDto,
  UpdateProductDto,
} from '../../dto/product.dto';

import { MongoIdValidationPipe } from '../../pipes/mongo-id-validation.pipe';
import { Throttle } from '@nestjs/throttler';
import {
  CreateStockPurchaseDto,
  GetStockMovementsDto,
  SaveBarcodeDto,
  UpdateStockDto,
} from '../../dto/stock.dto';

@Controller('product')
export class ProductController {
  private logger = new Logger(ProductController.name);

  constructor(
    private productService: ProductService,
    @Optional() private readonly searchInsights?: SearchInsightsService,
  ) {}


  @Get('/get-all-data')
  @UsePipes(ValidationPipe)
  async getAllTagForUi(
    @Query() query: Record<string, any>,
  ): Promise<ResponsePayload> {
    return await this.productService.getAllProductForUi(query);
  }



  /**
   * addProduct
   * insertManyProduct
   */
  @Post('/add')
  @UsePipes(ValidationPipe)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN,AdminRoles.EDITOR)
  @UseGuards(AdminRolesGuard)
  @AdminMetaPermissions(AdminPermissions.CREATE)
  @UseGuards(AdminPermissionGuard)
  @UseGuards(AdminJwtAuthGuard)
  async addProduct(
    @Body()
    addProductDto: AddProductDto,
  ): Promise<ResponsePayload> {
    return await this.productService.addProduct(addProductDto);
  }

  @Post('/clone')
  @UsePipes(ValidationPipe)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN,AdminRoles.EDITOR)
  @UseGuards(AdminRolesGuard)
  @AdminMetaPermissions(AdminPermissions.CREATE)
  @UseGuards(AdminPermissionGuard)
  @UseGuards(AdminJwtAuthGuard)
  async cloneSingleProduct(
    @Body('id')
    id: string,
  ): Promise<ResponsePayload> {
    return await this.productService.cloneSingleProduct(id);
  }

  @Post('/insert-many')
  @UsePipes(ValidationPipe)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN,AdminRoles.EDITOR)
  @UseGuards(AdminRolesGuard)
  @AdminMetaPermissions(AdminPermissions.CREATE)
  @UseGuards(AdminPermissionGuard)
  @UseGuards(AdminJwtAuthGuard)
  async insertManyProduct(
    @Body()
    body: {
      data: AddProductDto[];
      option: OptionProductDto;
    },
  ): Promise<ResponsePayload> {
    return await this.productService.insertManyProduct(body.data, body.option);
  }

  /**
   * getAllProducts
   * getProductById
   */
  @Version(VERSION_NEUTRAL)
  @Post('/get-all')
  @Throttle(300, 60)
  @UsePipes(ValidationPipe)
  async getAllProducts(
    @Body() filterProductDto: FilterAndPaginationProductDto,
    @Query('q') searchString: string,
    @Req() req: Request,
  ): Promise<ResponsePayload> {
    const result: any = await this.productService.getAllProducts(filterProductDto, searchString);
    // Shop searches feed the admin "Customer Searches" page; the response never waits for it.
    if (searchString) {
      // Related books shown for an empty search still count as "found no books" in the report.
      void this.searchInsights?.record(searchString, result?.related ? 0 : Number(result?.count ?? result?.data?.length ?? 0), req);
    }
    return result;
  }

  /**
   * STOCK MANAGEMENT (custom-orders.html)
   */
  @Get('/stock-publishers')
  @UseGuards(AdminJwtAuthGuard)
  async getStockPublishers(): Promise<ResponsePayload> {
    return await this.productService.getStockPublishers();
  }

  @Get('/stock-list')
  @UseGuards(AdminJwtAuthGuard)
  async getStockList(
    @Query() query: Record<string, any>,
  ): Promise<ResponsePayload> {
    return await this.productService.getStockList(query);
  }

  @Get('/stock-to-buy')
  @UseGuards(AdminJwtAuthGuard)
  async getStockToBuy(
    @Query() query: Record<string, any>,
  ): Promise<ResponsePayload> {
    return await this.productService.getStockToBuy(query);
  }

  @Get('/stock-urgent')
  @UseGuards(AdminJwtAuthGuard)
  async getUrgentStock(
    @Query() query: Record<string, any>,
  ): Promise<ResponsePayload> {
    return await this.productService.getUrgentStock(query);
  }

  @Put('/stock/:id')
  @UseGuards(AdminJwtAuthGuard)
  async updateStock(
    @Param('id', MongoIdValidationPipe) id: string,
    @Body() body: UpdateStockDto,
    @Req() req: Request,
  ): Promise<ResponsePayload> {
    const user: any = req.user;
    return await this.productService.updateStock(id, body, {
      _id: user?._id,
      name: user?.username,
    });
  }

  @Put('/stock/:id/barcode')
  @UseGuards(AdminJwtAuthGuard)
  @UsePipes(ValidationPipe)
  async saveBarcode(
    @Param('id', MongoIdValidationPipe) id: string,
    @Body() body: SaveBarcodeDto,
  ): Promise<ResponsePayload> {
    return await this.productService.saveBarcode(id, body.barcode);
  }

  @Delete('/stock/:id/barcode/:barcode')
  @UseGuards(AdminJwtAuthGuard)
  async removeBarcode(
    @Param('id', MongoIdValidationPipe) id: string,
    @Param('barcode') barcode: string,
  ): Promise<ResponsePayload> {
    return await this.productService.removeBarcode(id, barcode);
  }

  @Post('/stock/purchase')
  @UseGuards(AdminJwtAuthGuard)
  @UsePipes(ValidationPipe)
  async addStockPurchase(
    @Body() body: CreateStockPurchaseDto,
    @Req() req: Request,
  ): Promise<ResponsePayload> {
    const user: any = req.user;
    return await this.productService.addStockPurchase(body, {
      _id: user?._id,
      name: user?.username,
    });
  }

  @Get('/stock/movements')
  @UseGuards(AdminJwtAuthGuard)
  async getStockMovements(
    @Query() query: GetStockMovementsDto,
  ): Promise<ResponsePayload> {
    return await this.productService.getStockMovements(query);
  }

  @Version(VERSION_NEUTRAL)
  @Post('/get-products-by-ids')
  async getProductByIds(
    @Body() getProductByIdsDto: GetProductByIdsDto,
    @Query() select: string,
  ): Promise<ResponsePayload> {
    return await this.productService.getProductByIds(
      getProductByIdsDto,
      select,
    );
  }

  @Version(VERSION_NEUTRAL)
  @Post('/get-related-products-by-category-ids')
  async getRelatedProductsByMultiCategoryId(
    @Body() body: { ids: string[]; limit: number },
  ): Promise<ResponsePayload> {
    // console.log('body', body);
    return await this.productService.getRelatedProductsByMultiCategoryId(body);
  }

  @Version(VERSION_NEUTRAL)
  @Get('/get-bought-together')
  async getBoughtTogetherProducts(@Query('productSlug') productSlug: string): Promise<ResponsePayload> {
    return await this.productService.getBoughtTogetherProducts(productSlug);
  }

  @Version(VERSION_NEUTRAL)
  @Post('/set-bought-together')
  @UseGuards(AdminJwtAuthGuard)
  async setBoughtTogetherProducts(@Body() body: { productIds: string[] }): Promise<ResponsePayload> {
    return await this.productService.setBoughtTogetherProducts(body.productIds);
  }

  @Version(VERSION_NEUTRAL)
  @Get('/get-bought-together-by-product/:id')
  async getBoughtTogetherByProduct(@Param('id') id: string): Promise<ResponsePayload> {
    return await this.productService.getBoughtTogetherByProduct(id);
  }

  /** Books customers most often take together with this one, from real orders. No counts or customer data. */
  @Version(VERSION_NEUTRAL)
  @Get('/bought-with/:id')
  async getBoughtWith(@Param('id') id: string): Promise<ResponsePayload> {
    return await this.productService.getBoughtWith(id);
  }

  @Version(VERSION_NEUTRAL)
  @Get('/meta-feed')
  async getMetaFeed(@Res() res: Response): Promise<void> {
    const csv = await this.productService.getMetaFeed();
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="meta-feed.csv"');
    res.send(csv);
  }

  @Version(VERSION_NEUTRAL)
  @Get('/:id')
  async getProductById(
    @Param('id') id: string,
    @Query() select: any,
  ): Promise<ResponsePayload> {
    if (id === 'get-bought-together') {
      // Fallback: /:id sometimes intercepts /get-bought-together.
      // Pass the productSlug query param so per-product items are returned.
      return await this.productService.getBoughtTogetherProducts(select?.productSlug);
    }
    return await this.productService.getProductById(id, select);
  }


  // @Version(VERSION_NEUTRAL)
  // @Get('/get-by-slug/:slug')
  // async getProductBySlug(
  //   @Param('slug') slug: string,
  //   @Query() select: string,
  // ): Promise<ResponsePayload> {
  //   return await this.productService.getProductBySlug(slug, select);
  // }

  @Version(VERSION_NEUTRAL)
  @Get('/get-by-slug/:slug')
  // A product page reads its book several times (app, page sections, gift
  // offer). At the global 120/min, a few quick reloads (or many shoppers behind
  // one mobile-carrier IP) got 429 and the page rendered empty. Same headroom
  // as the catalogue listing.
  @Throttle(300, 60)
  async getProductBySlug(
    @Param('slug') slug: string,
    @Query() select: string,
  ): Promise<ResponsePayload> {
    return await this.productService.getProductBySlug(slug, select);
  }

  /**
   * getProductOgHtml
   * Returns Open Graph HTML for bots (Facebook, Twitter, etc.)
   */
  @Version(VERSION_NEUTRAL)
  @Get('/og/:slug')
  async getProductOgHtml(
    @Param('slug') slug: string,
    @Res() res: Response,
  ): Promise<void> {
    return await this.productService.getProductOgHtml(slug, res);
  }

  /**
   * updateProductById
   * updateMultipleProductById
   */
  @Version(VERSION_NEUTRAL)
  @Put('/update/:id')
  @UsePipes(ValidationPipe)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN,AdminRoles.EDITOR)
  @UseGuards(AdminRolesGuard)
  @AdminMetaPermissions(AdminPermissions.EDIT)
  @UseGuards(AdminPermissionGuard)
  @UseGuards(AdminJwtAuthGuard)
  async updateProductById(
    @Param('id', MongoIdValidationPipe) id: string,
    @Body() updateProductDto: UpdateProductDto,
  ): Promise<ResponsePayload> {
    return await this.productService.updateProductById(id, updateProductDto);
  }

  @Version(VERSION_NEUTRAL)
  @Put('/update-multiple')
  @UsePipes(ValidationPipe)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN,AdminRoles.EDITOR)
  @UseGuards(AdminRolesGuard)
  @AdminMetaPermissions(AdminPermissions.EDIT)
  @UseGuards(AdminPermissionGuard)
  @UseGuards(AdminJwtAuthGuard)
  async updateMultipleProductById(
    @Body() updateProductDto: UpdateProductDto,
  ): Promise<ResponsePayload> {
    return await this.productService.updateMultipleProductById(
      updateProductDto.ids,
      updateProductDto,
    );
  }

  /**
   * deleteProductById
   * deleteMultipleProductById
   */
  @Version(VERSION_NEUTRAL)
  @Delete('/delete/:id')
  @UsePipes(ValidationPipe)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN)
  @UseGuards(AdminRolesGuard)
  @AdminMetaPermissions(AdminPermissions.DELETE)
  @UseGuards(AdminPermissionGuard)
  @UseGuards(AdminJwtAuthGuard)
  async deleteProductById(
    @Param('id', MongoIdValidationPipe) id: string,
  ): Promise<ResponsePayload> {
    return await this.productService.deleteProductById(id);
  }

  @Version(VERSION_NEUTRAL)
  @Post('/delete-multiple')
  @UsePipes(ValidationPipe)
  @AdminMetaRoles(AdminRoles.SUPER_ADMIN)
  @UseGuards(AdminRolesGuard)
  @AdminMetaPermissions(AdminPermissions.DELETE)
  @UseGuards(AdminPermissionGuard)
  @UseGuards(AdminJwtAuthGuard)
  async deleteMultipleProductById(
    @Body() data: { ids: string[] },
  ): Promise<ResponsePayload> {
    return await this.productService.deleteMultipleProductById(data.ids);
  }

  @Version(VERSION_NEUTRAL)
  @Post('/set-product-not-null')
  async setProductQtyNotNull(): Promise<ResponsePayload> {
    return await this.productService.setProductQtyNotNull();
  }

  @Version(VERSION_NEUTRAL)
  @Post('/set-product-image-https')
  async setProductImageHttpToHttps(): Promise<ResponsePayload> {
    return await this.productService.setProductImageHttpToHttps();
  }


}
