import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CheckInsService } from './check-ins.service';
import { CreateCheckInDto, QueryCheckInsDto } from './dto/check-in.dto';

@ApiTags('check-ins')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.SERVICE_ADVISOR, Role.MECHANIC)
@Controller('check-ins')
export class CheckInsController {
  constructor(private readonly checkInsService: CheckInsService) {}

  @Post()
  @ApiOperation({ summary: 'Record a vehicle check-in (accessories, damages, signature)' })
  create(@Body() dto: CreateCheckInDto, @CurrentUser('id') userId: string) {
    return this.checkInsService.create(dto, userId);
  }

  @Get()
  @ApiOperation({ summary: 'List vehicle check-ins' })
  findAll(@Query() query: QueryCheckInsDto) {
    return this.checkInsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a check-in with photos & signature' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.checkInsService.findOne(id);
  }
}
