import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LedgerType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class CreateLedgerEntryDto {
  @ApiProperty({ enum: LedgerType })
  @IsEnum(LedgerType)
  type!: LedgerType;

  @ApiProperty({ example: 'Rent' })
  @IsString()
  @IsNotEmpty()
  category!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiProperty({ minimum: 0 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  date?: string;
}

export class QueryLedgerDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: LedgerType })
  @IsOptional()
  @IsEnum(LedgerType)
  type?: LedgerType;
}
