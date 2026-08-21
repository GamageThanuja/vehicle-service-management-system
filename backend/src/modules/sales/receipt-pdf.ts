import { Prisma } from '@prisma/client';
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { AllSettingsDto } from '../settings/dto/setting.dto';

/** 1mm in PDF points. */
const MM = 2.834_65;

type Decimalish = Prisma.Decimal | number | string;

export interface ReceiptPdfInput {
  code: string;
  createdAt: Date;
  completedAt: Date | null;
  status: string;
  subtotal: Decimalish;
  discountAmount: Decimalish;
  taxAmount: Decimalish;
  total: Decimalish;
  changeDue: Decimalish;
  promotionCode: string | null;
  items: {
    description: string;
    quantity: Decimalish;
    unitPrice: Decimalish;
    lineTotal: Decimalish;
  }[];
  payments: { method: string; amount: Decimalish }[];
  /** Resolved from the cashier's branch; falls back to company settings. */
  branch: { name: string; address: string | null; phone: string | null } | null;
  cashierName?: string | null;
}

/**
 * Thermal-roll sale receipt. Width, wording and copy count all come from the receipt print
 * profile in Settings — the page is sized to the configured roll so an 80mm profile does not
 * print half-width on a 58mm printer.
 */
export function buildReceiptDoc(
  sale: ReceiptPdfInput,
  settings: AllSettingsDto,
): TDocumentDefinitions {
  const { company, preferences } = settings;
  const profile = settings.printing.receipt ?? {};
  const symbol = preferences.currencySymbol || 'Rs';

  const widthMm = Number(profile.paperWidth ?? 80);
  const pageWidth = widthMm * MM;
  // Thermal printers cannot print to the very edge; 4mm each side is the usual safe area.
  const sideMargin = 4 * MM;

  const n = (v: Decimalish) => Number(v ?? 0);
  const money = (v: Decimalish) =>
    `${symbol} ${n(v).toLocaleString('en-LK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const when = sale.completedAt ?? sale.createdAt;
  const dd = String(when.getDate()).padStart(2, '0');
  const mm = String(when.getMonth() + 1).padStart(2, '0');
  const yyyy = when.getFullYear();
  const hhmm = `${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}`;
  const stamp =
    preferences.dateFormat === 'YYYY-MM-DD'
      ? `${yyyy}-${mm}-${dd} ${hhmm}`
      : preferences.dateFormat === 'MM/DD/YYYY'
        ? `${mm}/${dd}/${yyyy} ${hhmm}`
        : `${dd}/${mm}/${yyyy} ${hhmm}`;

  const rule = (): Content => ({
    canvas: [
      {
        type: 'line',
        x1: 0,
        y1: 0,
        x2: pageWidth - sideMargin * 2,
        y2: 0,
        lineWidth: 0.5,
        dash: { length: 2 },
        lineColor: '#94A3B8',
      },
    ],
    margin: [0, 4, 0, 4],
  });

  const centred = (text: string, opts: { bold?: boolean; size?: number } = {}): Content => ({
    text,
    alignment: 'center',
    bold: opts.bold,
    fontSize: opts.size ?? 8,
  });

  const kv = (label: string, value: string, bold = false): Content => ({
    columns: [
      { text: label, fontSize: bold ? 9 : 8, bold },
      { text: value, fontSize: bold ? 9 : 8, bold, alignment: 'right' },
    ],
    margin: [0, 0.5, 0, 0.5],
  });

  const phone = sale.branch?.phone || company.phone;

  const body: Content[] = [
    centred(company.name || sale.branch?.name || 'Sales Receipt', { bold: true, size: 11 }),
  ];
  const addr =
    sale.branch?.address || [company.addressLine1, company.city].filter(Boolean).join(', ');
  if (addr) body.push(centred(addr, { size: 7.5 }));
  if (profile.showPhone && phone) body.push(centred(`Tel ${phone}`, { size: 7.5 }));
  if (company.taxId) body.push(centred(`VAT ${company.taxId}`, { size: 7.5 }));
  if (profile.headerText) body.push(centred(profile.headerText, { size: 7.5 }));

  body.push(rule());
  body.push(kv('Receipt', sale.code));
  body.push(kv('Date', stamp));
  if (sale.cashierName) body.push(kv('Served by', sale.cashierName));
  if (sale.status !== 'COMPLETED') body.push(kv('Status', sale.status));
  body.push(rule());

  // One line per item, with a qty × price detail row underneath so long names can wrap
  // without breaking the column alignment on a narrow roll.
  sale.items.forEach((i) => {
    body.push({ text: i.description, fontSize: 8, margin: [0, 1, 0, 0] });
    body.push({
      columns: [
        { text: `${n(i.quantity)} × ${money(i.unitPrice)}`, fontSize: 7.5, color: '#475569' },
        { text: money(i.lineTotal), fontSize: 8, alignment: 'right' },
      ],
      margin: [0, 0, 0, 1],
    });
  });

  body.push(rule());
  body.push(kv('Subtotal', money(sale.subtotal)));
  if (n(sale.discountAmount) > 0) {
    const label = sale.promotionCode ? `Discount (${sale.promotionCode})` : 'Discount';
    body.push(kv(label, `- ${money(sale.discountAmount)}`));
  }
  if (n(sale.taxAmount) > 0) body.push(kv('Tax', money(sale.taxAmount)));
  body.push(rule());
  body.push(kv('TOTAL', money(sale.total), true));

  sale.payments.forEach((p) => body.push(kv(p.method.replace(/_/g, ' '), money(p.amount))));
  if (n(sale.changeDue) > 0) body.push(kv('Change', money(sale.changeDue)));

  body.push(rule());
  if (profile.footerText) body.push(centred(profile.footerText, { size: 8 }));

  // `copies` is honoured by repeating the receipt in the same document, so one print job
  // yields the configured number of slips — no reliance on the browser's copy count.
  const copies = Math.min(Math.max(profile.copies ?? 1, 1), 5);
  const content: Content[] = [];
  for (let c = 0; c < copies; c++) {
    if (c > 0) {
      content.push({ text: '', pageBreak: 'before' });
    }
    content.push(...body);
    if (copies > 1) {
      content.push(centred(`Copy ${c + 1} of ${copies}`, { size: 6.5 }));
    }
  }

  return {
    pageSize: { width: pageWidth, height: 'auto' as unknown as number },
    pageMargins: [sideMargin, 6 * MM, sideMargin, 6 * MM],
    content,
    info: { title: `Receipt ${sale.code}`, author: company.name || 'VSMS' },
  };
}
