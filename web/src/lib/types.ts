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

export interface SaleListItem {
  id: string;
  number: string;
  status: SaleStatus;
  paymentMethod: PaymentMethod;
  customerName: string | null;
  total: number;
  totalCost?: number;
  createdAt: string;
  createdBy: { id: string; name: string };
  itemCount: number;
}

export interface SaleItem {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  unitCost?: number;
  subtotal: number;
}

export interface SaleDetail extends Omit<SaleListItem, 'itemCount'> {
  items: SaleItem[];
  profit?: number;
  voidedAt: string | null;
  voidedBy: { id: string; name: string } | null;
}

export interface StockMovement {
  id: string;
  type: MovementType;
  quantity: number;
  stockAfter: number;
  reason: AdjustmentReason | null;
  note: string | null;
  createdAt: string;
  product: { id: string; name: string; sku: string; unit: Unit };
  createdBy: { id: string; name: string };
  sale: { id: string; number: string } | null;
  purchaseOrder: { id: string; number: string } | null;
}

export interface Supplier {
  id: string;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  archivedAt: string | null;
  purchaseOrderCount?: number;
}

type UserRef = { id: string; name: string };

export interface PurchaseOrderListItem {
  id: string;
  number: string;
  status: PurchaseOrderStatus;
  expectedDate: string | null;
  totalCost?: number;
  createdAt: string;
  supplier: { id: string; name: string };
  itemCount: number;
  attachmentCount: number;
}

export interface PurchaseOrderItem {
  id: string;
  quantity: number;
  unitCost?: number;
  product: { id: string; name: string; sku: string; unit: Unit; stock: number };
}

export interface Attachment {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
  createdAt: string;
  uploadedBy: UserRef;
}

export interface PurchaseOrderDetail {
  id: string;
  number: string;
  status: PurchaseOrderStatus;
  expectedDate: string | null;
  note: string | null;
  totalCost?: number;
  createdAt: string;
  orderedAt: string | null;
  receivedAt: string | null;
  cancelledAt: string | null;
  supplier: { id: string; name: string; email: string | null; phone: string | null; contactName: string | null };
  items: PurchaseOrderItem[];
  attachments: Attachment[];
  createdBy: UserRef;
  receivedBy: UserRef | null;
}

export interface PeriodSummary {
  revenue: number;
  profit: number;
  salesCount: number;
  averageSale: number;
}

export interface LowStockProduct {
  id: string;
  name: string;
  sku: string;
  unit: Unit;
  stock: number;
  minStock: number;
}

export interface ProductPerformance {
  productId: string;
  name: string;
  quantity: number;
  profit: number;
}

export interface OwnerDashboard {
  periods: { today: PeriodSummary; week: PeriodSummary; month: PeriodSummary };
  chart: { date: string; revenue: number; profit: number }[];
  topProducts: { byQuantity: ProductPerformance[]; byProfit: ProductPerformance[] };
  lowStock: LowStockProduct[];
  inventoryValue: number;
  onboarding: { addProduct: boolean; addSupplier: boolean; inviteStaff: boolean; firstSale: boolean };
}

export interface StaffDashboard {
  mySalesToday: { revenue: number; salesCount: number };
  lowStock: LowStockProduct[];
}
