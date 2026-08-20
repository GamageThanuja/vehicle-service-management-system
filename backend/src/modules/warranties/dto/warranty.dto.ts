import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { WarrantyType } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class CreateWarrantyDto {
  @ApiProperty({ enum: WarrantyType })
  @IsEnum(WarrantyType)
  type!: WarrantyType;

  @ApiProperty()
  @IsUUID()
  customerId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  vehicleId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  workOrderId?: string;

  @ApiProperty({ example: '12-month service warranty on brake replacement' })
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiPropertyOptional({ description: 'Defaults to now' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiProperty({ description: 'Warranty expiry date' })
  @IsDateString()
  expiryDate!: string;
}

export class ClaimWarrantyDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  claimNotes!: string;
}

export class QueryWarrantiesDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  customerId?: string;
}
