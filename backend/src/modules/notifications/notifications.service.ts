import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { NotificationChannel, NotificationStatus, Prisma } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/paginated-result';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.service';

export interface EmitNotificationInput {
  userId?: string;
  channel?: NotificationChannel;
  event: string;
  title: string;
  body: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Persists a notification. For EMAIL/SMS channels a real provider would be
   * invoked here; in development we log and mark as SENT.
   */
  async emit(input: EmitNotificationInput) {
    const channel = input.channel ?? NotificationChannel.IN_APP;
    const dispatched = channel !== NotificationChannel.IN_APP;
    if (dispatched) {
      this.logger.log(`[${channel}] ${input.event}: ${input.title} - ${input.body}`);
    }
    return this.prisma.notification.create({
      data: {
        userId: input.userId,
        channel,
        event: input.event,
        title: input.title,
        body: input.body,
        metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue,
        status: dispatched ? NotificationStatus.SENT : NotificationStatus.PENDING,
      },
    });
  }

  async findForUser(userId: string, query: PaginationQueryDto) {
    const where: Prisma.NotificationWhereInput = {
      OR: [{ userId }, { userId: null }],
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.notification.count({ where }),
    ]);
    return buildPaginatedResult(items, total, query.page, query.limit);
  }

  async markRead(id: string, userId: string) {
    const notif = await this.prisma.notification.findUnique({ where: { id } });
    if (!notif || (notif.userId && notif.userId !== userId)) {
      throw new NotFoundException('Notification not found');
    }
    return this.prisma.notification.update({
      where: { id },
      data: { status: NotificationStatus.READ, readAt: new Date() },
    });
  }

  async unreadCount(userId: string) {
    const count = await this.prisma.notification.count({
      where: {
        OR: [{ userId }, { userId: null }],
        status: { not: NotificationStatus.READ },
      },
    });
    return { count };
  }
}
