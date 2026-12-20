// Purchase order bodies and the list query. Unlike a sale, the unit cost comes from the owner:
// it is the price the supplier quoted, which the shop can't know any other way.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PurchaseOrderStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { DateRangeQueryDto } from '../common/date-range.dto';
import { MAX_LINE_QUANTITY, MAX_PRICE } from '../common/money';

export class PurchaseOrderLineDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  productId!: string;

  @ApiProperty({ example: 20 })
  @IsInt()
  @Min(1)
  @Max(MAX_LINE_QUANTITY)
  quantity!: number;

  @ApiProperty({ example: 68000, description: 'Whole Rupiah per unit' })
  @IsInt()
  @Min(0)
  @Max(MAX_PRICE)
  unitCost!: number;
}

export class CreatePurchaseOrderDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  supplierId!: string;

  @ApiProperty({ type: [PurchaseOrderLineDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Add at least one product' })
  @ArrayMaxSize(100)
  @ArrayUnique((line: PurchaseOrderLineDto) => line.productId, { message: 'Each product can only appear once' })
  @ValidateNested({ each: true })
  @Type(() => PurchaseOrderLineDto)
  items!: PurchaseOrderLineDto[];

  @ApiPropertyOptional({ example: '2026-12-28', description: 'When the goods should arrive; "" clears it' })
  @IsOptional()
  @ValidateIf((dto: CreatePurchaseOrderDto) => dto.expectedDate !== '')
  @IsDateString({}, { message: 'expectedDate must be a date like 2026-12-28' })
  expectedDate?: string;

  @ApiPropertyOptional({ example: 'Deliver before 10:00, please' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ChangeStatusDto {
  @ApiProperty({ enum: [PurchaseOrderStatus.ORDERED, PurchaseOrderStatus.RECEIVED, PurchaseOrderStatus.CANCELLED] })
  @IsEnum(PurchaseOrderStatus)
  status!: PurchaseOrderStatus;
}

export class ListPurchaseOrdersQueryDto extends DateRangeQueryDto {
  @ApiPropertyOptional({ enum: PurchaseOrderStatus })
  @IsOptional()
  @IsEnum(PurchaseOrderStatus)
  status?: PurchaseOrderStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  supplierId?: string;
}
