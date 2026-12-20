// Shapes of the data the API returns. Kept in one file so pages share the same names.
export type Role = 'OWNER' | 'STAFF';
export type Unit = 'pcs' | 'kg' | 'liter' | 'pack' | 'box';
export type PaymentMethod = 'CASH' | 'TRANSFER' | 'QRIS';
export type SaleStatus = 'COMPLETED' | 'VOIDED';
export type PurchaseOrderStatus = 'DRAFT' | 'ORDERED' | 'RECEIVED' | 'CANCELLED';
export type MovementType = 'SALE' | 'SALE_VOID' | 'PURCHASE' | 'ADJUSTMENT';
export type AdjustmentReason = 'DAMAGED' | 'EXPIRED' | 'LOST' | 'COUNT_CORRECTION';
export type StockStatus = 'in' | 'low' | 'out';

export const UNITS: Unit[] = ['pcs', 'kg', 'liter', 'pack', 'box'];
export const PAYMENT_METHODS: PaymentMethod[] = ['CASH', 'TRANSFER', 'QRIS'];
export const ADJUSTMENT_REASONS: AdjustmentReason[] = ['DAMAGED', 'EXPIRED', 'LOST', 'COUNT_CORRECTION'];

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  businessId: string;
  businessName: string;
}

export interface Session {
  accessToken: string;
  user: SessionUser;
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
}

export interface PendingInvite {
  id: string;
  email: string;
  expiresAt: string;
  createdAt: string;
}

export interface Business {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
}
