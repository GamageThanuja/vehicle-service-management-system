import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CashRegisterService } from './cash-register.service';
import { PrismaService } from '../../prisma/prisma.service';
import { OpenSessionDto } from './dto/cash-register.dto';

describe('CashRegisterService', () => {
  let service: CashRegisterService;

  const prisma = {
    cashRegisterSession: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    cashMovement: { create: jest.fn() },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [CashRegisterService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(CashRegisterService);
  });

  const dto = (branchId?: string): OpenSessionDto =>
    ({ openingFloat: 5000, branchId }) as OpenSessionDto;

  it('scopes the "already open" check to one branch', async () => {
    // Colombo has a drawer open; Kandy must still be able to trade.
    prisma.cashRegisterSession.findFirst.mockResolvedValue(null);
    await service.open(dto('kandy'), 'user-1');
    expect(prisma.cashRegisterSession.findFirst).toHaveBeenCalledWith({
      where: { status: 'OPEN', branchId: 'kandy' },
    });
  });

  it('rejects a second drawer for the same branch', async () => {
    prisma.cashRegisterSession.findFirst.mockResolvedValue({ id: 'sess-1' });
    await expect(service.open(dto('colombo'), 'user-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it("falls back to the user's own branch when the payload omits one", async () => {
    prisma.cashRegisterSession.findFirst.mockResolvedValue(null);
    await service.open(dto(), 'user-1', 'user-branch');
    expect(prisma.cashRegisterSession.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ branchId: 'user-branch' }) }),
    );
  });

  it('will not post a movement into another branch’s open drawer', async () => {
    prisma.cashRegisterSession.findFirst.mockResolvedValue(null);
    await expect(
      service.addMovement({ type: 'CASH_IN', amount: 100 }, 'user-1', 'kandy'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.cashRegisterSession.findFirst).toHaveBeenCalledWith({
      where: { status: 'OPEN', branchId: 'kandy' },
    });
  });

  it('closes only the drawer belonging to the caller’s branch', async () => {
    prisma.cashRegisterSession.findFirst.mockResolvedValue(null);
    await expect(service.close({ countedAmount: 1000 }, 'kandy')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.cashRegisterSession.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'OPEN', branchId: 'kandy' } }),
    );
  });
});
