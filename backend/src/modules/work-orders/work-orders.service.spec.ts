import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { WorkOrdersService } from './work-orders.service';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

describe('WorkOrdersService', () => {
  let service: WorkOrdersService;
  const prisma = {
    workOrder: { findUnique: jest.fn(), update: jest.fn() },
  };
  const notifications = { emit: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        WorkOrdersService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: notifications },
      ],
    }).compile();
    service = moduleRef.get(WorkOrdersService);
  });

  it('rejects an invalid status transition (OPEN -> DELIVERED)', async () => {
    prisma.workOrder.findUnique.mockResolvedValue({ id: '1', status: 'OPEN' });
    await expect(service.changeStatus('1', 'DELIVERED' as never)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('allows a valid status transition (OPEN -> IN_PROGRESS)', async () => {
    prisma.workOrder.findUnique.mockResolvedValue({ id: '1', status: 'OPEN' });
    prisma.workOrder.update.mockResolvedValue({ id: '1', status: 'IN_PROGRESS' });
    const result = await service.changeStatus('1', 'IN_PROGRESS' as never);
    expect(result.status).toBe('IN_PROGRESS');
    expect(prisma.workOrder.update).toHaveBeenCalled();
  });

  it('emits a notification when a work order is completed', async () => {
    prisma.workOrder.findUnique.mockResolvedValue({ id: '1', status: 'QUALITY_CHECK' });
    prisma.workOrder.update.mockResolvedValue({ id: '1', status: 'COMPLETED', code: 'WO-1' });
    await service.changeStatus('1', 'COMPLETED' as never);
    expect(notifications.emit).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'WORK_ORDER_COMPLETED' }),
    );
  });
});
