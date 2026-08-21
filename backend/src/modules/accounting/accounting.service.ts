import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateLedgerEntryDto, QueryLedgerDto } from './dto/accounting.dto';

@Injectable()
export class AccountingService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateLedgerEntryDto, userId?: string) {
    return this.prisma.ledgerEntry.create({
      data: {
        type: dto.type,
        category: dto.category,
        description: dto.description,
        amount: dto.amount,
        reference: dto.reference,
        date: dto.date ? new Date(dto.date) : undefined,
        createdById: userId,
      },
    });
  }

  async findAll(query: QueryLedgerDto) {
    const where: Prisma.LedgerEntryWhereInput = {
      ...(query.type ? { type: query.type } : {}),
      ...(query.search
        ? {
            OR: [
              { description: { contains: query.search, mode: 'insensitive' } },
              { category: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.ledgerEntry.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { date: 'desc' },
      }),
      this.prisma.ledgerEntry.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async void(id: string) {
    await this.ensureExists(id);
    return this.prisma.ledgerEntry.update({ where: { id }, data: { voided: true } });
  }

  async unvoid(id: string) {
    await this.ensureExists(id);
    return this.prisma.ledgerEntry.update({ where: { id }, data: { voided: false } });
  }

  private async ensureExists(id: string) {
    const entry = await this.prisma.ledgerEntry.findUnique({ where: { id }, select: { id: true } });
    if (!entry) throw new NotFoundException('Ledger entry not found');
  }

  /** Financial summary: P&L, AR (unpaid invoices) and AP (supplier outstanding). */
  async summary() {
    const [income, expense, invoices, receivedPo, supplierPayments] =
      await this.prisma.$transaction([
        this.prisma.ledgerEntry.aggregate({
          _sum: { amount: true },
          where: { type: 'INCOME', voided: false },
        }),
        this.prisma.ledgerEntry.aggregate({
          _sum: { amount: true },
          where: { type: 'EXPENSE', voided: false },
        }),
        this.prisma.invoice.findMany({
          where: { status: { notIn: ['VOID', 'DRAFT'] } },
          select: { total: true, amountPaid: true },
        }),
        this.prisma.purchaseOrder.aggregate({
          _sum: { total: true },
          where: { status: { in: ['RECEIVED', 'PARTIALLY_RECEIVED'] } },
        }),
        this.prisma.supplierPayment.aggregate({ _sum: { amount: true } }),
      ]);

    const totalIncome = Number(income._sum.amount ?? 0);
    const totalExpense = Number(expense._sum.amount ?? 0);
    const accountsReceivable = invoices.reduce(
      (s, i) => s + (Number(i.total) - Number(i.amountPaid)),
      0,
    );
    const accountsPayable =
      Number(receivedPo._sum.total ?? 0) - Number(supplierPayments._sum.amount ?? 0);

    return {
      totalIncome,
      totalExpense,
      netProfit: totalIncome - totalExpense,
      accountsReceivable,
      accountsPayable: Math.max(accountsPayable, 0),
    };
  }

  /** Accounts receivable detail: unpaid customer invoices. */
  async receivables() {
    const invoices = await this.prisma.invoice.findMany({
      where: { status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] } },
      include: { customer: { select: { firstName: true, lastName: true } } },
      orderBy: { dueDate: 'asc' },
    });
    return invoices
      .map((i) => ({
        code: i.code,
        customer: `${i.customer.firstName} ${i.customer.lastName}`,
        total: Number(i.total),
        paid: Number(i.amountPaid),
        balance: Number(i.total) - Number(i.amountPaid),
        dueDate: i.dueDate,
        status: i.status,
      }))
      .filter((r) => r.balance > 0);
  }

  /** Accounts payable detail: supplier outstanding balances. */
  async payables() {
    const suppliers = await this.prisma.supplier.findMany({
      where: { isActive: true },
      include: {
        purchaseOrders: {
          where: { status: { in: ['RECEIVED', 'PARTIALLY_RECEIVED'] } },
          select: { total: true },
        },
        payments: { select: { amount: true } },
      },
    });
    return suppliers
      .map((s) => {
        const billed = s.purchaseOrders.reduce((sum, p) => sum + Number(p.total), 0);
        const paid = s.payments.reduce((sum, p) => sum + Number(p.amount), 0);
        return { code: s.code, name: s.name, billed, paid, outstanding: billed - paid };
      })
      .filter((s) => s.outstanding > 0)
      .sort((a, b) => b.outstanding - a.outstanding);
  }
}
