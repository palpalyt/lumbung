// Limits that keep every Rupiah amount safely inside a 32-bit Int column (max 2,147,483,647).
// Single prices and quantities are capped in the DTOs; document totals are checked after the
// server computes them, because 10,000 x Rp 100,000,000 alone would overflow the column.
import { BadRequestException } from '@nestjs/common';

export const MAX_PRICE = 100_000_000;
export const MAX_LINE_QUANTITY = 10_000;
export const MAX_DOCUMENT_TOTAL = 2_000_000_000;

export function assertTotalWithinLimit(...totals: number[]) {
  if (totals.some((total) => total > MAX_DOCUMENT_TOTAL)) {
    throw new BadRequestException('Total is too large');
  }
}

/** "Rp 25.000", the same format the web app uses. */
export function formatRupiah(amount: number): string {
  return `Rp ${new Intl.NumberFormat('id-ID').format(amount)}`;
}
