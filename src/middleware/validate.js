const { validationResult, body, param, query } = require('express-validator');
const ApiResponse = require('../utils/apiResponse');
const { ROLES, ORDER_STATUS, PURCHASE_STATUS, ADJUSTMENT_TYPE, COMPANY_STATUS, REPORT_MAX_DATE_RANGE_DAYS, EXPENSE_CATEGORY, CALL_PLAN_STATUS, VISIT_OBJECTIVE, VISIT_OUTCOME, LOCATION_STATUS, CALL_PLAN_MAX_VISITS, CALL_PLAN_SYNC_ACTION_TYPES, CALL_PLAN_SYNC_MAX_ACTIONS } = require('../utils/constants');

/**
 * Validation result handler
 */
const handleValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const formattedErrors = errors.array().map((err) => ({
      field: err.path,
      message: err.msg,
    }));
    return ApiResponse.badRequest(res, 'Validation failed', formattedErrors);
  }
  next();
};

/**
 * Auth validation rules
 */
const authValidation = {
  register: [
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('password')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters'),
    body('name').trim().notEmpty().withMessage('Name is required'),
    handleValidation,
  ],
  login: [
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required'),
    handleValidation,
  ],
};

/**
 * User validation rules
 */
const userValidation = {
  create: [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
    body('role')
      .optional()
      .isIn(Object.values(ROLES))
      .withMessage('Invalid role'),
    body('companyId').optional({ checkFalsy: true }).isInt().withMessage('Valid company ID is required'),
    body('creditControlAccess').optional().isBoolean().withMessage('Credit Control access must be true or false'),
    body('expenseTrackerAccess').optional().isBoolean().withMessage('Expense Tracker access must be true or false'),
    body('callPlanAccess').optional().isBoolean().withMessage('Call Plan access must be true or false'),
    body('unplannedVisitAccess').optional().isBoolean().withMessage('Allow Unplanned Visit must be true or false'),
    handleValidation,
  ],
  update: [
    param('id').isInt().withMessage('Valid user ID is required'),
    body('email').optional({ checkFalsy: true }).isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('name').optional().trim().notEmpty().withMessage('Name cannot be empty'),
    body('role')
      .optional()
      .isIn(Object.values(ROLES))
      .withMessage('Invalid role'),
    body('creditControlAccess').optional().isBoolean().withMessage('Credit Control access must be true or false'),
    body('expenseTrackerAccess').optional().isBoolean().withMessage('Expense Tracker access must be true or false'),
    body('callPlanAccess').optional().isBoolean().withMessage('Call Plan access must be true or false'),
    body('unplannedVisitAccess').optional().isBoolean().withMessage('Allow Unplanned Visit must be true or false'),
    handleValidation,
  ],
  getById: [
    param('id').isInt().withMessage('Valid user ID is required'),
    handleValidation,
  ],
};

/**
 * Customer validation rules
 */
const customerValidation = {
  create: [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').optional({ checkFalsy: true }).isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('phone').optional().trim().isLength({ max: 150 }).withMessage('Phone must be 150 characters or less'),
    body('address').optional().trim(),
    body('city').optional().trim(),
    body('country').optional().trim(),
    body('creditLimit').optional({ checkFalsy: true }).isFloat({ min: 0 }).withMessage('Credit limit must be a positive number'),
    body('creditTermDays').optional({ checkFalsy: true }).isInt({ min: 0 }).withMessage('Credit term must be a non-negative number of days'),
    handleValidation,
  ],
  update: [
    param('id').isInt().withMessage('Valid customer ID is required'),
    body('name').optional().trim().notEmpty().withMessage('Name cannot be empty'),
    body('email').optional({ checkFalsy: true }).isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('phone').optional().trim().isLength({ max: 150 }).withMessage('Phone must be 150 characters or less'),
    body('creditLimit').optional({ checkFalsy: true }).isFloat({ min: 0 }).withMessage('Credit limit must be a positive number'),
    body('creditTermDays').optional({ checkFalsy: true }).isInt({ min: 0 }).withMessage('Credit term must be a non-negative number of days'),
    handleValidation,
  ],
};

/**
 * Product validation rules
 */
const productValidation = {
  create: [
    body('sku').trim().notEmpty().withMessage('SKU is required'),
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('description').optional().trim(),
    body('category').optional().trim(),
    body('unit').optional().trim(),
    body('costPrice')
      .isFloat({ min: 0 })
      .withMessage('Cost price must be a positive number'),
    body('sellingPrice')
      .isFloat({ min: 0 })
      .withMessage('Selling price must be a positive number'),
    handleValidation,
  ],
  update: [
    param('id').isInt().withMessage('Valid product ID is required'),
    body('sku').optional().trim().notEmpty().withMessage('SKU cannot be empty'),
    body('name').optional().trim().notEmpty().withMessage('Name cannot be empty'),
    body('costPrice')
      .optional()
      .isFloat({ min: 0 })
      .withMessage('Cost price must be a positive number'),
    body('sellingPrice')
      .optional()
      .isFloat({ min: 0 })
      .withMessage('Selling price must be a positive number'),
    handleValidation,
  ],
};

/**
 * Inventory validation rules
 */
const inventoryValidation = {
  update: [
    param('productId').isInt().withMessage('Valid product ID is required'),
    body('quantity')
      .isInt({ min: 0 })
      .withMessage('Quantity must be a non-negative integer'),
    body('location').optional().trim(),
    body('minStockLevel')
      .optional()
      .isInt({ min: 0 })
      .withMessage('Min stock level must be a non-negative integer'),
    handleValidation,
  ],
  adjust: [
    body('productId').isInt().withMessage('Valid product ID is required'),
    body('quantity').isInt().withMessage('Quantity must be an integer'),
    body('type')
      .isIn(Object.values(ADJUSTMENT_TYPE))
      .withMessage('Invalid adjustment type'),
    body('reason').optional().trim(),
    handleValidation,
  ],
};

/**
 * Sales validation rules
 */
const salesValidation = {
  create: [
    body('customerId').isInt().withMessage('Valid customer ID is required'),
    body('items').isArray({ min: 1 }).withMessage('At least one item is required'),
    body('items.*.productId').isInt().withMessage('Valid product ID is required'),
    body('items.*.quantity')
      .isInt({ min: 0 })
      .withMessage('Quantity must be a non-negative integer'),
    body('items.*.focQuantity')
      .optional()
      .isInt({ min: 0 })
      .withMessage('FOC quantity must be a non-negative integer'),
    body('items.*.unitPrice')
      .optional()
      .isFloat({ min: 0 })
      .withMessage('Unit price must be a positive number'),
    body('items').custom((items) => {
      const invalid = (items || []).some(
        (item) => (parseInt(item.quantity) || 0) + (parseInt(item.focQuantity) || 0) < 1
      );
      if (invalid) {
        throw new Error('Each item must have a quantity or FOC quantity of at least 1');
      }
      return true;
    }),
    body('tax').optional().isFloat({ min: 0 }).withMessage('Tax must be a positive number'),
    body('notes').optional().trim(),
    body('directSale').optional().isBoolean().withMessage('directSale must be true or false'),
    // Set when this sale is taken during a Call Plan visit (Phase 2) - SalesService.createSale
    // validates it belongs to the caller's own, checked-in visit before linking it.
    body('callPlanVisitId').optional({ checkFalsy: true }).isInt().withMessage('Invalid callPlanVisitId'),
    handleValidation,
  ],
  updateStatus: [
    param('id').isInt().withMessage('Valid sale ID is required'),
    body('status')
      .isIn(Object.values(ORDER_STATUS))
      .withMessage('Invalid status'),
    handleValidation,
  ],
};

/**
 * Purchase validation rules
 */
const purchaseValidation = {
  create: [
    body('supplierId').isInt().withMessage('Valid supplier ID is required'),
    body('items').isArray({ min: 1 }).withMessage('At least one item is required'),
    body('items.*.productId').isInt().withMessage('Valid product ID is required'),
    body('items.*.quantity')
      .isInt({ min: 0 })
      .withMessage('Quantity must be a non-negative integer'),
    body('items.*.focQuantity')
      .optional()
      .isInt({ min: 0 })
      .withMessage('FOC quantity must be a non-negative integer'),
    body('items.*.unitPrice')
      .isFloat({ min: 0 })
      .withMessage('Unit price must be a positive number'),
    body('items').custom((items) => {
      const invalid = (items || []).some(
        (item) => (parseInt(item.quantity) || 0) + (parseInt(item.focQuantity) || 0) < 1
      );
      if (invalid) {
        throw new Error('Each item must have a quantity or FOC quantity of at least 1');
      }
      return true;
    }),
    body('tax').optional().isFloat({ min: 0 }).withMessage('Tax must be a positive number'),
    body('expectedDelivery').optional({ checkFalsy: true }).isDate().withMessage('Invalid date format'),
    body('notes').optional().trim(),
    handleValidation,
  ],
  updateStatus: [
    param('id').isInt().withMessage('Valid purchase ID is required'),
    body('status')
      .isIn(Object.values(PURCHASE_STATUS))
      .withMessage('Invalid status'),
    handleValidation,
  ],
  receive: [
    param('id').isInt().withMessage('Valid purchase ID is required'),
    body('items').optional().isArray().withMessage('Items must be an array'),
    body('items.*.productId').optional().isInt().withMessage('Valid product ID is required'),
    body('items.*.quantity')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Quantity must be at least 1'),
    handleValidation,
  ],
};

/**
 * Company validation rules
 */
const companyValidation = {
  create: [
    body('name').trim().notEmpty().withMessage('Company name is required'),
    body('email').optional({ checkFalsy: true }).isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('phone').optional().trim().isLength({ max: 150 }).withMessage('Phone must be 150 characters or less'),
    body('address').optional().trim(),
    body('subscriptionEndDate').optional({ checkFalsy: true }).isISO8601().withMessage('Valid subscription end date is required'),
    body('creditControlEnabled').optional().isBoolean().withMessage('Credit Control enabled must be true or false'),
    body('expenseTrackerEnabled').optional().isBoolean().withMessage('Expense Tracker enabled must be true or false'),
    body('callPlanEnabled').optional().isBoolean().withMessage('Call Plan enabled must be true or false'),
    body('timezone').optional().trim().notEmpty().withMessage('Timezone cannot be empty'),
    handleValidation,
  ],
  update: [
    param('id').isInt().withMessage('Valid company ID is required'),
    body('name').optional().trim().notEmpty().withMessage('Company name cannot be empty'),
    body('email').optional({ checkFalsy: true }).isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('phone').optional().trim().isLength({ max: 150 }).withMessage('Phone must be 150 characters or less'),
    body('status')
      .optional()
      .isIn(Object.values(COMPANY_STATUS))
      .withMessage('Invalid status'),
    body('subscriptionEndDate').optional({ checkFalsy: true }).isISO8601().withMessage('Valid subscription end date is required'),
    body('creditControlEnabled').optional().isBoolean().withMessage('Credit Control enabled must be true or false'),
    body('expenseTrackerEnabled').optional().isBoolean().withMessage('Expense Tracker enabled must be true or false'),
    body('callPlanEnabled').optional().isBoolean().withMessage('Call Plan enabled must be true or false'),
    body('timezone').optional().trim().notEmpty().withMessage('Timezone cannot be empty'),
    handleValidation,
  ],
  delete: [
    param('id').isInt().withMessage('Valid company ID is required'),
    body('password').notEmpty().withMessage('Password is required to delete a company'),
    handleValidation,
  ],
};

/**
 * Reports validation rules
 */
const reportsValidation = {
  dateRange: [
    query('startDate').notEmpty().withMessage('Start date is required').isISO8601().withMessage('Valid start date is required'),
    query('endDate').notEmpty().withMessage('End date is required').isISO8601().withMessage('Valid end date is required')
      .custom((endDate, { req }) => {
        const start = new Date(req.query.startDate);
        const end = new Date(endDate);
        if (end < start) {
          throw new Error('End date must be on or after start date');
        }
        const days = (end - start) / (1000 * 60 * 60 * 24);
        if (days > REPORT_MAX_DATE_RANGE_DAYS) {
          throw new Error(`Date range cannot exceed ${REPORT_MAX_DATE_RANGE_DAYS} days`);
        }
        return true;
      }),
    query('userId').optional({ checkFalsy: true }).isInt().withMessage('Valid user ID is required'),
    handleValidation,
  ],
};

/**
 * Payment validation rules. A payment is always created against a specific
 * Sale or Purchase order (exactly one of saleId/purchaseId) - customerId and
 * direction are derived server-side from that order, not accepted here.
 */
const paymentValidation = {
  create: [
    body('saleId').optional({ checkFalsy: true }).isInt().withMessage('Valid sale ID is required'),
    body('purchaseId').optional({ checkFalsy: true }).isInt().withMessage('Valid purchase ID is required'),
    body().custom((body) => {
      if (!body.saleId && !body.purchaseId) {
        throw new Error('Either saleId or purchaseId is required');
      }
      if (body.saleId && body.purchaseId) {
        throw new Error('A payment can only be linked to one order');
      }
      return true;
    }),
    body('amount').isFloat({ min: 0.01 }).withMessage('Amount must be greater than 0'),
    body('paymentDate').optional({ checkFalsy: true }).isISO8601().withMessage('Valid payment date is required'),
    body('method').optional().trim().isLength({ max: 50 }).withMessage('Method must be 50 characters or less'),
    body('reference').optional().trim().isLength({ max: 100 }).withMessage('Reference must be 100 characters or less'),
    body('notes').optional().trim(),
    handleValidation,
  ],
  settle: [
    body('saleIds').optional().isArray({ min: 1 }).withMessage('saleIds must be a non-empty array'),
    body('saleIds.*').optional().isInt().withMessage('Valid sale ID is required'),
    body('purchaseIds').optional().isArray({ min: 1 }).withMessage('purchaseIds must be a non-empty array'),
    body('purchaseIds.*').optional().isInt().withMessage('Valid purchase ID is required'),
    body().custom((body) => {
      const hasSales = Array.isArray(body.saleIds) && body.saleIds.length > 0;
      const hasPurchases = Array.isArray(body.purchaseIds) && body.purchaseIds.length > 0;
      if (!hasSales && !hasPurchases) {
        throw new Error('Either saleIds or purchaseIds is required');
      }
      if (hasSales && hasPurchases) {
        throw new Error('A settlement can only cover one order type at a time');
      }
      return true;
    }),
    body('amount').isFloat({ min: 0.01 }).withMessage('Amount must be greater than 0'),
    body('paymentDate').optional({ checkFalsy: true }).isISO8601().withMessage('Valid payment date is required'),
    body('method').optional().trim().isLength({ max: 50 }).withMessage('Method must be 50 characters or less'),
    body('reference').optional().trim().isLength({ max: 100 }).withMessage('Reference must be 100 characters or less'),
    body('notes').optional().trim(),
    handleValidation,
  ],
};

/**
 * Sort validation factory - validates sortBy against a resource-specific
 * whitelist of columns and sortOrder against ASC/DESC
 */
const sortValidation = (allowedFields, restrictedForSaleRep = []) => [
  query('sortBy')
    .optional()
    .isIn(allowedFields)
    .withMessage(`Sort field must be one of: ${allowedFields.join(', ')}`)
    .custom((value, { req }) => {
      if (req.isSaleRep && restrictedForSaleRep.includes(value)) {
        throw new Error(`Sort field must be one of: ${allowedFields.filter((f) => !restrictedForSaleRep.includes(f)).join(', ')}`);
      }
      return true;
    }),
  query('sortOrder')
    .optional()
    .toUpperCase()
    .isIn(['ASC', 'DESC'])
    .withMessage('Sort order must be ASC or DESC'),
  handleValidation,
];

/**
 * Pagination validation
 */
const paginationValidation = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('search').optional().trim(),
  handleValidation,
];

// Expense Tracker. Create requires the core fields; update makes every field optional
// so a partial edit can be sent. The same rules apply to any field that is sent.
const expenseFields = (required) => {
  const field = (name) => (required ? body(name) : body(name).optional());
  return [
    field('expenseDate').isISO8601().withMessage('Valid expense date is required'),
    field('category').isIn(Object.values(EXPENSE_CATEGORY)).withMessage('Category must be one of the listed expense categories'),
    field('amount').isFloat({ min: 0.01 }).withMessage('Amount must be greater than 0'),
    body('paidTo').optional({ checkFalsy: true }).trim().isLength({ max: 255 }).withMessage('Paid to must be 255 characters or less'),
    body('paymentMethod').optional({ checkFalsy: true }).trim().isLength({ max: 50 }).withMessage('Payment method must be 50 characters or less'),
    body('reference').optional({ checkFalsy: true }).trim().isLength({ max: 100 }).withMessage('Reference must be 100 characters or less'),
    body('notes').optional().trim(),
  ];
};

const expenseValidation = {
  create: [...expenseFields(true), handleValidation],
  update: [...expenseFields(false), handleValidation],
};

// Call Plan. create/update share the same shape - update (PUT) replaces the whole
// header + visit list, it isn't a partial patch.
const callPlanFields = () => [
  body('userId').optional({ checkFalsy: true }).isInt().withMessage('Valid user ID is required'),
  body('planDate').isISO8601().withMessage('Valid plan date is required'),
  body('notes').optional().trim(),
  body('visits').isArray({ min: 1, max: CALL_PLAN_MAX_VISITS }).withMessage(`Between 1 and ${CALL_PLAN_MAX_VISITS} visits are required`),
  // Sequence is derived server-side from the array's own order (see callPlans.service.js),
  // not accepted from the client - array position IS the planned order.
  body('visits.*.customerId').isInt().withMessage('Valid customer ID is required'),
  body('visits.*.plannedTime').optional({ checkFalsy: true }).matches(/^\d{2}:\d{2}(:\d{2})?$/).withMessage('Valid planned time (HH:mm) is required'),
  body('visits.*.objective').optional({ checkFalsy: true }).isIn(Object.values(VISIT_OBJECTIVE)).withMessage('Invalid objective'),
  body('visits').custom((visits) => {
    const customerIds = (visits || []).map((v) => v.customerId);
    if (new Set(customerIds).size !== customerIds.length) {
      throw new Error('Each customer can only appear once in a plan');
    }
    return true;
  }),
  body('submit').optional().isBoolean().withMessage('submit must be true or false'),
];

const callPlanValidation = {
  create: [...callPlanFields(), handleValidation],
  update: [
    param('id').isInt().withMessage('Valid call plan ID is required'),
    ...callPlanFields(),
    handleValidation,
  ],
  statusUpdate: [
    param('id').isInt().withMessage('Valid call plan ID is required'),
    body('status').isIn(Object.values(CALL_PLAN_STATUS)).withMessage('Invalid status'),
    body('reason').optional().trim(),
    body('reason').custom((reason, { req }) => {
      if (req.body.status === CALL_PLAN_STATUS.REJECTED && !reason) {
        throw new Error('A reason is required to reject a plan');
      }
      return true;
    }),
    handleValidation,
  ],
  copy: [
    param('id').isInt().withMessage('Valid call plan ID is required'),
    body('planDate').isISO8601().withMessage('Valid plan date is required'),
    body('userId').optional({ checkFalsy: true }).isInt().withMessage('Valid user ID is required'),
    handleValidation,
  ],
  // Phase 2 (mobile execution)
  addVisit: [
    param('id').isInt().withMessage('Valid call plan ID is required'),
    body('customerId').isInt().withMessage('Valid customer ID is required'),
    body('objective').optional({ checkFalsy: true }).isIn(Object.values(VISIT_OBJECTIVE)).withMessage('Invalid objective'),
    body('clientUuid').optional({ checkFalsy: true }).isUUID().withMessage('Invalid clientUuid'),
    handleValidation,
  ],
  checkIn: [
    param('visitId').isInt().withMessage('Valid visit ID is required'),
    body('clientTime').isISO8601().withMessage('Valid clientTime is required'),
    body('lat').optional({ checkFalsy: true }).isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude'),
    body('lng').optional({ checkFalsy: true }).isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude'),
    body('accuracyM').optional({ checkFalsy: true }).isInt({ min: 0 }).withMessage('Invalid accuracy'),
    body('locationStatus').optional().isIn(Object.values(LOCATION_STATUS)).withMessage('Invalid locationStatus'),
    handleValidation,
  ],
  checkOut: [
    param('visitId').isInt().withMessage('Valid visit ID is required'),
    body('clientTime').isISO8601().withMessage('Valid clientTime is required'),
    body('outcome').optional({ checkFalsy: true }).isIn(Object.values(VISIT_OUTCOME).filter((v) => v !== VISIT_OUTCOME.AUTO_CLOSED)).withMessage('Invalid outcome'),
    body('notes').optional().trim(),
    body('lat').optional({ checkFalsy: true }).isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude'),
    body('lng').optional({ checkFalsy: true }).isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude'),
    body('accuracyM').optional({ checkFalsy: true }).isInt({ min: 0 }).withMessage('Invalid accuracy'),
    body('locationStatus').optional().isIn(Object.values(LOCATION_STATUS)).withMessage('Invalid locationStatus'),
    handleValidation,
  ],
  skip: [
    param('visitId').isInt().withMessage('Valid visit ID is required'),
    body('reason').trim().notEmpty().withMessage('A reason is required to skip a visit'),
    body('clientTime').isISO8601().withMessage('Valid clientTime is required'),
    handleValidation,
  ],
  // Phase 3 (offline sync) - each action's payload is validated here with the same field rules
  // as the single-action endpoint it's replayed through (checkIn/checkOut/skip/addVisit above),
  // since processSyncActions calls the service methods directly and so never runs those chains.
  sync: [
    body('actions').isArray({ min: 1, max: CALL_PLAN_SYNC_MAX_ACTIONS }).withMessage(`Between 1 and ${CALL_PLAN_SYNC_MAX_ACTIONS} actions are required`),
    body('actions.*.clientUuid').isUUID().withMessage('Valid clientUuid is required for every action'),
    body('actions.*.type').isIn(CALL_PLAN_SYNC_ACTION_TYPES).withMessage('Invalid action type'),
    body('actions.*.payload').optional().isObject().withMessage('payload must be an object'),
    body('actions').custom((actions) => {
      const isFloatInRange = (v, min, max) => typeof v === 'number' && !Number.isNaN(v) && v >= min && v <= max;

      for (const action of actions || []) {
        const { type, payload = {} } = action;

        if (['check_in', 'check_out', 'skip'].includes(type) && !Number.isInteger(action.visitId)) {
          throw new Error(`visitId is required for a ${type} action`);
        }
        if (type === 'add_visit' && !Number.isInteger(action.callPlanId)) {
          throw new Error('callPlanId is required for an add_visit action');
        }

        if (['check_in', 'check_out', 'skip'].includes(type)) {
          if (!payload.clientTime || isNaN(new Date(payload.clientTime).getTime())) {
            throw new Error(`A valid clientTime is required for a ${type} action`);
          }
        }
        if (['check_in', 'check_out'].includes(type)) {
          if (payload.lat != null && !isFloatInRange(payload.lat, -90, 90)) {
            throw new Error(`Invalid latitude for a ${type} action`);
          }
          if (payload.lng != null && !isFloatInRange(payload.lng, -180, 180)) {
            throw new Error(`Invalid longitude for a ${type} action`);
          }
          if (payload.accuracyM != null && !(Number.isInteger(payload.accuracyM) && payload.accuracyM >= 0)) {
            throw new Error(`Invalid accuracy for a ${type} action`);
          }
          if (payload.locationStatus != null && !Object.values(LOCATION_STATUS).includes(payload.locationStatus)) {
            throw new Error(`Invalid locationStatus for a ${type} action`);
          }
        }
        if (type === 'check_out' && payload.outcome != null) {
          const allowedOutcomes = Object.values(VISIT_OUTCOME).filter((v) => v !== VISIT_OUTCOME.AUTO_CLOSED);
          if (!allowedOutcomes.includes(payload.outcome)) {
            throw new Error('Invalid outcome for a check_out action');
          }
        }
        if (type === 'skip' && !(typeof payload.reason === 'string' && payload.reason.trim())) {
          throw new Error('A reason is required for a skip action');
        }
        if (type === 'add_visit') {
          if (!Number.isInteger(payload.customerId)) {
            throw new Error('A valid customerId is required for an add_visit action');
          }
          if (payload.objective != null && !Object.values(VISIT_OBJECTIVE).includes(payload.objective)) {
            throw new Error('Invalid objective for an add_visit action');
          }
        }
      }

      const uuids = (actions || []).map((a) => a.clientUuid);
      if (new Set(uuids).size !== uuids.length) {
        throw new Error('Each action must have a unique clientUuid');
      }
      return true;
    }),
    handleValidation,
  ],
};

module.exports = {
  handleValidation,
  authValidation,
  userValidation,
  customerValidation,
  productValidation,
  inventoryValidation,
  salesValidation,
  purchaseValidation,
  companyValidation,
  reportsValidation,
  paginationValidation,
  sortValidation,
  paymentValidation,
  expenseValidation,
  callPlanValidation,
};
