import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import {
  CreateShiftDto,
  MarkAttendanceDto,
  QueryEmployeesDto,
  SetCommissionRateDto,
} from './dto/employee.dto';
import { EmployeesService } from './employees.service';

@ApiTags('employees')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER)
@Controller('employees')
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Get()
  @ApiOperation({ summary: 'List employees (staff users)' })
  findAll(@Query() query: QueryEmployeesDto) {
    return this.employeesService.findAll(query);
  }

  @Get(':id/summary')
  @ApiOperation({ summary: 'Employee attendance, shifts and commissions' })
  summary(@Param('id', ParseUUIDPipe) id: string) {
    return this.employeesService.summary(id);
  }

  @Post(':id/attendance')
  @ApiOperation({ summary: 'Mark attendance' })
  markAttendance(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MarkAttendanceDto) {
    return this.employeesService.markAttendance(id, dto);
  }

  @Post(':id/shifts')
  @ApiOperation({ summary: 'Schedule a shift' })
  addShift(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateShiftDto) {
    return this.employeesService.addShift(id, dto);
  }

  @Patch(':id/commission-rate')
  @ApiOperation({ summary: 'Set a sales commission rate' })
  setCommissionRate(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetCommissionRateDto) {
    return this.employeesService.setCommissionRate(id, dto);
  }
}
