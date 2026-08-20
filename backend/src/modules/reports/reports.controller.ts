import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Response } from 'express';
import { Roles } from '../../common/decorators/roles.decorator';
import { ReportFormat, ReportsService, ReportType } from './reports.service';

const REPORT_TYPES: ReportType[] = [
  'revenue',
  'services',
  'inventory',
  'customers',
  'mechanics',
  'appointments',
];

@ApiTags('reports')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get(':type')
  @ApiParam({ name: 'type', enum: REPORT_TYPES })
  @ApiQuery({ name: 'format', enum: ['json', 'csv', 'excel', 'pdf'], required: false })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiOperation({ summary: 'Generate a report in JSON/CSV/Excel/PDF' })
  async generate(
    @Param('type') type: ReportType,
    @Res() res: Response,
    @Query('format') format: ReportFormat = 'json',
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const data = await this.reportsService.build(type, { from, to });

    switch (format) {
      case 'csv': {
        const csv = this.reportsService.toCsv(data);
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="${type}-report.csv"`);
        return res.send(csv);
      }
      case 'excel': {
        const buf = await this.reportsService.toExcel(data);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        );
        res.setHeader('Content-Disposition', `attachment; filename="${type}-report.xlsx"`);
        return res.send(buf);
      }
      case 'pdf': {
        const buf = await this.reportsService.toPdf(data);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${type}-report.pdf"`);
        return res.send(buf);
      }
      default:
        return res.json({ success: true, data });
    }
  }
}
