import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { generateCode } from '../../common/utils/code-generator';
import { PrismaService } from '../../prisma/prisma.service';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import {
  CreateCommunicationDto,
  CreateCustomerDto,
  CreateCustomerNoteDto,
  CreateReminderDto,
  QueryCustomersDto,
  UpdateCustomerDto,
} from './dto/customer.dto';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateCustomerDto) {
    return this.prisma.customer.create({
      data: { ...dto, code: generateCode('CUS') },
    });
  }

  async findAll(query: QueryCustomersDto) {
    const where: Prisma.CustomerWhereInput = query.search
      ? {
          OR: [
            { firstName: { contains: query.search, mode: 'insensitive' } },
            { lastName: { contains: query.search, mode: 'insensitive' } },
            { phone: { contains: query.search, mode: 'insensitive' } },
            { email: { contains: query.search, mode: 'insensitive' } },
            { code: { contains: query.search, mode: 'insensitive' } },
            { nic: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {};

    const orderBy: Prisma.CustomerOrderByWithRelationInput = query.sortBy
      ? { [query.sortBy]: query.sortOrder }
      : { createdAt: query.sortOrder };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy,
        include: { _count: { select: { vehicles: true, workOrders: true } } },
      }),
      this.prisma.customer.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async findOne(id: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
      include: {
        vehicles: true,
        notes: {
          orderBy: { createdAt: 'desc' },
          include: { author: { select: { firstName: true, lastName: true } } },
        },
        documents: true,
        _count: { select: { workOrders: true, appointments: true, invoices: true } },
      },
    });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    const outstanding = await this.outstandingBalance(id);
    return { ...customer, outstandingBalance: outstanding };
  }

  /** Sum of unpaid amounts across the customer's non-void invoices. */
  async outstandingBalance(id: string): Promise<number> {
    const invoices = await this.prisma.invoice.findMany({
      where: { customerId: id, status: { notIn: ['VOID', 'DRAFT'] } },
      select: { total: true, amountPaid: true },
    });
    return invoices.reduce((sum, i) => sum + (Number(i.total) - Number(i.amountPaid)), 0);
  }

  async update(id: string, dto: UpdateCustomerDto) {
    await this.ensureExists(id);
    return this.prisma.customer.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    await this.ensureExists(id);
    return this.prisma.customer.update({ where: { id }, data: { isActive: false } });
  }

  async restore(id: string) {
    await this.ensureExists(id);
    return this.prisma.customer.update({ where: { id }, data: { isActive: true } });
  }

  async history(id: string) {
    await this.ensureExists(id);
    const [workOrders, invoices, appointments] = await this.prisma.$transaction([
      this.prisma.workOrder.findMany({
        where: { customerId: id },
        orderBy: { createdAt: 'desc' },
        include: { vehicle: true },
      }),
      this.prisma.invoice.findMany({ where: { customerId: id }, orderBy: { createdAt: 'desc' } }),
      this.prisma.appointment.findMany({
        where: { customerId: id },
        orderBy: { scheduledAt: 'desc' },
        include: { vehicle: true },
      }),
    ]);
    return { workOrders, invoices, appointments };
  }

  async addNote(id: string, authorId: string, dto: CreateCustomerNoteDto) {
    await this.ensureExists(id);
    return this.prisma.customerNote.create({
      data: { customerId: id, authorId, body: dto.body },
    });
  }

  // ---- Communication logs ----
  async addCommunication(id: string, userId: string, dto: CreateCommunicationDto) {
    await this.ensureExists(id);
    return this.prisma.communicationLog.create({
      data: {
        customerId: id,
        channel: dto.channel,
        direction: dto.direction ?? 'OUTBOUND',
        subject: dto.subject,
        body: dto.body,
        createdById: userId,
      },
    });
  }

  async listCommunications(query: PaginationQueryDto) {
    const where: Prisma.CommunicationLogWhereInput = query.search
      ? {
          OR: [
            { subject: { contains: query.search, mode: 'insensitive' } },
            { body: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.communicationLog.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: { customer: { select: { firstName: true, lastName: true, phone: true } } },
      }),
      this.prisma.communicationLog.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  // ---- Reminders ----
  async addReminder(id: string, userId: string, dto: CreateReminderDto) {
    await this.ensureExists(id);
    return this.prisma.customerReminder.create({
      data: {
        customerId: id,
        title: dto.title,
        notes: dto.notes,
        dueDate: new Date(dto.dueDate),
        createdById: userId,
      },
    });
  }

  async listReminders(query: PaginationQueryDto) {
    const where: Prisma.CustomerReminderWhereInput = query.search
      ? { title: { contains: query.search, mode: 'insensitive' } }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.customerReminder.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
        include: { customer: { select: { firstName: true, lastName: true, phone: true } } },
      }),
      this.prisma.customerReminder.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async updateReminderStatus(reminderId: string, status: string) {
    const reminder = await this.prisma.customerReminder.findUnique({ where: { id: reminderId } });
    if (!reminder) {
      throw new NotFoundException('Reminder not found');
    }
    return this.prisma.customerReminder.update({ where: { id: reminderId }, data: { status } });
  }

  private async ensureExists(id: string) {
    const exists = await this.prisma.customer.findUnique({ where: { id }, select: { id: true } });
    if (!exists) {
      throw new NotFoundException('Customer not found');
    }
  }
}
