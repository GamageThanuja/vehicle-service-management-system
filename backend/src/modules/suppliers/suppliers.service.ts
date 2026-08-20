import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { generateCode } from '../../common/utils/code-generator';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreatePurchaseReturnDto,
  CreateSupplierDto,
  QuerySuppliersDto,
  RecordSupplierPaymentDto,
  UpdateSupplierDto,
} from './dto/supplier.dto';

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateSupplierDto) {
    return this.prisma.supplier.create({ data: { ...dto, code: generateCode('SUP') } });
  }

  async findAll(query: QuerySuppliersDto) {
    const where: Prisma.SupplierWhereInput = query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { code: { contains: query.search, mode: 'insensitive' } },
            { contactPerson: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.supplier.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: query.sortBy ? { [query.sortBy]: query.sortOrder } : { name: 'asc' },
        include: { _count: { select: { purchaseOrders: true } } },
      }),
      this.prisma.supplier.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async findOne(id: string) {
    const supplier = await this.prisma.supplier.findUnique({
      where: { id },
      include: {
        purchaseOrders: { orderBy: { createdAt: 'desc' }, take: 20 },
        payments: { orderBy: { paidAt: 'desc' }, take: 20 },
      },
    });
    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }
    // Billed/paid are surfaced alongside the balance so the payment screen can show
    // the full picture without a second round trip.
    const [poAgg, payAgg] = await this.prisma.$transaction([
      this.prisma.purchaseOrder.aggregate({
        _sum: { total: true },
        where: { supplierId: id, status: { in: ['RECEIVED', 'PARTIALLY_RECEIVED'] } },
      }),
      this.prisma.supplierPayment.aggregate({ _sum: { amount: true }, where: { supplierId: id } }),
    ]);
    const billed = Number(poAgg._sum.total ?? 0);
    const paid = Number(payAgg._sum.amount ?? 0);
    return { ...supplier, billed, paid, outstandingBalance: billed - paid };
  }

  /** Amount billed on received POs minus payments made. */
  async outstanding(id: string): Promise<number> {
    const [poAgg, payAgg] = await this.prisma.$transaction([
      this.prisma.purchaseOrder.aggregate({
        _sum: { total: true },
        where: { supplierId: id, status: { in: ['RECEIVED', 'PARTIALLY_RECEIVED'] } },
      }),
      this.prisma.supplierPayment.aggregate({ _sum: { amount: true }, where: { supplierId: id } }),
    ]);
    return Number(poAgg._sum.total ?? 0) - Number(payAgg._sum.amount ?? 0);
  }

  async recordPayment(id: string, dto: RecordSupplierPaymentDto) {
    const supplier = await this.ensureExists(id);
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.supplierPayment.create({
        data: {
          code: generateCode('SPY'),
          supplierId: id,
          amount: dto.amount,
          method: dto.method ?? 'BANK_TRANSFER',
          reference: dto.reference,
          notes: dto.notes,
        },
      });
      // Money leaving the business: post it to the ledger so it lands in Accounting
      // under a dedicated expense category rather than being invisible there.
      await tx.ledgerEntry.create({
        data: {
          type: 'EXPENSE',
          category: 'Supplier Payments',
          description: `Payment to ${supplier.name}${dto.reference ? ` (${dto.reference})` : ''}`,
          amount: new Prisma.Decimal(dto.amount),
          reference: payment.code,
        },
      });
      const outstandingBalance = await this.outstandingWithin(tx, id);
      return { ...payment, supplierName: supplier.name, outstandingBalance };
    });
  }

  /** Billed-minus-paid for a supplier, usable inside an open transaction. */
  private async outstandingWithin(tx: Prisma.TransactionClient, id: string): Promise<number> {
    const [poAgg, payAgg] = await Promise.all([
      tx.purchaseOrder.aggregate({
        _sum: { total: true },
        where: { supplierId: id, status: { in: ['RECEIVED', 'PARTIALLY_RECEIVED'] } },
      }),
      tx.supplierPayment.aggregate({ _sum: { amount: true }, where: { supplierId: id } }),
    ]);
    return Number(poAgg._sum.total ?? 0) - Number(payAgg._sum.amount ?? 0);
  }

  /** Return defective/excess stock to a supplier; reduces on-hand stock. */
  async createReturn(id: string, dto: CreatePurchaseReturnDto) {
    await this.ensureExists(id);
    const item = await this.prisma.inventoryItem.findUnique({ where: { id: dto.inventoryItemId } });
    if (!item) {
      throw new NotFoundException('Inventory item not found');
    }
    if (item.quantity < dto.quantity) {
      throw new BadRequestException('Return quantity exceeds stock on hand');
    }
    return this.prisma.$transaction(async (tx) => {
      const ret = await tx.purchaseReturn.create({
        data: {
          code: generateCode('PRN'),
          supplierId: id,
          inventoryItemId: dto.inventoryItemId,
          quantity: dto.quantity,
          reason: dto.reason,
        },
      });
      // Guarded inside the update statement: the check above runs outside this transaction,
      // so stock can have been consumed elsewhere between the two.
      const { count } = await tx.inventoryItem.updateMany({
        where: { id: dto.inventoryItemId, quantity: { gte: dto.quantity } },
        data: { quantity: { decrement: dto.quantity } },
      });
      if (count === 0) {
        throw new BadRequestException('Return quantity exceeds stock on hand');
      }
      await tx.stockMovement.create({
        data: {
          inventoryItemId: dto.inventoryItemId,
          type: 'RETURN',
          quantity: -dto.quantity,
          reference: ret.code,
          notes: dto.reason,
        },
      });
      return ret;
    });
  }

  listReturns(query: QuerySuppliersDto) {
    return this.prisma.purchaseReturn
      .findMany({
        skip: query.skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          supplier: { select: { name: true } },
          inventoryItem: { select: { name: true, sku: true } },
        },
      })
      .then(async (items) => {
        const total = await this.prisma.purchaseReturn.count();
        return buildPaginatedResult(items, total, query.page, query.limit);
      });
  }

  async update(id: string, dto: UpdateSupplierDto) {
    await this.ensureExists(id);
    return this.prisma.supplier.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    await this.ensureExists(id);
    return this.prisma.supplier.update({ where: { id }, data: { isActive: false } });
  }

  async restore(id: string) {
    await this.ensureExists(id);
    return this.prisma.supplier.update({ where: { id }, data: { isActive: true } });
  }

  private async ensureExists(id: string) {
    const exists = await this.prisma.supplier.findUnique({
      where: { id },
      select: { id: true, name: true },
    });
    if (!exists) {
      throw new NotFoundException('Supplier not found');
    }
    return exists;
  }
}
