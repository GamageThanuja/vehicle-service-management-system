import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PurchaseOrderStatus } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { generateCode } from '../../common/utils/code-generator';
import { PrismaService } from '../../prisma/prisma.service';
import { CreatePurchaseOrderDto, ReceivePurchaseOrderDto } from './dto/supplier.dto';

@Injectable()
export class PurchaseOrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreatePurchaseOrderDto) {
    let subtotal = new Prisma.Decimal(0);
    const lines = dto.items.map((i) => {
      const lineTotal = new Prisma.Decimal(i.unitCost).mul(i.quantity);
      subtotal = subtotal.add(lineTotal);
      return {
        inventoryItemId: i.inventoryItemId,
        quantity: i.quantity,
        unitCost: new Prisma.Decimal(i.unitCost),
        lineTotal,
      };
    });

    return this.prisma.purchaseOrder.create({
      data: {
        code: generateCode('PO'),
        supplierId: dto.supplierId,
        notes: dto.notes,
        subtotal,
        total: subtotal,
        items: { create: lines },
      },
      include: { items: { include: { inventoryItem: true } }, supplier: true },
    });
  }

  async findAll(query: PaginationQueryDto) {
    const where: Prisma.PurchaseOrderWhereInput = query.search
      ? { code: { contains: query.search, mode: 'insensitive' } }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.purchaseOrder.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { createdAt: query.sortOrder },
        include: { supplier: { select: { name: true } }, _count: { select: { items: true } } },
      }),
      this.prisma.purchaseOrder.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async findOne(id: string) {
    const po = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: { items: { include: { inventoryItem: true } }, supplier: true, grns: true },
    });
    if (!po) {
      throw new NotFoundException('Purchase order not found');
    }
    return po;
  }

  async send(id: string) {
    const po = await this.ensureExists(id);
    if (po.status !== PurchaseOrderStatus.DRAFT) {
      throw new BadRequestException('Only draft purchase orders can be sent');
    }
    return this.prisma.purchaseOrder.update({
      where: { id },
      data: { status: PurchaseOrderStatus.SENT },
    });
  }

  /**
   * Receive all outstanding quantities: increments stock, records movements,
   * creates a GRN, and closes the PO.
   */
  async receive(id: string, dto: ReceivePurchaseOrderDto) {
    const po = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!po) {
      throw new NotFoundException('Purchase order not found');
    }
    if (po.status === PurchaseOrderStatus.RECEIVED || po.status === PurchaseOrderStatus.CANCELLED) {
      throw new BadRequestException('Purchase order already closed');
    }

    return this.prisma.$transaction(async (tx) => {
      for (const line of po.items) {
        const outstanding = line.quantity - line.receivedQuantity;
        if (outstanding <= 0) {
          continue;
        }
        await tx.inventoryItem.update({
          where: { id: line.inventoryItemId },
          data: { quantity: { increment: outstanding }, costPrice: line.unitCost },
        });
        await tx.stockMovement.create({
          data: {
            inventoryItemId: line.inventoryItemId,
            type: 'PURCHASE',
            quantity: outstanding,
            reference: po.code,
          },
        });
        await tx.purchaseOrderItem.update({
          where: { id: line.id },
          data: { receivedQuantity: line.quantity },
        });
      }

      await tx.goodsReceivedNote.create({
        data: { code: generateCode('GRN'), purchaseOrderId: id, notes: dto.notes },
      });

      return tx.purchaseOrder.update({
        where: { id },
        data: { status: PurchaseOrderStatus.RECEIVED },
        include: { items: true, grns: true },
      });
    });
  }

  private async ensureExists(id: string) {
    const po = await this.prisma.purchaseOrder.findUnique({ where: { id } });
    if (!po) {
      throw new NotFoundException('Purchase order not found');
    }
    return po;
  }
}
