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
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { CustomersService } from './customers.service';
import {
  CreateCommunicationDto,
  CreateCustomerDto,
  CreateCustomerNoteDto,
  CreateReminderDto,
  QueryCustomersDto,
  UpdateCustomerDto,
  UpdateReminderStatusDto,
} from './dto/customer.dto';

@ApiTags('customers')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.SERVICE_ADVISOR, Role.CASHIER)
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Post()
  @ApiOperation({ summary: 'Register a customer' })
  create(@Body() dto: CreateCustomerDto) {
    return this.customersService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Search & list customers' })
  findAll(@Query() query: QueryCustomersDto) {
    return this.customersService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a customer profile' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.customersService.findOne(id);
  }

  @Get(':id/history')
  @ApiOperation({ summary: 'Get a customer service/invoice history' })
  history(@Param('id', ParseUUIDPipe) id: string) {
    return this.customersService.history(id);
  }

  @Post(':id/notes')
  @ApiOperation({ summary: 'Add a note to a customer' })
  addNote(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateCustomerNoteDto,
  ) {
    return this.customersService.addNote(id, userId, dto);
  }

  // ---- Communication logs ----
  @Get('engagement/communications')
  @ApiOperation({ summary: 'List recent communication logs' })
  listCommunications(@Query() query: PaginationQueryDto) {
    return this.customersService.listCommunications(query);
  }

  @Post(':id/communications')
  @ApiOperation({ summary: 'Log a communication with a customer' })
  addCommunication(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateCommunicationDto,
  ) {
    return this.customersService.addCommunication(id, userId, dto);
  }

  // ---- Reminders ----
  @Get('engagement/reminders')
  @ApiOperation({ summary: 'List customer reminders' })
  listReminders(@Query() query: PaginationQueryDto) {
    return this.customersService.listReminders(query);
  }

  @Post(':id/reminders')
  @ApiOperation({ summary: 'Create a reminder for a customer' })
  addReminder(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateReminderDto,
  ) {
    return this.customersService.addReminder(id, userId, dto);
  }

  @Patch('reminders/:reminderId/status')
  @ApiOperation({ summary: 'Update a reminder status' })
  updateReminderStatus(
    @Param('reminderId', ParseUUIDPipe) reminderId: string,
    @Body() dto: UpdateReminderStatusDto,
  ) {
    return this.customersService.updateReminderStatus(reminderId, dto.status);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a customer' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCustomerDto) {
    return this.customersService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Deactivate a customer' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.customersService.remove(id);
  }

  @Patch(':id/restore')
  @ApiOperation({ summary: 'Restore (reactivate) a customer' })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.customersService.restore(id);
  }
}
