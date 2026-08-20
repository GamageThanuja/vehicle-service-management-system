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
import {
  AdjustStockDto,
  CreateInventoryItemDto,
  QueryInventoryDto,
  TransferStockDto,
  UpdateInventoryItemDto,
} from './dto/inventory.dto';
import { InventoryService } from './inventory.service';

const WRITE_ROLES = [Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.INVENTORY_MANAGER];

@ApiTags('inventory')
@ApiBearerAuth()
// Reads are open to counter staff (POS/service); writes are restricted per-method.
@Roles(
  Role.SUPER_ADMIN,
  Role.BRANCH_MANAGER,
  Role.INVENTORY_MANAGER,
  Role.CASHIER,
  Role.SERVICE_ADVISOR,
)
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Post()
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a spare part / inventory item' })
  create(@Body() dto: CreateInventoryItemDto) {
    return this.inventoryService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List inventory items' })
  findAll(@Query() query: QueryInventoryDto) {
    return this.inventoryService.findAll(query);
  }

  @Get('low-stock')
  @ApiOperation({ summary: 'List items at or below reorder level' })
  lowStock() {
    return this.inventoryService.lowStock();
  }

  @Get('valuation')
  @ApiOperation({ summary: 'Inventory valuation (cost & retail)' })
  valuation() {
    return this.inventoryService.valuation();
  }

  @Get('item-types')
  @ApiOperation({ summary: 'Distinct item types (motor oil, oil filter, …)' })
  itemTypes() {
    return this.inventoryService.itemTypes();
  }

  @Get('item-brands')
  @ApiOperation({ summary: 'Distinct item brands (Bosch, Denso, …)' })
  itemBrands() {
    return this.inventoryService.itemBrands();
  }

  @Get('vehicle-types')
  @ApiOperation({ summary: 'Distinct vehicle types the parts fit (Car, Van, …)' })
  vehicleTypes() {
    return this.inventoryService.vehicleTypes();
  }

  @Get('vehicle-brands')
  @ApiOperation({ summary: 'Distinct vehicle brands the parts fit (Toyota, Audi, …)' })
  vehicleBrands() {
    return this.inventoryService.vehicleBrands();
  }

  @Get('transfers')
  @ApiOperation({ summary: 'List inter-branch stock transfers' })
  listTransfers(@Query() query: QueryInventoryDto) {
    return this.inventoryService.listTransfers(query);
  }

  @Post(':id/transfer')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Transfer stock item to another branch' })
  transfer(@Param('id', ParseUUIDPipe) id: string, @Body() dto: TransferStockDto) {
    return this.inventoryService.transfer(id, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an inventory item with recent movements' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.inventoryService.findOne(id);
  }

  @Patch(':id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update an inventory item' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateInventoryItemDto) {
    return this.inventoryService.update(id, dto);
  }

  @Post(':id/adjust')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Adjust stock (records a stock movement)' })
  adjust(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdjustStockDto) {
    return this.inventoryService.adjustStock(id, dto);
  }

  @Delete(':id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Deactivate an inventory item' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.inventoryService.remove(id);
  }

  @Patch(':id/restore')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Restore an inventory item' })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.inventoryService.restore(id);
  }
}
