import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Workbook } from 'exceljs';
import { PrismaService } from '../../prisma/prisma.service';
import {
  IMPORT_SHEET_NAME,
  InventoryImportService,
  SAMPLE_SKU_PREFIX,
} from './inventory-import.service';

const HEADERS = [
  'SKU',
  'Name',
  'Item Type',
  'Item Brand',
  'Vehicle Type',
  'Vehicle Brand',
  'Part Number',
  'OEM Number',
  'Barcode',
  'Unit',
  'Cost Price',
  'Sell Price',
  'Quantity',
  'Reorder Level',
  'Description',
];

/** Builds an in-memory .xlsx so the tests exercise the real ExcelJS read path. */
async function workbookOf(
  rows: (string | number)[][],
  opts: { headers?: string[]; sheetName?: string } = {},
): Promise<Buffer> {
  const wb = new Workbook();
  const ws = wb.addWorksheet(opts.sheetName ?? IMPORT_SHEET_NAME);
  ws.addRow(opts.headers ?? HEADERS);
  rows.forEach((r) => ws.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** A full-width row; only the fields under test need naming. */
function row(sku: string, name: string, extra: Partial<Record<string, string | number>> = {}) {
  return [
    sku,
    name,
    extra.itemType ?? '',
    extra.itemBrand ?? '',
    extra.vehicleType ?? '',
    extra.vehicleBrand ?? '',
    extra.partNumber ?? '',
    extra.oemNumber ?? '',
    extra.barcode ?? '',
    extra.unit ?? '',
    extra.costPrice ?? '',
    extra.sellPrice ?? '',
    extra.quantity ?? '',
    extra.reorderLevel ?? '',
    extra.description ?? '',
  ];
}

describe('InventoryImportService', () => {
  let service: InventoryImportService;

  const tx = {
    inventoryItem: { createMany: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    stockMovement: { createMany: jest.fn() },
  };
  const prisma = {
    inventoryItem: { findMany: jest.fn() },
    $transaction: jest.fn((fn: (c: typeof tx) => unknown) => fn(tx)),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    // No pre-existing items or barcodes unless a test says otherwise.
    prisma.inventoryItem.findMany.mockResolvedValue([]);
    tx.inventoryItem.createMany.mockResolvedValue({ count: 0 });
    tx.inventoryItem.findMany.mockResolvedValue([]);
    const moduleRef = await Test.createTestingModule({
      providers: [InventoryImportService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(InventoryImportService);
  });

  const upload = (buffer: Buffer) => ({ buffer });

  describe('template', () => {
    it('round-trips through its own importer, skipping the sample rows it ships', async () => {
      // The template is the contract: whatever it emits must parse back cleanly.
      const template = await service.buildTemplate();
      const result = await service.import(upload(template), { dryRun: true });

      expect(result.errors).toEqual([]);
      expect(result.created).toBe(0);
      expect(result.skipped).toHaveLength(3);
      expect(result.skipped.every((s) => s.sku.startsWith(SAMPLE_SKU_PREFIX))).toBe(true);
    });
  });

  describe('parsing', () => {
    it('creates rows and reports them without writing when dryRun is set', async () => {
      const buf = await workbookOf([
        row('BRK-001', 'Brake Pad', { costPrice: 1000, sellPrice: 1500, quantity: 5 }),
      ]);
      const result = await service.import(upload(buf), { dryRun: true });

      expect(result.created).toBe(1);
      expect(result.totalRows).toBe(1);
      expect(result.preview[0]).toMatchObject({ sku: 'BRK-001', action: 'create', quantity: 5 });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('ignores blank rows left behind by spreadsheet formatting', async () => {
      const buf = await workbookOf([row('A-1', 'Item A'), ['', '', ''], row('A-2', 'Item B')]);
      const result = await service.import(upload(buf), { dryRun: true });

      expect(result.totalRows).toBe(2);
      expect(result.errors).toEqual([]);
    });

    it('matches headers regardless of case, spacing or the required-column asterisk', async () => {
      const buf = await workbookOf([row('A-1', 'Item A')], {
        headers: [
          'sku *',
          'NAME',
          'item_type',
          'Item Brand',
          'Vehicle Type',
          'Vehicle Brand',
          'Part Number',
          'OEM Number',
          'Barcode',
          'Unit',
          'cost price',
          'sell price',
          'Quantity',
          'Reorder Level',
          'Description',
        ],
      });
      const result = await service.import(upload(buf), { dryRun: true });

      expect(result.errors).toEqual([]);
      expect(result.created).toBe(1);
    });

    it('rejects a sheet whose required columns are missing', async () => {
      const buf = await workbookOf([['x']], { headers: ['Item Type', 'Cost Price'] });
      await expect(service.import(upload(buf), {})).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a file that is not a workbook at all', async () => {
      await expect(
        service.import(upload(Buffer.from('this is not a spreadsheet')), {}),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('validation', () => {
    it('reports every bad row at once instead of stopping at the first', async () => {
      const buf = await workbookOf([
        row('', 'No SKU'),
        row('B-1', ''),
        row('B-2', 'Bad price', { costPrice: 'abc' }),
        row('B-3', 'Negative', { sellPrice: -5 }),
        row('B-4', 'Fractional qty', { quantity: 2.5 }),
      ]);
      const result = await service.import(upload(buf), {});

      expect(result.errors).toHaveLength(5);
      expect(result.errors.map((e) => e.column)).toEqual(
        expect.arrayContaining(['SKU', 'Name', 'Cost Price', 'Sell Price', 'Quantity']),
      );
    });

    it('writes nothing when any row is invalid', async () => {
      const buf = await workbookOf([row('OK-1', 'Fine', { quantity: 3 }), row('BAD', '')]);
      const result = await service.import(upload(buf), {});

      expect(result.errors).toHaveLength(1);
      expect(result.created).toBe(0);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('catches a SKU repeated within the file and names the earlier row', async () => {
      const buf = await workbookOf([row('DUP-1', 'First'), row('dup-1', 'Second')]);
      const result = await service.import(upload(buf), {});

      expect(result.errors).toHaveLength(1);
      expect(result.errors[0]).toMatchObject({ row: 3, column: 'SKU' });
      expect(result.errors[0].message).toContain('row 2');
    });

    it('catches a barcode repeated within the file', async () => {
      const buf = await workbookOf([
        row('A-1', 'First', { barcode: '12345' }),
        row('A-2', 'Second', { barcode: '12345' }),
      ]);
      const result = await service.import(upload(buf), {});

      expect(result.errors[0]).toMatchObject({ column: 'Barcode' });
    });

    it('rejects a barcode already held by a different item', async () => {
      prisma.inventoryItem.findMany.mockImplementation((args: { select?: { barcode?: boolean } }) =>
        Promise.resolve(args.select?.barcode ? [{ sku: 'OTHER-9', barcode: '999' }] : []),
      );
      const buf = await workbookOf([row('A-1', 'Item', { barcode: '999' })]);
      const result = await service.import(upload(buf), {});

      expect(result.errors[0].message).toContain('OTHER-9');
    });

    it('rejects an existing SKU unless updateExisting is set', async () => {
      prisma.inventoryItem.findMany.mockResolvedValue([{ id: 'i1', sku: 'A-1', quantity: 4 }]);
      const buf = await workbookOf([row('A-1', 'Item')]);

      const blocked = await service.import(upload(buf), {});
      expect(blocked.errors[0].message).toContain('Update existing items');

      const allowed = await service.import(upload(buf), { updateExisting: true, dryRun: true });
      expect(allowed.errors).toEqual([]);
      expect(allowed.updated).toBe(1);
    });
  });

  describe('writing', () => {
    it('logs an opening stock movement only for created items carrying stock', async () => {
      tx.inventoryItem.findMany.mockResolvedValue([{ id: 'new1', sku: 'WITH-QTY' }]);
      const buf = await workbookOf([
        row('WITH-QTY', 'Has stock', { quantity: 7 }),
        row('NO-QTY', 'No stock'),
      ]);
      await service.import(upload(buf), {});

      expect(tx.inventoryItem.createMany).toHaveBeenCalledTimes(1);
      const movements = tx.stockMovement.createMany.mock.calls[0][0].data;
      expect(movements).toHaveLength(1);
      expect(movements[0]).toMatchObject({
        inventoryItemId: 'new1',
        type: 'ADJUSTMENT',
        quantity: 7,
      });
    });

    it('stamps every movement with the same batch reference', async () => {
      tx.inventoryItem.findMany.mockResolvedValue([{ id: 'new1', sku: 'A-1' }]);
      const buf = await workbookOf([row('A-1', 'Item', { quantity: 2 })]);
      const result = await service.import(upload(buf), {});

      expect(result.batchCode).toMatch(/^IMP-/);
      expect(tx.stockMovement.createMany.mock.calls[0][0].data[0].reference).toBe(result.batchCode);
    });

    it('treats Quantity on an update as a recount and posts only the difference', async () => {
      prisma.inventoryItem.findMany.mockResolvedValue([{ id: 'i1', sku: 'A-1', quantity: 10 }]);
      const buf = await workbookOf([row('A-1', 'Item', { quantity: 4 })]);
      await service.import(upload(buf), { updateExisting: true });

      expect(tx.inventoryItem.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'i1' },
          data: expect.objectContaining({ quantity: { increment: -6 } }),
        }),
      );
      expect(tx.stockMovement.createMany.mock.calls[0][0].data[0].quantity).toBe(-6);
    });

    it('leaves stock untouched when the Quantity cell is blank on an update', async () => {
      prisma.inventoryItem.findMany.mockResolvedValue([{ id: 'i1', sku: 'A-1', quantity: 10 }]);
      const buf = await workbookOf([row('A-1', 'Renamed')]);
      await service.import(upload(buf), { updateExisting: true });

      const data = tx.inventoryItem.update.mock.calls[0][0].data;
      expect(data).not.toHaveProperty('quantity');
      expect(tx.stockMovement.createMany).not.toHaveBeenCalled();
    });

    it('never writes the SKU back on an update, so the match key cannot drift', async () => {
      prisma.inventoryItem.findMany.mockResolvedValue([{ id: 'i1', sku: 'A-1', quantity: 0 }]);
      const buf = await workbookOf([row('A-1', 'Item')]);
      await service.import(upload(buf), { updateExisting: true });

      expect(tx.inventoryItem.update.mock.calls[0][0].data).not.toHaveProperty('sku');
    });

    it('assigns the chosen branch to every created row', async () => {
      const buf = await workbookOf([row('A-1', 'Item'), row('A-2', 'Item 2')]);
      await service.import(upload(buf), { branchId: 'branch-1' });

      const created = tx.inventoryItem.createMany.mock.calls[0][0].data;
      expect(created.every((c: { branchId?: string }) => c.branchId === 'branch-1')).toBe(true);
    });
  });
});
