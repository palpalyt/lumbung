// Builds an SKU when the owner leaves it empty: 3 letters of the category + 5 random base36
// characters, for example "SEM-4K9ZQ". The products service retries if it happens to collide.
import { randomInt } from 'node:crypto';

const BASE36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function generateSku(categoryName: string): string {
  const prefix = categoryName.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3).padEnd(3, 'X');
  const suffix = Array.from({ length: 5 }, () => BASE36[randomInt(36)]).join('');
  return `${prefix}-${suffix}`;
}
