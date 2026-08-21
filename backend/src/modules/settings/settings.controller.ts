import { Body, Controller, Delete, Get, Param, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import {
  CompanySettingsDto,
  InvoiceSettingsDto,
  PreferencesSettingsDto,
  PrintingSettingsDto,
  SettingGroup,
} from './dto/setting.dto';
import { SettingsService } from './settings.service';

const ADMIN_ROLES = [Role.SUPER_ADMIN, Role.BRANCH_MANAGER];

@ApiTags('settings')
@ApiBearerAuth()
// Reads are open to every signed-in user — the POS needs the receipt profile and the invoice
// screen needs company details. Writes are admin-only, enforced per method below.
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @ApiOperation({ summary: 'All settings groups, with defaults filled in' })
  findAll() {
    return this.settings.findAll();
  }

  @Get('company')
  @ApiOperation({ summary: 'Company / branding details used on printed documents' })
  company() {
    return this.settings.findOne(SettingGroup.COMPANY);
  }

  @Get('invoice')
  @ApiOperation({ summary: 'Invoice document settings' })
  invoice() {
    return this.settings.findOne(SettingGroup.INVOICE);
  }

  @Get('printing')
  @ApiOperation({ summary: 'Invoice and receipt print profiles' })
  printing() {
    return this.settings.findOne(SettingGroup.PRINTING);
  }

  @Get('preferences')
  @ApiOperation({ summary: 'General display preferences' })
  preferences() {
    return this.settings.findOne(SettingGroup.PREFERENCES);
  }

  @Patch('company')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Update company / branding details' })
  updateCompany(@Body() dto: CompanySettingsDto, @CurrentUser() user: AuthUser) {
    return this.settings.update(SettingGroup.COMPANY, dto, user.id);
  }

  @Patch('invoice')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Update invoice document settings' })
  updateInvoice(@Body() dto: InvoiceSettingsDto, @CurrentUser() user: AuthUser) {
    return this.settings.update(SettingGroup.INVOICE, dto, user.id);
  }

  @Patch('printing')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Update invoice and receipt print profiles' })
  updatePrinting(@Body() dto: PrintingSettingsDto, @CurrentUser() user: AuthUser) {
    return this.settings.update(SettingGroup.PRINTING, dto, user.id);
  }

  @Patch('preferences')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Update general display preferences' })
  updatePreferences(@Body() dto: PreferencesSettingsDto, @CurrentUser() user: AuthUser) {
    return this.settings.update(SettingGroup.PREFERENCES, dto, user.id);
  }

  @Delete(':group')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Reset one group back to the shipped defaults' })
  reset(@Param('group') group: SettingGroup) {
    return this.settings.reset(group);
  }
}
