import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { AuthUser } from '../decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';

const AUDITED_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

/**
 * Records mutating requests to the audit log. Read requests are skipped.
 */
@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest();
    const method: string = req.method;

    if (!AUDITED_METHODS.has(method)) {
      return next.handle();
    }

    const user = req.user as AuthUser | undefined;
    const entity = (req.route?.path as string | undefined)?.split('/')[3] ?? 'unknown';

    return next.handle().pipe(
      tap(() => {
        // Fire-and-forget; never block the response on audit failures.
        void this.prisma.auditLog
          .create({
            data: {
              userId: user?.id,
              action: method,
              entity,
              entityId: req.params?.id,
              ipAddress: req.ip,
              userAgent: req.headers?.['user-agent'],
            },
          })
          .catch(() => undefined);
      }),
    );
  }
}
