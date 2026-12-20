// Exports LowStockAlertService so the sales module can trigger alerts after a sale.
import { Module } from '@nestjs/common';
import { LowStockAlertService } from './low-stock-alert.service';
import { StockController } from './stock.controller';
import { StockService } from './stock.service';

@Module({
  controllers: [StockController],
  providers: [StockService, LowStockAlertService],
  exports: [LowStockAlertService],
})
export class StockModule {}
