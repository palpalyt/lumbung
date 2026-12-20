// "out" when nothing is left, "low" at or below the product's minimum, otherwise "in".
export type StockStatus = 'in' | 'low' | 'out';

export function stockStatus(stock: number, minStock: number): StockStatus {
  if (stock <= 0) return 'out';
  if (stock <= minStock) return 'low';
  return 'in';
}
