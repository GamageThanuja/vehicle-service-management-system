import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, StockMovementType } from '@prisma/client';
import { Workbook, Worksheet } from 'exceljs';
import { generateCode } from '../../common/utils/code-generator';
import { PrismaService } from '../../prisma/prisma.service';
import { ImportInventoryDto } from './dto/inventory.dto';

/** Guard rails so a stray 50MB workbook cannot tie the API up. */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 2000;

/**
 * Rows carrying a sample SKU are demonstration content shipped inside the template — they are
 * reported as skipped rather than imported, so a user who downloads the template, adds their
 * own rows underneath and uploads it does not create junk items.
 */
export const SAMPLE_SKU_PREFIX = 'EXAMPLE-';

export const IMPORT_SHEET_NAME = 'Items';

/** The workbook contract. `key` is the InventoryItem field each column feeds. */
interface ColumnSpec {
  key: string;
  header: string;
  width: number;
  kind: 'text' | 'money' | 'int';
  required?: boolean;
  help: string;
}

const COLUMNS: ColumnSpec[] = [
  {
    key: 'sku',
    header: 'SKU',
    width: 18,
    kind: 'text',
    required: true,
    help: 'Unique stock code. Required. Must not repeat within the file or match an existing item unless "update existing" is ticked.',
  },
  {
    key: 'name',
    header: 'Name',
    width: 32,
    kind: 'text',
    required: true,
    help: 'Item name as it should appear in POS and job cards. Required.',
  },
  {
    key: 'itemType',
    header: 'Item Type',
    width: 18,
    kind: 'text',
    help: 'What the part is — Motor oil, Oil filter, Brake pads, Wiper blades…',
  },
  {
    key: 'itemBrand',
    header: 'Item Brand',
    width: 18,
    kind: 'text',
    help: 'Who makes the part — Bosch, Denso, Castrol…',
  },
  {
    key: 'vehicleType',
    header: 'Vehicle Type',
    width: 16,
    kind: 'text',
    help: 'Vehicle class the part fits — Car, Van, SUV, Motorbike…',
  },
  {
    key: 'vehicleBrand',
    header: 'Vehicle Brand',
    width: 16,
    kind: 'text',
    help: 'Vehicle make the part fits — Toyota, Nissan, Audi…',
  },
  {
    key: 'partNumber',
    header: 'Part Number',
    width: 18,
    kind: 'text',
    help: 'Manufacturer part number. Optional.',
  },
  {
    key: 'oemNumber',
    header: 'OEM Number',
    width: 18,
    kind: 'text',
    help: 'OEM reference number. Optional.',
  },
  {
    key: 'barcode',
    header: 'Barcode',
    width: 18,
    kind: 'text',
    help: 'Optional, but must be unique across all items if given.',
  },
  {
    key: 'unit',
    header: 'Unit',
    width: 10,
    kind: 'text',
    help: 'Unit of issue. Defaults to "pcs" when blank.',
  },
  {
    key: 'costPrice',
    header: 'Cost Price',
    width: 14,
    kind: 'money',
    help: 'Buying price in LKR. Numbers only — no "Rs" and no thousands separators.',
  },
  {
    key: 'sellPrice',
    header: 'Sell Price',
    width: 14,
    kind: 'money',
    help: 'Selling price in LKR. Numbers only.',
  },
  {
    key: 'quantity',
    header: 'Quantity',
    width: 12,
    kind: 'int',
    help: 'Opening stock on hand. Whole number. On an update this is treated as the new counted quantity and the difference is logged as a stock adjustment; leave blank to keep current stock.',
  },
  {
    key: 'reorderLevel',
    header: 'Reorder Level',
    width: 14,
    kind: 'int',
    help: 'Low-stock threshold. Defaults to 5 when blank.',
  },
  {
    key: 'description',
    header: 'Description',
    width: 40,
    kind: 'text',
    help: 'Free text. Optional.',
  },
];

const SAMPLE_ROWS: Record<string, string | number>[] = [
  {
    sku: `${SAMPLE_SKU_PREFIX}001`,
    name: 'Engine Oil 5W-30 (4L)',
    itemType: 'Motor oil',
    itemBrand: 'Castrol',
    vehicleType: 'Car',
    vehicleBrand: 'Toyota',
    partNumber: 'GTX-5W30-4L',
    oemNumber: '',
    barcode: '',
    unit: 'btl',
    costPrice: 6500,
    sellPrice: 8200,
    quantity: 24,
    reorderLevel: 6,
    description: 'Fully synthetic, 4 litre bottle',
  },
  {
    sku: `${SAMPLE_SKU_PREFIX}002`,
    name: 'Oil Filter',
    itemType: 'Oil filter',
    itemBrand: 'Denso',
    vehicleType: 'Car',
    vehicleBrand: 'Nissan',
    partNumber: '15208-65F0A',
    oemNumber: '',
    barcode: '',
    unit: 'pcs',
    costPrice: 1450,
    sellPrice: 2100,
    quantity: 40,
    reorderLevel: 10,
    description: '',
  },
  {
    sku: `${SAMPLE_SKU_PREFIX}003`,
    name: 'Front Brake Pad Set',
    itemType: 'Brake pads',
    itemBrand: 'Bosch',
    vehicleType: 'SUV',
    vehicleBrand: 'Mitsubishi',
    partNumber: 'BP-4520',
    oemNumber: '',
    barcode: '',
    unit: 'set',
    costPrice: 8900,
    sellPrice: 12500,
    quantity: 12,
    reorderLevel: 4,
    description: '',
  },
];

export interface ImportRowError {
  row: number;
  column?: string;
  message: string;
}

export interface ImportSkippedRow {
  row: number;
  sku: string;
  reason: string;
}

export interface ImportPreviewRow {
  row: number;
  sku: string;
  name: string;
  action: 'create' | 'update';
  quantity?: number;
}

export interface ImportResult {
  dryRun: boolean;
  /** Data rows found in the sheet, excluding the header and blank rows. */
  totalRows: number;
  created: number;
  updated: number;
  skipped: ImportSkippedRow[];
  errors: ImportRowError[];
  preview: ImportPreviewRow[];
  /** Set once rows are actually written; the reference stamped on every stock movement. */
  batchCode?: string;
}

/** A row that passed validation, carrying the values to write. */
interface ParsedRow {
  row: number;
  sku: string;
  data: Record<string, string | number | null | undefined>;
  /** Present only when the sheet supplied a Quantity cell. */
  quantity?: number;
  existingId?: string;
  existingQuantity?: number;
}

/** The subset of a multer file this service needs — avoids a dependency on @types/multer. */
export interface UploadedWorkbook {
  buffer: Buffer;
  originalname?: string;
  size?: number;
}

/** Normalises a header cell so "Cost Price", "cost price" and "COST_PRICE" all match. */
function normaliseHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * ExcelJS hands back a different shape per cell type — a formula cell is `{ formula, result }`,
 * a styled cell can be `{ richText: [...] }`, a link is `{ text, hyperlink }`. Flatten all of
 * them to a trimmed string so validation only ever deals with one type.
 */
function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if (Array.isArray(v.richText)) {
      return (v.richText as { text?: string }[])
        .map((p) => p.text ?? '')
        .join('')
        .trim();
    }
    if ('result' in v) return cellToString(v.result);
    if ('text' in v) return cellToString(v.text);
    if ('error' in v) return '';
  }
  return String(value).trim();
}

@Injectable()
export class InventoryImportService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------- template

  /**
   * Builds the downloadable starter workbook: an `Items` sheet the importer reads back
   * verbatim, plus an `Instructions` sheet documenting every column.
   */
  async buildTemplate(): Promise<Buffer> {
    const wb = new Workbook();
    wb.creator = 'VSMS';
    wb.created = new Date();

    const ws = wb.addWorksheet(IMPORT_SHEET_NAME, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    ws.columns = COLUMNS.map((c) => ({ header: c.header, key: c.key, width: c.width }));

    const header = ws.getRow(1);
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
    header.alignment = { vertical: 'middle' };
    header.height = 22;

    // Required columns are tinted so the two that actually block an import stand out.
    COLUMNS.forEach((c, i) => {
      if (c.required) {
        header.getCell(i + 1).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF115E59' },
        };
        header.getCell(i + 1).value = `${c.header} *`;
      }
    });

    SAMPLE_ROWS.forEach((sample) => {
      const row = ws.addRow(sample);
      row.font = { italic: true, color: { argb: 'FF94A3B8' } };
    });

    // Number formats applied down the column so typed values look right as they are entered.
    COLUMNS.forEach((c, i) => {
      if (c.kind === 'money') ws.getColumn(i + 1).numFmt = '#,##0.00';
      if (c.kind === 'int') ws.getColumn(i + 1).numFmt = '0';
    });

    this.addInstructionsSheet(wb);

    const buf = await wb.xlsx.writeBuffer();
    return Buffer.from(buf);
  }

  private addInstructionsSheet(wb: Workbook): void {
    const ws = wb.addWorksheet('Instructions');
    ws.columns = [
      { header: 'Column', key: 'column', width: 18 },
      { header: 'Required', key: 'required', width: 10 },
      { header: 'What to put in it', key: 'help', width: 96 },
    ];
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };

    COLUMNS.forEach((c) => {
      ws.addRow({ column: c.header, required: c.required ? 'Yes' : 'No', help: c.help });
    });

    ws.addRow({});
    const notes = [
      `Fill in the "${IMPORT_SHEET_NAME}" sheet — one item per row, starting under the header.`,
      `The three grey ${SAMPLE_SKU_PREFIX}* rows are samples. They are ignored on import, so you can overwrite them or delete them.`,
      'Do not rename, reorder or delete the header row. Extra columns you add are ignored.',
      'An import is all-or-nothing: if any row has an error nothing is saved, so fix the listed rows and upload again.',
      'Use "Validate" first to see exactly what would be created or updated before committing.',
      `At most ${MAX_IMPORT_ROWS} rows per upload.`,
    ];
    const heading = ws.addRow({ column: 'Notes' });
    heading.font = { bold: true };
    notes.forEach((n) => {
      const row = ws.addRow({ column: '', required: '', help: n });
      row.getCell(3).alignment = { wrapText: true };
    });

    ws.getColumn(3).alignment = { wrapText: true, vertical: 'top' };
  }

  // ------------------------------------------------------------------ import

  async import(file: UploadedWorkbook, dto: ImportInventoryDto): Promise<ImportResult> {
    if (!file?.buffer?.length) {
      throw new BadRequestException('No file was uploaded');
    }
    if (file.buffer.length > MAX_IMPORT_BYTES) {
      throw new BadRequestException(
        `File is too large. The limit is ${Math.round(MAX_IMPORT_BYTES / 1024 / 1024)}MB.`,
      );
    }

    const ws = await this.loadSheet(file.buffer);
    const columnIndex = this.mapHeaders(ws);
    const { parsed, errors, skipped, totalRows } = await this.parseRows(ws, columnIndex, dto);

    const result: ImportResult = {
      dryRun: !!dto.dryRun,
      totalRows,
      created: parsed.filter((p) => !p.existingId).length,
      updated: parsed.filter((p) => p.existingId).length,
      skipped,
      errors,
      preview: parsed.slice(0, 100).map((p) => ({
        row: p.row,
        sku: p.sku,
        name: String(p.data.name ?? ''),
        action: p.existingId ? 'update' : 'create',
        quantity: p.quantity,
      })),
    };

    // Errors are reported for every bad row at once rather than failing on the first, so a
    // user fixes one spreadsheet round instead of one row per upload.
    if (errors.length > 0) {
      result.created = 0;
      result.updated = 0;
      return result;
    }
    if (dto.dryRun || parsed.length === 0) {
      return result;
    }

    result.batchCode = await this.write(parsed, dto);
    return result;
  }

  private async loadSheet(buffer: Buffer): Promise<Worksheet> {
    const wb = new Workbook();
    try {
      // exceljs types its own Buffer parameter, which no longer unifies with the generic
      // Buffer<ArrayBufferLike> that @types/node 22 produces.
      await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);
    } catch {
      throw new BadRequestException(
        'Could not read that file. Save it as .xlsx (Excel Workbook) and try again.',
      );
    }
    // Prefer the named sheet, but accept the first one so a re-saved or translated copy of the
    // template still imports.
    const ws =
      wb.getWorksheet(IMPORT_SHEET_NAME) ??
      wb.worksheets.find((s) => s.rowCount > 1) ??
      wb.worksheets[0];
    if (!ws) {
      throw new BadRequestException('The workbook has no sheets');
    }
    return ws;
  }

  /** Locates the header row and maps each known column to its 1-based cell index. */
  private mapHeaders(ws: Worksheet): Map<string, number> {
    const index = new Map<string, number>();
    const headerRow = ws.getRow(1);

    headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      // "SKU *" in the template must still match the "sku" spec.
      const key = normaliseHeader(cellToString(cell.value).replace(/\*/g, ''));
      const spec = COLUMNS.find((c) => normaliseHeader(c.header) === key);
      if (spec && !index.has(spec.key)) index.set(spec.key, colNumber);
    });

    const missing = COLUMNS.filter((c) => c.required && !index.has(c.key)).map((c) => c.header);
    if (missing.length > 0) {
      throw new BadRequestException(
        `The sheet is missing required column(s): ${missing.join(', ')}. Download the template and use its header row.`,
      );
    }
    return index;
  }

  private async parseRows(
    ws: Worksheet,
    columnIndex: Map<string, number>,
    dto: ImportInventoryDto,
  ): Promise<{
    parsed: ParsedRow[];
    errors: ImportRowError[];
    skipped: ImportSkippedRow[];
    totalRows: number;
  }> {
    const errors: ImportRowError[] = [];
    const skipped: ImportSkippedRow[] = [];
    const candidates: { row: number; values: Map<string, string> }[] = [];

    const read = (rowNumber: number, key: string): string => {
      const col = columnIndex.get(key);
      if (!col) return '';
      return cellToString(ws.getRow(rowNumber).getCell(col).value);
    };

    for (let rowNumber = 2; rowNumber <= ws.rowCount; rowNumber++) {
      const values = new Map<string, string>();
      COLUMNS.forEach((c) => values.set(c.key, read(rowNumber, c.key)));

      // A row is blank when every mapped cell is empty — trailing formatting in a spreadsheet
      // inflates rowCount, so these must be dropped before the row limit is applied.
      if ([...values.values()].every((v) => v === '')) continue;

      candidates.push({ row: rowNumber, values });
    }

    if (candidates.length > MAX_IMPORT_ROWS) {
      throw new BadRequestException(
        `That file has ${candidates.length} rows. Please split it — the limit is ${MAX_IMPORT_ROWS} rows per upload.`,
      );
    }

    // Pass 1: shape and in-file uniqueness.
    const staged: { row: number; sku: string; values: Map<string, string> }[] = [];
    const seenSku = new Map<string, number>();
    const seenBarcode = new Map<string, number>();

    for (const { row, values } of candidates) {
      const sku = values.get('sku') ?? '';

      if (sku.toUpperCase().startsWith(SAMPLE_SKU_PREFIX)) {
        skipped.push({ row, sku, reason: 'Sample row from the template' });
        continue;
      }
      if (!sku) {
        errors.push({ row, column: 'SKU', message: 'SKU is required' });
        continue;
      }
      if (!values.get('name')) {
        errors.push({ row, column: 'Name', message: 'Name is required' });
        continue;
      }

      const skuKey = sku.toLowerCase();
      const duplicateOf = seenSku.get(skuKey);
      if (duplicateOf) {
        errors.push({
          row,
          column: 'SKU',
          message: `Duplicate SKU "${sku}" — already used on row ${duplicateOf}`,
        });
        continue;
      }
      seenSku.set(skuKey, row);

      const barcode = values.get('barcode') ?? '';
      if (barcode) {
        const barcodeDuplicate = seenBarcode.get(barcode.toLowerCase());
        if (barcodeDuplicate) {
          errors.push({
            row,
            column: 'Barcode',
            message: `Duplicate barcode "${barcode}" — already used on row ${barcodeDuplicate}`,
          });
          continue;
        }
        seenBarcode.set(barcode.toLowerCase(), row);
      }

      let numbersOk = true;
      for (const spec of COLUMNS) {
        if (spec.kind === 'text') continue;
        const raw = values.get(spec.key) ?? '';
        if (raw === '') continue;
        const num = Number(raw.replace(/,/g, ''));
        if (!Number.isFinite(num)) {
          errors.push({ row, column: spec.header, message: `"${raw}" is not a number` });
          numbersOk = false;
        } else if (num < 0) {
          errors.push({ row, column: spec.header, message: `${spec.header} cannot be negative` });
          numbersOk = false;
        } else if (spec.kind === 'int' && !Number.isInteger(num)) {
          errors.push({
            row,
            column: spec.header,
            message: `${spec.header} must be a whole number`,
          });
          numbersOk = false;
        }
      }
      if (!numbersOk) continue;

      staged.push({ row, sku, values });
    }

    // Pass 2: uniqueness against the database, resolved in two queries rather than per row.
    const existingItems = staged.length
      ? await this.prisma.inventoryItem.findMany({
          where: { sku: { in: staged.map((s) => s.sku) } },
          select: { id: true, sku: true, quantity: true },
        })
      : [];
    const bySku = new Map(existingItems.map((i) => [i.sku.toLowerCase(), i]));

    const barcodes = staged.map((s) => s.values.get('barcode') ?? '').filter(Boolean);
    const existingBarcodes = barcodes.length
      ? await this.prisma.inventoryItem.findMany({
          where: { barcode: { in: barcodes } },
          select: { sku: true, barcode: true },
        })
      : [];
    const barcodeOwner = new Map(
      existingBarcodes.map((i) => [(i.barcode ?? '').toLowerCase(), i.sku]),
    );

    const parsed: ParsedRow[] = [];
    for (const { row, sku, values } of staged) {
      const existing = bySku.get(sku.toLowerCase());
      if (existing && !dto.updateExisting) {
        errors.push({
          row,
          column: 'SKU',
          message: `SKU "${sku}" already exists. Tick "Update existing items" to overwrite it.`,
        });
        continue;
      }

      const barcode = values.get('barcode') ?? '';
      const owner = barcode ? barcodeOwner.get(barcode.toLowerCase()) : undefined;
      if (owner && owner.toLowerCase() !== sku.toLowerCase()) {
        errors.push({
          row,
          column: 'Barcode',
          message: `Barcode "${barcode}" is already used by item ${owner}`,
        });
        continue;
      }

      const num = (key: string): number | undefined => {
        const raw = values.get(key) ?? '';
        return raw === '' ? undefined : Number(raw.replace(/,/g, ''));
      };
      const text = (key: string): string | undefined => {
        const raw = values.get(key) ?? '';
        return raw === '' ? undefined : raw;
      };

      parsed.push({
        row,
        sku,
        existingId: existing?.id,
        existingQuantity: existing?.quantity,
        quantity: num('quantity'),
        data: {
          sku,
          name: values.get('name') ?? '',
          barcode: text('barcode') ?? null,
          partNumber: text('partNumber') ?? null,
          oemNumber: text('oemNumber') ?? null,
          description: text('description') ?? null,
          vehicleType: text('vehicleType') ?? null,
          vehicleBrand: text('vehicleBrand') ?? null,
          itemType: text('itemType') ?? null,
          itemBrand: text('itemBrand') ?? null,
          unit: text('unit'),
          costPrice: num('costPrice'),
          sellPrice: num('sellPrice'),
          reorderLevel: num('reorderLevel'),
        },
      });
    }

    return { parsed, errors, skipped, totalRows: candidates.length };
  }

  /**
   * Writes every row in one transaction — a half-applied price list is worse than none, and
   * the caller has already had the chance to preview via dryRun. Creates go through
   * `createMany` so a 2000-row upload is a handful of statements rather than 2000.
   */
  private async write(parsed: ParsedRow[], dto: ImportInventoryDto): Promise<string> {
    const batchCode = generateCode('IMP');
    const creates = parsed.filter((p) => !p.existingId);
    const updates = parsed.filter((p) => p.existingId);

    await this.prisma.$transaction(
      async (tx) => {
        if (creates.length > 0) {
          await tx.inventoryItem.createMany({
            data: creates.map((p) => ({
              ...(p.data as unknown as Prisma.InventoryItemCreateManyInput),
              quantity: p.quantity ?? 0,
              ...(dto.branchId ? { branchId: dto.branchId } : {}),
            })),
          });

          // createMany cannot return ids, so the opening-stock movements are matched back by SKU.
          const opening = creates.filter((p) => (p.quantity ?? 0) > 0);
          if (opening.length > 0) {
            const rows = await tx.inventoryItem.findMany({
              where: { sku: { in: opening.map((p) => p.sku) } },
              select: { id: true, sku: true },
            });
            const idBySku = new Map(rows.map((r) => [r.sku, r.id]));
            await tx.stockMovement.createMany({
              data: opening.flatMap((p) => {
                const id = idBySku.get(p.sku);
                return id
                  ? [
                      {
                        inventoryItemId: id,
                        type: StockMovementType.ADJUSTMENT,
                        quantity: p.quantity ?? 0,
                        reference: batchCode,
                        notes: `Opening stock from Excel import (row ${p.row})`,
                      },
                    ]
                  : [];
              }),
            });
          }
        }

        const movements: Prisma.StockMovementCreateManyInput[] = [];
        for (const p of updates) {
          // SKU is the key the row was matched on, so it is never written back.
          const rest = Object.fromEntries(Object.entries(p.data).filter(([key]) => key !== 'sku'));
          // A blank Quantity cell leaves stock untouched; a filled one is read as the newly
          // counted figure, and the difference is logged like any other adjustment.
          const delta = p.quantity === undefined ? 0 : p.quantity - (p.existingQuantity ?? 0);

          await tx.inventoryItem.update({
            where: { id: p.existingId },
            data: {
              ...(rest as unknown as Prisma.InventoryItemUncheckedUpdateInput),
              ...(delta !== 0 ? { quantity: { increment: delta } } : {}),
              ...(dto.branchId ? { branchId: dto.branchId } : {}),
            },
          });

          if (delta !== 0) {
            movements.push({
              inventoryItemId: p.existingId as string,
              type: StockMovementType.ADJUSTMENT,
              quantity: delta,
              reference: batchCode,
              notes: `Stock set to ${p.quantity} by Excel import (row ${p.row})`,
            });
          }
        }
        if (movements.length > 0) {
          await tx.stockMovement.createMany({ data: movements });
        }
      },
      // A large sheet takes far longer than the 5s interactive default.
      { timeout: 120_000, maxWait: 10_000 },
    );

    return batchCode;
  }
}
