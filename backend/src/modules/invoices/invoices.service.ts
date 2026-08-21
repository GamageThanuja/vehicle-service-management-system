import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InvoiceStatus, Prisma, WorkOrderItemType } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { generateCode } from '../../common/utils/code-generator';
import { renderPdf } from '../../common/utils/pdf';
import { SettingsService } from '../settings/settings.service';
import { buildInvoiceDoc } from './invoice-pdf';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateInvoiceDto, QueryInvoicesDto } from './dto/invoice.dto';

const invoiceInclude = {
  customer: true,
  items: true,
  payments: true,
  branch: true,
  // The vehicle panel on the printed invoice comes from the linked job card.
  workOrder: { include: { vehicle: true } },
} satisfies Prisma.InvoiceInclude;

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
  ) {}

  async create(dto: CreateInvoiceDto) {
    // Resolve line items: explicit, or pulled from the linked work order.
    let lines = dto.items?.map((i) => ({
      description: i.description,
      quantity: new Prisma.Decimal(i.quantity),
      unitPrice: new Prisma.Decimal(i.unitPrice),
      lineTotal: new Prisma.Decimal(i.quantity).mul(i.unitPrice),
      kind: i.kind ?? WorkOrderItemType.SERVICE,
      partNumber: i.partNumber,
    }));

    if (!lines && dto.workOrderId) {
      const wo = await this.prisma.workOrder.findUnique({
        where: { id: dto.workOrderId },
        include: { items: { include: { inventoryItem: true } } },
      });
      if (!wo) {
        throw new NotFoundException('Work order not found');
      }
      lines = wo.items.map((i) => ({
        description: i.description,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        lineTotal: i.lineTotal,
        // Kind drives which table the line prints in; the part number comes from the
        // linked stock item so the invoice stays readable after the item is edited.
        kind: i.type,
        partNumber: i.inventoryItem?.partNumber ?? i.inventoryItem?.sku ?? undefined,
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
    const [invoice, settings] = await Promise.all([this.findOne(id), this.settings.findAll()]);
    const buffer = await renderPdf(
      buildInvoiceDoc(
        {
          ...invoice,
          vehicle: invoice.workOrder?.vehicle ?? null,
          workOrderCode: invoice.workOrder?.code ?? null,
        },
        settings,
      ),
    );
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
