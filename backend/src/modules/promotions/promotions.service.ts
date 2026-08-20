import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreatePromotionDto,
  QueryPromotionsDto,
  UpdatePromotionDto,
  ValidatePromotionDto,
} from './dto/promotion.dto';

@Injectable()
export class PromotionsService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreatePromotionDto) {
    return this.prisma.promotion.create({
      data: {
        code: dto.code.toUpperCase(),
        name: dto.name,
        type: dto.type,
        value: dto.value,
        minPurchase: dto.minPurchase ?? 0,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        usageLimit: dto.usageLimit,
      },
    });
  }

  async findAll(query: QueryPromotionsDto) {
    const where: Prisma.PromotionWhereInput = query.search
      ? {
          OR: [
            { code: { contains: query.search, mode: 'insensitive' } },
            { name: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.promotion.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.promotion.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async update(id: string, dto: UpdatePromotionDto) {
    await this.ensureExists(id);
    return this.prisma.promotion.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.code ? { code: dto.code.toUpperCase() } : {}),
        ...(dto.startDate ? { startDate: new Date(dto.startDate) } : {}),
        ...(dto.endDate ? { endDate: new Date(dto.endDate) } : {}),
      },
    });
  }

  async remove(id: string) {
    await this.ensureExists(id);
    return this.prisma.promotion.update({ where: { id }, data: { isActive: false } });
  }

  async restore(id: string) {
    await this.ensureExists(id);
    return this.prisma.promotion.update({ where: { id }, data: { isActive: true } });
  }

  /** Validate a coupon against a purchase amount and compute the discount. */
  async validate(dto: ValidatePromotionDto) {
    const promo = await this.prisma.promotion.findUnique({
      where: { code: dto.code.toUpperCase() },
    });
    if (!promo || !promo.isActive) {
      throw new BadRequestException('Invalid or inactive coupon code');
    }
    const now = new Date();
    if (promo.startDate && promo.startDate > now) {
      throw new BadRequestException('Coupon is not yet active');
    }
    if (promo.endDate && promo.endDate < now) {
      throw new BadRequestException('Coupon has expired');
    }
    if (promo.usageLimit != null && promo.usedCount >= promo.usageLimit) {
      throw new BadRequestException('Coupon usage limit reached');
    }
    if (dto.amount < Number(promo.minPurchase)) {
      throw new BadRequestException(
        `Minimum purchase of Rs ${Number(promo.minPurchase).toFixed(2)} required`,
      );
    }
    const discount =
      promo.type === 'PERCENTAGE'
        ? Math.min((dto.amount * Number(promo.value)) / 100, dto.amount)
        : Math.min(Number(promo.value), dto.amount);
    return {
      code: promo.code,
      name: promo.name,
      type: promo.type,
      discount: Math.round(discount * 100) / 100,
      finalAmount: Math.round((dto.amount - discount) * 100) / 100,
    };
  }

  /** Redeem (increment usage) — call after applying at checkout. */
  async redeem(code: string) {
    const promo = await this.prisma.promotion.findUnique({ where: { code: code.toUpperCase() } });
    if (!promo) {
      throw new NotFoundException('Coupon not found');
    }
    return this.prisma.promotion.update({
      where: { id: promo.id },
      data: { usedCount: { increment: 1 } },
    });
  }

  private async ensureExists(id: string) {
    const exists = await this.prisma.promotion.findUnique({ where: { id }, select: { id: true } });
    if (!exists) {
      throw new NotFoundException('Promotion not found');
    }
  }
}
