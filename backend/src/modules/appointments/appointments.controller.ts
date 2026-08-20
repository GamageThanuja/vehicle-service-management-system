import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsDateString } from 'class-validator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AppointmentsService } from './appointments.service';
import {
  AssignMechanicDto,
  CreateAppointmentDto,
  QueryAppointmentsDto,
  UpdateAppointmentDto,
} from './dto/appointment.dto';

class RescheduleDto {
  @IsDateString()
  scheduledAt!: string;
}

@ApiTags('appointments')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.SERVICE_ADVISOR)
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Post()
  @ApiOperation({ summary: 'Create an appointment' })
  create(@Body() dto: CreateAppointmentDto) {
    return this.appointmentsService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List appointments (calendar/filter)' })
  findAll(@Query() query: QueryAppointmentsDto) {
    return this.appointmentsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an appointment' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.appointmentsService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update an appointment' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAppointmentDto) {
    return this.appointmentsService.update(id, dto);
  }

  @Patch(':id/reschedule')
  @ApiOperation({ summary: 'Reschedule an appointment' })
  reschedule(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RescheduleDto) {
    return this.appointmentsService.reschedule(id, dto.scheduledAt);
  }

  @Patch(':id/assign')
  @ApiOperation({ summary: 'Assign a mechanic to an appointment' })
  assign(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignMechanicDto) {
    return this.appointmentsService.assignMechanic(id, dto.mechanicId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Cancel an appointment' })
  cancel(@Param('id', ParseUUIDPipe) id: string) {
    return this.appointmentsService.cancel(id);
  }

  @Patch(':id/restore')
  @ApiOperation({ summary: 'Recall a cancelled appointment' })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.appointmentsService.restore(id);
  }
}
