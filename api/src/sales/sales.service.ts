// Point of sale: record a sale, list and read sales, and void one. Recording a sale lowers
// stock and writes the receipt and the stock ledger in ONE transaction: all or nothing.
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { MovementType, Prisma, SaleStatus } from '@prisma/client';
import { AuthUser } from '../common/auth-user';
import { hideCosts } from '../common/hide-costs';
import { formatDocumentNumber, jakartaDateKey, jakartaDayRange, nextSequence } from '../common/jakarta-time';
import { assertTotalWithinLimit } from '../common/money';
import { pageArgs, paginated } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { LowStockAlertService } from '../stock/low-stock-alert.service';
import { CreateSaleDto, ListSalesQueryDto } from './sales.dto';

const saleDetailInclude = {
  items: { orderBy: { id: 'asc' } },
  createdBy: { select: { id: true, name: true } },
  voidedBy: { select: { id: true, name: true } },
} satisfies Prisma.SaleInclude;

type SaleWithDetails = Prisma.SaleGetPayload<{ include: typeof saleDetailInclude }>;

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lowStock: LowStockAlertService,
  ) {}

  async create(user: AuthUser, dto: CreateSaleDto) {
    // The same product added twice becomes one line with the summed quantity.
    const quantities = new Map<string, number>();
    for (const line of dto.items) quantities.set(line.productId, (quantities.get(line.productId) ?? 0) + line.quantity);
    const productIds = [...quantities.keys()];

    const sale = await this.prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({ where: { id: { in: productIds }, businessId: user.businessId, archivedAt: null } });
      if (products.length !== productIds.length) throw new BadRequestException('One of the products is not available any more');

      // Prices come from the database, never from the request. Each line keeps a snapshot of
      // the name, price and cost, so this receipt and its profit stay correct even if the
      // product is renamed or repriced later.
      const lines = products.map((product) => {
        const quantity = quantities.get(product.id)!;
        return {
          product,
          quantity,
          unitPrice: product.sellPrice,
          unitCost: product.costPrice,
          subtotal: quantity * product.sellPrice,
        };
      });
      const total = lines.reduce((sum, line) => sum + line.subtotal, 0);
      const totalCost = lines.reduce((sum, line) => sum + line.quantity * line.unitCost, 0);
      assertTotalWithinLimit(total, totalCost);

      const movements: Prisma.StockMovementCreateManyInput[] = [];
      for (const line of lines) {
        // The heart of the stock rule: "decrease by qty, but only if at least qty is left",
        // checked and written by the database in one statement. If two cashiers sell the last
        // unit at the same time, only one update matches; the other gets count 0 and its whole
        // transaction is rolled back. Reading the stock first and then writing would allow
        // both to pass the check.
        const { count } = await tx.product.updateMany({
          where: { id: line.product.id, stock: { gte: line.quantity } },
          data: { stock: { decrement: line.quantity } },
        });
        const { stock } = await tx.product.findUniqueOrThrow({ where: { id: line.product.id }, select: { stock: true } });
        if (count === 0) {
          throw new BadRequestException(`Not enough stock for ${line.product.name}: only ${stock} ${line.product.unit} left`);
        }
        movements.push({
          businessId: user.businessId,
          productId: line.product.id,
          type: MovementType.SALE,
          quantity: -line.quantity,
          stockAfter: stock,
          createdById: user.id,
        });
      }

      const now = new Date();
      const latest = await tx.sale.findFirst({
        where: { businessId: user.businessId, number: { startsWith: `INV-${jakartaDateKey(now)}-` } },
        orderBy: { number: 'desc' },
        select: { number: true },
      });
      const created = await tx.sale.create({
        data: {
          businessId: user.businessId,
          number: formatDocumentNumber('INV', now, nextSequence(latest?.number)),
          paymentMethod: dto.paymentMethod,
          customerName: dto.customerName || null,
          total,
          totalCost,
          createdById: user.id,
          items: {
            create: lines.map((line) => ({
              productId: line.product.id,
              productName: line.product.name,
              unitPrice: line.unitPrice,
              unitCost: line.unitCost,
              quantity: line.quantity,
              subtotal: line.subtotal,
            })),
          },
        },
      });
      await tx.stockMovement.createMany({ data: movements.map((m) => ({ ...m, saleId: created.id })) });
      return created;
    });

    await this.lowStock.checkAndAlert(user.businessId, productIds);
    return this.findOne(user, sale.id);
  }

  async list(user: AuthUser, query: ListSalesQueryDto) {
    const where: Prisma.SaleWhereInput = {
      businessId: user.businessId,
      status: query.status,
      paymentMethod: query.paymentMethod,
      createdById: query.createdById,
      createdAt: jakartaDayRange(query.from, query.to),
      ...(query.q ? { OR: [{ number: { contains: query.q } }, { customerName: { contains: query.q } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.sale.findMany({
        where,
        include: { createdBy: { select: { id: true, name: true } }, _count: { select: { items: true } } },
        orderBy: { createdAt: 'desc' },
        ...pageArgs(query),
      }),
      this.prisma.sale.count({ where }),
    ]);
    const data = rows.map(({ _count, businessId, ...sale }) => hideCosts(user.role, { ...sale, itemCount: _count.items }, ['totalCost']));
    return paginated(data, total, query);
  }

  async findOne(user: AuthUser, id: string) {
    const sale = await this.prisma.sale.findFirst({ where: { id, businessId: user.businessId }, include: saleDetailInclude });
    if (!sale) throw new NotFoundException('Sale not found');
    return this.present(user, sale);
  }

  /** Owner only. The sale stays on record as VOIDED and every item goes back on the shelf. */
  async void(user: AuthUser, id: string) {
    await this.prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findFirst({ where: { id, businessId: user.businessId }, include: { items: true } });
      if (!sale) throw new NotFoundException('Sale not found');

      // Only flips COMPLETED -> VOIDED, so voiding twice can never return the stock twice.
      const { count } = await tx.sale.updateMany({
        where: { id, status: SaleStatus.COMPLETED },
        data: { status: SaleStatus.VOIDED, voidedAt: new Date(), voidedById: user.id },
      });
      if (count === 0) throw new BadRequestException('This sale is already voided');

      for (const item of sale.items) {
        const product = await tx.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } },
          select: { stock: true },
        });
        await tx.stockMovement.create({
          data: {
            businessId: user.businessId,
            productId: item.productId,
            type: MovementType.SALE_VOID,
            quantity: item.quantity,
            stockAfter: product.stock,
            saleId: id,
            createdById: user.id,
          },
        });
      }
    });
    return this.findOne(user, id);
  }

  private present(user: AuthUser, sale: SaleWithDetails) {
    const { businessId, items, ...rest } = sale;
    const visibleItems = items.map((item) => hideCosts(user.role, item, ['unitCost']));
    return hideCosts(user.role, { ...rest, items: visibleItems, profit: sale.total - sale.totalCost }, ['totalCost', 'profit']);
  }
}
