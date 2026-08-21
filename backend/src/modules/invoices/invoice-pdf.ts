import { Prisma, WorkOrderItemType } from '@prisma/client';
import type { Content, ContentTable, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { AllSettingsDto, PaperSize } from '../settings/dto/setting.dto';

/** 1mm in PDF points. */
const MM = 2.834_65;

const INK = '#0F172A';
const MUTED = '#64748B';
const HAIRLINE = '#E2E8F0';
const PANEL = '#F8FAFC';
const METAL = '#334155';

/**
 * Relative luminance, so a pale accent colour gets dark text instead of unreadable white.
 * Coefficients are the sRGB ones from WCAG; the cheap (non-linearised) form is plenty for
 * a light/dark decision.
 */
function readableOn(hex: string): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return '#FFFFFF';
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? INK : '#FFFFFF';
}

/** Table layout with a single hairline under each row and no vertical rules. */
const ROWS_LAYOUT = {
  hLineWidth: (i: number, node: { table: { body: unknown[] } }) =>
    i === 0 || i === node.table.body.length ? 0 : 0.5,
  vLineWidth: () => 0,
  hLineColor: () => HAIRLINE,
  paddingTop: () => 6,
  paddingBottom: () => 6,
  paddingLeft: () => 0,
  paddingRight: () => 0,
};

const NO_BORDERS = {
  hLineWidth: () => 0,
  vLineWidth: () => 0,
  paddingTop: () => 0,
  paddingBottom: () => 0,
  paddingLeft: () => 0,
  paddingRight: () => 0,
};

type Decimalish = Prisma.Decimal | number | string;

export interface InvoicePdfInput {
  code: string;
  status: string;
  issueDate: Date;
  dueDate: Date | null;
  subtotal: Decimalish;
  taxRate: Decimalish;
  taxAmount: Decimalish;
  discountAmount: Decimalish;
  total: Decimalish;
  amountPaid: Decimalish;
  notes: string | null;
  customer: {
    firstName: string;
    lastName: string;
    phone: string;
    email: string | null;
    address: string | null;
    city: string | null;
    taxId: string | null;
  };
  items: {
    description: string;
    quantity: Decimalish;
    unitPrice: Decimalish;
    lineTotal: Decimalish;
    kind: WorkOrderItemType;
    partNumber: string | null;
  }[];
  branch: {
    name: string;
    address: string | null;
    phone: string | null;
    email: string | null;
  } | null;
  vehicle: {
    registrationNumber: string;
    make: string;
    model: string;
    year: number | null;
    color: string | null;
    mileage: number;
  } | null;
  workOrderCode?: string | null;
}

/**
 * Renders the printed invoice. Layout follows the classic auto-shop form — header band,
 * customer/vehicle panels, services above parts, totals bottom-right — but drawn with
 * hairline rules and open space rather than the boxed-in grid of the original.
 *
 * Everything configurable (accent colour, logo, terms, paper size, which panels appear)
 * comes from Settings, so the shop can re-brand this without a code change.
 */
export function buildInvoiceDoc(
  invoice: InvoicePdfInput,
  settings: AllSettingsDto,
): TDocumentDefinitions {
  const { company, invoice: docCfg, printing, preferences } = settings;
  const accent = docCfg.accentColor || '#0F766E';
  const onAccent = readableOn(accent);
  const symbol = preferences.currencySymbol || 'Rs';

  const n = (v: Decimalish) => Number(v ?? 0);
  const money = (v: Decimalish) =>
    `${symbol} ${n(v).toLocaleString('en-LK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  const qty = (v: Decimalish) => {
    const num = n(v);
    return Number.isInteger(num) ? String(num) : num.toFixed(2);
  };
  const date = (d: Date | null) => {
    if (!d) return '—';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    switch (preferences.dateFormat) {
      case 'MM/DD/YYYY':
        return `${mm}/${dd}/${yyyy}`;
      case 'YYYY-MM-DD':
        return `${yyyy}-${mm}-${dd}`;
      default:
        return `${dd}/${mm}/${yyyy}`;
    }
  };

  // Branch address wins over the company default — a multi-branch shop prints the branch
  // that raised the invoice, not head office.
  const addressLines = invoice.branch?.address
    ? [invoice.branch.address]
    : [
        company.addressLine1,
        company.addressLine2,
        [company.city, company.postalCode].filter(Boolean).join(' '),
      ];
  const contact = [
    invoice.branch?.phone || company.phone ? `Tel ${invoice.branch?.phone || company.phone}` : '',
    company.fax ? `Fax ${company.fax}` : '',
    invoice.branch?.email || company.email || '',
    company.website || '',
  ].filter(Boolean);

  const services = invoice.items.filter((i) => i.kind !== WorkOrderItemType.PART);
  const parts = invoice.items.filter((i) => i.kind === WorkOrderItemType.PART);
  const sum = (rows: typeof invoice.items) => rows.reduce((a, r) => a + n(r.lineTotal), 0);
  const balance = n(invoice.total) - n(invoice.amountPaid);

  // ---------------------------------------------------------------- header

  const brandBlock: Content[] = [];
  if (company.logoDataUrl) {
    brandBlock.push({ image: company.logoDataUrl, fit: [150, 44], margin: [0, 0, 0, 6] });
  }
  brandBlock.push({
    text: company.name || invoice.branch?.name || 'Vehicle Service Centre',
    fontSize: company.logoDataUrl ? 13 : 20,
    bold: true,
    color: onAccent,
  });
  addressLines
    .filter(Boolean)
    .forEach((line) =>
      brandBlock.push({ text: line as string, fontSize: 8.5, color: onAccent, opacity: 0.9 }),
    );
  if (contact.length) {
    brandBlock.push({
      text: contact.join('  ·  '),
      fontSize: 8.5,
      color: onAccent,
      opacity: 0.9,
      margin: [0, 2, 0, 0],
    });
  }

  const header: ContentTable = {
    table: {
      widths: ['*', 'auto'],
      body: [
        [
          { stack: brandBlock, margin: [14, 14, 8, 14] },
          {
            stack: [
              { text: 'INVOICE', fontSize: 26, bold: true, color: onAccent, alignment: 'right' },
              {
                text: company.taxId ? `VAT ${company.taxId}` : company.registrationNo || '',
                fontSize: 8.5,
                color: onAccent,
                opacity: 0.9,
                alignment: 'right',
              },
            ],
            margin: [8, 16, 14, 14],
          },
        ],
      ],
    },
    layout: { ...NO_BORDERS, fillColor: () => accent },
  };

  // Meta strip: the reference's dark band, carrying due date and status as well.
  const metaCell = (label: string, value: string): TableCell => ({
    stack: [
      { text: label.toUpperCase(), fontSize: 7, color: '#94A3B8', characterSpacing: 0.6 },
      { text: value, fontSize: 10, bold: true, color: '#FFFFFF', margin: [0, 1, 0, 0] },
    ],
  });

  const meta: ContentTable = {
    table: {
      widths: ['*', '*', '*', '*'],
      body: [
        [
          metaCell('Invoice #', invoice.code),
          metaCell('Date', date(invoice.issueDate)),
          metaCell('Due', date(invoice.dueDate)),
          metaCell('Status', invoice.status.replace(/_/g, ' ')),
        ],
      ],
    },
    layout: {
      ...NO_BORDERS,
      fillColor: () => METAL,
      paddingLeft: () => 14,
      paddingRight: () => 14,
      paddingTop: () => 8,
      paddingBottom: () => 8,
    },
    margin: [0, 0, 0, 16],
  };

  // ---------------------------------------------------------------- panels

  const panel = (title: string, rows: [string, string][]): TableCell => ({
    table: {
      widths: ['*'],
      body: [
        [
          {
            stack: [
              {
                text: title.toUpperCase(),
                fontSize: 7.5,
                bold: true,
                color: accent,
                characterSpacing: 0.8,
                margin: [0, 0, 0, 5],
              },
              ...rows.map(([k, v]) => ({
                columns: [
                  { text: k, fontSize: 8.5, color: MUTED, width: 58 },
                  { text: v || '—', fontSize: 9, color: INK, width: '*' },
                ],
                margin: [0, 1.2, 0, 1.2] as [number, number, number, number],
              })),
            ],
            margin: [12, 10, 12, 10],
          },
        ],
      ],
    },
    layout: { ...NO_BORDERS, fillColor: () => PANEL },
  });

  const customerRows: [string, string][] = [
    ['Name', `${invoice.customer.firstName} ${invoice.customer.lastName}`],
    ['Address', [invoice.customer.address, invoice.customer.city].filter(Boolean).join(', ')],
    ['Phone', invoice.customer.phone],
    ['Email', invoice.customer.email || ''],
  ];
  if (invoice.customer.taxId) customerRows.push(['VAT', invoice.customer.taxId]);

  const panels: Content[] = [];
  if (docCfg.showVehicleInfo && invoice.vehicle) {
    const v = invoice.vehicle;
    panels.push({
      columns: [
        panel('Bill to', customerRows) as Content,
        { text: '', width: 12 },
        panel('Vehicle', [
          ['Reg. No', v.registrationNumber],
          ['Make', v.make],
          ['Model', [v.model, v.year ? `(${v.year})` : ''].filter(Boolean).join(' ')],
          ['Colour', v.color || ''],
          ['Mileage', v.mileage ? `${v.mileage.toLocaleString('en-LK')} km` : ''],
        ]) as Content,
      ],
      columnGap: 0,
      margin: [0, 0, 0, 18],
    });
  } else {
    panels.push({ ...(panel('Bill to', customerRows) as ContentTable), margin: [0, 0, 0, 18] });
  }

  // ----------------------------------------------------------- line tables

  const sectionHeading = (text: string): Content => ({
    text: text.toUpperCase(),
    fontSize: 8,
    bold: true,
    color: accent,
    characterSpacing: 0.8,
    margin: [0, 0, 0, 4],
  });

  const th = (text: string, align: 'left' | 'right' | 'center' = 'left'): TableCell => ({
    text: text.toUpperCase(),
    fontSize: 7.5,
    bold: true,
    color: MUTED,
    characterSpacing: 0.5,
    alignment: align,
  });

  const blocks: Content[] = [];

  if (services.length > 0) {
    blocks.push(sectionHeading('Services performed'));
    blocks.push({
      table: {
        headerRows: 1,
        widths: ['*', 40, 70, 80],
        body: [
          [th('Description'), th('Qty', 'right'), th('Rate', 'right'), th('Amount', 'right')],
          ...services.map((s): TableCell[] => [
            { text: s.description, fontSize: 9.5, color: INK },
            { text: qty(s.quantity), fontSize: 9.5, alignment: 'right', color: MUTED },
            { text: money(s.unitPrice), fontSize: 9.5, alignment: 'right', color: MUTED },
            { text: money(s.lineTotal), fontSize: 9.5, alignment: 'right', color: INK },
          ]),
        ],
      },
      layout: ROWS_LAYOUT,
      margin: [0, 0, 0, 6],
    });
    blocks.push({
      columns: [
        { text: '', width: '*' },
        {
          text: 'Services subtotal',
          fontSize: 8.5,
          color: MUTED,
          alignment: 'right',
          width: 'auto',
        },
        { text: money(sum(services)), fontSize: 9.5, bold: true, alignment: 'right', width: 80 },
      ],
      margin: [0, 0, 0, 16],
    });
  }

  if (parts.length > 0) {
    blocks.push(sectionHeading('Parts supplied'));
    blocks.push({
      table: {
        headerRows: 1,
        widths: ['*', 80, 34, 66, 76],
        body: [
          [
            th('Part name'),
            th('Part #'),
            th('Qty', 'right'),
            th('Unit price', 'right'),
            th('Amount', 'right'),
          ],
          ...parts.map((p): TableCell[] => [
            { text: p.description, fontSize: 9.5, color: INK },
            { text: p.partNumber || '—', fontSize: 8.5, color: MUTED },
            { text: qty(p.quantity), fontSize: 9.5, alignment: 'right', color: MUTED },
            { text: money(p.unitPrice), fontSize: 9.5, alignment: 'right', color: MUTED },
            { text: money(p.lineTotal), fontSize: 9.5, alignment: 'right', color: INK },
          ]),
        ],
      },
      layout: ROWS_LAYOUT,
      margin: [0, 0, 0, 6],
    });
    blocks.push({
      columns: [
        { text: '', width: '*' },
        { text: 'Parts subtotal', fontSize: 8.5, color: MUTED, alignment: 'right', width: 'auto' },
        { text: money(sum(parts)), fontSize: 9.5, bold: true, alignment: 'right', width: 80 },
      ],
      margin: [0, 0, 0, 16],
    });
  }

  // ---------------------------------------------------------------- totals

  const totalRow = (
    label: string,
    value: string,
    opts: { strong?: boolean; muted?: boolean } = {},
  ): TableCell[] => [
    {
      text: label,
      fontSize: opts.strong ? 10 : 9,
      bold: opts.strong,
      color: opts.muted ? MUTED : INK,
      alignment: 'right',
    },
    {
      text: value,
      fontSize: opts.strong ? 10 : 9,
      bold: opts.strong,
      color: opts.muted ? MUTED : INK,
      alignment: 'right',
    },
  ];

  const totalsBody: TableCell[][] = [
    totalRow('Subtotal', money(invoice.subtotal), { muted: true }),
  ];
  if (n(invoice.discountAmount) > 0) {
    totalsBody.push(totalRow('Discount', `- ${money(invoice.discountAmount)}`, { muted: true }));
  }
  totalsBody.push(
    totalRow(`Tax (${n(invoice.taxRate).toFixed(2)}%)`, money(invoice.taxAmount), { muted: true }),
  );

  const totalsStack: Content[] = [
    { table: { widths: ['*', 90], body: totalsBody }, layout: ROWS_LAYOUT },
    {
      table: {
        widths: ['*', 90],
        body: [
          [
            { text: 'TOTAL', fontSize: 11, bold: true, color: onAccent, alignment: 'right' },
            {
              text: money(invoice.total),
              fontSize: 11,
              bold: true,
              color: onAccent,
              alignment: 'right',
            },
          ],
        ],
      },
      layout: {
        ...NO_BORDERS,
        fillColor: () => accent,
        paddingTop: () => 7,
        paddingBottom: () => 7,
        paddingLeft: () => 8,
        paddingRight: () => 8,
      },
      margin: [0, 6, 0, 0],
    },
  ];

  if (docCfg.showPaymentSummary) {
    totalsStack.push({
      table: {
        widths: ['*', 90],
        body: [
          totalRow('Amount paid', money(invoice.amountPaid), { muted: true }),
          totalRow('Balance due', money(balance), { strong: true }),
        ],
      },
      layout: ROWS_LAYOUT,
      margin: [0, 4, 0, 0],
    });
  }

  // Notes column sits left of the totals, as in the reference.
  const notesStack: Content[] = [];
  const terms = (docCfg.footerNotes ?? []).filter(Boolean);
  if (terms.length > 0) {
    notesStack.push(sectionHeading('Notes & terms'));
    terms.forEach((t, i) =>
      notesStack.push({
        text: `${i + 1}.  ${t}`,
        fontSize: 8.5,
        color: MUTED,
        margin: [0, 0, 0, 2.5],
      }),
    );
  }
  if (invoice.notes) {
    notesStack.push({ text: invoice.notes, fontSize: 8.5, color: MUTED, margin: [0, 6, 0, 0] });
  }
  if (docCfg.showBankDetails && docCfg.bankDetails) {
    const b = docCfg.bankDetails;
    const line = [b.bankName, b.branch].filter(Boolean).join(' · ');
    notesStack.push(
      {
        text: 'BANK DETAILS',
        fontSize: 7.5,
        bold: true,
        color: accent,
        characterSpacing: 0.8,
        margin: [0, 10, 0, 3],
      },
      {
        text: [b.accountName, b.accountNumber].filter(Boolean).join('  ·  '),
        fontSize: 8.5,
        color: MUTED,
      },
    );
    if (line) notesStack.push({ text: line, fontSize: 8.5, color: MUTED });
  }

  blocks.push({
    columns: [
      { stack: notesStack, width: '*', margin: [0, 0, 24, 0] },
      { stack: totalsStack, width: 240 },
    ],
    margin: [0, 4, 0, 0],
  });

  // ---------------------------------------------------------------- footer

  const footer: Content[] = [];
  if (docCfg.payableTo) {
    footer.push({
      text: `Make all cheques payable to ${docCfg.payableTo}`,
      fontSize: 8.5,
      color: MUTED,
      alignment: 'center',
      margin: [0, 26, 0, 3],
    });
  }
  if (docCfg.thankYouMessage) {
    footer.push({
      text: docCfg.thankYouMessage,
      fontSize: 11,
      bold: true,
      color: accent,
      alignment: 'center',
      margin: [0, docCfg.payableTo ? 0 : 26, 0, 0],
    });
  }
  if (invoice.workOrderCode) {
    footer.push({
      text: `Job card ${invoice.workOrderCode}`,
      fontSize: 7.5,
      color: MUTED,
      alignment: 'center',
      margin: [0, 4, 0, 0],
    });
  }

  const profile = printing.invoice ?? {};
  const margin = (profile.marginMm ?? 12) * MM;

  // `copies` is honoured by repeating the document, so one print job yields the configured
  // number of sets (customer copy, office copy) without relying on the browser's copy count.
  const oneCopy: Content[] = [header, meta, ...panels, ...blocks, ...footer];
  const copies = Math.min(Math.max(profile.copies ?? 1, 1), 5);
  const content: Content[] = [];
  for (let c = 0; c < copies; c++) {
    if (c > 0) content.push({ text: '', pageBreak: 'before' });
    content.push(...oneCopy);
  }

  return {
    pageSize: (profile.paperSize as PaperSize) ?? PaperSize.A4,
    pageOrientation: profile.orientation ?? 'portrait',
    pageMargins: [margin, margin, margin, margin + 18],
    content,
    footer: (currentPage: number, pageCount: number) => ({
      columns: [
        { text: invoice.code, fontSize: 7.5, color: MUTED, margin: [margin, 0, 0, 0] },
        {
          text: pageCount > 1 ? `Page ${currentPage} of ${pageCount}` : '',
          fontSize: 7.5,
          color: MUTED,
          alignment: 'right',
          margin: [0, 0, margin, 0],
        },
      ],
    }),
    info: { title: `Invoice ${invoice.code}`, author: company.name || 'VSMS' },
  };
}
