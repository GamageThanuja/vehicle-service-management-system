import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PaymentStatus, Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { generateCode } from '../../common/utils/code-generator';
import { InvoicesService } from '../invoices/invoices.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CreatePaymentDto, QueryPaymentsDto, RefundPaymentDto } from './dto/payment.dto';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly invoices: InvoicesService,
  ) {}

  async create(dto: CreatePaymentDto) {
    const invoice = await this.prisma.invoice.findUnique({ where: { id: dto.invoiceId } });
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }
    const amount = new Prisma.Decimal(dto.amount);
    const outstanding = invoice.total.sub(invoice.amountPaid);
    if (amount.gt(outstanding)) {
      throw new BadRequestException(
        `Payment (${amount}) exceeds outstanding balance (${outstanding})`,
      );
    }

    const payment = await this.prisma.payment.create({
      data: {
        code: generateCode('PAY'),
        invoiceId: dto.invoiceId,
        method: dto.method,
        amount,
        reference: dto.reference,
        notes: dto.notes,
      },
    });
    await this.invoices.applyPayment(dto.invoiceId, amount);
    return payment;
  }

  async findAll(query: QueryPaymentsDto) {
    const where: Prisma.PaymentWhereInput = {
      ...(query.invoiceId ? { invoiceId: query.invoiceId } : {}),
      ...(query.search ? { code: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { paidAt: query.sortOrder },
        include: { invoice: { select: { code: true } } },
      }),
      this.prisma.payment.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async refund(id: string, dto: RefundPaymentDto) {
    const payment = await this.prisma.payment.findUnique({ where: { id } });
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }
    const refundAmount = new Prisma.Decimal(dto.amount);
    const refundable = payment.amount.sub(payment.refundedAmount);
    if (refundAmount.gt(refundable)) {
      throw new BadRequestException('Refund exceeds refundable amount');
    }
    const newRefunded = payment.refundedAmount.add(refundAmount);
    const updated = await this.prisma.payment.update({
      where: { id },
      data: {
        refundedAmount: newRefunded,
        status: newRefunded.gte(payment.amount) ? PaymentStatus.REFUNDED : payment.status,
        notes: dto.reason ? `${payment.notes ?? ''} | Refund: ${dto.reason}`.trim() : payment.notes,
      },
    });
    // Reduce the invoice's paid amount by the refund.
    await this.invoices.applyPayment(payment.invoiceId, refundAmount.negated());
    return updated;
  }
}
