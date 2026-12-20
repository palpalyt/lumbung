// Supplier fields and the supplier list query. Optional fields accept "" to clear them.
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { PaginationQueryDto, toBoolean } from '../common/pagination';

export class CreateSupplierDto {
  @ApiProperty({ example: 'CV Beras Makmur' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ example: 'Pak Hendra' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  contactName?: string;

  @ApiPropertyOptional({ example: 'order@berasmakmur.id', description: 'Purchase orders are emailed here' })
  @IsOptional()
  @ValidateIf((dto: CreateSupplierDto) => dto.email !== '')
  @IsEmail({}, { message: 'Enter a valid email address' })
  @MaxLength(120)
  email?: string;

  @ApiPropertyOptional({ example: '0812-3456-7890' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string;
}

export class UpdateSupplierDto extends PartialType(CreateSupplierDto) {
  @ApiPropertyOptional({ description: 'false brings an archived supplier back' })
  @IsOptional()
  @IsBoolean()
  archived?: boolean;
}

export class ListSuppliersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Name, contact person or email' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ description: 'true lists archived suppliers instead' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  archived = false;
}
