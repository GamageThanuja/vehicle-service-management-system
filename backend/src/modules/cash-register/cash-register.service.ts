import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CashMovementType, CashSessionStatus, Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { generateCode } from '../../common/utils/code-generator';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CashMovementDto,
  CloseSessionDto,
  OpenSessionDto,
  QueryCashSessionsDto,
} from './dto/cash-register.dto';

const IN_TYPES: CashMovementType[] = ['CASH_IN', 'SALE'];

@Injectable()
export class CashRegisterService {
  constructor(private readonly prisma: PrismaService) {}

  /** Expected cash = float + ins + sales − outs − refunds. */
  private expected(
    openingFloat: number,
    movements: { type: CashMovementType; amount: Prisma.Decimal }[],
  ): number {
    return movements.reduce((bal, m) => {
      const amt = Number(m.amount);
      return IN_TYPES.includes(m.type) ? bal + amt : bal - amt;
    }, openingFloat);
  }

  /**
   * Drawers are per branch: each branch runs its own shift, so the "already open"
   * check and every subsequent lookup are scoped to one branchId. Scoping globally
   * would let one branch's open drawer block every other branch from trading.
   */
  private scope(branchId?: string | null): Prisma.CashRegisterSessionWhereInput {
    return { status: CashSessionStatus.OPEN, branchId: branchId ?? null };
  }

  async open(dto: OpenSessionDto, userId?: string, userBranchId?: string | null) {
    const branchId = dto.branchId ?? userBranchId ?? null;
    const existing = await this.prisma.cashRegisterSession.findFirst({
      where: this.scope(branchId),
    });
    if (existing) {
      throw new BadRequestException(
        'A cash register session is already open for this branch. Close it first.',
      );
    }
    return this.prisma.cashRegisterSession.create({
      data: {
        code: generateCode('CRS'),
        openingFloat: dto.openingFloat,
        branchId,
        openedById: userId,
        notes: dto.notes,
      },
    });
  }

  /** The currently open session with its ledger and running balance. */
  async current(branchId?: string | null) {
    const session = await this.prisma.cashRegisterSession.findFirst({
      where: this.scope(branchId),
      orderBy: { openedAt: 'desc' },
      include: {
        movements: { orderBy: { createdAt: 'desc' } },
        branch: { select: { name: true } },
      },
    });
    if (!session) {
      return { open: false as const };
    }
    const balance = this.expected(Number(session.openingFloat), session.movements);
    return { open: true as const, session, balance };
  }

  async addMovement(dto: CashMovementDto, userId?: string, branchId?: string | null) {
    const session = await this.prisma.cashRegisterSession.findFirst({
      where: this.scope(branchId),
    });
    if (!session) {
      throw new BadRequestException('No open cash register session for this branch');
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
    return this.current(branchId);
  }

  async close(dto: CloseSessionDto, branchId?: string | null) {
    const session = await this.prisma.cashRegisterSession.findFirst({
      where: this.scope(branchId),
      include: { movements: true },
    });
    if (!session) {
      throw new BadRequestException('No open cash register session for this branch');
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

  /**
   * Past shifts. Unlike the live-drawer methods this does NOT default to the caller's
   * branch — an admin reviewing reconciliation needs to see every branch — so callers
   * opt in with ?branchId=.
   */
  async history(query: QueryCashSessionsDto) {
    const where: Prisma.CashRegisterSessionWhereInput = query.branchId
      ? { branchId: query.branchId }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.cashRegisterSession.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { openedAt: 'desc' },
        include: { _count: { select: { movements: true } }, branch: { select: { name: true } } },
      }),
      this.prisma.cashRegisterSession.count({ where }),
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
