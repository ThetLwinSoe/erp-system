module.exports = {
  // User roles
  ROLES: {
    SUPERADMIN: 'superadmin',
    ADMIN: 'admin',
    MANAGER: 'manager',
    STAFF: 'staff',
    SALE_REP: 'sale_rep',
  },

  // Company statuses
  COMPANY_STATUS: {
    ACTIVE: 'active',
    INACTIVE: 'inactive',
  },

  // Supported currencies
  CURRENCIES: {
    USD: 'USD',
    SGD: 'SGD',
    THB: 'THB',
    MMK: 'MMK',
  },

  // Order statuses
  ORDER_STATUS: {
    PENDING: 'pending',
    CONFIRMED: 'confirmed',
    SHIPPED: 'shipped',
    DELIVERED: 'delivered',
    CANCELLED: 'cancelled',
  },

  // Purchase order statuses
  PURCHASE_STATUS: {
    PENDING: 'pending',
    APPROVED: 'approved',
    ORDERED: 'ordered',
    PARTIAL: 'partial',
    RECEIVED: 'received',
    CANCELLED: 'cancelled',
  },

  // Sales return statuses
  SALES_RETURN_STATUS: {
    PENDING: 'pending',
    APPROVED: 'approved',
    COMPLETED: 'completed',
    CANCELLED: 'cancelled',
  },

  // Purchase return statuses
  PURCHASE_RETURN_STATUS: {
    PENDING: 'pending',
    APPROVED: 'approved',
    COMPLETED: 'completed',
    CANCELLED: 'cancelled',
  },

  // Inventory adjustment types
  ADJUSTMENT_TYPE: {
    ADD: 'add',
    REMOVE: 'remove',
    SET: 'set',
  },

  // Inventory adjustment statuses
  INVENTORY_ADJUSTMENT_STATUS: {
    PENDING: 'pending',
    APPROVED: 'approved',
    COMPLETED: 'completed',
    CANCELLED: 'cancelled',
  },

  // Inventory adjustment reasons
  INVENTORY_ADJUSTMENT_REASONS: {
    PHYSICAL_COUNT: 'Physical Count',
    DAMAGE: 'Damage',
    THEFT: 'Theft',
    EXPIRY: 'Expiry',
    CORRECTION: 'Correction',
    OTHER: 'Other',
  },

  // Operating expense categories (Expense Tracker)
  EXPENSE_CATEGORY: {
    RENT: 'Rent',
    SALARIES: 'Salaries & Wages',
    UTILITIES: 'Utilities',
    TRANSPORT: 'Transport & Fuel',
    MARKETING: 'Marketing',
    OFFICE_SUPPLIES: 'Office Supplies',
    REPAIRS: 'Repairs & Maintenance',
    BANK_FEES: 'Bank & Fees',
    OTHER: 'Other',
  },

  // Call Plan statuses (plan header)
  CALL_PLAN_STATUS: {
    DRAFT: 'draft',
    SUBMITTED: 'submitted',
    APPROVED: 'approved',
    REJECTED: 'rejected',
    IN_PROGRESS: 'in_progress',
    COMPLETED: 'completed',
    CANCELLED: 'cancelled',
  },

  // Call Plan status transition map - enforced in callPlans.service.js the same way
  // updateSaleStatus enforces ORDER_STATUS transitions.
  CALL_PLAN_TRANSITIONS: {
    draft: ['submitted', 'cancelled'],
    submitted: ['approved', 'rejected', 'cancelled'],
    rejected: ['draft', 'cancelled'],
    approved: ['in_progress', 'cancelled'],
    in_progress: ['completed'],
    completed: [],
    cancelled: [],
  },

  // Call Plan visit statuses
  VISIT_STATUS: {
    PLANNED: 'planned',
    CHECKED_IN: 'checked_in',
    COMPLETED: 'completed',
    SKIPPED: 'skipped',
    MISSED: 'missed',
  },

  VISIT_TRANSITIONS: {
    planned: ['checked_in', 'skipped', 'missed'],
    checked_in: ['completed'],
    completed: [],
    skipped: [],
    missed: [],
  },

  // Visit outcome, recorded at check-out
  VISIT_OUTCOME: {
    ORDER_TAKEN: 'order_taken',
    NO_ORDER_STOCK_OK: 'no_order_stock_ok',
    NO_ORDER_PRICE: 'no_order_price',
    SHOP_CLOSED: 'shop_closed',
    OWNER_ABSENT: 'owner_absent',
    FOLLOW_UP: 'follow_up',
    OTHER: 'other',
    AUTO_CLOSED: 'auto_closed',
  },

  // Visit objective, set when a visit is planned
  VISIT_OBJECTIVE: {
    ORDER: 'order',
    FOLLOW_UP: 'follow_up',
    NEW_PRODUCT: 'new_product',
    RELATIONSHIP: 'relationship',
    OTHER: 'other',
  },

  // How far ahead a plan's date may be set, and how many visits one plan may hold
  CALL_PLAN_MAX_DAYS_AHEAD: 60,
  CALL_PLAN_MAX_VISITS: 50,

  // Offline action types the mobile app can queue and replay via POST /call-plans/sync
  // (Phase 3) - each one maps to an existing single-action endpoint/service method.
  CALL_PLAN_SYNC_ACTION_TYPES: ['check_in', 'check_out', 'skip', 'add_visit'],
  CALL_PLAN_SYNC_MAX_ACTIONS: 100,

  // How far in the future a visit's clientTime may be, to tolerate device clock drift
  CALL_PLAN_CLIENT_TIME_TOLERANCE_MINUTES: 5,

  // Whether a device GPS fix was captured for a check-in/check-out
  LOCATION_STATUS: {
    OK: 'ok',
    UNAVAILABLE: 'unavailable',
  },

  // Customer types
  CUSTOMER_TYPE: {
    CUSTOMER: 'customer',
    SUPPLIER: 'supplier',
    BOTH: 'both',
  },

  // Pagination defaults
  PAGINATION: {
    DEFAULT_PAGE: 1,
    DEFAULT_LIMIT: 20,
    MAX_LIMIT: 100,
  },

  // Days before a company's subscriptionEndDate that expiry-warning alerts start showing
  SUBSCRIPTION_ALERT_DAYS: 10,

  // Maximum allowed span (in days) between startDate and endDate on any report
  REPORT_MAX_DATE_RANGE_DAYS: 366,
};
