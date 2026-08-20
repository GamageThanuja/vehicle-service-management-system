import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  WorkOrderItemType,
  WorkOrderStatus,
} from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { generateCode } from '../../common/utils/code-generator';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AddWorkOrderItemDto,
  CreateWorkOrderDto,
  QueryWorkOrdersDto,
  SetChecklistDto,
  UpdateWorkOrderDto,
} from './dto/work-order.dto';

// Allowed status transitions for a work order.
const TRANSITIONS: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  OPEN: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['WAITING_PARTS', 'QUALITY_CHECK', 'CANCELLED'],
  WAITING_PARTS: ['IN_PROGRESS', 'CANCELLED'],
  QUALITY_CHECK: ['IN_PROGRESS', 'COMPLETED'],
  COMPLETED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

const workOrderInclude = {
  customer: { select: { id: true, firstName: true, lastName: true, phone: true } },
  vehicle: { select: { id: true, registrationNumber: true, make: true, model: true } },
  mechanic: { include: { user: { select: { firstName: true, lastName: true } } } },
  bay: { select: { id: true, code: true, name: true } },
  items: true,
  checklistItems: true,
} satisfies Prisma.WorkOrderInclude;

@Injectable()
export class WorkOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  create(dto: CreateWorkOrderDto) {
    return this.prisma.workOrder.create({
      data: {
        code: generateCode('WO'),
        customerId: dto.customerId,
        vehicleId: dto.vehicleId,
        appointmentId: dto.appointmentId,
        branchId: dto.branchId,
        mechanicId: dto.mechanicId,
        bayId: dto.bayId,
        complaint: dto.complaint,
        odometerIn: dto.odometerIn,
      },
      include: workOrderInclude,
    });
  }

  /** Live workflow board: work orders grouped by status. */
  async board() {
    const orders = await this.prisma.workOrder.findMany({
      where: { status: { notIn: ['DELIVERED', 'CANCELLED'] } },
      orderBy: { openedAt: 'asc' },
      include: {
        customer: { select: { firstName: true, lastName: true } },
        vehicle: { select: { registrationNumber: true, make: true, model: true } },
        mechanic: { include: { user: { select: { firstName: true, lastName: true } } } },
        bay: { select: { code: true, name: true } },
      },
    });
    const columns: WorkOrderStatus[] = [
      'OPEN',
      'IN_PROGRESS',
      'WAITING_PARTS',
      'QUALITY_CHECK',
      'COMPLETED',
    ];
    return columns.map((status) => ({
      status,
      orders: orders.filter((o) => o.status === status),
    }));
  }

  async findAll(query: QueryWorkOrdersDto) {
    const where: Prisma.WorkOrderWhereInput = {
      ...(query.branchId ? { branchId: query.branchId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.mechanicId ? { mechanicId: query.mechanicId } : {}),
      ...(query.search ? { code: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const orderBy: Prisma.WorkOrderOrderByWithRelationInput = query.sortBy
      ? { [query.sortBy]: query.sortOrder }
      : { createdAt: query.sortOrder };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.workOrder.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy,
        include: {
          customer: { select: { firstName: true, lastName: true } },
          vehicle: { select: { registrationNumber: true, make: true, model: true } },
        },
      }),
      this.prisma.workOrder.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async findOne(id: string) {
    const wo = await this.prisma.workOrder.findUnique({ where: { id }, include: workOrderInclude });
    if (!wo) {
      throw new NotFoundException('Work order not found');
    }
    return wo;
  }

  async update(id: string, dto: UpdateWorkOrderDto) {
    await this.ensureExists(id);
    await this.prisma.workOrder.update({
      where: { id },
      data: {
        complaint: dto.complaint,
        diagnosis: dto.diagnosis,
        odometerIn: dto.odometerIn,
        mechanicId: dto.mechanicId,
        bayId: dto.bayId,
        ...(dto.discountAmount !== undefined
          ? { discountAmount: new Prisma.Decimal(dto.discountAmount) }
          : {}),
      },
    });
    return this.recalculateTotals(id, dto.taxRate);
  }

  async addItem(id: string, dto: AddWorkOrderItemDto) {
    const wo = await this.ensureExists(id);
    if (wo.status === 'DELIVERED' || wo.status === 'CANCELLED') {
      throw new BadRequestException('Cannot modify a closed work order');
    }

    return this.prisma.$transaction(async (tx) => {
      const lineTotal = new Prisma.Decimal(dto.quantity).mul(dto.unitPrice);

      // Consume inventory for PART lines linked to stock.
      if (dto.type === WorkOrderItemType.PART && dto.inventoryItemId) {
        const item = await tx.inventoryItem.findUnique({ where: { id: dto.inventoryItemId } });
        if (!item) {
          throw new NotFoundException('Inventory item not found');
        }
        if (item.quantity < dto.quantity) {
          throw new BadRequestException(`Insufficient stock for ${item.name}`);
        }
        // The `gte` guard re-checks stock inside the update statement, so a part consumed
        // concurrently by another job card or a POS sale cannot drive the level negative.
        const { count } = await tx.inventoryItem.updateMany({
          where: { id: item.id, quantity: { gte: Math.trunc(dto.quantity) } },
          data: { quantity: { decrement: Math.trunc(dto.quantity) } },
        });
        if (count === 0) {
          throw new BadRequestException(`Insufficient stock for ${item.name}`);
        }
        await tx.stockMovement.create({
          data: {
            inventoryItemId: item.id,
            type: 'CONSUMPTION',
            quantity: -Math.trunc(dto.quantity),
            reference: wo.code,
          },
        });
      }

      await tx.workOrderItem.create({
        data: {
          workOrderId: id,
          type: dto.type,
          description: dto.description,
          quantity: new Prisma.Decimal(dto.quantity),
          unitPrice: new Prisma.Decimal(dto.unitPrice),
          lineTotal,
          inventoryItemId: dto.inventoryItemId,
          serviceId: dto.serviceId,
          mechanicId: dto.mechanicId,
        },
      });

      return this.recalculateTotalsTx(tx, id);
    });
  }

  async removeItem(id: string, itemId: string) {
    const item = await this.prisma.workOrderItem.findFirst({
      where: { id: itemId, workOrderId: id },
    });
    if (!item) {
      throw new NotFoundException('Work order item not found');
    }
    await this.prisma.workOrderItem.delete({ where: { id: itemId } });
    return this.recalculateTotals(id);
  }

  async setChecklist(id: string, dto: SetChecklistDto) {
    await this.ensureExists(id);
    await this.prisma.$transaction([
      this.prisma.workOrderChecklistItem.deleteMany({ where: { workOrderId: id } }),
      this.prisma.workOrderChecklistItem.createMany({
        data: dto.items.map((i) => ({
          workOrderId: id,
          label: i.label,
          isDone: i.isDone ?? false,
        })),
      }),
    ]);
    return this.findOne(id);
  }

  async changeStatus(id: string, status: WorkOrderStatus) {
    const wo = await this.ensureExists(id);
    const allowed = TRANSITIONS[wo.status];
    if (!allowed.includes(status)) {
      throw new BadRequestException(
        `Invalid transition from ${wo.status} to ${status}`,
      );
    }
    const updated = await this.prisma.workOrder.update({
      where: { id },
      data: {
        status,
        ...(status === 'COMPLETED' ? { closedAt: new Date() } : {}),
      },
      include: workOrderInclude,
    });

    if (status === 'COMPLETED') {
      await this.notifications.emit({
        event: 'WORK_ORDER_COMPLETED',
        title: 'Service completed',
        body: `Work order ${updated.code} has been completed and is ready for quality check/delivery.`,
      });
    }
    return updated;
  }

  private async recalculateTotals(id: string, taxRate?: number) {
    return this.prisma.$transaction((tx) => this.recalculateTotalsTx(tx, id, taxRate));
  }

  private async recalculateTotalsTx(
    tx: Prisma.TransactionClient,
    id: string,
    taxRate?: number,
  ) {
    const wo = await tx.workOrder.findUniqueOrThrow({
      where: { id },
      include: { items: true },
    });
    const subtotal = wo.items.reduce(
      (acc, i) => acc.add(i.lineTotal),
      new Prisma.Decimal(0),
    );
    const effectiveTaxRate = taxRate ?? 0;
    const discount = wo.discountAmount;
    const taxable = Prisma.Decimal.max(subtotal.sub(discount), new Prisma.Decimal(0));
    const taxAmount = taxable.mul(effectiveTaxRate).div(100);
    const total = taxable.add(taxAmount);

    return tx.workOrder.update({
      where: { id },
      data: { subtotal, taxAmount, total },
      include: workOrderInclude,
    });
  }

  private async ensureExists(id: string) {
    const wo = await this.prisma.workOrder.findUnique({ where: { id } });
    if (!wo) {
      throw new NotFoundException('Work order not found');
    }
    return wo;
  }
}
