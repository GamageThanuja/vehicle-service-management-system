import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { EstimateStatus, Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateEstimateDto, QueryEstimatesDto } from './dto/estimate.dto';
import { EstimatesService } from './estimates.service';

@ApiTags('estimates')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.SERVICE_ADVISOR)
@Controller('estimates')
export class EstimatesController {
  constructor(private readonly estimatesService: EstimatesService) {}

  @Post()
  @ApiOperation({ summary: 'Create an estimate / quotation' })
  create(@Body() dto: CreateEstimateDto, @CurrentUser('id') userId: string) {
    return this.estimatesService.create(dto, userId);
  }

  @Get()
  @ApiOperation({ summary: 'List estimates' })
  findAll(@Query() query: QueryEstimatesDto) {
    return this.estimatesService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an estimate' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.estimatesService.findOne(id);
  }

  @Post(':id/send')
  @ApiOperation({ summary: 'Mark estimate as sent to customer' })
  send(@Param('id', ParseUUIDPipe) id: string) {
    return this.estimatesService.setStatus(id, EstimateStatus.SENT);
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Customer approved the estimate' })
  approve(@Param('id', ParseUUIDPipe) id: string) {
    return this.estimatesService.setStatus(id, EstimateStatus.APPROVED);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Customer rejected the estimate' })
  reject(@Param('id', ParseUUIDPipe) id: string) {
    return this.estimatesService.setStatus(id, EstimateStatus.REJECTED);
  }

  @Post(':id/convert')
  @ApiOperation({ summary: 'Convert an approved estimate to a work order' })
  convert(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.estimatesService.convert(id, user.id, user.branchId);
  }
}
