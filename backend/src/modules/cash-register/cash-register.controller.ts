import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { CashRegisterService } from './cash-register.service';
import { CashMovementDto, CloseSessionDto, OpenSessionDto } from './dto/cash-register.dto';

@ApiTags('cash-register')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.CASHIER)
@Controller('cash-register')
export class CashRegisterController {
  constructor(private readonly cashRegisterService: CashRegisterService) {}

  @Get('current')
  @ApiOperation({ summary: 'Get the currently open session (drawer) with running balance' })
  current() {
    return this.cashRegisterService.current();
  }

  @Post('open')
  @ApiOperation({ summary: 'Open the cash drawer for a new shift' })
  open(@Body() dto: OpenSessionDto, @CurrentUser('id') userId: string) {
    return this.cashRegisterService.open(dto, userId);
  }

  @Post('movements')
  @ApiOperation({ summary: 'Record a cash in/out/sale/refund movement' })
  addMovement(@Body() dto: CashMovementDto, @CurrentUser('id') userId: string) {
    return this.cashRegisterService.addMovement(dto, userId);
  }

  @Post('close')
  @ApiOperation({ summary: 'Close the drawer and reconcile (counted vs expected)' })
  close(@Body() dto: CloseSessionDto) {
    return this.cashRegisterService.close(dto);
  }

  @Get('history')
  @ApiOperation({ summary: 'List past cash register sessions' })
  history(@Query() query: PaginationQueryDto) {
    return this.cashRegisterService.history(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a session with its movements' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.cashRegisterService.findOne(id);
  }
}
