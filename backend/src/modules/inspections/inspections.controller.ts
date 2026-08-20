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
import {
  AddPhotoDto,
  CreateInspectionDto,
  QueryInspectionsDto,
  UpdateInspectionDto,
} from './dto/inspection.dto';
import { InspectionsService } from './inspections.service';

@ApiTags('inspections')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.SERVICE_ADVISOR, Role.MECHANIC)
@Controller('inspections')
export class InspectionsController {
  constructor(private readonly inspectionsService: InspectionsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a digital inspection' })
  create(@Body() dto: CreateInspectionDto) {
    return this.inspectionsService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List inspections' })
  findAll(@Query() query: QueryInspectionsDto) {
    return this.inspectionsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an inspection' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.inspectionsService.findOne(id);
  }

  @Post(':id/photos')
  @ApiOperation({ summary: 'Attach a photo with optional damage marker' })
  addPhoto(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddPhotoDto) {
    return this.inspectionsService.addPhoto(id, dto);
  }

  @Post(':id/submit')
  @ApiOperation({ summary: 'Submit an inspection for approval' })
  submit(@Param('id', ParseUUIDPipe) id: string) {
    return this.inspectionsService.submit(id);
  }

  @Post(':id/approve')
  @Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.SERVICE_ADVISOR)
  @ApiOperation({ summary: 'Approve an inspection' })
  approve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.inspectionsService.approve(id, userId, true);
  }

  @Post(':id/reject')
  @Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.SERVICE_ADVISOR)
  @ApiOperation({ summary: 'Reject an inspection' })
  reject(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.inspectionsService.approve(id, userId, false);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update an inspection' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateInspectionDto) {
    return this.inspectionsService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Archive an inspection' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.inspectionsService.remove(id);
  }

  @Patch(':id/restore')
  @ApiOperation({ summary: 'Restore an archived inspection' })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.inspectionsService.restore(id);
  }
}
