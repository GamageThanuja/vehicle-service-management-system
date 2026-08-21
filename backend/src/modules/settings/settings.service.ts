import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AllSettingsDto,
  DateFormat,
  PageOrientation,
  PaperSize,
  ReceiptWidth,
  SettingGroup,
} from './dto/setting.dto';

/**
 * Shipped defaults. A fresh install has no `Setting` rows at all, so every read merges the
 * stored blob over these — the API never returns an undefined group, and callers (invoice PDF,
 * POS receipt, settings page) can rely on every field being present.
 */
const DEFAULTS: AllSettingsDto = {
  company: {
    name: 'Vehicle Service Centre',
    legalName: '',
    addressLine1: '',
    addressLine2: '',
    city: '',
    postalCode: '',
    phone: '',
    fax: '',
    email: '',
    website: '',
    taxId: '',
    registrationNo: '',
    logoDataUrl: '',
  },
  invoice: {
    accentColor: '#0F766E',
    defaultTaxRate: 0,
    dueDays: 30,
    payableTo: '',
    thankYouMessage: 'Thank you for your business!',
    footerNotes: [
      'Total payment is due within 30 days.',
      'Please quote the invoice number on your payment.',
      'Goods remain the property of the company until paid in full.',
    ],
    showVehicleInfo: true,
    showPaymentSummary: true,
    showBankDetails: false,
    bankDetails: { bankName: '', accountName: '', accountNumber: '', branch: '' },
  },
  printing: {
    invoice: {
      paperSize: PaperSize.A4,
      orientation: PageOrientation.PORTRAIT,
      marginMm: 12,
      copies: 1,
      printerName: '',
      autoPrint: false,
    },
    receipt: {
      paperWidth: ReceiptWidth.MM80,
      copies: 1,
      printerName: '',
      autoPrint: false,
      headerText: '',
      footerText: 'Thank you — please come again!',
      showPhone: true,
    },
  },
  preferences: {
    dateFormat: DateFormat.DMY,
    currencySymbol: 'Rs',
    defaultPageSize: 10,
    defaultReorderLevel: 5,
  },
};

type GroupValue = Record<string, unknown>;

/** Shallow-merges stored values over defaults, one level into nested objects. */
function mergeGroup<T>(defaults: T, stored: unknown): T {
  if (!stored || typeof stored !== 'object') return defaults;
  const out = { ...(defaults as GroupValue) };
  for (const [key, value] of Object.entries(stored as GroupValue)) {
    if (value === undefined) continue;
    const base = out[key];
    // Nested profiles (printing.invoice, invoice.bankDetails) merge field-by-field so a
    // partial PATCH cannot silently blank the fields it left out.
    if (
      base &&
      typeof base === 'object' &&
      !Array.isArray(base) &&
      value &&
      typeof value === 'object' &&
      !Array.isArray(value)
    ) {
      out[key] = { ...(base as GroupValue), ...(value as GroupValue) };
    } else {
      out[key] = value;
    }
  }
  return out as T;
}

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Every group, defaults filled in. */
  async findAll(): Promise<AllSettingsDto> {
    const rows = await this.prisma.setting.findMany();
    const stored = new Map(rows.map((r) => [r.key, r.value]));
    return {
      company: mergeGroup(DEFAULTS.company, stored.get(SettingGroup.COMPANY)),
      invoice: mergeGroup(DEFAULTS.invoice, stored.get(SettingGroup.INVOICE)),
      printing: mergeGroup(DEFAULTS.printing, stored.get(SettingGroup.PRINTING)),
      preferences: mergeGroup(DEFAULTS.preferences, stored.get(SettingGroup.PREFERENCES)),
    };
  }

  async findOne<K extends keyof AllSettingsDto>(group: K): Promise<AllSettingsDto[K]> {
    const row = await this.prisma.setting.findUnique({ where: { key: group } });
    return mergeGroup(DEFAULTS[group], row?.value);
  }

  /**
   * Patches one group. The incoming DTO is merged over what is already stored, so the settings
   * page can send just the tab the user edited without clearing the others.
   */
  async update<K extends keyof AllSettingsDto>(
    group: K,
    dto: Partial<AllSettingsDto[K]>,
    userId?: string,
  ): Promise<AllSettingsDto[K]> {
    const existing = await this.prisma.setting.findUnique({ where: { key: group } });
    const merged = mergeGroup(
      mergeGroup(DEFAULTS[group], existing?.value),
      dto as unknown,
    ) as Prisma.InputJsonValue;

    await this.prisma.setting.upsert({
      where: { key: group },
      create: { key: group, value: merged, updatedById: userId },
      update: { value: merged, updatedById: userId },
    });
    return merged as AllSettingsDto[K];
  }

  /** Drops a group's stored row, returning it to the shipped defaults. */
  async reset<K extends keyof AllSettingsDto>(group: K): Promise<AllSettingsDto[K]> {
    await this.prisma.setting.deleteMany({ where: { key: group } });
    return DEFAULTS[group];
  }

  static get defaults(): AllSettingsDto {
    return DEFAULTS;
  }
}
