// Loads what the dashboard needs from the database and hands it to the pure functions in
// dashboard-math.ts. The owner gets money numbers; staff get only their own sales today.
import { Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from '../common/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { countedSalesWhere, dailySeries, inventoryValue, periodStarts, summarize, topProducts } from './dashboard-math';

const LOW_STOCK_LIMIT = 8;

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async owner(user: AuthUser, now = new Date()) {
    const starts = periodStarts(now);
    const monthSales = countedSalesWhere(user.businessId, starts.month);

    const [sales, soldItems, products, lowStock, onboarding] = await Promise.all([
      this.prisma.sale.findMany({ where: monthSales, select: { total: true, totalCost: true, createdAt: true } }),
      this.prisma.saleItem.findMany({
        where: { sale: monthSales },
        select: { productId: true, productName: true, quantity: true, subtotal: true, unitCost: true },
      }),
      this.prisma.product.findMany({ where: { businessId: user.businessId, archivedAt: null }, select: { stock: true, costPrice: true } }),
      this.lowStock(user.businessId),
      this.onboarding(user.businessId),
    ]);

    const since = (start: Date) => sales.filter((s) => s.createdAt >= start);
    return {
      periods: {
        today: summarize(since(starts.today)),
        week: summarize(since(starts.week)),
        month: summarize(sales),
      },
      chart: dailySeries(sales, 30, now),
      topProducts: topProducts(soldItems),
      lowStock,
      inventoryValue: inventoryValue(products),
      onboarding,
    };
  }

  /** The simple view for staff: their own sales today and what is running low. */
  async staff(user: AuthUser, now = new Date()) {
    const [mine, lowStock] = await Promise.all([
      this.prisma.sale.findMany({
        where: { ...countedSalesWhere(user.businessId, periodStarts(now).today), createdById: user.id },
        select: { total: true, totalCost: true },
      }),
      this.lowStock(user.businessId),
    ]);
    const { revenue, salesCount } = summarize(mine);
    return { mySalesToday: { revenue, salesCount }, lowStock };
  }

  private lowStock(businessId: string) {
    return this.prisma.product.findMany({
      where: { businessId, archivedAt: null, stock: { lte: this.prisma.product.fields.minStock } },
      select: { id: true, name: true, sku: true, unit: true, stock: true, minStock: true },
      orderBy: [{ stock: 'asc' }, { name: 'asc' }],
      take: LOW_STOCK_LIMIT,
    });
  }

  /** The owner's first steps. The checklist disappears once all four are done. */
  private async onboarding(businessId: string) {
    const [products, suppliers, staff, invites, sales] = await Promise.all([
      this.prisma.product.count({ where: { businessId } }),
      this.prisma.supplier.count({ where: { businessId } }),
      this.prisma.user.count({ where: { businessId, role: Role.STAFF } }),
      this.prisma.invite.count({ where: { businessId } }),
      this.prisma.sale.count({ where: { businessId } }),
    ]);
    return { addProduct: products > 0, addSupplier: suppliers > 0, inviteStaff: staff + invites > 0, firstSale: sales > 0 };
  }
}
