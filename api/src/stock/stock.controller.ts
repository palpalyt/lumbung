// Stock routes: everyone can read the ledger; only the owner adjusts stock.
import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators/auth.decorators';
import { CreateAdjustmentDto, ListMovementsQueryDto } from './stock.dto';
import { StockService } from './stock.service';

@ApiTags('stock')
@ApiBearerAuth()
@Controller('stock')
export class StockController {
  constructor(private readonly stock: StockService) {}

  @Get('movements')
  listMovements(@CurrentUser() user: AuthUser, @Query() query: ListMovementsQueryDto) {
    return this.stock.listMovements(user, query);
  }

  @Roles(Role.OWNER)
  @Post('adjustments')
  adjust(@CurrentUser() user: AuthUser, @Body() dto: CreateAdjustmentDto) {
    return this.stock.adjust(user, dto);
  }
}
