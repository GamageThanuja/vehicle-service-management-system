import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SaleStatus } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { generateCode } from '../../common/utils/code-generator';
import { renderPdf } from '../../common/utils/pdf';
import { PrismaService } from '../../prisma/prisma.service';
import { CheckoutSaleDto, HoldSaleDto, QuerySalesDto } from './dto/sale.dto';

@Injectable()
export class SalesService {
  constructor(private readonly prisma: PrismaService) {}

  private computeLines(items: HoldSaleDto['items']) {
    return items.map((i) => ({
      inventoryItemId: i.inventoryItemId,
      description: i.description,
      quantity: new Prisma.Decimal(i.quantity),
      unitPrice: new Prisma.Decimal(i.unitPrice),
      lineTotal: new Prisma.Decimal(i.quantity).mul(i.unitPrice),
    }));
  }

  /** Resolve a coupon into a discount amount (and increment usage) inside a tx. */
  private async applyPromotion(
    tx: Prisma.TransactionClient,
    code: string | undefined,
    baseAfterDiscount: number,
  ): Promise<number> {
    if (!code) return 0;
    const promo = await tx.promotion.findUnique({ where: { code: code.toUpperCase() } });
    if (!promo || !promo.isActive) {
      throw new BadRequestException('Invalid or inactive coupon');
    }
    const now = new Date();
    if (promo.startDate && promo.startDate > now)
      throw new BadRequestException('Coupon not yet active');
    if (promo.endDate && promo.endDate < now) throw new BadRequestException('Coupon has expired');
    if (promo.usageLimit != null && promo.usedCount >= promo.usageLimit) {
      throw new BadRequestException('Coupon usage limit reached');
    }
    if (baseAfterDiscount < Number(promo.minPurchase)) {
      throw new BadRequestException(
        `Minimum purchase of Rs ${Number(promo.minPurchase).toFixed(2)} required`,
      );
    }
    const discount =
      promo.type === 'PERCENTAGE'
        ? Math.min((baseAfterDiscount * Number(promo.value)) / 100, baseAfterDiscount)
        : Math.min(Number(promo.value), baseAfterDiscount);
    await tx.promotion.update({ where: { id: promo.id }, data: { usedCount: { increment: 1 } } });
    return Math.round(discount * 100) / 100;
  }

  async checkout(dto: CheckoutSaleDto, cashierId?: string, branchId?: string | null) {
    if (!dto.items.length) {
      throw new BadRequestException('Cart is empty');
    }
    const lines = this.computeLines(dto.items);
    const subtotal = lines.reduce((s, l) => s.add(l.lineTotal), new Prisma.Decimal(0));
    const manualDiscount = new Prisma.Decimal(dto.discountAmount ?? 0);

    return this.prisma.$transaction(async (tx) => {
      // Validate stock. Quantities are aggregated per product first: the same item can
      // appear on several cart lines, and checking each line against the full stock level
      // in isolation would let a cart of 3 + 3 pass against a stock of 5 and go negative.
      const required = new Map<string, { quantity: number; description: string }>();
      for (const l of lines) {
        if (!l.inventoryItemId) continue;
        const cur = required.get(l.inventoryItemId);
        required.set(l.inventoryItemId, {
          quantity: (cur?.quantity ?? 0) + Number(l.quantity),
          description: cur?.description ?? l.description,
        });
      }
      for (const [inventoryItemId, { quantity, description }] of required) {
        const item = await tx.inventoryItem.findUnique({ where: { id: inventoryItemId } });
        if (!item) throw new NotFoundException(`Item not found: ${description}`);
        if (item.quantity < quantity) {
          throw new BadRequestException(`Insufficient stock for ${item.name}`);
        }
      }

      const afterManual = Prisma.Decimal.max(subtotal.sub(manualDiscount), new Prisma.Decimal(0));
      const couponDiscount = await this.applyPromotion(tx, dto.promotionCode, Number(afterManual));
      const totalDiscount = manualDiscount.add(couponDiscount);
      const taxable = Prisma.Decimal.max(subtotal.sub(totalDiscount), new Prisma.Decimal(0));
      const taxRate = new Prisma.Decimal(dto.taxRate ?? 0);
      const taxAmount = taxable.mul(taxRate).div(100);
      const total = taxable.add(taxAmount);
      const payments = dto.payments ?? [];
      if (payments.length === 0) {
        throw new BadRequestException('At least one payment tender is required');
      }
      const amountPaid = payments.reduce((s, p) => s.add(p.amount), new Prisma.Decimal(0));
      if (amountPaid.lt(total)) {
        throw new BadRequestException('Amount paid is less than the total');
      }
      const changeDue = amountPaid.sub(total);

      const sale = await tx.sale.create({
        data: {
          code: generateCode('SAL'),
          status: SaleStatus.COMPLETED,
          customerId: dto.customerId,
          cashierId,
          subtotal,
          discountAmount: totalDiscount,
          taxRate,
          taxAmount,
          total,
          paymentMethod: payments[0].method,
          amountPaid,
          changeDue,
          promotionCode: dto.promotionCode?.toUpperCase(),
          notes: dto.notes,
          completedAt: new Date(),
          items: { create: lines },
          payments: {
            create: payments.map((p) => ({
              method: p.method,
              amount: new Prisma.Decimal(p.amount),
            })),
          },
        },
        include: { items: true, payments: true },
      });

      // Decrement stock + movements. The `gte` guard repeats the check above as part of the
      // update statement itself, so a sale that raced another one between validation and
      // decrement fails here and rolls the whole transaction back instead of going negative.
      for (const l of lines) {
        if (l.inventoryItemId) {
          const qty = Math.trunc(Number(l.quantity));
          const { count } = await tx.inventoryItem.updateMany({
            where: { id: l.inventoryItemId, quantity: { gte: qty } },
            data: { quantity: { decrement: qty } },
          });
          if (count === 0) {
            throw new BadRequestException(`Insufficient stock for ${l.description}`);
          }
          await tx.stockMovement.create({
            data: {
              inventoryItemId: l.inventoryItemId,
              type: 'SALE',
              quantity: -qty,
              reference: sale.code,
            },
          });
        }
      }

      // Cash movement if a drawer is open — net cash = cash tendered minus change given.
      const cashTendered = payments
        .filter((p) => p.method === 'CASH')
        .reduce((s, p) => s + Number(p.amount), 0);
      const netCash = cashTendered - Number(changeDue);
      if (netCash > 0) {
        // Scoped to the cashier's branch: each branch runs its own drawer, so an
        // unscoped lookup would post this branch's takings into another branch's shift.
        const session = await tx.cashRegisterSession.findFirst({
          where: { status: 'OPEN', branchId: branchId ?? null },
        });
        if (session) {
          await tx.cashMovement.create({
            data: {
              sessionId: session.id,
              type: 'SALE',
              amount: new Prisma.Decimal(netCash),
              reason: `POS ${sale.code}`,
            },
          });
        }
      }

      // Accounting income
      await tx.ledgerEntry.create({
        data: {
          type: 'INCOME',
          category: 'POS Sales',
          description: `Sale ${sale.code}`,
          amount: total,
          reference: sale.code,
        },
      });

      // Commission for the cashier
      if (cashierId) {
        const cashier = await tx.user.findUnique({ where: { id: cashierId } });
        const rate = Number(cashier?.commissionRate ?? 0);
        if (rate > 0) {
          await tx.commission.create({
            data: {
              userId: cashierId,
              saleId: sale.id,
              rate: new Prisma.Decimal(rate),
              amount: total.mul(rate).div(100),
            },
          });
        }
      }

      return sale;
    });
  }

  hold(dto: HoldSaleDto, cashierId?: string) {
    const lines = this.computeLines(dto.items);
    const subtotal = lines.reduce((s, l) => s.add(l.lineTotal), new Prisma.Decimal(0));
    // `discountAmount` here is the manual discount only. The coupon is kept as a code
    // and re-evaluated on resume, so a parked sale never carries a stale coupon amount
    // if prices or quantities move while it waits.
    return this.prisma.sale.create({
      data: {
        code: generateCode('HLD'),
        status: SaleStatus.HELD,
        customerId: dto.customerId,
        cashierId,
        subtotal,
        discountAmount: new Prisma.Decimal(dto.discountAmount ?? 0),
        taxRate: new Prisma.Decimal(dto.taxRate ?? 0),
        promotionCode: dto.promotionCode?.toUpperCase(),
        total: subtotal,
        notes: dto.notes,
        items: { create: lines },
      },
      include: { items: true },
    });
  }

  listHeld() {
    return this.prisma.sale.findMany({
      where: { status: SaleStatus.HELD },
      orderBy: { createdAt: 'desc' },
      include: { items: true },
    });
  }

  async history(query: QuerySalesDto) {
    const where: Prisma.SaleWhereInput = {
      status: SaleStatus.COMPLETED,
      ...(query.search ? { code: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.sale.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { completedAt: 'desc' },
        include: { _count: { select: { items: true } } },
      }),
      this.prisma.sale.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async findOne(id: string) {
    const sale = await this.prisma.sale.findUnique({
      where: { id },
      include: { items: true, payments: true },
    });
    if (!sale) throw new NotFoundException('Sale not found');
    return sale;
  }

  private range(from?: string, to?: string) {
    const gte = from ? new Date(from) : new Date(0);
    const toDate = to ? new Date(to) : new Date();
    toDate.setHours(23, 59, 59, 999);
    return { gte, lte: toDate };
  }

  /** Item-level sales for a period: qty sold and revenue per product. */
  async itemsReport(from?: string, to?: string) {
    const range = this.range(from, to);
    const items = await this.prisma.saleItem.findMany({
      where: { sale: { status: SaleStatus.COMPLETED, completedAt: range } },
      select: { description: true, quantity: true, lineTotal: true },
    });
    const map = new Map<string, { description: string; quantity: number; revenue: number }>();
    for (const i of items) {
      const cur = map.get(i.description) ?? { description: i.description, quantity: 0, revenue: 0 };
      cur.quantity += Number(i.quantity);
      cur.revenue += Number(i.lineTotal);
      map.set(i.description, cur);
    }
    const rows = [...map.values()].sort((a, b) => b.revenue - a.revenue);
    return {
      from: range.gte,
      to: range.lte,
      rows,
      totalQuantity: rows.reduce((s, r) => s + r.quantity, 0),
      totalRevenue: rows.reduce((s, r) => s + r.revenue, 0),
    };
  }

  /** Revenue collected in a period, broken down by payment method (POS + invoices). */
  async paymentsReport(from?: string, to?: string) {
    const range = this.range(from, to);
    const [salePayments, invoicePayments] = await this.prisma.$transaction([
      this.prisma.salePayment.findMany({
        where: { sale: { status: SaleStatus.COMPLETED, completedAt: range } },
        select: { method: true, amount: true },
      }),
      this.prisma.payment.findMany({
        where: { status: 'COMPLETED', paidAt: range },
        select: { method: true, amount: true },
      }),
    ]);
    const map = new Map<string, { method: string; amount: number; count: number }>();
    const add = (method: string, amount: number) => {
      const cur = map.get(method) ?? { method, amount: 0, count: 0 };
      cur.amount += amount;
      cur.count += 1;
      map.set(method, cur);
    };
    salePayments.forEach((p) => add(p.method, Number(p.amount)));
    invoicePayments.forEach((p) => add(p.method, Number(p.amount)));
    const rows = [...map.values()].sort((a, b) => b.amount - a.amount);
    return { from: range.gte, to: range.lte, rows, total: rows.reduce((s, r) => s + r.amount, 0) };
  }

  /** Returns & refunds for a period. */
  async returnsReport(from?: string, to?: string) {
    const range = this.range(from, to);
    const [purchaseReturns, refunds] = await this.prisma.$transaction([
      this.prisma.purchaseReturn.findMany({
        where: { createdAt: range },
        include: {
          inventoryItem: { select: { name: true, sku: true, costPrice: true } },
          supplier: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.payment.findMany({
        where: { createdAt: range, refundedAmount: { gt: 0 } },
        select: {
          code: true,
          method: true,
          refundedAmount: true,
          createdAt: true,
          invoice: { select: { code: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const purchaseReturnRows = purchaseReturns.map((r) => ({
      code: r.code,
      item: r.inventoryItem.name,
      supplier: r.supplier.name,
      quantity: r.quantity,
      value: r.quantity * Number(r.inventoryItem.costPrice),
      date: r.createdAt,
    }));
    return {
      from: range.gte,
      to: range.lte,
      purchaseReturns: purchaseReturnRows,
      refunds: refunds.map((p) => ({
        code: p.code,
        method: p.method,
        amount: Number(p.refundedAmount),
        invoice: p.invoice?.code,
        date: p.createdAt,
      })),
      totalReturnValue: purchaseReturnRows.reduce((s, r) => s + r.value, 0),
      totalRefunded: refunds.reduce((s, p) => s + Number(p.refundedAmount), 0),
    };
  }

  async remove(id: string) {
    const sale = await this.findOne(id);
    if (sale.status === SaleStatus.COMPLETED) {
      throw new BadRequestException('Completed sales cannot be deleted — void it instead');
    }
    await this.prisma.sale.delete({ where: { id } });
    return { message: 'Sale removed' };
  }

  /**
   * Void a completed POS sale. Checkout writes across five tables in one transaction,
   * so the reversal has to undo the same five atomically: restock the lines, log
   * compensating stock movements, refund the drawer, post a reversing ledger entry and
   * drop the cashier's accrued commission. The sale row itself is kept (status
   * CANCELLED) so the receipt code stays resolvable for audit.
   */
  async voidSale(id: string, branchId?: string | null, reason?: string) {
    const sale = await this.prisma.sale.findUnique({
      where: { id },
      include: { items: true, payments: true },
    });
    if (!sale) throw new NotFoundException('Sale not found');
    if (sale.status === SaleStatus.CANCELLED) {
      throw new BadRequestException('Sale is already voided');
    }
    if (sale.status !== SaleStatus.COMPLETED) {
      throw new BadRequestException('Only completed sales can be voided');
    }

    return this.prisma.$transaction(async (tx) => {
      // Restock every line that came out of inventory.
      for (const line of sale.items) {
        if (!line.inventoryItemId) continue;
        const qty = Math.trunc(Number(line.quantity));
        await tx.inventoryItem.update({
          where: { id: line.inventoryItemId },
          data: { quantity: { increment: qty } },
        });
        await tx.stockMovement.create({
          data: {
            inventoryItemId: line.inventoryItemId,
            type: 'RETURN',
            quantity: qty,
            reference: sale.code,
            notes: `Void of sale ${sale.code}`,
          },
        });
      }

      // Take the net cash back out of the drawer that received it.
      const cashTendered = sale.payments
        .filter((p) => p.method === 'CASH')
        .reduce((s, p) => s + Number(p.amount), 0);
      const netCash = cashTendered - Number(sale.changeDue);
      if (netCash > 0) {
        const session = await tx.cashRegisterSession.findFirst({
          where: { status: 'OPEN', branchId: branchId ?? null },
        });
        if (session) {
          await tx.cashMovement.create({
            data: {
              sessionId: session.id,
              type: 'REFUND',
              amount: new Prisma.Decimal(netCash),
              reason: `Void ${sale.code}`,
            },
          });
        }
      }

      // Reverse the income rather than deleting it, so the ledger stays append-only.
      await tx.ledgerEntry.create({
        data: {
          type: 'EXPENSE',
          category: 'POS Sales',
          description: `Void of sale ${sale.code}`,
          amount: sale.total,
          reference: sale.code,
        },
      });

      // The commission was never earned.
      await tx.commission.deleteMany({ where: { saleId: sale.id } });

      return tx.sale.update({
        where: { id },
        data: {
          status: SaleStatus.CANCELLED,
          notes: reason ? `${sale.notes ? sale.notes + ' | ' : ''}Voided: ${reason}` : sale.notes,
        },
        include: { items: true, payments: true },
      });
    });
  }

  async receipt(id: string): Promise<{ buffer: Buffer; filename: string }> {
    const sale = await this.findOne(id);
    const money = (v: Prisma.Decimal | number) =>
      `Rs ${Number(v).toLocaleString('en-LK', { minimumFractionDigits: 2 })}`;
    const buffer = await renderPdf({
      pageSize: { width: 280, height: 'auto' as unknown as number },
      pageMargins: [16, 16, 16, 16],
      content: [
        { text: 'VSMS Auto Care', style: 'h', alignment: 'center' },
        { text: 'Sales Receipt', alignment: 'center', margin: [0, 0, 0, 6] },
        { text: `Receipt: ${sale.code}` },
        {
          text: `Date: ${(sale.completedAt ?? sale.createdAt).toISOString().slice(0, 16).replace('T', ' ')}`,
          margin: [0, 0, 0, 6],
        },
        {
          table: {
            widths: ['*', 'auto', 'auto'],
            body: [
              [
                { text: 'Item', bold: true },
                { text: 'Qty', bold: true },
                { text: 'Total', bold: true },
              ],
              ...sale.items.map((i) => [
                i.description,
                Number(i.quantity).toString(),
                money(i.lineTotal),
              ]),
            ],
          },
          layout: 'lightHorizontalLines',
        },
        { text: `\nSubtotal: ${money(sale.subtotal)}`, alignment: 'right' },
        { text: `Discount: ${money(sale.discountAmount)}`, alignment: 'right' },
        { text: `Tax: ${money(sale.taxAmount)}`, alignment: 'right' },
        { text: `TOTAL: ${money(sale.total)}`, alignment: 'right', bold: true },
        ...sale.payments.map((p) => ({
          text: `${p.method.replace(/_/g, ' ')}: ${money(p.amount)}`,
          alignment: 'right' as const,
        })),
        { text: `Change: ${money(sale.changeDue)}`, alignment: 'right' },
        { text: '\nThank you for your business!', alignment: 'center', fontSize: 9 },
      ],
      styles: { h: { fontSize: 14, bold: true } },
    });
    return { buffer, filename: `${sale.code}.pdf` };
  }
}
