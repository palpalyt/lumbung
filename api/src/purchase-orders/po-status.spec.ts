import { BadRequestException } from '@nestjs/common';
import { PurchaseOrderStatus } from '@prisma/client';
import { assertTransition, canTransition } from './po-status';

const { DRAFT, ORDERED, RECEIVED, CANCELLED } = PurchaseOrderStatus;

describe('purchase order status machine', () => {
  it.each([
    [DRAFT, ORDERED],
    [DRAFT, CANCELLED],
    [ORDERED, RECEIVED],
    [ORDERED, CANCELLED],
  ])('allows %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(true);
    expect(() => assertTransition(from, to)).not.toThrow();
  });

  it.each([
    [DRAFT, RECEIVED],
    [DRAFT, DRAFT],
    [ORDERED, DRAFT],
    [RECEIVED, CANCELLED],
    [RECEIVED, ORDERED],
    [CANCELLED, ORDERED],
    [CANCELLED, RECEIVED],
  ])('refuses %s -> %s with a 400', (from, to) => {
    expect(canTransition(from, to)).toBe(false);
    expect(() => assertTransition(from, to)).toThrow(BadRequestException);
  });

  it('explains the refusal in plain words', () => {
    expect(() => assertTransition(RECEIVED, CANCELLED)).toThrow('A received purchase order cannot be marked cancelled');
  });
});
