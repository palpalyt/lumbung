// The stock ledger (every movement, newest first) and stock adjustments. An adjustment sets
// the stock to what was counted on the shelf and records the difference as a movement.
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { MovementType, Prisma } from '@prisma/client';
import { AuthUser } from '../common/auth-user';
import { jakartaDayRange } from '../common/jakarta-time';
import { pageArgs, paginated } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { LowStockAlertService } from './low-stock-alert.service';
import { CreateAdjustmentDto, ListMovementsQueryDto } from './stock.dto';

const movementInclude = {
  product: { select: { id: true, name: true, sku: true, unit: true } },
  createdBy: { select: { id: true, name: true } },
  sale: { select: { id: true, number: true } },
  purchaseOrder: { select: { id: true, number: true } },
} satisfies Prisma.StockMovementInclude;

@Injectable()
export class StockService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lowStock: LowStockAlertService,
  ) {}

  async listMovements(user: AuthUser, query: ListMovementsQueryDto) {
    const where: Prisma.StockMovementWhereInput = {
      businessId: user.businessId,
      productId: query.productId,
      type: query.type,
      createdAt: jakartaDayRange(query.from, query.to),
    };
    const [rows, total] = await Promise.all([
      this.prisma.stockMovement.findMany({
        where,
        include: movementInclude,
        // Same timestamp (one sale, several items) keeps insertion order via id.
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...pageArgs(query),
      }),
      this.prisma.stockMovement.count({ where }),
    ]);
    return paginated(rows, total, query);
  }

  async adjust(user: AuthUser, dto: CreateAdjustmentDto) {
    const movement = await this.prisma.$transaction(async (tx) => {
      // Read the stock inside the transaction, so the difference is computed from the latest value.
      const product = await tx.product.findFirst({ where: { id: dto.productId, businessId: user.businessId } });
      if (!product) throw new NotFoundException('Product not found');

      const difference = dto.countedQuantity - product.stock;
      if (difference === 0) throw new BadRequestException('The count matches the stock already; nothing to adjust');

      await tx.product.update({ where: { id: product.id }, data: { stock: dto.countedQuantity } });
      return tx.stockMovement.create({
        data: {
          businessId: user.businessId,
          productId: product.id,
          type: MovementType.ADJUSTMENT,
          quantity: difference,
          stockAfter: dto.countedQuantity,
          reason: dto.reason,
          note: dto.note || null,
          createdById: user.id,
        },
        include: movementInclude,
      });
    });

    // After the commit: the alert reads the new stock, and a failed email can't undo the adjustment.
    await this.lowStock.checkAndAlert(user.businessId, [dto.productId]);
    return movement;
  }
}
