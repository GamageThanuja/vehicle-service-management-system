import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, WarrantyStatus } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { generateCode } from '../../common/utils/code-generator';
import { PrismaService } from '../../prisma/prisma.service';
import { ClaimWarrantyDto, CreateWarrantyDto, QueryWarrantiesDto } from './dto/warranty.dto';

@Injectable()
export class WarrantiesService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateWarrantyDto) {
    return this.prisma.warranty.create({
      data: {
        code: generateCode('WTY'),
        type: dto.type,
        customerId: dto.customerId,
        vehicleId: dto.vehicleId,
        workOrderId: dto.workOrderId,
        description: dto.description,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        expiryDate: new Date(dto.expiryDate),
      },
      include: { customer: true, vehicle: true },
    });
  }

  /** Marks expired any ACTIVE warranty past its expiry date, then returns a page. */
  async findAll(query: QueryWarrantiesDto) {
    await this.prisma.warranty.updateMany({
      where: { status: WarrantyStatus.ACTIVE, expiryDate: { lt: new Date() } },
      data: { status: WarrantyStatus.EXPIRED },
    });

    const where: Prisma.WarrantyWhereInput = {
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.search ? { code: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.warranty.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { expiryDate: 'asc' },
        include: {
          customer: { select: { firstName: true, lastName: true } },
          vehicle: { select: { registrationNumber: true } },
        },
      }),
      this.prisma.warranty.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async claim(id: string, dto: ClaimWarrantyDto) {
    const w = await this.ensureExists(id);
    if (w.status === WarrantyStatus.EXPIRED || w.status === WarrantyStatus.VOID) {
      throw new BadRequestException('Cannot claim an expired or void warranty');
    }
    return this.prisma.warranty.update({
      where: { id },
      data: { status: WarrantyStatus.CLAIMED, claimNotes: dto.claimNotes },
    });
  }

  async void(id: string) {
    await this.ensureExists(id);
    return this.prisma.warranty.update({ where: { id }, data: { status: WarrantyStatus.VOID } });
  }

  /** Recall a voided warranty — reactivates it (or marks expired if past its date). */
  async reactivate(id: string) {
    const w = await this.ensureExists(id);
    if (w.status !== WarrantyStatus.VOID) {
      throw new BadRequestException('Only voided warranties can be reactivated');
    }
    const status = w.expiryDate < new Date() ? WarrantyStatus.EXPIRED : WarrantyStatus.ACTIVE;
    return this.prisma.warranty.update({ where: { id }, data: { status } });
  }

  private async ensureExists(id: string) {
    const w = await this.prisma.warranty.findUnique({ where: { id } });
    if (!w) {
      throw new NotFoundException('Warranty not found');
    }
    return w;
  }
}
