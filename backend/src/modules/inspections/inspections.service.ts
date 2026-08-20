import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InspectionStatus, Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { generateCode } from '../../common/utils/code-generator';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AddPhotoDto,
  CreateInspectionDto,
  QueryInspectionsDto,
  UpdateInspectionDto,
} from './dto/inspection.dto';

@Injectable()
export class InspectionsService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateInspectionDto) {
    return this.prisma.inspection.create({
      data: {
        code: generateCode('INS'),
        vehicleId: dto.vehicleId,
        workOrderId: dto.workOrderId,
        odometer: dto.odometer,
        summary: dto.summary,
        items: dto.items
          ? {
              create: dto.items.map((i) => ({
                category: i.category,
                label: i.label,
                result: i.result,
                notes: i.notes,
              })),
            }
          : undefined,
      },
      include: { items: true, photos: true },
    });
  }

  async findAll(query: QueryInspectionsDto) {
    const where: Prisma.InspectionWhereInput = {
      isActive: true,
      ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
      ...(query.search ? { code: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.inspection.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { createdAt: query.sortOrder },
        include: { vehicle: { select: { registrationNumber: true, make: true, model: true } } },
      }),
      this.prisma.inspection.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async findOne(id: string) {
    const inspection = await this.prisma.inspection.findUnique({
      where: { id },
      include: { items: true, photos: true, vehicle: true },
    });
    if (!inspection) {
      throw new NotFoundException('Inspection not found');
    }
    return inspection;
  }

  /** Edit an inspection. Items are replaced wholesale when supplied. */
  async update(id: string, dto: UpdateInspectionDto) {
    const inspection = await this.ensureExists(id);
    if (inspection.status === InspectionStatus.APPROVED) {
      throw new BadRequestException('Approved inspections can no longer be edited');
    }
    return this.prisma.$transaction(async (tx) => {
      if (dto.items) {
        await tx.inspectionItem.deleteMany({ where: { inspectionId: id } });
      }
      return tx.inspection.update({
        where: { id },
        data: {
          odometer: dto.odometer,
          summary: dto.summary,
          ...(dto.vehicleId ? { vehicleId: dto.vehicleId } : {}),
          ...(dto.items
            ? {
                items: {
                  create: dto.items.map((i) => ({
                    category: i.category,
                    label: i.label,
                    result: i.result,
                    notes: i.notes,
                  })),
                },
              }
            : {}),
        },
        include: { items: true, photos: true },
      });
    });
  }

  async remove(id: string) {
    await this.ensureExists(id);
    return this.prisma.inspection.update({ where: { id }, data: { isActive: false } });
  }

  async restore(id: string) {
    await this.ensureExists(id);
    return this.prisma.inspection.update({ where: { id }, data: { isActive: true } });
  }

  async addPhoto(id: string, dto: AddPhotoDto) {
    await this.ensureExists(id);
    return this.prisma.inspectionPhoto.create({
      data: {
        inspectionId: id,
        filePath: dto.filePath,
        caption: dto.caption,
        markerX: dto.markerX,
        markerY: dto.markerY,
      },
    });
  }

  async submit(id: string) {
    const inspection = await this.ensureExists(id);
    if (inspection.status !== InspectionStatus.DRAFT) {
      throw new BadRequestException('Only draft inspections can be submitted');
    }
    return this.prisma.inspection.update({
      where: { id },
      data: { status: InspectionStatus.SUBMITTED },
    });
  }

  async approve(id: string, approverId: string, approved: boolean) {
    const inspection = await this.ensureExists(id);
    if (inspection.status !== InspectionStatus.SUBMITTED) {
      throw new BadRequestException('Only submitted inspections can be approved/rejected');
    }
    return this.prisma.inspection.update({
      where: { id },
      data: {
        status: approved ? InspectionStatus.APPROVED : InspectionStatus.REJECTED,
        approvedById: approverId,
        approvedAt: new Date(),
      },
    });
  }

  private async ensureExists(id: string) {
    const inspection = await this.prisma.inspection.findUnique({ where: { id } });
    if (!inspection) {
      throw new NotFoundException('Inspection not found');
    }
    return inspection;
  }
}
