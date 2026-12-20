import { SaleStatus } from '@prisma/client';
import { countedSalesWhere, dailySeries, inventoryValue, periodStarts, summarize, topProducts } from './dashboard-math';

describe('dashboard math', () => {
  it('only counts completed sales', () => {
    expect(countedSalesWhere('shop-1')).toEqual({ businessId: 'shop-1', status: SaleStatus.COMPLETED });
    const since = new Date('2026-12-01T00:00:00Z');
    expect(countedSalesWhere('shop-1', since)).toMatchObject({ createdAt: { gte: since } });
  });

  it('summarizes revenue, gross profit, count and average', () => {
    expect(
      summarize([
        { total: 100_000, totalCost: 80_000 },
        { total: 50_000, totalCost: 45_000 },
        { total: 25_000, totalCost: 20_000 },
      ]),
    ).toEqual({ revenue: 175_000, profit: 30_000, salesCount: 3, averageSale: 58_333 });
    expect(summarize([])).toEqual({ revenue: 0, profit: 0, salesCount: 0, averageSale: 0 });
  });

  it('adds sums beyond the 32-bit Int limit without overflowing', () => {
    const big = Array.from({ length: 3 }, () => ({ total: 2_000_000_000, totalCost: 1_000_000_000 }));
    expect(summarize(big)).toMatchObject({ revenue: 6_000_000_000, profit: 3_000_000_000 });
  });

  it('computes period starts in Jakarta days', () => {
    // 01:00 WIB on 21 December is still 20 December in UTC.
    const starts = periodStarts(new Date('2026-12-20T18:00:00Z'));
    expect(starts.today.toISOString()).toBe('2026-12-20T17:00:00.000Z');
    expect(starts.week.toISOString()).toBe('2026-12-14T17:00:00.000Z');
    expect(starts.month.toISOString()).toBe('2026-11-21T17:00:00.000Z');
  });

  it('builds a zero-filled daily series in Jakarta days', () => {
    const now = new Date('2026-12-21T05:00:00Z');
    const series = dailySeries(
      [
        { total: 10_000, totalCost: 7_000, createdAt: new Date('2026-12-20T18:30:00Z') }, // 21 Dec 01:30 WIB
        { total: 5_000, totalCost: 4_000, createdAt: new Date('2026-12-21T04:00:00Z') },
        { total: 9_000, totalCost: 1_000, createdAt: new Date('2026-12-19T10:00:00Z') },
        { total: 1, totalCost: 0, createdAt: new Date('2026-11-01T10:00:00Z') }, // outside the window
      ],
      3,
      now,
    );
    expect(series).toEqual([
      { date: '2026-12-19', revenue: 9_000, profit: 8_000 },
      { date: '2026-12-20', revenue: 0, profit: 0 },
      { date: '2026-12-21', revenue: 15_000, profit: 4_000 },
    ]);
  });

  it('ranks products by quantity and by profit using the cost snapshot', () => {
    const { byQuantity, byProfit } = topProducts(
      [
        { productId: 'telur', productName: 'Telur', quantity: 10, subtotal: 280_000, unitCost: 26_000 },
        { productId: 'beras', productName: 'Beras', quantity: 2, subtotal: 150_000, unitCost: 50_000 },
        { productId: 'telur', productName: 'Telur', quantity: 5, subtotal: 140_000, unitCost: 27_000 },
      ],
      1,
    );
    expect(byQuantity).toEqual([{ productId: 'telur', name: 'Telur', quantity: 15, profit: 20_000 + 5_000 }]);
    expect(byProfit).toEqual([{ productId: 'beras', name: 'Beras', quantity: 2, profit: 50_000 }]);
  });

  it('values the inventory at cost and ignores negative stock', () => {
    expect(inventoryValue([{ stock: 10, costPrice: 68_000 }, { stock: 0, costPrice: 1 }, { stock: -2, costPrice: 5 }])).toBe(680_000);
  });
});
