// Query for the stock ledger and body for a stock adjustment (stock opname).
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AdjustmentReason, MovementType } from '@prisma/client';
import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { DateRangeQueryDto } from '../common/date-range.dto';
import { MAX_LINE_QUANTITY } from '../common/money';

export class ListMovementsQueryDto extends DateRangeQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  productId?: string;

  @ApiPropertyOptional({ enum: MovementType })
  @IsOptional()
  @IsEnum(MovementType)
  type?: MovementType;
}

export class CreateAdjustmentDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  productId!: string;

  @ApiProperty({ example: 18, description: 'How many you actually counted on the shelf' })
  @IsInt()
  @Min(0)
  @Max(MAX_LINE_QUANTITY)
  countedQuantity!: number;

  @ApiProperty({ enum: AdjustmentReason })
  @IsEnum(AdjustmentReason)
  reason!: AdjustmentReason;

  @ApiPropertyOptional({ example: 'Two bottles leaked' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}
