export const ROLES = {
  SUPERADMIN: 'superadmin',
  ADMIN: 'admin',
  MANAGER: 'manager',
  STAFF: 'staff',
  SALE_REP: 'sale_rep',
};

export const ROLE_LABELS = {
  superadmin: 'Super Admin',
  admin: 'Admin',
  manager: 'Manager',
  staff: 'Staff',
  sale_rep: 'Sale Rep',
};

export const COMPANY_STATUS = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
};

export const COMPANY_STATUS_COLORS = {
  active: 'success',
  inactive: 'danger',
};

export const ORDER_STATUS = {
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  SHIPPED: 'shipped',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
};

export const PURCHASE_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  ORDERED: 'ordered',
  PARTIAL: 'partial',
  RECEIVED: 'received',
  CANCELLED: 'cancelled',
};

export const SALES_RETURN_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

export const PURCHASE_RETURN_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

export const STATUS_COLORS = {
  pending: 'warning',
  confirmed: 'info',
  shipped: 'primary',
  delivered: 'success',
  cancelled: 'danger',
  approved: 'info',
  ordered: 'primary',
  partial: 'warning',
  received: 'success',
  completed: 'success',
  unpaid: 'secondary',
  paid: 'success',
  draft: 'secondary',
  submitted: 'warning',
  rejected: 'danger',
  in_progress: 'primary',
};

// Call Plan statuses - must match CALL_PLAN_STATUS in src/utils/constants.js on the backend
export const CALL_PLAN_STATUS = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

export const CALL_PLAN_STATUS_LABELS = {
  draft: 'Draft',
  submitted: 'Submitted',
  approved: 'Approved',
  rejected: 'Rejected',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

// Visit objectives - must match VISIT_OBJECTIVE in src/utils/constants.js on the backend
export const VISIT_OBJECTIVES = [
  { value: 'order', label: 'Order' },
  { value: 'follow_up', label: 'Follow-up' },
  { value: 'new_product', label: 'New Product' },
  { value: 'relationship', label: 'Relationship' },
  { value: 'other', label: 'Other' },
];

// Operating expense categories (Expense Tracker) - must match EXPENSE_CATEGORY in src/utils/constants.js on the backend
export const EXPENSE_CATEGORIES = [
  'Rent',
  'Salaries & Wages',
  'Utilities',
  'Transport & Fuel',
  'Marketing',
  'Office Supplies',
  'Repairs & Maintenance',
  'Bank & Fees',
  'Other',
];

export const ADJUSTMENT_TYPES = {
  ADD: 'add',
  REMOVE: 'remove',
  SET: 'set',
};

export const ADJUSTMENT_TYPE_LABELS = {
  add: 'Add',
  remove: 'Remove',
  set: 'Set',
};

export const INVENTORY_ADJUSTMENT_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

export const INVENTORY_ADJUSTMENT_REASONS = [
  'Physical Count',
  'Damage',
  'Theft',
  'Expiry',
  'Correction',
  'Other',
];

export const CUSTOMER_TYPES = {
  CUSTOMER: 'customer',
  SUPPLIER: 'supplier',
  BOTH: 'both',
};

export const CUSTOMER_TYPE_LABELS = {
  customer: 'Customer',
  supplier: 'Supplier',
  both: 'Both',
};

export const CURRENCIES = {
  USD: 'USD',
  SGD: 'SGD',
  THB: 'THB',
  MMK: 'MMK',
};

export const CURRENCY_SYMBOLS = {
  USD: '$',
  SGD: 'S$',
  THB: '฿',
  MMK: 'MMK',
};

export const CURRENCY_LABELS = {
  USD: 'US Dollar (USD)',
  SGD: 'Singapore Dollar (SGD)',
  THB: 'Thai Baht (THB)',
  MMK: 'Myanmar Kyat (MMK)',
};

export const SUBSCRIPTION_ALERT_DAYS = 10;
