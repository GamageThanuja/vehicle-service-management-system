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
import { BaysService } from './bays.service';
import { CreateBayDto, QueryBaysDto, UpdateBayDto } from './dto/bay.dto';

@ApiTags('bays')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.SERVICE_ADVISOR)
@Controller('bays')
export class BaysController {
  constructor(private readonly baysService: BaysService) {}

  @Post()
  @ApiOperation({ summary: 'Create a workshop bay' })
  create(@Body() dto: CreateBayDto) {
    return this.baysService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List bays with occupancy' })
  findAll(@Query() query: QueryBaysDto) {
    return this.baysService.findAll(query);
  }

  @Get('occupancy')
  @ApiOperation({ summary: 'Live bay occupancy board' })
  occupancy() {
    return this.baysService.occupancy();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a bay' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.baysService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a bay' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBayDto) {
    return this.baysService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Deactivate a bay' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.baysService.remove(id);
  }

  @Patch(':id/restore')
  @ApiOperation({ summary: 'Restore a bay' })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.baysService.restore(id);
  }
}
