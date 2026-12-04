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

// Visit statuses - must match VISIT_STATUS in src/utils/constants.js on the backend
export const VISIT_STATUS_LABELS = {
  planned: 'Planned',
  checked_in: 'Checked In',
  completed: 'Completed',
  skipped: 'Skipped',
  missed: 'Missed',
};

export const VISIT_STATUS_COLORS = {
  planned: 'secondary',
  checked_in: 'primary',
  completed: 'success',
  skipped: 'warning',
  missed: 'danger',
};

// Visit outcomes (recorded at check-out) - must match VISIT_OUTCOME on the backend
export const VISIT_OUTCOME_LABELS = {
  order_taken: 'Order Taken',
  no_order_stock_ok: 'No Order (Stock OK)',
  no_order_price: 'No Order (Price)',
  shop_closed: 'Shop Closed',
  owner_absent: 'Owner Absent',
  follow_up: 'Follow Up',
  other: 'Other',
  auto_closed: 'Auto-closed',
};

// One colour per outcome, reused for both the details table badges and the map marker/polyline
// colouring (colorBy="outcome") - a visit with no outcome yet (still planned/checked-in) falls
// back to its VISIT_STATUS_COLORS entry instead of appearing here.
export const VISIT_OUTCOME_COLORS = {
  order_taken: '#198754',
  no_order_stock_ok: '#6c757d',
  no_order_price: '#fd7e14',
  shop_closed: '#dc3545',
  owner_absent: '#dc3545',
  follow_up: '#0dcaf0',
  other: '#6f42c1',
  auto_closed: '#adb5bd',
};

// A plan/visit's rep-colour is keyed by userId (not status) everywhere Call Plan shows more
// than one rep at once - the week planner calendar and the Phase 4 live map board - so the
// same rep reads as the same colour across both. Cycles deterministically; colorblind-friendly.
export const CALL_PLAN_REP_COLOR_PALETTE = ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948', '#b07aa1', '#ff9da7', '#9c755f', '#bab0ac'];
export const callPlanRepColor = (userId) => CALL_PLAN_REP_COLOR_PALETTE[userId % CALL_PLAN_REP_COLOR_PALETTE.length];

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
