import { WorkOrderItemType } from '@prisma/client';
import type { Content } from 'pdfmake/interfaces';
import { renderPdf } from '../../common/utils/pdf';
import { SettingsService } from '../settings/settings.service';
import { buildInvoiceDoc, InvoicePdfInput } from './invoice-pdf';

/** Flattens the doc definition to every string it contains, for content assertions. */
function textOf(node: unknown): string[] {
  if (node === null || node === undefined) return [];
  if (typeof node === 'string') return [node];
  if (typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(textOf);
  if (typeof node === 'object') {
    return Object.entries(node as Record<string, unknown>)
      .filter(([k]) => k !== 'layout' && k !== 'font')
      .flatMap(([, v]) => textOf(v));
  }
  return [];
}

const settings = () => JSON.parse(JSON.stringify(SettingsService.defaults));

const invoice = (over: Partial<InvoicePdfInput> = {}): InvoicePdfInput => ({
  code: 'INV-001',
  status: 'PAID',
  issueDate: new Date('2026-04-08T00:00:00Z'),
  dueDate: null,
  subtotal: 22150,
  taxRate: 18,
  taxAmount: 3987,
  discountAmount: 0,
  total: 26137,
  amountPaid: 26137,
  notes: null,
  customer: {
    firstName: 'Chaminda',
    lastName: 'Silva',
    phone: '+94771234567',
    email: 'c@example.lk',
    address: 'Colombo',
    city: 'Colombo',
    taxId: null,
  },
  items: [
    {
      description: 'Full Service (Minor)',
      quantity: 1,
      unitPrice: 12500,
      lineTotal: 12500,
      kind: WorkOrderItemType.SERVICE,
      partNumber: null,
    },
    {
      description: 'Oil Filter',
      quantity: 1,
      unitPrice: 1150,
      lineTotal: 1150,
      kind: WorkOrderItemType.PART,
      partNumber: '90915-YZZD4',
    },
  ],
  branch: { name: 'Colombo', address: '245 Galle Road', phone: '011', email: null },
  vehicle: {
    registrationNumber: 'CAB-4521',
    make: 'Toyota',
    model: 'Aqua',
    year: 2016,
    color: 'White',
    mileage: 92000,
  },
  workOrderCode: 'WO-001',
  ...over,
});

describe('buildInvoiceDoc', () => {
  it('renders to a real PDF', async () => {
    const buf = await renderPdf(buildInvoiceDoc(invoice(), settings()));
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('splits parts out of services and subtotals each section', () => {
    const text = textOf(buildInvoiceDoc(invoice(), settings()).content);

    expect(text).toContain('SERVICES PERFORMED');
    expect(text).toContain('PARTS SUPPLIED');
    expect(text).toContain('90915-YZZD4');
    // Services 12,500 and parts 1,150 are totalled separately, as on the reference form.
    expect(text).toContain('Rs 12,500.00');
    expect(text).toContain('Rs 1,150.00');
  });

  it('omits a section entirely when it has no lines', () => {
    const servicesOnly = invoice({
      items: [
        {
          description: 'Diagnostics',
          quantity: 1,
          unitPrice: 2000,
          lineTotal: 2000,
          kind: WorkOrderItemType.LABOR,
          partNumber: null,
        },
      ],
    });
    const text = textOf(buildInvoiceDoc(servicesOnly, settings()).content);

    expect(text).toContain('SERVICES PERFORMED');
    expect(text).not.toContain('PARTS SUPPLIED');
  });

  it('treats LABOR as a service line', () => {
    const labour = invoice({
      items: [
        {
          description: 'Labour 5h',
          quantity: 5,
          unitPrice: 1500,
          lineTotal: 7500,
          kind: WorkOrderItemType.LABOR,
          partNumber: null,
        },
      ],
    });
    const text = textOf(buildInvoiceDoc(labour, settings()).content);

    expect(text).toContain('SERVICES PERFORMED');
    expect(text).toContain('Labour 5h');
  });

  it('drops the vehicle panel when the invoice has no linked vehicle', () => {
    const text = textOf(buildInvoiceDoc(invoice({ vehicle: null }), settings()).content);

    expect(text).toContain('BILL TO');
    expect(text).not.toContain('VEHICLE');
  });

  it('honours the settings switches for optional blocks', () => {
    const cfg = settings();
    cfg.invoice.showVehicleInfo = false;
    cfg.invoice.showPaymentSummary = false;
    const text = textOf(buildInvoiceDoc(invoice(), cfg).content);

    expect(text).not.toContain('VEHICLE');
    expect(text).not.toContain('Balance due');
  });

  it('prints bank details only when switched on', () => {
    const cfg = settings();
    cfg.invoice.showBankDetails = true;
    cfg.invoice.bankDetails = {
      bankName: 'Commercial',
      accountName: 'ACC',
      accountNumber: '123',
      branch: 'Kollupitiya',
    };
    const text = textOf(buildInvoiceDoc(invoice(), cfg).content);

    expect(text).toContain('BANK DETAILS');
    expect(text.join(' ')).toContain('123');
  });

  it('uses a dark foreground on a pale accent so the masthead stays readable', () => {
    const pale = settings();
    pale.invoice.accentColor = '#FDE68A';
    const doc = buildInvoiceDoc(invoice(), pale) as { content: Content[] };
    const header = JSON.stringify(doc.content[0]);

    expect(header).toContain('#0F172A');
    expect(header).not.toContain('#FFFFFF');
  });

  it('applies the print profile paper size and margins', () => {
    const cfg = settings();
    cfg.printing.invoice = {
      ...cfg.printing.invoice,
      paperSize: 'LEGAL',
      orientation: 'landscape',
      marginMm: 20,
    };
    const doc = buildInvoiceDoc(invoice(), cfg);

    expect(doc.pageSize).toBe('LEGAL');
    expect(doc.pageOrientation).toBe('landscape');
    expect((doc.pageMargins as number[])[0]).toBeCloseTo(20 * 2.83465, 2);
  });

  it('formats dates and currency from preferences', () => {
    const cfg = settings();
    cfg.preferences.dateFormat = 'YYYY-MM-DD';
    cfg.preferences.currencySymbol = 'LKR';
    const text = textOf(buildInvoiceDoc(invoice(), cfg).content);

    expect(text).toContain('2026-04-08');
    expect(text.some((t) => t.startsWith('LKR '))).toBe(true);
  });

  it('repeats the whole document so copies yields that many sets', () => {
    const cfg = settings();
    cfg.printing.invoice = { ...cfg.printing.invoice, copies: 2 };
    const content = buildInvoiceDoc(invoice(), cfg).content as unknown[];

    expect(textOf(content).filter((t) => t === 'SERVICES PERFORMED')).toHaveLength(2);
    expect(JSON.stringify(content).match(/pageBreak/g)).toHaveLength(1);
  });

  it('shows a discount row only when one was applied', () => {
    expect(textOf(buildInvoiceDoc(invoice(), settings()).content)).not.toContain('Discount');
    expect(textOf(buildInvoiceDoc(invoice({ discountAmount: 500 }), settings()).content)).toContain(
      'Discount',
    );
  });
});
