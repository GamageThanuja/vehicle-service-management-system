import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Response } from 'express';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CheckoutSaleDto, HoldSaleDto, QuerySalesDto, VoidSaleDto } from './dto/sale.dto';
import { SalesService } from './sales.service';

@ApiTags('sales')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.CASHIER, Role.SERVICE_ADVISOR)
@Controller('sales')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Post('checkout')
  @ApiOperation({ summary: 'Complete a POS sale (checkout)' })
  checkout(@Body() dto: CheckoutSaleDto, @CurrentUser() user: AuthUser) {
    return this.salesService.checkout(dto, user.id, user.branchId);
  }

  @Post('hold')
  @ApiOperation({ summary: 'Suspend/hold a sale for later' })
  hold(@Body() dto: HoldSaleDto, @CurrentUser('id') userId: string) {
    return this.salesService.hold(dto, userId);
  }

  @Get('held')
  @ApiOperation({ summary: 'List held (suspended) sales' })
  listHeld() {
    return this.salesService.listHeld();
  }

  @Get()
  @ApiOperation({ summary: 'Sales history (completed)' })
  history(@Query() query: QuerySalesDto) {
    return this.salesService.history(query);
  }

  @Get('report/items')
  @ApiOperation({ summary: 'Item sales report for a date range' })
  itemsReport(@Query('from') from?: string, @Query('to') to?: string) {
    return this.salesService.itemsReport(from, to);
  }

  @Get('report/payments')
  @ApiOperation({ summary: 'Revenue by payment method for a date range' })
  paymentsReport(@Query('from') from?: string, @Query('to') to?: string) {
    return this.salesService.paymentsReport(from, to);
  }

  @Get('report/returns')
  @ApiOperation({ summary: 'Returns & refunds for a date range' })
  returnsReport(@Query('from') from?: string, @Query('to') to?: string) {
    return this.salesService.returnsReport(from, to);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a sale with its lines' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.salesService.findOne(id);
  }

  @Get(':id/receipt')
  @ApiOperation({ summary: 'Download the sale receipt (PDF)' })
  @Header('Content-Type', 'application/pdf')
  async receipt(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const { buffer, filename } = await this.salesService.receipt(id);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Post(':id/void')
  @Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER)
  @ApiOperation({
    summary: 'Void a completed sale — restocks, refunds the drawer and reverses the ledger',
  })
  voidSale(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoidSaleDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.salesService.voidSale(id, user.branchId, dto.reason);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Cancel/remove a held or draft sale' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.salesService.remove(id);
  }
}
