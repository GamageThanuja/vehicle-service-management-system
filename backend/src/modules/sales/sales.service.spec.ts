import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { SalesService } from './sales.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CheckoutSaleDto } from './dto/sale.dto';

describe('SalesService', () => {
  let service: SalesService;

  // Minimal transaction client: only the calls checkout makes before it would commit.
  const tx = {
    inventoryItem: { findUnique: jest.fn(), updateMany: jest.fn() },
    stockMovement: { create: jest.fn() },
    cashRegisterSession: { findFirst: jest.fn().mockResolvedValue(null) },
    cashMovement: { create: jest.fn() },
    ledgerEntry: { create: jest.fn() },
    promotion: { findUnique: jest.fn(), update: jest.fn() },
    user: { findUnique: jest.fn().mockResolvedValue(null) },
    sale: { create: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn((fn: (c: typeof tx) => unknown) => fn(tx)),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    tx.cashRegisterSession.findFirst.mockResolvedValue(null);
    tx.user.findUnique.mockResolvedValue(null);
    tx.inventoryItem.updateMany.mockResolvedValue({ count: 1 });
    const moduleRef = await Test.createTestingModule({
      providers: [SalesService, { provide: PrismaService, useValue: prisma }],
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
    await expect(service.checkout({ items: [], payments: [] } as unknown as CheckoutSaleDto))
      .rejects.toBeInstanceOf(BadRequestException);
  });
});
