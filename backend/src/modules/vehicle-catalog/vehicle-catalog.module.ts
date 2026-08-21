import { Body, Controller, Get, Post } from '@nestjs/common';
import { Module } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { PrismaService } from '../../prisma/prisma.service';

class CreateModelDto {
  @IsString() @IsNotEmpty() make!: string;
  @IsString() @IsNotEmpty() model!: string;
}

@ApiTags('vehicle-catalog')
@ApiBearerAuth()
@Controller('vehicle-catalog')
export class VehicleCatalogController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Makes with their models (grouped)' })
  async findAll() {
    const rows = await this.prisma.vehicleModel.findMany({
      orderBy: [{ make: 'asc' }, { model: 'asc' }],
    });
    const map = new Map<string, string[]>();
    for (const r of rows) {
      map.set(r.make, [...(map.get(r.make) ?? []), r.model]);
    }
    return [...map.entries()].map(([make, models]) => ({ make, models }));
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.SERVICE_ADVISOR)
  @ApiOperation({ summary: 'Add a make/model to the catalog' })
  create(@Body() dto: CreateModelDto) {
    return this.prisma.vehicleModel.upsert({
      where: { make_model: { make: dto.make, model: dto.model } },
      create: { make: dto.make, model: dto.model },
      update: {},
    });
  }
}

@Module({
  controllers: [VehicleCatalogController],
})
export class VehicleCatalogModule {}
