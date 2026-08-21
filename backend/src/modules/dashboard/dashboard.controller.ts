import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { DashboardService } from './dashboard.service';

@ApiTags('dashboard')
@ApiBearerAuth()
@Roles(
  Role.SUPER_ADMIN,
  Role.BRANCH_MANAGER,
  Role.SERVICE_ADVISOR,
  Role.CASHIER,
  Role.INVENTORY_MANAGER,
)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('kpis')
  @ApiOperation({ summary: 'Headline KPIs' })
  kpis() {
    return this.dashboardService.kpis();
  }

  @Get('revenue-trend')
  @ApiOperation({ summary: 'Monthly revenue trend' })
  revenueTrend(@Query('months') months?: string) {
    return this.dashboardService.revenueTrend(months ? parseInt(months, 10) : 6);
  }

  @Get('throughput')
  @ApiOperation({ summary: 'Job cards started vs completed per day' })
  throughput(@Query('days') days?: string) {
    return this.dashboardService.throughput(days ? parseInt(days, 10) : 30);
  }

  @Get('work-order-status')
  @ApiOperation({ summary: 'Work order counts by status' })
  workOrderStatus() {
    return this.dashboardService.workOrderStatusBreakdown();
  }

  @Get('top-mechanics')
  @ApiOperation({ summary: 'Top mechanics by completed work orders' })
  topMechanics() {
    return this.dashboardService.topMechanics();
  }
}
