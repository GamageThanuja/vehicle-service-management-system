import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { generateCode } from '../../common/utils/code-generator';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AdjustStockDto,
  CreateInventoryItemDto,
  QueryInventoryDto,
  TransferStockDto,
  UpdateInventoryItemDto,
} from './dto/inventory.dto';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateInventoryItemDto) {
    return this.prisma.inventoryItem.create({ data: dto });
  }

  async findAll(query: QueryInventoryDto) {
    const where: Prisma.InventoryItemWhereInput = {
      ...(query.branchId ? { branchId: query.branchId } : {}),
      ...(query.vehicleType ? { vehicleType: query.vehicleType } : {}),
      ...(query.vehicleBrand ? { vehicleBrand: query.vehicleBrand } : {}),
      ...(query.itemType ? { itemType: query.itemType } : {}),
      ...(query.itemBrand ? { itemBrand: query.itemBrand } : {}),
      ...(query.lowStock
        ? { quantity: { lte: this.prisma.inventoryItem.fields.reorderLevel } }
        : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { sku: { contains: query.search, mode: 'insensitive' } },
              { barcode: { contains: query.search, mode: 'insensitive' } },
              { partNumber: { contains: query.search, mode: 'insensitive' } },
              { oemNumber: { contains: query.search, mode: 'insensitive' } },
              { itemBrand: { contains: query.search, mode: 'insensitive' } },
              { itemType: { contains: query.search, mode: 'insensitive' } },
              { vehicleBrand: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const orderBy: Prisma.InventoryItemOrderByWithRelationInput = query.sortBy
      ? { [query.sortBy]: query.sortOrder }
      : { name: 'asc' };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.inventoryItem.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy,
      }),
      this.prisma.inventoryItem.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  /**
   * Distinct values for one classification column — powers both the filter dropdowns
   * and the type-ahead suggestions on the item form.
   */
  private async distinct(
    field: 'itemType' | 'itemBrand' | 'vehicleType' | 'vehicleBrand',
  ): Promise<string[]> {
    // Prisma cannot narrow a dynamic `select`, so the rows are mapped through a plain record.
    const rows = (await this.prisma.inventoryItem.findMany({
      where: { isActive: true, [field]: { not: null } },
      distinct: [field],
      select: { [field]: true },
      orderBy: { [field]: 'asc' },
    })) as unknown as Record<string, string | null>[];
    return rows.map((r) => r[field]).filter((v): v is string => !!v);
  }

  itemTypes() {
    return this.distinct('itemType');
  }
  itemBrands() {
    return this.distinct('itemBrand');
  }
  vehicleTypes() {
    return this.distinct('vehicleType');
  }
  vehicleBrands() {
    return this.distinct('vehicleBrand');
  }

  async lowStock() {
    return this.prisma.inventoryItem.findMany({
      where: { quantity: { lte: this.prisma.inventoryItem.fields.reorderLevel }, isActive: true },
      orderBy: { quantity: 'asc' },
    });
  }

  /** Total stock valuation at cost and at selling price. */
  async valuation() {
    const items = await this.prisma.inventoryItem.findMany({
      where: { isActive: true },
      select: { quantity: true, costPrice: true, sellPrice: true },
    });
    const costValue = items.reduce((s, i) => s + i.quantity * Number(i.costPrice), 0);
    const retailValue = items.reduce((s, i) => s + i.quantity * Number(i.sellPrice), 0);
    return {
      totalItems: items.length,
      totalUnits: items.reduce((s, i) => s + i.quantity, 0),
      costValue,
      retailValue,
      potentialProfit: retailValue - costValue,
    };
  }

  async findOne(id: string) {
    const item = await this.prisma.inventoryItem.findUnique({
      where: { id },
      include: { stockMovements: { orderBy: { createdAt: 'desc' }, take: 20 } },
    });
    if (!item) {
      throw new NotFoundException('Inventory item not found');
    }
    return item;
  }

  async update(id: string, dto: UpdateInventoryItemDto) {
    await this.ensureExists(id);
    return this.prisma.inventoryItem.update({ where: { id }, data: dto });
  }

  async adjustStock(id: string, dto: AdjustStockDto) {
    await this.ensureExists(id);
    return this.prisma.$transaction(async (tx) => {
      // Relative increment rather than an absolute write computed from an earlier read:
      // two concurrent adjustments would otherwise both write `stale + delta` and lose one.
      // The `gte` guard makes the non-negative check part of the same atomic statement.
      const { count } = await tx.inventoryItem.updateMany({
        where: {
          id,
          ...(dto.quantity < 0 ? { quantity: { gte: -dto.quantity } } : {}),
        },
        data: { quantity: { increment: dto.quantity } },
      });
      if (count === 0) {
        throw new BadRequestException('Adjustment would result in negative stock');
      }
      const updated = await tx.inventoryItem.findUniqueOrThrow({ where: { id } });
      await tx.stockMovement.create({
        data: {
          inventoryItemId: id,
          type: dto.type,
          quantity: dto.quantity,
          reference: dto.reference,
          notes: dto.notes,
        },
      });
      return updated;
    });
  }

  async remove(id: string) {
    await this.ensureExists(id);
    return this.prisma.inventoryItem.update({ where: { id }, data: { isActive: false } });
  }

  async restore(id: string) {
    await this.ensureExists(id);
    return this.prisma.inventoryItem.update({ where: { id }, data: { isActive: true } });
  }

  /** Inter-branch transfer: moves the item to the destination branch and logs it. */
  async transfer(id: string, dto: TransferStockDto) {
    const item = await this.ensureExists(id);
    if (item.quantity < dto.quantity) {
      throw new BadRequestException('Transfer quantity exceeds stock on hand');
    }
    return this.prisma.$transaction(async (tx) => {
      const transfer = await tx.stockTransfer.create({
        data: {
          code: generateCode('TRF'),
          inventoryItemId: id,
          fromBranchId: item.branchId,
          toBranchId: dto.toBranchId,
          quantity: dto.quantity,
          notes: dto.notes,
        },
        include: { toBranch: { select: { name: true } } },
      });
      // The item (and its stock) is relocated to the destination branch.
      await tx.inventoryItem.update({ where: { id }, data: { branchId: dto.toBranchId } });
      await tx.stockMovement.create({
        data: {
          inventoryItemId: id,
          type: 'TRANSFER',
          quantity: 0,
          reference: transfer.code,
          notes: `Transferred ${dto.quantity} to ${transfer.toBranch?.name ?? 'branch'}`,
        },
      });
      return transfer;
    });
  }

  async listTransfers(query: QueryInventoryDto) {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.stockTransfer.findMany({
        skip: query.skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          inventoryItem: { select: { name: true, sku: true } },
          toBranch: { select: { name: true } },
        },
      }),
      this.prisma.stockTransfer.count(),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  private async ensureExists(id: string) {
    const item = await this.prisma.inventoryItem.findUnique({ where: { id } });
    if (!item) {
      throw new NotFoundException('Inventory item not found');
    }
    return item;
  }
}
