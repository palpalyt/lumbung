// The dashboard's numbers, as plain functions with no database access, so they can be unit
// tested with hand-made data. Sums are plain JavaScript numbers (safe up to 9 quadrillion), so
// revenue over many months never hits the 32-bit limit of the Int columns.
import { Prisma, SaleStatus } from '@prisma/client';
import { DAY_MS, jakartaDateKey, startOfJakartaDay } from '../common/jakarta-time';

/**
 * THE rule for every revenue and profit number: only COMPLETED sales count. A voided sale
 * was given back (money returned, goods back on the shelf), so it is not revenue. Every
 * dashboard query builds its filter here, so the rule can't be forgotten in one place.
 */
export function countedSalesWhere(businessId: string, since?: Date): Prisma.SaleWhereInput {
  return { businessId, status: SaleStatus.COMPLETED, ...(since ? { createdAt: { gte: since } } : {}) };
}

export interface SaleTotals {
  total: number;
  totalCost: number;
  createdAt: Date;
}

export interface PeriodSummary {
  revenue: number;
  /** Gross profit: revenue minus what the sold goods cost us. */
  profit: number;
  salesCount: number;
  averageSale: number;
}

export function summarize(sales: Pick<SaleTotals, 'total' | 'totalCost'>[]): PeriodSummary {
  const revenue = sales.reduce((sum, s) => sum + s.total, 0);
  const cost = sales.reduce((sum, s) => sum + s.totalCost, 0);
  return {
    revenue,
    profit: revenue - cost,
    salesCount: sales.length,
    averageSale: sales.length ? Math.round(revenue / sales.length) : 0,
  };
}

/** The start of "today", "the last 7 days" and "the last 30 days", in Jakarta days. */
export function periodStarts(now: Date) {
  const today = startOfJakartaDay(now);
  return { today, week: new Date(today.getTime() - 6 * DAY_MS), month: new Date(today.getTime() - 29 * DAY_MS) };
}

export interface DailyPoint {
  date: string;
  revenue: number;
  profit: number;
}

/** One point per Jakarta day for the last `days` days, with 0 on days without sales. */
export function dailySeries(sales: SaleTotals[], days: number, now: Date): DailyPoint[] {
  const firstDay = startOfJakartaDay(now).getTime() - (days - 1) * DAY_MS;
  const points = new Map<string, DailyPoint>();
  for (let i = 0; i < days; i++) {
    const key = jakartaDateKey(new Date(firstDay + i * DAY_MS));
    points.set(key, { date: `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6)}`, revenue: 0, profit: 0 });
  }
  for (const sale of sales) {
    const point = points.get(jakartaDateKey(sale.createdAt));
    if (!point) continue;
    point.revenue += sale.total;
    point.profit += sale.total - sale.totalCost;
  }
  return [...points.values()];
}

export interface SoldItem {
  productId: string;
  productName: string;
  quantity: number;
  subtotal: number;
  unitCost: number;
}

export interface ProductPerformance {
  productId: string;
  name: string;
  quantity: number;
  profit: number;
}

/** Top products by quantity sold and by profit made. Profit uses each sale's cost snapshot. */
export function topProducts(items: SoldItem[], limit = 5) {
  const byProduct = new Map<string, ProductPerformance>();
  for (const item of items) {
    const row = byProduct.get(item.productId) ?? { productId: item.productId, name: item.productName, quantity: 0, profit: 0 };
    row.quantity += item.quantity;
    row.profit += item.subtotal - item.quantity * item.unitCost;
    byProduct.set(item.productId, row);
  }
  const rows = [...byProduct.values()];
  return {
    byQuantity: [...rows].sort((a, b) => b.quantity - a.quantity).slice(0, limit),
    byProfit: [...rows].sort((a, b) => b.profit - a.profit).slice(0, limit),
  };
}

/** What the stock on the shelves cost us: the sum of stock x cost price. */
export function inventoryValue(products: { stock: number; costPrice: number }[]): number {
  return products.reduce((sum, p) => sum + Math.max(p.stock, 0) * p.costPrice, 0);
}
