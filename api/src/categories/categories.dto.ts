// Request bodies and query for categories.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PaginationQueryDto } from '../common/pagination';

export class CategoryDto {
  @ApiProperty({ example: 'Sembako' })
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  name!: string;
}

export class ListCategoriesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  q?: string;
}
