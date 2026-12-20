// Cost prices reveal the shop's margins, which only the owner may see. Every response that
// contains a cost goes through this function, so STAFF never receive those fields at all
// (hiding them in the UI alone would still leak them in the network tab).
import { Role } from '@prisma/client';

export function hideCosts<T extends object>(role: Role, value: T, costKeys: (keyof T)[]): Partial<T> {
  if (role === Role.OWNER) return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !costKeys.includes(key as keyof T))) as Partial<T>;
}
