import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EstimateStatus, Prisma, WorkOrderItemType } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { generateCode } from '../../common/utils/code-generator';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateEstimateDto, QueryEstimatesDto } from './dto/estimate.dto';

const estimateInclude = {
  customer: { select: { id: true, firstName: true, lastName: true } },
  vehicle: { select: { id: true, registrationNumber: true, make: true, model: true } },
  items: true,
} satisfies Prisma.EstimateInclude;

@Injectable()
export class EstimatesService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateEstimateDto, userId?: string) {
    const lines = dto.items.map((i) => ({
      type: i.type ?? WorkOrderItemType.SERVICE,
      description: i.description,
      quantity: new Prisma.Decimal(i.quantity),
      unitPrice: new Prisma.Decimal(i.unitPrice),
      lineTotal: new Prisma.Decimal(i.quantity).mul(i.unitPrice),
    }));
    const subtotal = lines.reduce((s, l) => s.add(l.lineTotal), new Prisma.Decimal(0));
    const discount = new Prisma.Decimal(dto.discountAmount ?? 0);
    const taxRate = new Prisma.Decimal(dto.taxRate ?? 0);
    const taxable = Prisma.Decimal.max(subtotal.sub(discount), new Prisma.Decimal(0));
    const taxAmount = taxable.mul(taxRate).div(100);
    const total = taxable.add(taxAmount);

    return this.prisma.estimate.create({
      data: {
        code: generateCode('EST'),
        customerId: dto.customerId,
        vehicleId: dto.vehicleId,
        notes: dto.notes,
        validUntil: dto.validUntil ? new Date(dto.validUntil) : undefined,
        subtotal,
        taxRate,
        taxAmount,
        discountAmount: discount,
        total,
        createdById: userId,
        items: { create: lines },
      },
      include: estimateInclude,
    });
  }

  async findAll(query: QueryEstimatesDto) {
    const where: Prisma.EstimateWhereInput = {
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.search ? { code: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.estimate.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { createdAt: query.sortOrder },
        include: {
          customer: { select: { firstName: true, lastName: true } },
          vehicle: { select: { registrationNumber: true } },
        },
      }),
      this.prisma.estimate.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async findOne(id: string) {
    const estimate = await this.prisma.estimate.findUnique({
      where: { id },
      include: estimateInclude,
    });
    if (!estimate) {
      throw new NotFoundException('Estimate not found');
    }
    return estimate;
  }

  async setStatus(id: string, status: EstimateStatus) {
    const estimate = await this.ensureExists(id);
    if (estimate.status === EstimateStatus.CONVERTED) {
      throw new BadRequestException('Converted estimates cannot change status');
    }
    return this.prisma.estimate.update({
      where: { id },
      data: { status },
      include: estimateInclude,
    });
  }

  /** Convert an approved estimate into a work order (job card). */
  async convert(id: string, userId?: string, branchId?: string | null) {
    const estimate = await this.prisma.estimate.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!estimate) {
      throw new NotFoundException('Estimate not found');
    }
    if (estimate.status !== EstimateStatus.APPROVED) {
      throw new BadRequestException('Only approved estimates can be converted');
    }
    if (estimate.workOrderId) {
      throw new BadRequestException('Estimate already converted');
    }

    return this.prisma.$transaction(async (tx) => {
      const wo = await tx.workOrder.create({
        data: {
          code: generateCode('WO'),
          customerId: estimate.customerId,
          vehicleId: estimate.vehicleId,
          // Estimates carry no branch of their own, so the converted work order inherits
          // the branch of whoever converted it — otherwise it lands branchless and drops
          // out of every branch-filtered list.
          branchId: branchId ?? undefined,
          createdById: userId,
          complaint: estimate.notes,
          subtotal: estimate.subtotal,
          taxAmount: estimate.taxAmount,
          discountAmount: estimate.discountAmount,
          total: estimate.total,
          items: {
            create: estimate.items.map((i) => ({
              type: i.type,
              description: i.description,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              lineTotal: i.lineTotal,
            })),
          },
        },
      });
      await tx.estimate.update({
        where: { id },
        data: { status: EstimateStatus.CONVERTED, workOrderId: wo.id },
      });
      return wo;
    });
  }

  private async ensureExists(id: string) {
    const estimate = await this.prisma.estimate.findUnique({ where: { id } });
    if (!estimate) {
      throw new NotFoundException('Estimate not found');
    }
    return estimate;
  }
}
