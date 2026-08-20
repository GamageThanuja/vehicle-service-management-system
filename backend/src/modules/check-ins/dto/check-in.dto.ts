import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

/** A single tick-box entry on the accessories or damages checklist. */
class ChecklistEntry {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  label!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  present?: boolean;
}

class CheckInPhotoInput {
  @ApiProperty()
  @IsString()
  filePath!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  caption?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  markerX?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  markerY?: number;
}

export class CreateCheckInDto {
  @ApiProperty()
  @IsUUID()
  vehicleId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  workOrderId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  odometer?: number;

  @ApiPropertyOptional({ description: 'Fuel level percentage (0-100)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  fuelLevel?: number;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() spareWheel?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() jack?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() toolKit?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() audioSystem?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() dashCamera?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() floorMats?: boolean;

  @ApiPropertyOptional({
    type: [ChecklistEntry],
    description: 'Accessories added beyond the standard six',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ChecklistEntry)
  extraAccessories?: ChecklistEntry[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  existingDamages?: string;

  @ApiPropertyOptional({ type: [ChecklistEntry], description: 'Structured damage checklist' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ChecklistEntry)
  damageItems?: ChecklistEntry[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Customer name for acknowledgment' })
  @IsOptional()
  @IsString()
  customerName?: string;

  @ApiPropertyOptional({ description: 'Base64 data URL of the signature' })
  @IsOptional()
  @IsString()
  signatureData?: string;

  @ApiPropertyOptional({
    enum: ['SIGNATURE', 'TYPED', 'NOT_PRESENT'],
    description: 'How the customer acknowledged the check-in',
  })
  @IsOptional()
  @IsIn(['SIGNATURE', 'TYPED', 'NOT_PRESENT'])
  acknowledgementMethod?: string;

  @ApiPropertyOptional({ type: [CheckInPhotoInput] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CheckInPhotoInput)
  photos?: CheckInPhotoInput[];
}

export class QueryCheckInsDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  vehicleId?: string;
}
