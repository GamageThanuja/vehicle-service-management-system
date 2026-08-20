import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { InventoryService } from './inventory.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AdjustStockDto } from './dto/inventory.dto';

describe('InventoryService', () => {
  let service: InventoryService;

  const tx = {
    inventoryItem: { updateMany: jest.fn(), findUniqueOrThrow: jest.fn() },
    stockMovement: { create: jest.fn() },
  };
  const prisma = {
    inventoryItem: { findUnique: jest.fn() },
    $transaction: jest.fn((fn: (c: typeof tx) => unknown) => fn(tx)),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.inventoryItem.findUnique.mockResolvedValue({ id: 'i1', name: 'Widget', quantity: 10 });
    tx.inventoryItem.updateMany.mockResolvedValue({ count: 1 });
    tx.inventoryItem.findUniqueOrThrow.mockResolvedValue({ id: 'i1', quantity: 15 });
    const moduleRef = await Test.createTestingModule({
      providers: [InventoryService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(InventoryService);
  });

  const dto = (quantity: number): AdjustStockDto =>
    ({ quantity, type: 'ADJUSTMENT', reference: 'test' }) as AdjustStockDto;

  it('adjusts stock relatively, so concurrent adjustments cannot overwrite each other', async () => {
    // An absolute write computed from an earlier read would lose one of two racing updates.
    await service.adjustStock('i1', dto(5));
    expect(tx.inventoryItem.updateMany).toHaveBeenCalledWith({
      where: { id: 'i1' },
      data: { quantity: { increment: 5 } },
    });
  });

  it('guards a negative adjustment against the current row value', async () => {
    await service.adjustStock('i1', dto(-3));
    expect(tx.inventoryItem.updateMany).toHaveBeenCalledWith({
      where: { id: 'i1', quantity: { gte: 3 } },
      data: { quantity: { increment: -3 } },
    });
  });

  it('rejects an adjustment that would take stock negative', async () => {
    tx.inventoryItem.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.adjustStock('i1', dto(-99))).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });
});
