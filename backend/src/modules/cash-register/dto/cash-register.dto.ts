import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CashMovementType } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class OpenSessionDto {
  @ApiProperty({ description: 'Opening cash float in the drawer' })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  openingFloat!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CashMovementDto {
  @ApiProperty({ enum: CashMovementType })
  @IsEnum(CashMovementType)
  type!: CashMovementType;

  @ApiProperty({ minimum: 0.01 })
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  amount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class CloseSessionDto {
  @ApiProperty({ description: 'Physically counted cash at close' })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  countedAmount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class QueryCashSessionsDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Restrict to a single branch' })
  @IsOptional()
  @IsUUID()
  branchId?: string;
}
