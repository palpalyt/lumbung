// Request bodies and list query for products. Prices and quantities are capped so every
// amount fits safely in the database's 32-bit Int columns (see common/money.ts).
import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Unit } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { MAX_LINE_QUANTITY, MAX_PRICE } from '../common/money';
import { PaginationQueryDto } from '../common/pagination';

// Query strings are text, and Boolean('false') is true, so we compare explicitly.
const toBoolean = ({ value }: { value: unknown }) => value === true || value === 'true';

export class CreateProductDto {
  @ApiProperty({ example: 'Beras Pandan Wangi 5kg' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ example: 'SEM-4K9ZQ', description: 'Leave empty to generate one' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  @Matches(/^$|^[A-Za-z0-9-]+$/, { message: 'sku may only contain letters, numbers and dashes' })
  sku?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  categoryId!: string;

  @ApiProperty({ enum: Unit })
  @IsEnum(Unit)
  unit!: Unit;

  @ApiProperty({ example: 68000, description: 'Whole Rupiah' })
  @IsInt()
  @Min(0)
  @Max(MAX_PRICE)
  costPrice!: number;

  @ApiProperty({ example: 75000, description: 'Whole Rupiah' })
  @IsInt()
  @Min(0)
  @Max(MAX_PRICE)
  sellPrice!: number;

  @ApiProperty({ example: 40, description: 'Opening stock; later changes go through sales, POs or adjustments' })
  @IsInt()
  @Min(0)
  @Max(MAX_LINE_QUANTITY)
  stock!: number;

  @ApiProperty({ example: 10 })
  @IsInt()
  @Min(0)
  @Max(MAX_LINE_QUANTITY)
  minStock!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
}

// Stock is left out on purpose: after creation it only changes through sales, purchase
// orders and adjustments, so every change lands in the stock ledger.
export class UpdateProductDto extends PartialType(OmitType(CreateProductDto, ['stock'] as const)) {
  @ApiPropertyOptional({ description: 'false brings an archived product back' })
  @IsOptional()
  @IsBoolean()
  archived?: boolean;
}

export class ListProductsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Name or SKU' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiPropertyOptional({ enum: ['in', 'low', 'out'] })
  @IsOptional()
  @IsIn(['in', 'low', 'out'])
  stockStatus?: 'in' | 'low' | 'out';

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  archived = false;

  @ApiPropertyOptional({ enum: ['name', 'stock', 'price', 'newest'], default: 'name' })
  @IsOptional()
  @IsIn(['name', 'stock', 'price', 'newest'])
  sort: 'name' | 'stock' | 'price' | 'newest' = 'name';
}
