import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import configuration from './config/configuration';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { AuditLogInterceptor } from './common/interceptors/audit-log.interceptor';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { CustomersModule } from './modules/customers/customers.module';
import { VehiclesModule } from './modules/vehicles/vehicles.module';
import { AppointmentsModule } from './modules/appointments/appointments.module';
import { WorkOrdersModule } from './modules/work-orders/work-orders.module';
import { InspectionsModule } from './modules/inspections/inspections.module';
import { ServicesModule } from './modules/services/services.module';
import { MechanicsModule } from './modules/mechanics/mechanics.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { InvoicesModule } from './modules/invoices/invoices.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ReportsModule } from './modules/reports/reports.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { BaysModule } from './modules/bays/bays.module';
import { CheckInsModule } from './modules/check-ins/check-ins.module';
import { EstimatesModule } from './modules/estimates/estimates.module';
import { WarrantiesModule } from './modules/warranties/warranties.module';
import { BranchesModule } from './modules/branches/branches.module';
import { CashRegisterModule } from './modules/cash-register/cash-register.module';
import { PromotionsModule } from './modules/promotions/promotions.module';
import { VehicleCatalogModule } from './modules/vehicle-catalog/vehicle-catalog.module';
import { SalesModule } from './modules/sales/sales.module';
import { EmployeesModule } from './modules/employees/employees.module';
import { AccountingModule } from './modules/accounting/accounting.module';
import { LabelsModule } from './modules/labels/labels.module';
import { SettingsModule } from './modules/settings/settings.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: (config.get<number>('throttle.ttl') ?? 60) * 1000,
          limit: config.get<number>('throttle.limit') ?? 120,
        },
      ],
    }),
    PrismaModule,
    AuthModule,
    UsersModule,
    CustomersModule,
    VehiclesModule,
    AppointmentsModule,
    WorkOrdersModule,
    InspectionsModule,
    ServicesModule,
    MechanicsModule,
    InventoryModule,
    SuppliersModule,
    InvoicesModule,
    PaymentsModule,
    NotificationsModule,
    ReportsModule,
    DashboardModule,
    BaysModule,
    CheckInsModule,
    EstimatesModule,
    WarrantiesModule,
    BranchesModule,
    CashRegisterModule,
    PromotionsModule,
    SalesModule,
    EmployeesModule,
    AccountingModule,
    LabelsModule,
    VehicleCatalogModule,
    SettingsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_INTERCEPTOR, useClass: AuditLogInterceptor },
  ],
})
export class AppModule {}
