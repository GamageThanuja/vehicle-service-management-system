import { Test } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingGroup } from './dto/setting.dto';
import { SettingsService } from './settings.service';

describe('SettingsService', () => {
  let service: SettingsService;

  const prisma = {
    setting: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.setting.findMany.mockResolvedValue([]);
    prisma.setting.findUnique.mockResolvedValue(null);
    prisma.setting.upsert.mockResolvedValue({});
    const moduleRef = await Test.createTestingModule({
      providers: [SettingsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(SettingsService);
  });

  it('returns every group fully populated when nothing is stored yet', async () => {
    // A fresh install has no rows at all; callers still need every field present.
    const all = await service.findAll();

    expect(Object.keys(all).sort()).toEqual(['company', 'invoice', 'preferences', 'printing']);
    expect(all.invoice.accentColor).toBe('#0F766E');
    expect(all.printing.invoice?.paperSize).toBe('A4');
    expect(all.printing.receipt?.paperWidth).toBe('80');
    expect(all.preferences.currencySymbol).toBe('Rs');
  });

  it('overlays stored values on top of the defaults', async () => {
    prisma.setting.findMany.mockResolvedValue([
      { key: SettingGroup.INVOICE, value: { accentColor: '#B91C1C' } },
    ]);
    const all = await service.findAll();

    expect(all.invoice.accentColor).toBe('#B91C1C');
    // Untouched fields still come from the defaults rather than vanishing.
    expect(all.invoice.dueDays).toBe(30);
    expect(all.invoice.footerNotes).toHaveLength(3);
  });

  it('merges a partial nested profile instead of replacing the whole object', async () => {
    // Saving only the receipt tab must not blank the invoice print profile.
    prisma.setting.findUnique.mockResolvedValue({
      key: SettingGroup.PRINTING,
      value: { invoice: { paperSize: 'LEGAL', copies: 3 } },
    });

    const result = await service.update(SettingGroup.PRINTING, {
      receipt: { paperWidth: '58' },
    } as never);

    expect(result.invoice?.paperSize).toBe('LEGAL');
    expect(result.invoice?.copies).toBe(3);
    expect(result.receipt?.paperWidth).toBe('58');
    // and the receipt fields the PATCH omitted survive too
    expect(result.receipt?.footerText).toBe('Thank you — please come again!');
  });

  it('persists the merged blob and records who changed it', async () => {
    await service.update(SettingGroup.COMPANY, { name: 'Kandy Motors' }, 'user-1');

    expect(prisma.setting.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { key: SettingGroup.COMPANY },
        create: expect.objectContaining({
          key: SettingGroup.COMPANY,
          updatedById: 'user-1',
        }),
      }),
    );
    const written = prisma.setting.upsert.mock.calls[0][0].create.value;
    expect(written.name).toBe('Kandy Motors');
    expect(written).toHaveProperty('taxId');
  });

  it('replaces arrays wholesale rather than merging them element-wise', async () => {
    // Terms are an ordered list — merging index-by-index would splice old lines into new ones.
    prisma.setting.findUnique.mockResolvedValue({
      key: SettingGroup.INVOICE,
      value: { footerNotes: ['a', 'b', 'c'] },
    });
    const result = await service.update(SettingGroup.INVOICE, { footerNotes: ['only one'] });

    expect(result.footerNotes).toEqual(['only one']);
  });

  it('drops the stored row on reset and hands back the defaults', async () => {
    const result = await service.reset(SettingGroup.INVOICE);

    expect(prisma.setting.deleteMany).toHaveBeenCalledWith({
      where: { key: SettingGroup.INVOICE },
    });
    expect(result.accentColor).toBe('#0F766E');
  });
});
