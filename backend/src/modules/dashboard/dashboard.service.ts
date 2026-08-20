import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async kpis() {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [dailyRevenue, monthlyRevenue, vehiclesServiced, openWorkOrders, lowStock, customers] =
      await this.prisma.$transaction([
        this.prisma.payment.aggregate({
          _sum: { amount: true },
          where: { paidAt: { gte: startOfDay }, status: 'COMPLETED' },
        }),
        this.prisma.payment.aggregate({
          _sum: { amount: true },
          where: { paidAt: { gte: startOfMonth }, status: 'COMPLETED' },
        }),
        this.prisma.workOrder.count({
          where: { status: { in: ['COMPLETED', 'DELIVERED'] }, closedAt: { gte: startOfMonth } },
        }),
        this.prisma.workOrder.count({
          where: { status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING_PARTS', 'QUALITY_CHECK'] } },
        }),
        this.prisma.inventoryItem.count({
          where: {
            isActive: true,
            quantity: { lte: this.prisma.inventoryItem.fields.reorderLevel },
          },
        }),
        this.prisma.customer.count({ where: { createdAt: { gte: startOfMonth } } }),
      ]);

    return {
      dailyRevenue: Number(dailyRevenue._sum.amount ?? 0),
      monthlyRevenue: Number(monthlyRevenue._sum.amount ?? 0),
      vehiclesServicedThisMonth: vehiclesServiced,
      openWorkOrders,
      lowStockItems: lowStock,
      newCustomersThisMonth: customers,
    };
  }

  /**
   * Revenue for the last N months, grouped by month.
   */
  async revenueTrend(months = 6) {
    const start = new Date();
    start.setMonth(start.getMonth() - (months - 1));
    start.setDate(1);
    start.setHours(0, 0, 0, 0);

    const rows = await this.prisma.$queryRaw<{ month: Date; total: Prisma.Decimal }[]>`
      SELECT date_trunc('month', "paidAt") AS month, SUM("amount") AS total
      FROM "Payment"
      WHERE "paidAt" >= ${start} AND "status" = 'COMPLETED'
      GROUP BY 1
      ORDER BY 1 ASC
    `;
    return rows.map((r) => ({
      month: r.month.toISOString().slice(0, 7),
      total: Number(r.total),
    }));
  }

  /**
   * Job-card throughput per day: how many were opened vs closed. Driven off
   * generate_series so quiet days appear as zeroes rather than gaps in the line.
   */
  async throughput(days = 30) {
    const start = new Date();
    start.setDate(start.getDate() - (days - 1));
    start.setHours(0, 0, 0, 0);
    const end = new Date();
    end.setHours(0, 0, 0, 0);

    const rows = await this.prisma.$queryRaw<
      { day: Date; started: bigint; completed: bigint }[]
    >`
      SELECT d::date AS day,
             COUNT(DISTINCT o.id) AS started,
             COUNT(DISTINCT c.id) AS completed
      FROM generate_series(${start}::date, ${end}::date, '1 day') AS d
      LEFT JOIN "WorkOrder" o ON date_trunc('day', o."openedAt") = d
      LEFT JOIN "WorkOrder" c ON date_trunc('day', c."closedAt") = d
      GROUP BY d
      ORDER BY d ASC
    `;
    return rows.map((r) => ({
      date: r.day.toISOString().slice(0, 10),
      started: Number(r.started),
      completed: Number(r.completed),
    }));
  }

  async workOrderStatusBreakdown() {
    const rows = await this.prisma.workOrder.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    return rows.map((r) => ({ status: r.status, count: r._count._all }));
  }

  async topMechanics(limit = 5) {
    const rows = await this.prisma.workOrder.groupBy({
      by: ['mechanicId'],
      where: { mechanicId: { not: null }, status: { in: ['COMPLETED', 'DELIVERED'] } },
      _count: { _all: true },
      orderBy: { _count: { mechanicId: 'desc' } },
      take: limit,
    });
    const mechanicIds = rows.map((r) => r.mechanicId).filter((id): id is string => !!id);
    const mechanics = await this.prisma.mechanic.findMany({
      where: { id: { in: mechanicIds } },
      include: { user: { select: { firstName: true, lastName: true } } },
    });
    return rows.map((r) => {
      const m = mechanics.find((x) => x.id === r.mechanicId);
      return {
        mechanicId: r.mechanicId,
        name: m ? `${m.user.firstName} ${m.user.lastName}` : 'Unknown',
        completed: r._count._all,
      };
    });
  }
}
