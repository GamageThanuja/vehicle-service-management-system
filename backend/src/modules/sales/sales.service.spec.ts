import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { SalesService } from './sales.service';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { CheckoutSaleDto } from './dto/sale.dto';

describe('SalesService', () => {
  let service: SalesService;

  // Minimal transaction client: only the calls checkout makes before it would commit.
  const tx = {
    inventoryItem: { findUnique: jest.fn(), updateMany: jest.fn(), update: jest.fn() },
    stockMovement: { create: jest.fn() },
    cashRegisterSession: { findFirst: jest.fn().mockResolvedValue(null) },
    cashMovement: { create: jest.fn() },
    ledgerEntry: { create: jest.fn() },
    promotion: { findUnique: jest.fn(), update: jest.fn() },
    user: { findUnique: jest.fn().mockResolvedValue(null) },
    sale: { create: jest.fn(), update: jest.fn() },
    commission: { create: jest.fn(), deleteMany: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn((fn: (c: typeof tx) => unknown) => fn(tx)),
    sale: { findUnique: jest.fn(), create: jest.fn() },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    tx.cashRegisterSession.findFirst.mockResolvedValue(null);
    tx.user.findUnique.mockResolvedValue(null);
    tx.inventoryItem.updateMany.mockResolvedValue({ count: 1 });
    const moduleRef = await Test.createTestingModule({
      providers: [
        SalesService,
        { provide: PrismaService, useValue: prisma },
        // Only the receipt builder reads settings; checkout never touches them.
        { provide: SettingsService, useValue: { findAll: jest.fn() } },
      ],
    }).compile();
    service = moduleRef.get(SalesService);
  });

  const dto = (quantities: number[]): CheckoutSaleDto =>
    ({
      items: quantities.map((quantity) => ({
        inventoryItemId: 'item-1',
        description: 'Widget',
        quantity,
        unitPrice: 100,
      })),
      payments: [{ method: 'CASH', amount: 100000 }],
    }) as CheckoutSaleDto;

  it('rejects a cart whose repeated lines exceed stock in aggregate', async () => {
    // 3 + 3 against a stock of 5: each line passes alone, the cart must not.
    tx.inventoryItem.findUnique.mockResolvedValue({ id: 'item-1', name: 'Widget', quantity: 5 });
    await expect(service.checkout(dto([3, 3]))).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.inventoryItem.updateMany).not.toHaveBeenCalled();
    expect(tx.sale.create).not.toHaveBeenCalled();
  });

  it('allows repeated lines that fit within stock', async () => {
    tx.inventoryItem.findUnique.mockResolvedValue({ id: 'item-1', name: 'Widget', quantity: 5 });
    tx.sale.create.mockResolvedValue({ id: 's1', code: 'SAL-1', items: [], payments: [] });
    await service.checkout(dto([2, 3]));
    expect(tx.sale.create).toHaveBeenCalled();
    expect(tx.inventoryItem.updateMany).toHaveBeenCalledTimes(2);
  });

  it('decrements stock with a quantity guard so concurrent sales cannot go negative', async () => {
    tx.inventoryItem.findUnique.mockResolvedValue({ id: 'item-1', name: 'Widget', quantity: 5 });
    tx.sale.create.mockResolvedValue({ id: 's1', code: 'SAL-1', items: [], payments: [] });
    await service.checkout(dto([2]));
    expect(tx.inventoryItem.updateMany).toHaveBeenCalledWith({
      where: { id: 'item-1', quantity: { gte: 2 } },
      data: { quantity: { decrement: 2 } },
    });
  });

  it('fails the sale when the guarded decrement matches no row (lost the race)', async () => {
    // Stock passed validation, then another transaction consumed it first.
    tx.inventoryItem.findUnique.mockResolvedValue({ id: 'item-1', name: 'Widget', quantity: 5 });
    tx.sale.create.mockResolvedValue({ id: 's1', code: 'SAL-1', items: [], payments: [] });
    tx.inventoryItem.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.checkout(dto([2]))).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a checkout with no payment tender', async () => {
    tx.inventoryItem.findUnique.mockResolvedValue({ id: 'item-1', name: 'Widget', quantity: 5 });
    const noTender = { ...dto([1]), payments: [] } as CheckoutSaleDto;
    await expect(service.checkout(noTender)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an empty cart', async () => {
    await expect(
      service.checkout({ items: [], payments: [] } as unknown as CheckoutSaleDto),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  describe('voidSale', () => {
    const completedSale = {
      id: 's1',
      code: 'SAL-1',
      status: 'COMPLETED',
      total: 300,
      changeDue: 0,
      notes: null,
      items: [{ inventoryItemId: 'item-1', quantity: 3, description: 'Widget' }],
      payments: [{ method: 'CASH', amount: 300 }],
    };

    it('restocks every line and logs a compensating movement', async () => {
      prisma.sale.findUnique.mockResolvedValue(completedSale);
      await service.voidSale('s1', 'branch-1', 'wrong item');
      expect(tx.inventoryItem.update).toHaveBeenCalledWith({
        where: { id: 'item-1' },
        data: { quantity: { increment: 3 } },
      });
      expect(tx.stockMovement.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ type: 'RETURN', quantity: 3 }) }),
      );
    });

    it('refunds the drawer of the voiding branch, not a global one', async () => {
      prisma.sale.findUnique.mockResolvedValue(completedSale);
      tx.cashRegisterSession.findFirst.mockResolvedValue({ id: 'sess-1' });
      await service.voidSale('s1', 'branch-1');
      expect(tx.cashRegisterSession.findFirst).toHaveBeenCalledWith({
        where: { status: 'OPEN', branchId: 'branch-1' },
      });
      expect(tx.cashMovement.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ type: 'REFUND' }) }),
      );
    });

    it('reverses the income with an offsetting ledger entry and drops the commission', async () => {
      prisma.sale.findUnique.mockResolvedValue(completedSale);
      await service.voidSale('s1', 'branch-1');
      expect(tx.ledgerEntry.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ type: 'EXPENSE', amount: 300 }),
        }),
      );
      expect(tx.commission.deleteMany).toHaveBeenCalledWith({ where: { saleId: 's1' } });
    });

    it('refuses to void the same sale twice', async () => {
      prisma.sale.findUnique.mockResolvedValue({ ...completedSale, status: 'CANCELLED' });
      await expect(service.voidSale('s1')).rejects.toBeInstanceOf(BadRequestException);
    });

    it('refuses to void a sale that was never completed', async () => {
      prisma.sale.findUnique.mockResolvedValue({ ...completedSale, status: 'HELD' });
      await expect(service.voidSale('s1')).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('hold', () => {
    it('parks the manual discount, tax rate and coupon so a resume can restore them', () => {
      service.hold({
        items: [{ inventoryItemId: 'item-1', description: 'Widget', quantity: 2, unitPrice: 100 }],
        discountAmount: 500,
        taxRate: 8,
        promotionCode: 'save10',
      } as never);
      const data = prisma.sale.create.mock.calls[0][0].data;
      expect(Number(data.discountAmount)).toBe(500);
      expect(Number(data.taxRate)).toBe(8);
      expect(data.promotionCode).toBe('SAVE10');
    });

    it('defaults the discount and tax to zero when the cashier set neither', () => {
      service.hold({
        items: [{ inventoryItemId: 'item-1', description: 'Widget', quantity: 1, unitPrice: 100 }],
      } as never);
      const data = prisma.sale.create.mock.calls[0][0].data;
      expect(Number(data.discountAmount)).toBe(0);
      expect(Number(data.taxRate)).toBe(0);
      expect(data.promotionCode).toBeUndefined();
    });
  });
});
