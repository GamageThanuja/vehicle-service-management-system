import { Controller, Get } from '@nestjs/common';
import { Module } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('branches')
@ApiBearerAuth()
@Controller('branches')
export class BranchesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'List active branches' })
  findAll() {
    return this.prisma.branch.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } });
  }
}

@Module({
  controllers: [BranchesController],
})
export class BranchesModule {}
