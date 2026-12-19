export type UserRole = 'admin' | 'worker' | 'client';

export const PRIMARY_ADMIN_EMAIL = 'bhavani15259@gmail.com';
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const DEFAULT_APPROVAL_THRESHOLD = 50000;
export const DEFAULT_GST_RATE = 18;

export function displayRoleLabel(role: UserRole): string {
  if (role === 'admin') return 'Admin';
  if (role === 'worker') return 'Worker';
  return 'User';
}

export type ProductCategory =
  | 'Laptops'
  | 'Audio'
  | 'Wearables'
  | 'Smartphones'
  | 'Cameras'
  | 'Accessories';

export const PRODUCT_CATEGORIES: { name: ProductCategory; icon: string }[] = [
  { name: 'Laptops', icon: 'laptop_mac' },
  { name: 'Audio', icon: 'headphones' },
  { name: 'Wearables', icon: 'watch' },
  { name: 'Smartphones', icon: 'smartphone' },
  { name: 'Cameras', icon: 'photo_camera' },
  { name: 'Accessories', icon: 'cable' },
];

export type DateRangeFilter = 'today' | '7d' | '30d' | 'all';

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  price: number; // Selling price (incl. GST)
  cost: number; // Unit cost (ex-GST)
  stock: number;
  imageUrl: string;
  description: string;
  status: 'active' | 'archived';
}

export interface Customer {
  id: string;
  type: 'retail' | 'business';
  name: string;
  email: string;
  phone: string;
  businessName: string;
  gstin: string;
  address: string;
  paymentTerms: string;
  createdBy?: string;
}

export interface OrderLine {
  productId: string;
  name: string;
  qty: number;
  unitPrice: number;
  unitCost: number;
  returnedQty?: number;
  category?: ProductCategory;
}

export type OrderStatus = 'pending_approval' | 'approved' | 'rejected' | 'returned';

export interface Order {
  id: string;
  invoiceNo: string;
  customerId: string;
  createdBy: string;
  lines: OrderLine[];
  subtotal: number; // ex-GST
  gstIncluded: number;
  total: number; // incl. GST
  paymentTerms: string;
  paymentStatus: 'paid' | 'unpaid';
  status: OrderStatus;
  dueDate: string;
  createdAt: string;
  // Denormalized snapshot for fast display and invoices
  customerName?: string;
  customerEmail?: string;
  customerType?: 'retail' | 'business';
  customerGstin?: string;
  customerAddress?: string;
  customerPhone?: string;
  requestedByName?: string;
  decisionNote?: string;
}

export type ReturnReason =
  | 'Defective hardware'
  | 'Wrong model'
  | 'Damaged packaging'
  | 'Changed mind';

export const RETURN_REASONS: ReturnReason[] = [
  'Defective hardware',
  'Wrong model',
  'Damaged packaging',
  'Changed mind',
];

export interface CreditNoteLine {
  productId: string;
  name: string;
  qty: number;
  unitPrice: number;
  amount: number;
}

export interface CreditNote {
  id: string;
  invoiceNo: string;
  lines: CreditNoteLine[];
  reason: ReturnReason;
  amount: number;
  restocked: boolean;
  createdAt: string;
  orderId?: string;
  processedBy?: string;
}

export interface StockMovement {
  id: string;
  productId: string;
  change: number;
  reason: string;
  requestedBy: string;
  approvedBy: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  productName?: string;
  requestedByName?: string;
}

export interface Approval {
  id: string;
  type: 'order' | 'stock';
  refId: string;
  amount: number;
  requestedBy: string;
  status: 'pending' | 'approved' | 'rejected';
  decidedBy: string;
  decidedAt: string;
  decisionNote?: string;
  summaryTitle?: string;
  summaryDetail?: string;
  requestedByName?: string;
  createdAt?: string;
}

export interface ActivityLog {
  id: string;
  who: string;
  action: string;
  details: string;
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  status: 'active' | 'disabled';
  assignedRegion: string;
  createdAt: string;
}

export interface PreAuthorizedWorker {
  email: string;
  role: 'worker';
  assignedRegion: string;
  addedBy: string;
  createdAt: string;
}

export interface ShopSettings {
  shopName: string;
  address: string;
  gstRate: number;
  ownerName?: string;
  ownerEmail: string;
  gstin?: string;
  approvalThreshold: number;
  spreadsheetId?: string;
  lastSyncedAt?: string;
}

export interface CartItem {
  productId: string;
  qty: number;
}
