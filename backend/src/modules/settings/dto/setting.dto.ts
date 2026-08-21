import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsHexColor,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

/** The settings groups. Each is one `Setting` row keyed by this value. */
export enum SettingGroup {
  COMPANY = 'company',
  INVOICE = 'invoice',
  PRINTING = 'printing',
  PREFERENCES = 'preferences',
}

export enum PaperSize {
  A4 = 'A4',
  LETTER = 'LETTER',
  LEGAL = 'LEGAL',
}

export enum PageOrientation {
  PORTRAIT = 'portrait',
  LANDSCAPE = 'landscape',
}

/** Thermal roll widths, in millimetres. */
export enum ReceiptWidth {
  MM58 = '58',
  MM80 = '80',
}

export enum DateFormat {
  DMY = 'DD/MM/YYYY',
  MDY = 'MM/DD/YYYY',
  ISO = 'YYYY-MM-DD',
}

// ------------------------------------------------------------------ company

export class CompanySettingsDto {
  @ApiPropertyOptional({ description: 'Trading name shown on documents' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ description: 'Registered legal name, if different' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  legalName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  addressLine1?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  addressLine2?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  postalCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  fax?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  website?: string;

  @ApiPropertyOptional({ description: 'VAT / TIN number printed on invoices' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  taxId?: string;

  @ApiPropertyOptional({ description: 'Business registration number' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  registrationNo?: string;

  @ApiPropertyOptional({
    description: 'Logo as a data URL (PNG or JPEG). Embedded directly into generated PDFs.',
  })
  @IsOptional()
  @IsString()
  // pdfmake only embeds PNG/JPEG, and the string is inlined into every PDF — so both the
  // format and the size are checked here rather than at render time.
  @Matches(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/, {
    message: 'Logo must be a PNG or JPEG data URL',
  })
  @MaxLength(700_000, { message: 'Logo is too large — use an image under about 500KB' })
  logoDataUrl?: string;
}

// ------------------------------------------------------------------ invoice

export class BankDetailsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  bankName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  accountName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  accountNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  branch?: string;
}

export class InvoiceSettingsDto {
  @ApiPropertyOptional({
    description: 'Header band colour on the printed invoice',
    default: '#0F766E',
  })
  @IsOptional()
  @IsHexColor()
  accentColor?: string;

  @ApiPropertyOptional({
    description: 'Tax rate pre-filled on new invoices',
    minimum: 0,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  defaultTaxRate?: number;

  @ApiPropertyOptional({ description: 'Days until an invoice falls due', minimum: 0, maximum: 365 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  dueDays?: number;

  @ApiPropertyOptional({ description: 'Who cheques should be made payable to' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  payableTo?: string;

  @ApiPropertyOptional({ description: 'Closing line, e.g. "Thank you for your business!"' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  thankYouMessage?: string;

  @ApiPropertyOptional({
    description: 'Numbered terms printed under "Notes & Terms"',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  @ArrayMaxSize(10)
  footerNotes?: string[];

  @ApiPropertyOptional({ description: 'Print the vehicle panel (year, make, model, mileage)' })
  @IsOptional()
  @IsBoolean()
  showVehicleInfo?: boolean;

  @ApiPropertyOptional({ description: 'Print the amount-paid / balance-due summary' })
  @IsOptional()
  @IsBoolean()
  showPaymentSummary?: boolean;

  @ApiPropertyOptional({ description: 'Print the bank details block' })
  @IsOptional()
  @IsBoolean()
  showBankDetails?: boolean;

  @ApiPropertyOptional({ type: BankDetailsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => BankDetailsDto)
  bankDetails?: BankDetailsDto;
}

// ----------------------------------------------------------------- printing

export class InvoicePrintProfileDto {
  @ApiPropertyOptional({ enum: PaperSize })
  @IsOptional()
  @IsEnum(PaperSize)
  paperSize?: PaperSize;

  @ApiPropertyOptional({ enum: PageOrientation })
  @IsOptional()
  @IsEnum(PageOrientation)
  orientation?: PageOrientation;

  @ApiPropertyOptional({ description: 'Page margin in millimetres', minimum: 0, maximum: 40 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(40)
  marginMm?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  copies?: number;

  @ApiPropertyOptional({
    description:
      'Label only — the browser cannot pick a printer, so this records which one staff should choose',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  printerName?: string;

  @ApiPropertyOptional({ description: 'Open the print dialog straight after the PDF is generated' })
  @IsOptional()
  @IsBoolean()
  autoPrint?: boolean;
}

export class ReceiptPrintProfileDto {
  @ApiPropertyOptional({ enum: ReceiptWidth, description: 'Thermal roll width in mm' })
  @IsOptional()
  @IsEnum(ReceiptWidth)
  paperWidth?: ReceiptWidth;

  @ApiPropertyOptional({ minimum: 1, maximum: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  copies?: number;

  @ApiPropertyOptional({ description: 'Label only — see the invoice profile note' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  printerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoPrint?: boolean;

  @ApiPropertyOptional({ description: 'Extra line above the receipt body' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  headerText?: string;

  @ApiPropertyOptional({ description: 'Extra line below the receipt body' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  footerText?: string;

  @ApiPropertyOptional({ description: 'Print the branch phone number on the receipt' })
  @IsOptional()
  @IsBoolean()
  showPhone?: boolean;
}

export class PrintingSettingsDto {
  @ApiPropertyOptional({ type: InvoicePrintProfileDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => InvoicePrintProfileDto)
  invoice?: InvoicePrintProfileDto;

  @ApiPropertyOptional({ type: ReceiptPrintProfileDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ReceiptPrintProfileDto)
  receipt?: ReceiptPrintProfileDto;
}

// -------------------------------------------------------------- preferences

export class PreferencesSettingsDto {
  @ApiPropertyOptional({ enum: DateFormat })
  @IsOptional()
  @IsEnum(DateFormat)
  dateFormat?: DateFormat;

  @ApiPropertyOptional({ description: 'Symbol shown before amounts', default: 'Rs' })
  @IsOptional()
  @IsString()
  @MaxLength(8)
  currencySymbol?: string;

  @ApiPropertyOptional({ description: 'Rows per page in list screens', minimum: 5, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(100)
  defaultPageSize?: number;

  @ApiPropertyOptional({ description: 'Reorder level applied to new inventory items' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000)
  defaultReorderLevel?: number;
}

/** Everything the settings page reads in one request. */
export class AllSettingsDto {
  @ApiProperty({ type: CompanySettingsDto })
  company!: CompanySettingsDto;

  @ApiProperty({ type: InvoiceSettingsDto })
  invoice!: InvoiceSettingsDto;

  @ApiProperty({ type: PrintingSettingsDto })
  printing!: PrintingSettingsDto;

  @ApiProperty({ type: PreferencesSettingsDto })
  preferences!: PreferencesSettingsDto;
}
