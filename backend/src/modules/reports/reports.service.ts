import { BadRequestException, Injectable } from '@nestjs/common';
import { Workbook } from 'exceljs';
import { renderPdf } from '../../common/utils/pdf';
import { PrismaService } from '../../prisma/prisma.service';

export type ReportType =
  | 'revenue'
  | 'services'
  | 'inventory'
  | 'dead-stock'
  | 'customers'
  | 'mechanics'
  | 'appointments';

export type ReportFormat = 'json' | 'csv' | 'excel' | 'pdf';

interface ReportData {
  title: string;
  columns: string[];
  rows: (string | number)[][];
}

interface DateRange {
  from?: string;
  to?: string;
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private range(r: DateRange) {
    return {
      ...(r.from ? { gte: new Date(r.from) } : {}),
      ...(r.to ? { lte: new Date(r.to) } : {}),
    };
  }

  async build(type: ReportType, range: DateRange): Promise<ReportData> {
    switch (type) {
      case 'revenue':
        return this.revenueReport(range);
      case 'services':
        return this.servicesReport(range);
      case 'inventory':
        return this.inventoryReport();
      case 'dead-stock':
        return this.deadStockReport();
      case 'customers':
        return this.customersReport(range);
      case 'mechanics':
        return this.mechanicsReport();
      case 'appointments':
        return this.appointmentsReport(range);
      default:
        throw new BadRequestException(`Unknown report type: ${type}`);
    }
  }

  private async revenueReport(range: DateRange): Promise<ReportData> {
    const dateFilter = this.range(range);
    const payments = await this.prisma.payment.findMany({
      where: { status: 'COMPLETED', ...(range.from || range.to ? { paidAt: dateFilter } : {}) },
      include: { invoice: { select: { code: true } } },
      orderBy: { paidAt: 'desc' },
    });
    return {
      title: 'Revenue Report',
      columns: ['Payment', 'Invoice', 'Method', 'Amount', 'Date'],
      rows: payments.map((p) => [
        p.code,
        p.invoice.code,
        p.method,
        Number(p.amount).toFixed(2),
        p.paidAt.toISOString().slice(0, 10),
      ]),
    };
  }

  private async servicesReport(range: DateRange): Promise<ReportData> {
    const dateFilter = this.range(range);
    const orders = await this.prisma.workOrder.findMany({
      where: range.from || range.to ? { createdAt: dateFilter } : {},
      include: { customer: true, vehicle: true },
      orderBy: { createdAt: 'desc' },
    });
    return {
      title: 'Service Report',
      columns: ['Work Order', 'Customer', 'Vehicle', 'Status', 'Total', 'Date'],
      rows: orders.map((o) => [
        o.code,
        `${o.customer.firstName} ${o.customer.lastName}`,
        o.vehicle.registrationNumber,
        o.status,
        Number(o.total).toFixed(2),
        o.createdAt.toISOString().slice(0, 10),
      ]),
    };
  }

  private async inventoryReport(): Promise<ReportData> {
    const items = await this.prisma.inventoryItem.findMany({ orderBy: { name: 'asc' } });
    return {
      title: 'Inventory Report',
      columns: ['SKU', 'Name', 'Item type', 'Qty', 'Reorder', 'Cost', 'Sell'],
      rows: items.map((i) => [
        i.sku,
        i.name,
        i.itemType ?? '-',
        i.quantity,
        i.reorderLevel,
        Number(i.costPrice).toFixed(2),
        Number(i.sellPrice).toFixed(2),
      ]),
    };
  }

  /** Items with no stock movement in the last 90 days (slow/dead stock). */
  private async deadStockReport(): Promise<ReportData> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 90);
    const recentlyMoved = await this.prisma.stockMovement.findMany({
      where: { createdAt: { gte: cutoff } },
      select: { inventoryItemId: true },
      distinct: ['inventoryItemId'],
    });
    const movedIds = recentlyMoved.map((m) => m.inventoryItemId);
    const items = await this.prisma.inventoryItem.findMany({
      where: { isActive: true, quantity: { gt: 0 }, id: { notIn: movedIds } },
      orderBy: { quantity: 'desc' },
    });
    return {
      title: 'Dead Stock Report (no movement in 90 days)',
      columns: ['SKU', 'Name', 'Item type', 'Qty', 'Tied-up Cost (Rs)'],
      rows: items.map((i) => [
        i.sku,
        i.name,
        i.itemType ?? '-',
        i.quantity,
        (i.quantity * Number(i.costPrice)).toFixed(2),
      ]),
    };
  }

  private async customersReport(range: DateRange): Promise<ReportData> {
    const dateFilter = this.range(range);
    const customers = await this.prisma.customer.findMany({
      where: range.from || range.to ? { createdAt: dateFilter } : {},
      include: { _count: { select: { vehicles: true, workOrders: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return {
      title: 'Customer Report',
      columns: ['Code', 'Name', 'Phone', 'Vehicles', 'Work Orders', 'Joined'],
      rows: customers.map((c) => [
        c.code,
        `${c.firstName} ${c.lastName}`,
        c.phone,
        c._count.vehicles,
        c._count.workOrders,
        c.createdAt.toISOString().slice(0, 10),
      ]),
    };
  }

  private async mechanicsReport(): Promise<ReportData> {
    const mechanics = await this.prisma.mechanic.findMany({
      include: { user: true, _count: { select: { workOrders: true } } },
    });
    return {
      title: 'Mechanic Report',
      columns: ['Employee', 'Name', 'Specialty', 'Available', 'Work Orders'],
      rows: mechanics.map((m) => [
        m.employeeCode,
        `${m.user.firstName} ${m.user.lastName}`,
        m.specialty ?? '-',
        m.isAvailable ? 'Yes' : 'No',
        m._count.workOrders,
      ]),
    };
  }

  private async appointmentsReport(range: DateRange): Promise<ReportData> {
    const dateFilter = this.range(range);
    const appts = await this.prisma.appointment.findMany({
      where: range.from || range.to ? { scheduledAt: dateFilter } : {},
      include: { customer: true, vehicle: true },
      orderBy: { scheduledAt: 'desc' },
    });
    return {
      title: 'Appointment Report',
      columns: ['Code', 'Customer', 'Vehicle', 'Status', 'Scheduled'],
      rows: appts.map((a) => [
        a.code,
        `${a.customer.firstName} ${a.customer.lastName}`,
        a.vehicle.registrationNumber,
        a.status,
        a.scheduledAt.toISOString().slice(0, 16).replace('T', ' '),
      ]),
    };
  }

  // ---- Exporters ----

  toCsv(data: ReportData): string {
    const escape = (v: string | number) => {
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = data.columns.map(escape).join(',');
    const body = data.rows.map((r) => r.map(escape).join(',')).join('\n');
    return `${header}\n${body}\n`;
  }

  async toExcel(data: ReportData): Promise<Buffer> {
    const wb = new Workbook();
    const ws = wb.addWorksheet(data.title.slice(0, 31));
    ws.addRow(data.columns);
    ws.getRow(1).font = { bold: true };
    data.rows.forEach((r) => ws.addRow(r));
    ws.columns.forEach((col) => {
      col.width = 20;
    });
    const buf = await wb.xlsx.writeBuffer();
    return Buffer.from(buf);
  }

  toPdf(data: ReportData): Promise<Buffer> {
    return renderPdf({
      pageOrientation: 'landscape',
      content: [
        { text: data.title, fontSize: 16, bold: true, margin: [0, 0, 0, 10] },
        {
          table: {
            headerRows: 1,
            widths: data.columns.map(() => 'auto'),
            body: [
              data.columns.map((c) => ({ text: c, bold: true })),
              ...data.rows.map((r) => r.map((c) => String(c))),
            ],
          },
        },
      ],
    });
  }
}
