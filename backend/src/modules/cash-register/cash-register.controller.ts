import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CashRegisterService } from './cash-register.service';
import {
  CashMovementDto,
  CloseSessionDto,
  OpenSessionDto,
  QueryCashSessionsDto,
} from './dto/cash-register.dto';

@ApiTags('cash-register')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER, Role.CASHIER)
@Controller('cash-register')
export class CashRegisterController {
  constructor(private readonly cashRegisterService: CashRegisterService) {}

  @Get('current')
  @ApiOperation({ summary: 'Get the currently open session (drawer) with running balance' })
  current(@CurrentUser() user: AuthUser) {
    return this.cashRegisterService.current(user.branchId);
  }

  @Post('open')
  @ApiOperation({ summary: 'Open the cash drawer for a new shift' })
  open(@Body() dto: OpenSessionDto, @CurrentUser() user: AuthUser) {
    return this.cashRegisterService.open(dto, user.id, user.branchId);
  }

  @Post('movements')
  @ApiOperation({ summary: 'Record a cash in/out/sale/refund movement' })
  addMovement(@Body() dto: CashMovementDto, @CurrentUser() user: AuthUser) {
    return this.cashRegisterService.addMovement(dto, user.id, user.branchId);
  }

  @Post('close')
  @ApiOperation({ summary: 'Close the drawer and reconcile (counted vs expected)' })
  close(@Body() dto: CloseSessionDto, @CurrentUser() user: AuthUser) {
    return this.cashRegisterService.close(dto, user.branchId);
  }

  @Get('history')
  @ApiOperation({ summary: 'List past cash register sessions' })
  history(@Query() query: QueryCashSessionsDto) {
    return this.cashRegisterService.history(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a session with its movements' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.cashRegisterService.findOne(id);
  }
}
