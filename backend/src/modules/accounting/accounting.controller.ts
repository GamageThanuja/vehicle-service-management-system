import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AccountingService } from './accounting.service';
import { CreateLedgerEntryDto, QueryLedgerDto } from './dto/accounting.dto';

@ApiTags('accounting')
@ApiBearerAuth()
@Roles(Role.SUPER_ADMIN, Role.BRANCH_MANAGER)
@Controller('accounting')
export class AccountingController {
  constructor(private readonly accountingService: AccountingService) {}

  @Get('summary')
  @ApiOperation({ summary: 'P&L, accounts receivable & payable' })
  summary() {
    return this.accountingService.summary();
  }

  @Get('receivables')
  @ApiOperation({ summary: 'Accounts receivable — unpaid customer invoices' })
  receivables() {
    return this.accountingService.receivables();
  }

  @Get('payables')
  @ApiOperation({ summary: 'Accounts payable — supplier outstanding balances' })
  payables() {
    return this.accountingService.payables();
  }

  @Get('ledger')
  @ApiOperation({ summary: 'List ledger entries (income/expense)' })
  findAll(@Query() query: QueryLedgerDto) {
    return this.accountingService.findAll(query);
  }

  @Post('ledger')
  @ApiOperation({ summary: 'Add an income/expense entry' })
  create(@Body() dto: CreateLedgerEntryDto, @CurrentUser('id') userId: string) {
    return this.accountingService.create(dto, userId);
  }

  @Patch('ledger/:id/void')
  @ApiOperation({ summary: 'Void a ledger entry (excluded from P&L)' })
  void(@Param('id', ParseUUIDPipe) id: string) {
    return this.accountingService.void(id);
  }

  @Patch('ledger/:id/unvoid')
  @ApiOperation({ summary: 'Recall (un-void) a ledger entry' })
  unvoid(@Param('id', ParseUUIDPipe) id: string) {
    return this.accountingService.unvoid(id);
  }
}
