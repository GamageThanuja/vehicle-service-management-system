import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateVehicleDto, QueryVehiclesDto, UpdateVehicleDto } from './dto/vehicle.dto';

@Injectable()
export class VehiclesService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateVehicleDto) {
    const { insuranceExpiry, ...rest } = dto;
    return this.prisma.vehicle.create({
      data: { ...rest, ...(insuranceExpiry ? { insuranceExpiry: new Date(insuranceExpiry) } : {}) },
    });
  }

  async findAll(query: QueryVehiclesDto) {
    const where: Prisma.VehicleWhereInput = {
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.search
        ? {
            OR: [
              { registrationNumber: { contains: query.search, mode: 'insensitive' } },
              { vin: { contains: query.search, mode: 'insensitive' } },
              { make: { contains: query.search, mode: 'insensitive' } },
              { model: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const orderBy: Prisma.VehicleOrderByWithRelationInput = query.sortBy
      ? { [query.sortBy]: query.sortOrder }
      : { createdAt: query.sortOrder };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.vehicle.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy,
        include: {
          customer: { select: { id: true, firstName: true, lastName: true, phone: true } },
        },
      }),
      this.prisma.vehicle.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async findOne(id: string) {
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id },
      include: { customer: true },
    });
    if (!vehicle) {
      throw new NotFoundException('Vehicle not found');
    }
    return vehicle;
  }

  async serviceHistory(id: string) {
    await this.ensureExists(id);
    return this.prisma.workOrder.findMany({
      where: { vehicleId: id },
      orderBy: { createdAt: 'desc' },
      include: { items: true, invoice: true },
    });
  }

  async update(id: string, dto: UpdateVehicleDto) {
    await this.ensureExists(id);
    const { insuranceExpiry, ...rest } = dto;
    return this.prisma.vehicle.update({
      where: { id },
      data: { ...rest, ...(insuranceExpiry ? { insuranceExpiry: new Date(insuranceExpiry) } : {}) },
    });
  }

  async remove(id: string) {
    await this.ensureExists(id);
    return this.prisma.vehicle.update({ where: { id }, data: { isActive: false } });
  }

  async restore(id: string) {
    await this.ensureExists(id);
    return this.prisma.vehicle.update({ where: { id }, data: { isActive: true } });
  }

  private async ensureExists(id: string) {
    const exists = await this.prisma.vehicle.findUnique({ where: { id }, select: { id: true } });
    if (!exists) {
      throw new NotFoundException('Vehicle not found');
    }
  }
}
