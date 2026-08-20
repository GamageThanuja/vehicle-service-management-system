import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { generateCode } from '../../common/utils/code-generator';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateCheckInDto, QueryCheckInsDto } from './dto/check-in.dto';

@Injectable()
export class CheckInsService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateCheckInDto, userId?: string) {
    const { photos, workOrderId, extraAccessories, damageItems, ...rest } = dto;
    // Any of the three acknowledgement methods counts as acknowledged, not just a drawn signature.
    const acknowledged = Boolean(dto.signatureData || dto.acknowledgementMethod);
    return this.prisma.vehicleCheckIn.create({
      data: {
        ...rest,
        code: generateCode('CHK'),
        workOrderId: workOrderId || undefined,
        createdById: userId,
        extraAccessories: extraAccessories
          ? (extraAccessories as unknown as Prisma.InputJsonValue)
          : undefined,
        damageItems: damageItems ? (damageItems as unknown as Prisma.InputJsonValue) : undefined,
        acknowledgedAt: acknowledged ? new Date() : undefined,
        photos: photos && photos.length ? { create: photos } : undefined,
      },
      include: { photos: true, vehicle: true },
    });
  }

  async findAll(query: QueryCheckInsDto) {
    const where: Prisma.VehicleCheckInWhereInput = {
      ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
      ...(query.search ? { code: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.vehicleCheckIn.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { createdAt: query.sortOrder },
        include: {
          vehicle: { select: { registrationNumber: true, make: true, model: true } },
        },
      }),
      this.prisma.vehicleCheckIn.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async findOne(id: string) {
    const checkIn = await this.prisma.vehicleCheckIn.findUnique({
      where: { id },
      include: { photos: true, vehicle: { include: { customer: true } } },
    });
    if (!checkIn) {
      throw new NotFoundException('Check-in not found');
    }
    return checkIn;
  }
}
