import { Injectable, NotFoundException } from '@nestjs/common';
import { AppointmentStatus, Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { generateCode } from '../../common/utils/code-generator';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateAppointmentDto,
  QueryAppointmentsDto,
  UpdateAppointmentDto,
} from './dto/appointment.dto';

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(dto: CreateAppointmentDto) {
    const appointment = await this.prisma.appointment.create({
      data: {
        code: generateCode('APT'),
        customerId: dto.customerId,
        vehicleId: dto.vehicleId,
        branchId: dto.branchId,
        mechanicId: dto.mechanicId,
        bayId: dto.bayId,
        scheduledAt: new Date(dto.scheduledAt),
        estimatedMins: dto.estimatedMins ?? 60,
        reason: dto.reason,
        notes: dto.notes,
      },
      include: { customer: true, vehicle: true },
    });
    await this.notifications.emit({
      event: 'APPOINTMENT_CREATED',
      title: 'Appointment scheduled',
      body: `Appointment ${appointment.code} scheduled for ${appointment.scheduledAt.toISOString()}`,
    });
    return appointment;
  }

  async findAll(query: QueryAppointmentsDto) {
    const where: Prisma.AppointmentWhereInput = {
      ...(query.branchId ? { branchId: query.branchId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.mechanicId ? { mechanicId: query.mechanicId } : {}),
      ...(query.from || query.to
        ? {
            scheduledAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
      ...(query.search
        ? { code: { contains: query.search, mode: 'insensitive' } }
        : {}),
    };

    const orderBy: Prisma.AppointmentOrderByWithRelationInput = query.sortBy
      ? { [query.sortBy]: query.sortOrder }
      : { scheduledAt: query.sortOrder };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.appointment.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy,
        include: {
          customer: { select: { firstName: true, lastName: true, phone: true } },
          vehicle: { select: { registrationNumber: true, make: true, model: true } },
          mechanic: { include: { user: { select: { firstName: true, lastName: true } } } },
        },
      }),
      this.prisma.appointment.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async findOne(id: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
      include: { customer: true, vehicle: true, mechanic: { include: { user: true } } },
    });
    if (!appointment) {
      throw new NotFoundException('Appointment not found');
    }
    return appointment;
  }

  async update(id: string, dto: UpdateAppointmentDto) {
    await this.ensureExists(id);
    const data: Prisma.AppointmentUpdateInput = {
      ...(dto.scheduledAt ? { scheduledAt: new Date(dto.scheduledAt) } : {}),
      ...(dto.estimatedMins !== undefined ? { estimatedMins: dto.estimatedMins } : {}),
      ...(dto.reason !== undefined ? { reason: dto.reason } : {}),
      ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
      ...(dto.status ? { status: dto.status } : {}),
      ...(dto.mechanicId ? { mechanic: { connect: { id: dto.mechanicId } } } : {}),
    };
    return this.prisma.appointment.update({ where: { id }, data });
  }

  async reschedule(id: string, scheduledAt: string) {
    await this.ensureExists(id);
    return this.prisma.appointment.update({
      where: { id },
      data: { scheduledAt: new Date(scheduledAt), status: AppointmentStatus.SCHEDULED },
    });
  }

  async assignMechanic(id: string, mechanicId: string) {
    await this.ensureExists(id);
    return this.prisma.appointment.update({
      where: { id },
      data: { mechanicId },
    });
  }

  async cancel(id: string) {
    await this.ensureExists(id);
    return this.prisma.appointment.update({
      where: { id },
      data: { status: AppointmentStatus.CANCELLED },
    });
  }

  /** Recall a cancelled appointment back to SCHEDULED. */
  async restore(id: string) {
    await this.ensureExists(id);
    return this.prisma.appointment.update({
      where: { id },
      data: { status: AppointmentStatus.SCHEDULED },
    });
  }

  private async ensureExists(id: string) {
    const exists = await this.prisma.appointment.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) {
      throw new NotFoundException('Appointment not found');
    }
  }
}
