import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, WorkOrderStatus } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateBayDto, QueryBaysDto, UpdateBayDto } from './dto/bay.dto';

const ACTIVE_STATUSES: WorkOrderStatus[] = [
  'OPEN',
  'IN_PROGRESS',
  'WAITING_PARTS',
  'QUALITY_CHECK',
];

@Injectable()
export class BaysService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateBayDto) {
    return this.prisma.workshopBay.create({ data: dto });
  }

  async findAll(query: QueryBaysDto) {
    const where: Prisma.WorkshopBayWhereInput = query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { code: { contains: query.search, mode: 'insensitive' } },
            { type: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {};

    const [items, total] = await this.prisma.$transaction([
      this.prisma.workshopBay.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { code: 'asc' },
        include: {
          _count: {
            select: { workOrders: { where: { status: { in: ACTIVE_STATUSES } } } },
          },
        },
      }),
      this.prisma.workshopBay.count({ where }),
    ]);

    const withOccupancy = items.map((b) => ({
      ...b,
      activeJobs: b._count.workOrders,
      isOccupied: b._count.workOrders > 0,
    }));
    return buildPaginatedResult(withOccupancy, total, query.page, query.limit);
  }

  /** Occupancy snapshot for the whole workshop. */
  async occupancy() {
    const bays = await this.prisma.workshopBay.findMany({
      where: { isActive: true },
      orderBy: { code: 'asc' },
      include: {
        workOrders: {
          where: { status: { in: ACTIVE_STATUSES } },
          include: {
            vehicle: { select: { registrationNumber: true, make: true, model: true } },
            customer: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });
    return bays.map((b) => ({
      id: b.id,
      code: b.code,
      name: b.name,
      type: b.type,
      isOccupied: b.workOrders.length > 0,
      currentJob: b.workOrders[0]
        ? {
            code: b.workOrders[0].code,
            status: b.workOrders[0].status,
            vehicle: b.workOrders[0].vehicle,
            customer: b.workOrders[0].customer,
          }
        : null,
    }));
  }

  async findOne(id: string) {
    const bay = await this.prisma.workshopBay.findUnique({
      where: { id },
      include: {
        workOrders: {
          where: { status: { in: ACTIVE_STATUSES } },
          include: { vehicle: true, customer: true },
        },
      },
    });
    if (!bay) {
      throw new NotFoundException('Bay not found');
    }
    return bay;
  }

  async update(id: string, dto: UpdateBayDto) {
    await this.ensureExists(id);
    return this.prisma.workshopBay.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    await this.ensureExists(id);
    return this.prisma.workshopBay.update({ where: { id }, data: { isActive: false } });
  }

  async restore(id: string) {
    await this.ensureExists(id);
    return this.prisma.workshopBay.update({ where: { id }, data: { isActive: true } });
  }

  private async ensureExists(id: string) {
    const exists = await this.prisma.workshopBay.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) {
      throw new NotFoundException('Bay not found');
    }
  }
}
