const { Sale, SaleItem, Customer, User, Product, Company, Payment, SalesReturn, sequelize } = require('../models');
const SalesService = require('../services/sales.service');
const ApiResponse = require('../utils/apiResponse');
const { PAGINATION, ORDER_STATUS, SALES_RETURN_STATUS, ROLES } = require('../utils/constants');
const { getCompanyIdForCreate, evaluateCreditControlAccess } = require('../middleware/companyScope');
const { Op } = require('sequelize');

/**
 * unpaid/partial/paid, derived from paidAmount vs netTotal (order total less
 * any completed returns) - not meaningful for a cancelled order, so callers
 * skip it there. netTotal <= 0 (e.g. a fully-returned order) is treated as
 * "paid": there is nothing left to collect, which must be checked before the
 * paidAmount <= 0 case or a fully-returned, never-paid order would wrongly
 * read as unpaid.
 */
const paymentStatusFor = (paidAmount, netTotal) => {
  if (netTotal <= 0) return 'paid';
  if (paidAmount <= 0) return 'unpaid';
  if (paidAmount >= parseFloat(netTotal)) return 'paid';
  return 'partial';
};

/**
 * The UTC instant at which a company-timezone calendar date (yyyy-MM-dd) begins - lets a
 * date-range filter compare against a sale's real UTC createdAt using the company's own
 * day boundaries, never the app server's UTC clock (Render runs UTC, but a tenant is almost
 * never in UTC) - same rationale as callPlans.service.js's getCompanyToday. Without this, an
 * order placed shortly after local midnight in any UTC+ timezone has a createdAt that's
 * still "yesterday" in UTC, and silently falls outside a "today" filter.
 */
const startOfCompanyDayUtc = (dateStr, timeZone) => {
  const naiveUtc = new Date(`${dateStr}T00:00:00.000Z`);
  const asTz = new Date(naiveUtc.toLocaleString('en-US', { timeZone }));
  const asUtc = new Date(naiveUtc.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(naiveUtc.getTime() - (asTz.getTime() - asUtc.getTime()));
};

// The next calendar date string (yyyy-MM-dd) after dateStr - used with startOfCompanyDayUtc
// to get the true start of the following company-day, rather than a flat +24h, so the
// end-of-range boundary stays correct on a DST transition day.
const nextCalendarDateStr = (dateStr) => {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

// Net total after completed returns - only completed returns reduce what's
// owed (matches when stock is actually restored), so pending/approved
// returns don't move this yet.
const RETURNED_AMOUNT_SQL = `COALESCE((SELECT SUM(total) FROM sales_returns WHERE sales_returns."saleId" = "Sale"."id" AND sales_returns."status" = '${SALES_RETURN_STATUS.COMPLETED}'), 0)`;
const NET_TOTAL_SQL = `("Sale"."total" - ${RETURNED_AMOUNT_SQL})`;

// Used only for `ORDER BY` when sorting by the computed Payment column - a
// 3-bucket rank (0=unpaid, 1=partial, 2=paid), not the raw paid amount, so a
// small partial payment doesn't outrank a fully-paid smaller order. Needed
// because sorting by a computed value means ranking the whole matching set,
// not just the current page.
const PAYMENT_STATUS_SORT_SQL = `(
  CASE
    WHEN ${NET_TOTAL_SQL} <= 0 THEN 2
    WHEN COALESCE((SELECT SUM(amount) FROM payments WHERE payments."saleId" = "Sale"."id"), 0) <= 0 THEN 0
    WHEN COALESCE((SELECT SUM(amount) FROM payments WHERE payments."saleId" = "Sale"."id"), 0) >= ${NET_TOTAL_SQL} THEN 2
    ELSE 1
  END
)`;

// Used for the `paymentStatus` query filter - same three buckets as
// paymentStatusFor, expressed as a WHERE condition against the whole
// matching set rather than just the current page's rows. Excludes
// cancelled orders from every bucket, matching the listing, which shows
// "-" for a cancelled order's payment status rather than a real value.
const PAYMENT_STATUS_WHERE_SQL = {
  unpaid: `"Sale"."status" != 'cancelled' AND ${NET_TOTAL_SQL} > 0 AND COALESCE((SELECT SUM(amount) FROM payments WHERE payments."saleId" = "Sale"."id"), 0) <= 0`,
  partial: `"Sale"."status" != 'cancelled' AND ${NET_TOTAL_SQL} > 0 AND COALESCE((SELECT SUM(amount) FROM payments WHERE payments."saleId" = "Sale"."id"), 0) > 0 AND COALESCE((SELECT SUM(amount) FROM payments WHERE payments."saleId" = "Sale"."id"), 0) < ${NET_TOTAL_SQL}`,
  paid: `"Sale"."status" != 'cancelled' AND (${NET_TOTAL_SQL} <= 0 OR COALESCE((SELECT SUM(amount) FROM payments WHERE payments."saleId" = "Sale"."id"), 0) >= ${NET_TOTAL_SQL})`,
};

class SalesController {
  /**
   * Get all sales
   * GET /api/sales
   */
  static async getAll(req, res, next) {
    try {
      const page = parseInt(req.query.page) || PAGINATION.DEFAULT_PAGE;
      const limit = Math.min(
        parseInt(req.query.limit) || PAGINATION.DEFAULT_LIMIT,
        PAGINATION.MAX_LIMIT
      );
      const offset = (page - 1) * limit;
      const status = req.query.status || '';
      const search = req.query.search || '';

      // Add company filter
      const whereClause = { ...req.companyFilter };

      // Sale Rep can only see their own sales
      if (req.isSaleRep) {
        whereClause.userId = req.user.id;
      }

      if (status && Object.values(ORDER_STATUS).includes(status)) {
        whereClause.status = status;
      }

      if (req.query.customerId) {
        whereClause.customerId = parseInt(req.query.customerId);
      }

      if (search) {
        whereClause.orderNumber = { [Op.iLike]: `%${search}%` };
      }

      // Payment status is computed, not a real column - filtering/sorting by
      // it is only honored with Credit Control access (the column isn't
      // shown otherwise); an unrecognized or inaccessible value is ignored
      // rather than erroring.
      const { allowed } = await evaluateCreditControlAccess(req);
      if (allowed && PAYMENT_STATUS_WHERE_SQL[req.query.paymentStatus]) {
        whereClause[Op.and] = [
          ...(whereClause[Op.and] || []),
          sequelize.literal(PAYMENT_STATUS_WHERE_SQL[req.query.paymentStatus]),
        ];
      }

      // Date range filtering - boundaries computed in the company's own timezone (falls
      // back to UTC only for a superadmin viewing all companies with no companyId filter).
      const { startDate, endDate } = req.query;
      if (startDate || endDate) {
        // req.user.company is already eager-loaded by middleware/auth.js's authenticate for
        // every non-superadmin request, and is always that user's own company - only a
        // superadmin viewing another company via ?companyId= needs the extra round trip.
        let timeZone = 'UTC';
        if (req.user.role !== ROLES.SUPERADMIN) {
          timeZone = req.user.company?.timezone || 'UTC';
        } else if (whereClause.companyId) {
          const company = await Company.findByPk(whereClause.companyId);
          timeZone = company?.timezone || 'UTC';
        }

        whereClause.createdAt = {};
        if (startDate) {
          whereClause.createdAt[Op.gte] = startOfCompanyDayUtc(startDate, timeZone);
        }
        if (endDate) {
          whereClause.createdAt[Op.lt] = startOfCompanyDayUtc(nextCalendarDateStr(endDate), timeZone);
        }
      }

      const sortBy = req.query.sortBy || 'createdAt';
      const sortOrder = req.query.sortOrder || 'DESC';
      const JOIN_SORT_MAP = {
        customer: [{ model: Customer, as: 'customer' }, 'name'],
        user: [{ model: User, as: 'user' }, 'name'],
        company: [{ model: Company, as: 'company' }, 'name'],
      };

      let order;
      if (sortBy === 'paymentStatus' && allowed) {
        order = [[sequelize.literal(PAYMENT_STATUS_SORT_SQL), sortOrder]];
      } else if (JOIN_SORT_MAP[sortBy]) {
        order = [[...JOIN_SORT_MAP[sortBy], sortOrder]];
      } else if (sortBy === 'paymentStatus') {
        order = [['createdAt', 'DESC']];
      } else {
        order = [[sortBy, sortOrder]];
      }

      const { count, rows } = await Sale.findAndCountAll({
        where: whereClause,
        include: [
          { model: Customer, as: 'customer' },
          { model: User, as: 'user', attributes: { exclude: ['password'] } },
          { model: Company, as: 'company' },
        ],
        order,
        limit,
        offset,
      });

      // Attach each row's payment status (unpaid/partial/paid), in one
      // batched query for the whole page - not per row - and only when the
      // caller has Credit Control access, so this costs nothing otherwise.
      let responseRows = rows;
      if (allowed && rows.length > 0) {
        const [paidRows, returnedRows] = await Promise.all([
          Payment.findAll({
            attributes: ['saleId', [sequelize.fn('SUM', sequelize.col('amount')), 'paidAmount']],
            where: { saleId: { [Op.in]: rows.map((r) => r.id) } },
            group: ['saleId'],
            raw: true,
          }),
          SalesReturn.findAll({
            attributes: ['saleId', [sequelize.fn('SUM', sequelize.col('total')), 'returnedAmount']],
            where: { saleId: { [Op.in]: rows.map((r) => r.id) }, status: SALES_RETURN_STATUS.COMPLETED },
            group: ['saleId'],
            raw: true,
          }),
        ]);
        const paidBySaleId = new Map(paidRows.map((r) => [r.saleId, parseFloat(r.paidAmount) || 0]));
        const returnedBySaleId = new Map(returnedRows.map((r) => [r.saleId, parseFloat(r.returnedAmount) || 0]));
        responseRows = rows.map((r) => {
          const paidAmount = paidBySaleId.get(r.id) || 0;
          const returnedAmount = returnedBySaleId.get(r.id) || 0;
          const netTotal = parseFloat(r.total) - returnedAmount;
          return {
            ...r.toJSON(),
            paidAmount,
            returnedAmount,
            paymentStatus: r.status === 'cancelled' ? null : paymentStatusFor(paidAmount, netTotal),
          };
        });
      }

      const pagination = {
        total: count,
        page,
        limit,
        totalPages: Math.ceil(count / limit),
      };

      return ApiResponse.paginated(res, responseRows, pagination, 'Sales retrieved successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Create sale
   * POST /api/sales
   */
  static async create(req, res, next) {
    try {
      const companyId = getCompanyIdForCreate(req);

      if (!companyId) {
        return ApiResponse.badRequest(res, 'Company ID is required');
      }

      const directSale = req.body.directSale === true || req.body.directSale === 'true';
      if (directSale && req.isSaleRep) {
        return ApiResponse.forbidden(res, 'Direct sales are not available for your role');
      }

      // A Sale Rep with Call Plan access must take orders from a checked-in visit, not
      // the free-form flow - mirrors canAccessCallPlan (erp-frontend AuthContext.jsx) /
      // evaluateCallPlanAccess (companyScope.js).
      const requireCallPlanVisit = !!req.isSaleRep && !!req.user.callPlanAccess && !!req.user.company?.callPlanEnabled;

      const sale = await SalesService.createSale(req.user.id, req.body, companyId, {
        directSale,
        rememberChoice: !req.isSaleRep,
        requireCallPlanVisit,
      });
      return ApiResponse.created(res, sale, 'Sale created successfully');
    } catch (error) {
      if (error.details) {
        return ApiResponse.badRequest(res, error.message, error.details);
      }
      next(error);
    }
  }

  /**
   * Get sale by ID
   * GET /api/sales/:id
   */
  static async getById(req, res, next) {
    try {
      // Sale Rep can only view their own sales
      const filter = { ...req.companyFilter };
      if (req.isSaleRep) {
        filter.userId = req.user.id;
      }
      const sale = await SalesService.getSaleById(req.params.id, filter);
      return ApiResponse.success(res, sale, 'Sale retrieved successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update sale
   * PUT /api/sales/:id
   */
  static async update(req, res, next) {
    try {
      // Sale Rep can only update their own sales
      const filter = { ...req.companyFilter };
      if (req.isSaleRep) {
        filter.userId = req.user.id;
      }
      const sale = await SalesService.updateSale(req.params.id, req.body, filter);
      return ApiResponse.success(res, sale, 'Sale updated successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update sale status
   * PATCH /api/sales/:id/status
   */
  static async updateStatus(req, res, next) {
    try {
      if (req.isSaleRep) {
        return ApiResponse.forbidden(res, 'Sale Rep cannot update sale order status');
      }
      const filter = { ...req.companyFilter };
      const { status } = req.body;
      const sale = await SalesService.updateSaleStatus(req.params.id, status, filter);
      return ApiResponse.success(res, sale, 'Sale status updated successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete sale
   * DELETE /api/sales/:id
   */
  static async delete(req, res, next) {
    try {
      if (req.isSaleRep) {
        return ApiResponse.forbidden(res, 'Sale Rep cannot delete sale orders');
      }
      const filter = { ...req.companyFilter };
      await SalesService.deleteSale(req.params.id, filter);
      return ApiResponse.success(res, null, 'Sale deleted successfully');
    } catch (error) {
      next(error);
    }
  }
}

module.exports = SalesController;
