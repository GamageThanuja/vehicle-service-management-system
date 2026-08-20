import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { generateCode } from '../../common/utils/code-generator';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateServiceDto,
  CreateServicePackageDto,
  UpdateServicePackageDto,
  QueryServicesDto,
  UpdateServiceDto,
} from './dto/service.dto';

@Injectable()
export class ServicesService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateServiceDto) {
    return this.prisma.service.create({
      data: {
        code: generateCode('SVC'),
        name: dto.name,
        description: dto.description,
        type: dto.type,
        basePrice: new Prisma.Decimal(dto.basePrice),
        estimatedMins: dto.estimatedMins ?? 60,
      },
    });
  }

  async findAll(query: QueryServicesDto) {
    const where: Prisma.ServiceWhereInput = {
      ...(query.type ? { type: query.type } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.service.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: query.sortBy ? { [query.sortBy]: query.sortOrder } : { name: 'asc' },
      }),
      this.prisma.service.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async findOne(id: string) {
    const service = await this.prisma.service.findUnique({ where: { id } });
    if (!service) {
      throw new NotFoundException('Service not found');
    }
    return service;
  }

  async update(id: string, dto: UpdateServiceDto) {
    await this.findOne(id);
    return this.prisma.service.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.basePrice !== undefined ? { basePrice: new Prisma.Decimal(dto.basePrice) } : {}),
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.service.update({ where: { id }, data: { isActive: false } });
  }

  async restore(id: string) {
    await this.findOne(id);
    return this.prisma.service.update({ where: { id }, data: { isActive: true } });
  }

  // ---- Packages ----
  createPackage(dto: CreateServicePackageDto) {
    return this.prisma.servicePackage.create({
      data: {
        code: generateCode('PKG'),
        name: dto.name,
        description: dto.description,
        price: new Prisma.Decimal(dto.price),
        items: {
          create: dto.items.map((i) => ({
            serviceId: i.serviceId,
            quantity: i.quantity ?? 1,
          })),
        },
      },
      include: { items: { include: { service: true } } },
    });
  }

  listPackages() {
    return this.prisma.servicePackage.findMany({
      where: { isActive: true },
      include: { items: { include: { service: true } } },
      orderBy: { name: 'asc' },
    });
  }

  async findPackage(id: string) {
    const pkg = await this.prisma.servicePackage.findUnique({
      where: { id },
      include: { items: { include: { service: true } } },
    });
    if (!pkg) {
      throw new NotFoundException('Service package not found');
    }
    return pkg;
  }

  /** Update a package. Supplying `items` replaces the bundle wholesale. */
  async updatePackage(id: string, dto: UpdateServicePackageDto) {
    await this.findPackage(id);
    return this.prisma.$transaction(async (tx) => {
      if (dto.items) {
        await tx.servicePackageItem.deleteMany({ where: { packageId: id } });
      }
      return tx.servicePackage.update({
        where: { id },
        data: {
          name: dto.name,
          description: dto.description,
          ...(dto.price !== undefined ? { price: new Prisma.Decimal(dto.price) } : {}),
          ...(dto.items
            ? {
                items: {
                  create: dto.items.map((i) => ({
                    serviceId: i.serviceId,
                    quantity: i.quantity ?? 1,
                  })),
                },
              }
            : {}),
        },
        include: { items: { include: { service: true } } },
      });
    });
  }

  async removePackage(id: string) {
    await this.findPackage(id);
    return this.prisma.servicePackage.update({ where: { id }, data: { isActive: false } });
  }

  async restorePackage(id: string) {
    await this.findPackage(id);
    return this.prisma.servicePackage.update({ where: { id }, data: { isActive: true } });
  }
}
