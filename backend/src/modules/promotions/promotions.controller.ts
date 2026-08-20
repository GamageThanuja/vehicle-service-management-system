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
  CreatePromotionDto,
  QueryPromotionsDto,
  UpdatePromotionDto,
  ValidatePromotionDto,
} from './dto/promotion.dto';
import { PromotionsService } from './promotions.service';

@ApiTags('promotions')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.CASHIER, Role.SERVICE_ADVISOR)
@Controller('promotions')
export class PromotionsController {
  constructor(private readonly promotionsService: PromotionsService) {}

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER)
  @ApiOperation({ summary: 'Create a promotion / coupon' })
  create(@Body() dto: CreatePromotionDto) {
    return this.promotionsService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List promotions' })
  findAll(@Query() query: QueryPromotionsDto) {
    return this.promotionsService.findAll(query);
  }

  @Post('validate')
  @ApiOperation({ summary: 'Validate a coupon and compute the discount' })
  validate(@Body() dto: ValidatePromotionDto) {
    return this.promotionsService.validate(dto);
  }

  @Post(':code/redeem')
  @ApiOperation({ summary: 'Redeem a coupon (increment usage)' })
  redeem(@Param('code') code: string) {
    return this.promotionsService.redeem(code);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER)
  @ApiOperation({ summary: 'Update a promotion' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePromotionDto) {
    return this.promotionsService.update(id, dto);
  }

  @Patch(':id/restore')
  @Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER)
  @ApiOperation({ summary: 'Restore a promotion' })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.promotionsService.restore(id);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER)
  @ApiOperation({ summary: 'Deactivate a promotion' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.promotionsService.remove(id);
  }
}
