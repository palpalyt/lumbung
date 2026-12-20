// The purchase order status machine, written as a table so the allowed moves are easy to read:
//   DRAFT -> ORDERED -> RECEIVED
//   DRAFT | ORDERED -> CANCELLED
// RECEIVED and CANCELLED are final. Any other move is a 400.
import { BadRequestException } from '@nestjs/common';
import { PurchaseOrderStatus } from '@prisma/client';

const { DRAFT, ORDERED, RECEIVED, CANCELLED } = PurchaseOrderStatus;

export const ALLOWED_TRANSITIONS: Record<PurchaseOrderStatus, PurchaseOrderStatus[]> = {
  [DRAFT]: [ORDERED, CANCELLED],
  [ORDERED]: [RECEIVED, CANCELLED],
  [RECEIVED]: [],
  [CANCELLED]: [],
};

export function canTransition(from: PurchaseOrderStatus, to: PurchaseOrderStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertTransition(from: PurchaseOrderStatus, to: PurchaseOrderStatus): void {
  if (!canTransition(from, to)) {
    throw new BadRequestException(`A ${from.toLowerCase()} purchase order cannot be marked ${to.toLowerCase()}`);
  }
}
