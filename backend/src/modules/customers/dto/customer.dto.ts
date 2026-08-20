import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsDateString, IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class CreateCustomerDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  firstName!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  lastName!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  phone!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ description: 'NIC or Passport number' })
  @IsOptional()
  @IsString()
  nic?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  taxId?: string;
}

export class UpdateCustomerDto extends PartialType(CreateCustomerDto) {}

export class QueryCustomersDto extends PaginationQueryDto {}

export class CreateCustomerNoteDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  body!: string;
}

export class CreateCommunicationDto {
  @ApiProperty({ example: 'CALL', description: 'CALL, EMAIL, SMS, WHATSAPP, IN_PERSON' })
  @IsString()
  @IsNotEmpty()
  channel!: string;

  @ApiPropertyOptional({ example: 'OUTBOUND', description: 'INBOUND or OUTBOUND' })
  @IsOptional()
  @IsString()
  direction?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subject?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  body!: string;
}

export class CreateReminderDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ description: 'Due date (ISO)' })
  @IsDateString()
  dueDate!: string;
}

export class UpdateReminderStatusDto {
  @ApiProperty({ example: 'DONE', description: 'PENDING, DONE, DISMISSED' })
  @IsString()
  @IsNotEmpty()
  status!: string;
}
