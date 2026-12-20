// Request body for a sale and the sales list query. The client only sends WHAT was sold and
// HOW MANY; prices, totals and costs are looked up and computed by the server.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentMethod, SaleStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { DateRangeQueryDto } from '../common/date-range.dto';
import { MAX_LINE_QUANTITY } from '../common/money';

export class SaleLineDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  productId!: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  @Max(MAX_LINE_QUANTITY)
  quantity!: number;
}

export class CreateSaleDto {
  @ApiProperty({ type: [SaleLineDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Add at least one product' })
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SaleLineDto)
  items!: SaleLineDto[];

  @ApiProperty({ enum: PaymentMethod })
  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @ApiPropertyOptional({ example: 'Bu Siti' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  customerName?: string;
}

export class ListSalesQueryDto extends DateRangeQueryDto {
  @ApiPropertyOptional({ description: 'Sale number or customer name' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ enum: SaleStatus })
  @IsOptional()
  @IsEnum(SaleStatus)
  status?: SaleStatus;

  @ApiPropertyOptional({ enum: PaymentMethod })
  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  createdById?: string;
}
