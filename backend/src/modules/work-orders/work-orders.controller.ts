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
import { Roles } from '../../common/decorators/roles.decorator';
import {
  AddWorkOrderItemDto,
  CreateWorkOrderDto,
  QueryWorkOrdersDto,
  SetChecklistDto,
  UpdateStatusDto,
  UpdateWorkOrderDto,
} from './dto/work-order.dto';
import { WorkOrdersService } from './work-orders.service';

@ApiTags('work-orders')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.SERVICE_ADVISOR, Role.MECHANIC)
@Controller('work-orders')
export class WorkOrdersController {
  constructor(private readonly workOrdersService: WorkOrdersService) {}

  @Post()
  @ApiOperation({ summary: 'Open a work order / job card' })
  create(@Body() dto: CreateWorkOrderDto) {
    return this.workOrdersService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List work orders' })
  findAll(@Query() query: QueryWorkOrdersDto) {
    return this.workOrdersService.findAll(query);
  }

  @Get('board')
  @ApiOperation({ summary: 'Live service workflow board (grouped by status)' })
  board() {
    return this.workOrdersService.board();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a work order with items & checklist' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.workOrdersService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update work order (diagnosis, discount, tax, mechanic)' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateWorkOrderDto) {
    return this.workOrdersService.update(id, dto);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Transition work order status' })
  changeStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStatusDto) {
    return this.workOrdersService.changeStatus(id, dto.status);
  }

  @Post(':id/items')
  @ApiOperation({ summary: 'Add a labor/part/service line (consumes stock for parts)' })
  addItem(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddWorkOrderItemDto) {
    return this.workOrdersService.addItem(id, dto);
  }

  @Delete(':id/items/:itemId')
  @ApiOperation({ summary: 'Remove a work order line' })
  removeItem(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ) {
    return this.workOrdersService.removeItem(id, itemId);
  }

  @Post(':id/checklist')
  @ApiOperation({ summary: 'Set the service checklist' })
  setChecklist(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetChecklistDto) {
    return this.workOrdersService.setChecklist(id, dto);
  }
}
