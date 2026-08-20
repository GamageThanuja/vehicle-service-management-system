import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import {
  CreatePurchaseOrderDto,
  CreatePurchaseReturnDto,
  CreateSupplierDto,
  QuerySuppliersDto,
  ReceivePurchaseOrderDto,
  RecordSupplierPaymentDto,
  UpdateSupplierDto,
} from './dto/supplier.dto';
import { PurchaseOrdersService } from './purchase-orders.service';
import { SuppliersService } from './suppliers.service';

@ApiTags('suppliers')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.INVENTORY_MANAGER)
@Controller()
export class SuppliersController {
  constructor(
    private readonly suppliersService: SuppliersService,
    private readonly purchaseOrdersService: PurchaseOrdersService,
  ) {}

  // ---- Suppliers ----
  @Post('suppliers')
  @ApiOperation({ summary: 'Create a supplier' })
  create(@Body() dto: CreateSupplierDto) {
    return this.suppliersService.create(dto);
  }

  @Get('suppliers')
  @ApiOperation({ summary: 'List suppliers' })
  findAll(@Query() query: QuerySuppliersDto) {
    return this.suppliersService.findAll(query);
  }

  @Get('suppliers/:id')
  @ApiOperation({ summary: 'Get a supplier' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.suppliersService.findOne(id);
  }

  @Patch('suppliers/:id')
  @ApiOperation({ summary: 'Update a supplier' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSupplierDto) {
    return this.suppliersService.update(id, dto);
  }

  @Delete('suppliers/:id')
  @ApiOperation({ summary: 'Deactivate a supplier' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.suppliersService.remove(id);
  }

  @Patch('suppliers/:id/restore')
  @ApiOperation({ summary: 'Restore a supplier' })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.suppliersService.restore(id);
  }

  @Post('suppliers/:id/payments')
  @ApiOperation({ summary: 'Record a payment to a supplier' })
  recordPayment(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RecordSupplierPaymentDto) {
    return this.suppliersService.recordPayment(id, dto);
  }

  @Get('purchase-returns')
  @ApiOperation({ summary: 'List purchase returns' })
  listReturns(@Query() query: QuerySuppliersDto) {
    return this.suppliersService.listReturns(query);
  }

  @Post('suppliers/:id/returns')
  @ApiOperation({ summary: 'Return stock to a supplier (reduces on-hand stock)' })
  createReturn(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreatePurchaseReturnDto) {
    return this.suppliersService.createReturn(id, dto);
  }

  // ---- Purchase Orders ----
  @Post('purchase-orders')
  @ApiOperation({ summary: 'Create a purchase order' })
  createPo(@Body() dto: CreatePurchaseOrderDto) {
    return this.purchaseOrdersService.create(dto);
  }

  @Get('purchase-orders')
  @ApiOperation({ summary: 'List purchase orders' })
  findAllPo(@Query() query: PaginationQueryDto) {
    return this.purchaseOrdersService.findAll(query);
  }

  @Get('purchase-orders/:id')
  @ApiOperation({ summary: 'Get a purchase order' })
  findOnePo(@Param('id', ParseUUIDPipe) id: string) {
    return this.purchaseOrdersService.findOne(id);
  }

  @Post('purchase-orders/:id/send')
  @ApiOperation({ summary: 'Mark a purchase order as sent' })
  sendPo(@Param('id', ParseUUIDPipe) id: string) {
    return this.purchaseOrdersService.send(id);
  }

  @Post('purchase-orders/:id/receive')
  @ApiOperation({ summary: 'Receive goods (GRN) and update stock' })
  receivePo(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReceivePurchaseOrderDto) {
    return this.purchaseOrdersService.receive(id, dto);
  }
}
