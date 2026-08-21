import { renderPdf } from '../../common/utils/pdf';
import { SettingsService } from '../settings/settings.service';
import { buildReceiptDoc, ReceiptPdfInput } from './receipt-pdf';

function textOf(node: unknown): string[] {
  if (node === null || node === undefined) return [];
  if (typeof node === 'string') return [node];
  if (typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(textOf);
  if (typeof node === 'object') {
    return Object.entries(node as Record<string, unknown>)
      .filter(([k]) => k !== 'canvas')
      .flatMap(([, v]) => textOf(v));
  }
  return [];
}

const settings = () => JSON.parse(JSON.stringify(SettingsService.defaults));

const sale = (over: Partial<ReceiptPdfInput> = {}): ReceiptPdfInput => ({
  code: 'SAL-001',
  createdAt: new Date('2026-08-21T14:30:00'),
  completedAt: new Date('2026-08-21T14:35:00'),
  status: 'COMPLETED',
  subtotal: 3000,
  discountAmount: 0,
  taxAmount: 0,
  total: 3000,
  changeDue: 0,
  promotionCode: null,
  items: [{ description: 'Wiper Blade', quantity: 2, unitPrice: 1500, lineTotal: 3000 }],
  payments: [{ method: 'CASH', amount: 3000 }],
  branch: { name: 'Colombo', address: '245 Galle Road', phone: '011 234 5678' },
  cashierName: 'Nimal Perera',
  ...over,
});

describe('buildReceiptDoc', () => {
  it('renders to a real PDF', async () => {
    const buf = await renderPdf(buildReceiptDoc(sale(), settings()));
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('sizes the page to the configured roll width', () => {
    const cfg = settings();
    cfg.printing.receipt.paperWidth = '58';
    const narrow = buildReceiptDoc(sale(), cfg).pageSize as { width: number };
    const wide = buildReceiptDoc(sale(), settings()).pageSize as { width: number };

    expect(narrow.width).toBeCloseTo(58 * 2.83465, 1);
    expect(wide.width).toBeCloseTo(80 * 2.83465, 1);
  });

  it('prints the configured header and footer wording', () => {
    const cfg = settings();
    cfg.printing.receipt.headerText = 'Open 8am - 6pm';
    cfg.printing.receipt.footerText = 'No refunds after 7 days';
    const text = textOf(buildReceiptDoc(sale(), cfg).content);

    expect(text).toContain('Open 8am - 6pm');
    expect(text).toContain('No refunds after 7 days');
  });

  it('shows the phone only when the profile asks for it', () => {
    const on = textOf(buildReceiptDoc(sale(), settings()).content);
    expect(on.join(' ')).toContain('011 234 5678');

    const cfg = settings();
    cfg.printing.receipt.showPhone = false;
    expect(textOf(buildReceiptDoc(sale(), cfg).content).join(' ')).not.toContain('011 234 5678');
  });

  it('prefers the branch details over the company defaults', () => {
    const cfg = settings();
    cfg.company.addressLine1 = 'Head Office';
    const text = textOf(buildReceiptDoc(sale(), cfg).content);

    expect(text).toContain('245 Galle Road');
    expect(text).not.toContain('Head Office');
  });

  it('falls back to company details for a sale with no branch', () => {
    const cfg = settings();
    cfg.company.addressLine1 = 'Head Office';
    cfg.company.city = 'Colombo';
    const text = textOf(buildReceiptDoc(sale({ branch: null }), cfg).content);

    expect(text.join(' ')).toContain('Head Office');
  });

  it('repeats the receipt so copies produces that many slips in one job', () => {
    const cfg = settings();
    cfg.printing.receipt.copies = 3;
    const content = buildReceiptDoc(sale(), cfg).content as unknown[];
    const text = textOf(content);

    expect(text.filter((t) => t === 'SAL-001')).toHaveLength(3);
    expect(text).toContain('Copy 3 of 3');
    // Two page breaks between three copies.
    expect(JSON.stringify(content).match(/pageBreak/g)).toHaveLength(2);
  });

  it('clamps a silly copy count', () => {
    const cfg = settings();
    cfg.printing.receipt.copies = 99;
    const text = textOf(buildReceiptDoc(sale(), cfg).content);
    expect(text.filter((t) => t === 'SAL-001')).toHaveLength(5);
  });

  it('names the promotion on the discount line when one was used', () => {
    const text = textOf(
      buildReceiptDoc(sale({ discountAmount: 300, promotionCode: 'SAVE10' }), settings()).content,
    );
    expect(text).toContain('Discount (SAVE10)');
  });

  it('omits zero discount, tax and change rows', () => {
    const text = textOf(buildReceiptDoc(sale(), settings()).content);
    expect(text).not.toContain('Discount');
    expect(text).not.toContain('Tax');
    expect(text).not.toContain('Change');
  });

  it('uses the configured currency symbol', () => {
    const cfg = settings();
    cfg.preferences.currencySymbol = 'LKR';
    const text = textOf(buildReceiptDoc(sale(), cfg).content);
    expect(text.some((t) => t.startsWith('LKR '))).toBe(true);
  });
});
