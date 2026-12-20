// Optional from/to date filters shared by the sales, purchase order and stock movement lists.
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, Matches } from 'class-validator';
import { PaginationQueryDto } from './pagination';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class DateRangeQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @Matches(DATE, { message: 'from must be a date like 2026-12-01' })
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @Matches(DATE, { message: 'to must be a date like 2026-12-31' })
  to?: string;
}
