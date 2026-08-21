import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateShiftDto,
  MarkAttendanceDto,
  QueryEmployeesDto,
  SetCommissionRateDto,
} from './dto/employee.dto';

const employeeSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
  commissionRate: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class EmployeesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryEmployeesDto) {
    const where: Prisma.UserWhereInput = {
      role: { not: 'CUSTOMER' },
      ...(query.search
        ? {
            OR: [
              { firstName: { contains: query.search, mode: 'insensitive' } },
              { lastName: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: employeeSelect,
        skip: query.skip,
        take: query.limit,
        orderBy: { firstName: 'asc' },
      }),
      this.prisma.user.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async summary(id: string) {
    await this.ensureExists(id);
    const [attendance, shifts, commissionAgg, recentCommissions] = await this.prisma.$transaction([
      this.prisma.staffAttendance.findMany({
        where: { userId: id },
        orderBy: { date: 'desc' },
        take: 30,
      }),
      this.prisma.shift.findMany({ where: { userId: id }, orderBy: { date: 'desc' }, take: 30 }),
      this.prisma.commission.aggregate({ _sum: { amount: true }, where: { userId: id } }),
      this.prisma.commission.findMany({
        where: { userId: id },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);
    const presentDays = attendance.filter((a) => a.status === 'PRESENT').length;
    return {
      attendance,
      shifts,
      presentDays,
      totalCommission: Number(commissionAgg._sum.amount ?? 0),
      recentCommissions,
    };
  }

  async markAttendance(id: string, dto: MarkAttendanceDto) {
    await this.ensureExists(id);
    const date = new Date(dto.date);
    return this.prisma.staffAttendance.upsert({
      where: { userId_date: { userId: id, date } },
      create: {
        userId: id,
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

  async addShift(id: string, dto: CreateShiftDto) {
    await this.ensureExists(id);
    return this.prisma.shift.create({
      data: {
        userId: id,
        date: new Date(dto.date),
        startTime: dto.startTime,
        endTime: dto.endTime,
        notes: dto.notes,
      },
    });
  }

  async setCommissionRate(id: string, dto: SetCommissionRateDto) {
    await this.ensureExists(id);
    return this.prisma.user.update({
      where: { id },
      data: { commissionRate: new Prisma.Decimal(dto.commissionRate) },
      select: employeeSelect,
    });
  }

  private async ensureExists(id: string) {
    const exists = await this.prisma.user.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Employee not found');
  }
}
