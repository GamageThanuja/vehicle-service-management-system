import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { ClaimWarrantyDto, CreateWarrantyDto, QueryWarrantiesDto } from './dto/warranty.dto';
import { WarrantiesService } from './warranties.service';

@ApiTags('warranties')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.SERVICE_ADVISOR, Role.CASHIER)
@Controller('warranties')
export class WarrantiesController {
  constructor(private readonly warrantiesService: WarrantiesService) {}

  @Post()
  @ApiOperation({ summary: 'Register a service/part warranty' })
  create(@Body() dto: CreateWarrantyDto) {
    return this.warrantiesService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List warranties (auto-expires past-due ones)' })
  findAll(@Query() query: QueryWarrantiesDto) {
    return this.warrantiesService.findAll(query);
  }

  @Patch(':id/claim')
  @ApiOperation({ summary: 'File a warranty claim' })
  claim(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ClaimWarrantyDto) {
    return this.warrantiesService.claim(id, dto);
  }

  @Patch(':id/void')
  @ApiOperation({ summary: 'Void a warranty' })
  void(@Param('id', ParseUUIDPipe) id: string) {
    return this.warrantiesService.void(id);
  }

  @Patch(':id/reactivate')
  @ApiOperation({ summary: 'Recall (reactivate) a voided warranty' })
  reactivate(@Param('id', ParseUUIDPipe) id: string) {
    return this.warrantiesService.reactivate(id);
  }
}
