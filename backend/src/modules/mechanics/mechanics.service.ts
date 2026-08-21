import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AddSkillDto,
  CreateMechanicDto,
  MarkAttendanceDto,
  QueryMechanicsDto,
  UpdateMechanicDto,
} from './dto/mechanic.dto';

@Injectable()
export class MechanicsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateMechanicDto) {
    // `userId` is unique, and removing a technician only deactivates the row — so adding the
    // same person back has to revive their profile rather than hit the unique constraint.
    const existing = await this.prisma.mechanic.findUnique({ where: { userId: dto.userId } });
    if (existing) {
      if (existing.isActive) {
        throw new BadRequestException('This staff member already has a technician profile');
      }
      return this.prisma.mechanic.update({
        where: { id: existing.id },
        data: {
          isActive: true,
          employeeCode: dto.employeeCode,
          specialty: dto.specialty,
          hourlyRate: new Prisma.Decimal(dto.hourlyRate ?? 0),
        },
        include: { user: { select: { firstName: true, lastName: true, email: true } } },
      });
    }
    return this.prisma.mechanic.create({
      data: {
        userId: dto.userId,
        employeeCode: dto.employeeCode,
        specialty: dto.specialty,
        hourlyRate: new Prisma.Decimal(dto.hourlyRate ?? 0),
      },
      include: { user: { select: { firstName: true, lastName: true, email: true } } },
    });
  }

  async findAll(query: QueryMechanicsDto) {
    const where: Prisma.MechanicWhereInput = {
      isActive: true,
      ...(query.isAvailable !== undefined ? { isAvailable: query.isAvailable } : {}),
      ...(query.search
        ? {
            OR: [
              { employeeCode: { contains: query.search, mode: 'insensitive' } },
              { specialty: { contains: query.search, mode: 'insensitive' } },
              { user: { firstName: { contains: query.search, mode: 'insensitive' } } },
              { user: { lastName: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.mechanic.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { createdAt: query.sortOrder },
        include: {
          user: { select: { firstName: true, lastName: true, email: true } },
          skills: true,
          _count: { select: { workOrders: true } },
        },
      }),
      this.prisma.mechanic.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async findOne(id: string) {
    const mechanic = await this.prisma.mechanic.findUnique({
      where: { id },
      include: {
        user: { select: { firstName: true, lastName: true, email: true, phone: true } },
        skills: true,
        attendance: { orderBy: { date: 'desc' }, take: 30 },
      },
    });
    if (!mechanic) {
      throw new NotFoundException('Mechanic not found');
    }
    return mechanic;
  }

  async update(id: string, dto: UpdateMechanicDto) {
    await this.ensureExists(id);
    return this.prisma.mechanic.update({
      where: { id },
      data: {
        employeeCode: dto.employeeCode,
        specialty: dto.specialty,
        isAvailable: dto.isAvailable,
        ...(dto.hourlyRate !== undefined ? { hourlyRate: new Prisma.Decimal(dto.hourlyRate) } : {}),
      },
    });
  }

  async remove(id: string) {
    await this.ensureExists(id);
    return this.prisma.mechanic.update({ where: { id }, data: { isActive: false } });
  }

  async restore(id: string) {
    await this.ensureExists(id);
    return this.prisma.mechanic.update({ where: { id }, data: { isActive: true } });
  }

  async removeSkill(id: string, name: string) {
    await this.ensureExists(id);
    await this.prisma.mechanicSkill.deleteMany({ where: { mechanicId: id, name } });
    return { message: 'Skill removed' };
  }

  async addSkill(id: string, dto: AddSkillDto) {
    await this.ensureExists(id);
    return this.prisma.mechanicSkill.upsert({
      where: { mechanicId_name: { mechanicId: id, name: dto.name } },
      create: { mechanicId: id, name: dto.name, level: dto.level ?? 1 },
      update: { level: dto.level ?? 1 },
    });
  }

  async markAttendance(id: string, dto: MarkAttendanceDto) {
    await this.ensureExists(id);
    const date = new Date(dto.date);
    return this.prisma.attendance.upsert({
      where: { mechanicId_date: { mechanicId: id, date } },
      create: {
        mechanicId: id,
        date,
        status: dto.status,
        checkIn: dto.checkIn ? new Date(dto.checkIn) : undefined,
        checkOut: dto.checkOut ? new Date(dto.checkOut) : undefined,
      },
      update: {
        status: dto.status,
        checkIn: dto.checkIn ? new Date(dto.checkIn) : undefined,
        checkOut: dto.checkOut ? new Date(dto.checkOut) : undefined,
      },
    });
  }

  async productivity(id: string) {
    await this.ensureExists(id);
    const [completed, inProgress, laborAgg, revenueAgg] = await this.prisma.$transaction([
      this.prisma.workOrder.count({
        where: { mechanicId: id, status: { in: ['COMPLETED', 'DELIVERED'] } },
      }),
      this.prisma.workOrder.count({ where: { mechanicId: id, status: 'IN_PROGRESS' } }),
      // Treat labour-line quantity as hours worked.
      this.prisma.workOrderItem.aggregate({
        _sum: { quantity: true },
        where: { mechanicId: id, type: 'LABOR' },
      }),
      // Revenue generated from this mechanic's completed/delivered work orders.
      this.prisma.workOrder.aggregate({
        _sum: { total: true },
        where: { mechanicId: id, status: { in: ['COMPLETED', 'DELIVERED'] } },
      }),
    ]);
    return {
      completedJobs: completed,
      inProgressJobs: inProgress,
      laborHours: Number(laborAgg._sum.quantity ?? 0),
      revenueGenerated: Number(revenueAgg._sum.total ?? 0),
    };
  }

  private async ensureExists(id: string) {
    const exists = await this.prisma.mechanic.findUnique({ where: { id }, select: { id: true } });
    if (!exists) {
      throw new NotFoundException('Mechanic not found');
    }
  }
}
