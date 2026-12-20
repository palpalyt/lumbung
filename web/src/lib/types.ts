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

export interface Category {
  id: string;
  name: string;
  productCount: number;
}

/** costPrice is missing for STAFF: the API never sends it to them. */
export interface ProductListItem {
  id: string;
  name: string;
  sku: string;
  unit: Unit;
  costPrice?: number;
  sellPrice: number;
  stock: number;
  minStock: number;
  archivedAt: string | null;
  createdAt: string;
  category: { id: string; name: string };
  thumbnail: string | null;
  stockStatus: StockStatus;
}

export interface ProductImage {
  id: string;
  filename: string;
  position: number;
}

export interface ProductDetail extends Omit<ProductListItem, 'thumbnail'> {
  description: string | null;
  images: ProductImage[];
  updatedAt: string;
}
