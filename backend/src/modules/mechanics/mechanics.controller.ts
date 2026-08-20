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
  AddSkillDto,
  CreateMechanicDto,
  MarkAttendanceDto,
  QueryMechanicsDto,
  UpdateMechanicDto,
} from './dto/mechanic.dto';
import { MechanicsService } from './mechanics.service';

@ApiTags('mechanics')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.SERVICE_ADVISOR)
@Controller('mechanics')
export class MechanicsController {
  constructor(private readonly mechanicsService: MechanicsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a mechanic profile' })
  create(@Body() dto: CreateMechanicDto) {
    return this.mechanicsService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List mechanics' })
  findAll(@Query() query: QueryMechanicsDto) {
    return this.mechanicsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a mechanic profile' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.mechanicsService.findOne(id);
  }

  @Get(':id/productivity')
  @ApiOperation({ summary: 'Mechanic productivity metrics' })
  productivity(@Param('id', ParseUUIDPipe) id: string) {
    return this.mechanicsService.productivity(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a mechanic' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateMechanicDto) {
    return this.mechanicsService.update(id, dto);
  }

  @Post(':id/skills')
  @ApiOperation({ summary: 'Add or update a mechanic skill' })
  addSkill(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddSkillDto) {
    return this.mechanicsService.addSkill(id, dto);
  }

  @Post(':id/attendance')
  @ApiOperation({ summary: 'Mark attendance for a mechanic' })
  markAttendance(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MarkAttendanceDto) {
    return this.mechanicsService.markAttendance(id, dto);
  }

  @Delete(':id/skills/:name')
  @ApiOperation({ summary: 'Remove a mechanic skill' })
  removeSkill(@Param('id', ParseUUIDPipe) id: string, @Param('name') name: string) {
    return this.mechanicsService.removeSkill(id, name);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Deactivate a mechanic' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.mechanicsService.remove(id);
  }

  @Patch(':id/restore')
  @ApiOperation({ summary: 'Reactivate a mechanic' })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.mechanicsService.restore(id);
  }
}
