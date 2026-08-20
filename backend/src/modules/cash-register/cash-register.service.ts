import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CashMovementType, CashSessionStatus, Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { generateCode } from '../../common/utils/code-generator';
import { PrismaService } from '../../prisma/prisma.service';
import { CashMovementDto, CloseSessionDto, OpenSessionDto } from './dto/cash-register.dto';

const IN_TYPES: CashMovementType[] = ['CASH_IN', 'SALE'];

@Injectable()
export class CashRegisterService {
  constructor(private readonly prisma: PrismaService) {}

  /** Expected cash = float + ins + sales − outs − refunds. */
  private expected(openingFloat: number, movements: { type: CashMovementType; amount: Prisma.Decimal }[]): number {
    return movements.reduce((bal, m) => {
      const amt = Number(m.amount);
      return IN_TYPES.includes(m.type) ? bal + amt : bal - amt;
    }, openingFloat);
  }

  async open(dto: OpenSessionDto, userId?: string) {
    const existing = await this.prisma.cashRegisterSession.findFirst({
      where: { status: CashSessionStatus.OPEN },
    });
    if (existing) {
      throw new BadRequestException('A cash register session is already open. Close it first.');
    }
    return this.prisma.cashRegisterSession.create({
      data: {
        code: generateCode('CRS'),
        openingFloat: dto.openingFloat,
        branchId: dto.branchId,
        openedById: userId,
        notes: dto.notes,
      },
    });
  }

  /** The currently open session with its ledger and running balance. */
  async current() {
    const session = await this.prisma.cashRegisterSession.findFirst({
      where: { status: CashSessionStatus.OPEN },
      orderBy: { openedAt: 'desc' },
      include: { movements: { orderBy: { createdAt: 'desc' } }, branch: { select: { name: true } } },
    });
    if (!session) {
      return { open: false as const };
    }
    const balance = this.expected(Number(session.openingFloat), session.movements);
    return { open: true as const, session, balance };
  }

  async addMovement(dto: CashMovementDto, userId?: string) {
    const session = await this.prisma.cashRegisterSession.findFirst({
      where: { status: CashSessionStatus.OPEN },
    });
    if (!session) {
      throw new BadRequestException('No open cash register session');
    }
    await this.prisma.cashMovement.create({
      data: {
        sessionId: session.id,
        type: dto.type,
        amount: dto.amount,
        reason: dto.reason,
        createdById: userId,
      },
    });
    return this.current();
  }

  async close(dto: CloseSessionDto) {
    const session = await this.prisma.cashRegisterSession.findFirst({
      where: { status: CashSessionStatus.OPEN },
      include: { movements: true },
    });
    if (!session) {
      throw new BadRequestException('No open cash register session');
    }
    const expected = this.expected(Number(session.openingFloat), session.movements);
    const variance = dto.countedAmount - expected;
    return this.prisma.cashRegisterSession.update({
      where: { id: session.id },
      data: {
        status: CashSessionStatus.CLOSED,
        closedAt: new Date(),
        closingCounted: dto.countedAmount,
        closingExpected: expected,
        variance,
        notes: dto.notes ?? session.notes,
      },
    });
  }

  async history(query: PaginationQueryDto) {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.cashRegisterSession.findMany({
        skip: query.skip,
        take: query.limit,
        orderBy: { openedAt: 'desc' },
        include: { _count: { select: { movements: true } }, branch: { select: { name: true } } },
      }),
      this.prisma.cashRegisterSession.count(),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async findOne(id: string) {
    const session = await this.prisma.cashRegisterSession.findUnique({
      where: { id },
      include: { movements: { orderBy: { createdAt: 'desc' } } },
    });
    if (!session) {
      throw new NotFoundException('Session not found');
    }
    return session;
  }
}
