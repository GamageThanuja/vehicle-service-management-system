import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InvoiceStatus, Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { generateCode } from '../../common/utils/code-generator';
import { renderPdf } from '../../common/utils/pdf';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateInvoiceDto, QueryInvoicesDto } from './dto/invoice.dto';

const invoiceInclude = {
  customer: true,
  items: true,
  payments: true,
} satisfies Prisma.InvoiceInclude;

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(dto: CreateInvoiceDto) {
    // Resolve line items: explicit, or pulled from the linked work order.
    let lines = dto.items?.map((i) => ({
      description: i.description,
      quantity: new Prisma.Decimal(i.quantity),
      unitPrice: new Prisma.Decimal(i.unitPrice),
      lineTotal: new Prisma.Decimal(i.quantity).mul(i.unitPrice),
    }));

    if (!lines && dto.workOrderId) {
      const wo = await this.prisma.workOrder.findUnique({
        where: { id: dto.workOrderId },
        include: { items: true },
      });
      if (!wo) {
        throw new NotFoundException('Work order not found');
      }
      lines = wo.items.map((i) => ({
        description: i.description,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        lineTotal: i.lineTotal,
      }));
    }

    if (!lines || lines.length === 0) {
      throw new BadRequestException('Invoice must have at least one line item');
    }

    const subtotal = lines.reduce((acc, l) => acc.add(l.lineTotal), new Prisma.Decimal(0));
    const discount = new Prisma.Decimal(dto.discountAmount ?? 0);
    const taxRate = new Prisma.Decimal(dto.taxRate ?? 0);
    const taxable = Prisma.Decimal.max(subtotal.sub(discount), new Prisma.Decimal(0));
    const taxAmount = taxable.mul(taxRate).div(100);
    const total = taxable.add(taxAmount);

    return this.prisma.invoice.create({
      data: {
        code: generateCode('INV'),
        customerId: dto.customerId,
        workOrderId: dto.workOrderId,
        branchId: dto.branchId,
        status: InvoiceStatus.ISSUED,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
        notes: dto.notes,
        subtotal,
        taxRate,
        taxAmount,
        discountAmount: discount,
        total,
        items: { create: lines },
      },
      include: invoiceInclude,
    });
  }

  async findAll(query: QueryInvoicesDto) {
    const where: Prisma.InvoiceWhereInput = {
      ...(query.branchId ? { branchId: query.branchId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.search ? { code: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.invoice.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { createdAt: query.sortOrder },
        include: { customer: { select: { firstName: true, lastName: true } } },
      }),
      this.prisma.invoice.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async findOne(id: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: invoiceInclude,
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }
    return invoice;
  }

  async void(id: string) {
    await this.findOne(id);
    return this.prisma.invoice.update({ where: { id }, data: { status: InvoiceStatus.VOID } });
  }

  /** Undo a void — restores the invoice to a paid/partial/issued state based on payments. */
  async unvoid(id: string) {
    const invoice = await this.findOne(id);
    if (invoice.status !== InvoiceStatus.VOID) {
      throw new BadRequestException('Only voided invoices can be un-voided');
    }
    const paid = Number(invoice.amountPaid);
    const total = Number(invoice.total);
    const status =
      paid >= total && total > 0
        ? InvoiceStatus.PAID
        : paid > 0
          ? InvoiceStatus.PARTIALLY_PAID
          : InvoiceStatus.ISSUED;
    return this.prisma.invoice.update({ where: { id }, data: { status } });
  }

  async generatePdf(id: string): Promise<{ buffer: Buffer; filename: string }> {
    const invoice = await this.findOne(id);
    const money = (v: Prisma.Decimal | number) =>
      `Rs ${Number(v).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const fmt = (v: Prisma.Decimal | number) => Number(v).toFixed(2);

    const buffer = await renderPdf({
      content: [
        { text: 'INVOICE', style: 'title' },
        { text: `Invoice #: ${invoice.code}`, margin: [0, 8, 0, 0] },
        { text: `Date: ${invoice.issueDate.toISOString().slice(0, 10)}` },
        {
          text: `Bill To: ${invoice.customer.firstName} ${invoice.customer.lastName}`,
          margin: [0, 0, 0, 10],
        },
        {
          table: {
            headerRows: 1,
            widths: ['*', 'auto', 'auto', 'auto'],
            body: [
              [
                { text: 'Description', bold: true },
                { text: 'Qty', bold: true },
                { text: 'Unit', bold: true },
                { text: 'Total', bold: true },
              ],
              ...invoice.items.map((i) => [
                i.description,
                fmt(i.quantity),
                money(i.unitPrice),
                money(i.lineTotal),
              ]),
            ],
          },
        },
        {
          text: `\nSubtotal: ${money(invoice.subtotal)}`,
          alignment: 'right',
        },
        { text: `Discount: ${money(invoice.discountAmount)}`, alignment: 'right' },
        { text: `Tax (${fmt(invoice.taxRate)}%): ${money(invoice.taxAmount)}`, alignment: 'right' },
        { text: `Total: ${money(invoice.total)}`, alignment: 'right', bold: true, fontSize: 12 },
        { text: `Amount Paid: ${money(invoice.amountPaid)}`, alignment: 'right' },
      ],
      styles: { title: { fontSize: 20, bold: true } },
    });
    return { buffer, filename: `${invoice.code}.pdf` };
  }

  /**
   * Applies a payment amount to an invoice and updates status. Called by PaymentsService.
   */
  async applyPayment(id: string, amount: Prisma.Decimal) {
    const invoice = await this.findOne(id);
    const newPaid = invoice.amountPaid.add(amount);
    let status: InvoiceStatus = InvoiceStatus.PARTIALLY_PAID;
    if (newPaid.gte(invoice.total)) {
      status = InvoiceStatus.PAID;
    } else if (newPaid.lte(0)) {
      status = InvoiceStatus.ISSUED;
    }
    const updated = await this.prisma.invoice.update({
      where: { id },
      data: { amountPaid: newPaid, status },
    });
    if (status === InvoiceStatus.PAID) {
      // Loyalty: 1 point per Rs 1,000 of invoice total.
      const points = Math.floor(Number(invoice.total) / 1000);
      if (points > 0) {
        await this.prisma.customer.update({
          where: { id: invoice.customerId },
          data: { loyaltyPoints: { increment: points } },
        });
      }
      await this.notifications.emit({
        event: 'PAYMENT_RECEIVED',
        title: 'Invoice paid',
        body: `Invoice ${invoice.code} has been fully paid.`,
      });
    }
    return updated;
  }
}
