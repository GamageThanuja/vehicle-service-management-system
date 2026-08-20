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
  CreateServiceDto,
  CreateServicePackageDto,
  UpdateServicePackageDto,
  QueryServicesDto,
  UpdateServiceDto,
} from './dto/service.dto';
import { ServicesService } from './services.service';

@ApiTags('services')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.SERVICE_ADVISOR)
@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Post()
  @ApiOperation({ summary: 'Create a service' })
  create(@Body() dto: CreateServiceDto) {
    return this.servicesService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List services' })
  findAll(@Query() query: QueryServicesDto) {
    return this.servicesService.findAll(query);
  }

  @Get('packages')
  @ApiOperation({ summary: 'List service packages' })
  listPackages() {
    return this.servicesService.listPackages();
  }

  @Post('packages')
  @ApiOperation({ summary: 'Create a service package' })
  createPackage(@Body() dto: CreateServicePackageDto) {
    return this.servicesService.createPackage(dto);
  }

  @Get('packages/:id')
  @ApiOperation({ summary: 'Get a service package' })
  findPackage(@Param('id', ParseUUIDPipe) id: string) {
    return this.servicesService.findPackage(id);
  }

  @Patch('packages/:id')
  @ApiOperation({ summary: 'Update a service package' })
  updatePackage(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateServicePackageDto) {
    return this.servicesService.updatePackage(id, dto);
  }

  @Delete('packages/:id')
  @ApiOperation({ summary: 'Deactivate a service package' })
  removePackage(@Param('id', ParseUUIDPipe) id: string) {
    return this.servicesService.removePackage(id);
  }

  @Patch('packages/:id/restore')
  @ApiOperation({ summary: 'Restore a service package' })
  restorePackage(@Param('id', ParseUUIDPipe) id: string) {
    return this.servicesService.restorePackage(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a service' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.servicesService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a service' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateServiceDto) {
    return this.servicesService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Deactivate a service' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.servicesService.remove(id);
  }

  @Patch(':id/restore')
  @ApiOperation({ summary: 'Restore a service' })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.servicesService.restore(id);
  }
}
