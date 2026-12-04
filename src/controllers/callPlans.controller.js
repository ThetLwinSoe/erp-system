const { Op } = require('sequelize');
const { CallPlan, CallPlanVisit, User, Customer, Sale } = require('../models');
const CallPlansService = require('../services/callPlans.service');
const ApiResponse = require('../utils/apiResponse');
const { PAGINATION, CALL_PLAN_STATUS } = require('../utils/constants');
const { getCompanyIdForCreate } = require('../middleware/companyScope');

class CallPlansController {
  /**
   * Lightweight id/name list of users eligible to have a plan created for them (admin, or
   * callPlanAccess=true) - for the "Rep" picker on the Create/Edit Call Plan page.
   * GET /api/call-plans/eligible-reps
   */
  static async getEligibleReps(req, res, next) {
    try {
      const users = await User.findAll({
        where: {
          ...req.companyFilter,
          [Op.or]: [{ role: 'admin' }, { callPlanAccess: true }],
        },
        attributes: ['id', 'name', 'role'],
        order: [['name', 'ASC']],
      });
      return ApiResponse.success(res, users);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get all call plans (paginated)
   * GET /api/call-plans
   * Query params: dateFrom, dateTo, userId, status, page, limit
   */
  static async getAll(req, res, next) {
    try {
      await CallPlansService.closeStalePlansForRequest(req.companyFilter, req.user);

      const page = parseInt(req.query.page) || PAGINATION.DEFAULT_PAGE;
      const limit = Math.min(parseInt(req.query.limit) || PAGINATION.DEFAULT_LIMIT, PAGINATION.MAX_LIMIT);
      const offset = (page - 1) * limit;

      const whereClause = { ...req.companyFilter };

      // Sale Rep only ever sees their own plans, regardless of a ?userId= override.
      if (req.isSaleRep) {
        whereClause.userId = req.user.id;
      } else if (req.query.userId) {
        whereClause.userId = parseInt(req.query.userId);
      }

      if (req.query.status && Object.values(CALL_PLAN_STATUS).includes(req.query.status)) {
        whereClause.status = req.query.status;
      }

      if (req.query.dateFrom || req.query.dateTo) {
        whereClause.planDate = {};
        if (req.query.dateFrom) whereClause.planDate[Op.gte] = req.query.dateFrom;
        if (req.query.dateTo) whereClause.planDate[Op.lte] = req.query.dateTo;
      }

      const { count, rows } = await CallPlan.findAndCountAll({
        where: whereClause,
        include: [
          { model: User, as: 'rep', attributes: ['id', 'name'] },
          { model: User, as: 'createdBy', attributes: ['id', 'name'] },
          { model: CallPlanVisit, as: 'visits', attributes: ['id', 'status'] },
        ],
        order: [['planDate', 'DESC'], ['id', 'DESC']],
        limit,
        offset,
        distinct: true,
      });

      const data = rows.map((plan) => {
        const json = plan.toJSON();
        const visitCount = json.visits.length;
        delete json.visits;
        return { ...json, visitCount };
      });

      return ApiResponse.paginated(res, data, {
        total: count,
        page,
        limit,
        totalPages: Math.ceil(count / limit),
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get a single call plan with its visits
   * GET /api/call-plans/:id
   */
  static async getById(req, res, next) {
    try {
      const plan = await CallPlan.findOne({
        where: { id: req.params.id, ...req.companyFilter },
        include: [
          { model: User, as: 'rep', attributes: ['id', 'name'] },
          { model: User, as: 'createdBy', attributes: ['id', 'name'] },
          { model: User, as: 'approvedBy', attributes: ['id', 'name'] },
          {
            model: CallPlanVisit,
            as: 'visits',
            include: [
              { model: Customer, as: 'customer', attributes: ['id', 'name', 'customerCode', 'phone', 'address', 'city'] },
              { model: Sale, as: 'sales', attributes: ['id', 'orderNumber', 'total', 'status'] },
            ],
          },
        ],
        order: [[{ model: CallPlanVisit, as: 'visits' }, 'sequence', 'ASC']],
      });

      if (!plan) {
        return ApiResponse.notFound(res, 'Call plan not found');
      }

      if (req.isSaleRep && plan.userId !== req.user.id) {
        return ApiResponse.forbidden(res, 'You can only view your own plans');
      }

      return ApiResponse.success(res, plan);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Create a call plan
   * POST /api/call-plans
   */
  static async create(req, res, next) {
    try {
      const companyId = getCompanyIdForCreate(req);
      if (!companyId) {
        return ApiResponse.badRequest(res, 'Company ID is required');
      }

      const plan = await CallPlansService.createCallPlan(req.user, companyId, req.body);
      return ApiResponse.created(res, plan, 'Call plan created successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Replace a call plan's header + visits (draft/rejected only)
   * PUT /api/call-plans/:id
   */
  static async update(req, res, next) {
    try {
      const plan = await CallPlansService.updateCallPlan(req.params.id, req.companyFilter, req.user, req.body);
      return ApiResponse.success(res, plan, 'Call plan updated successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Submit / approve / reject / back-to-draft / cancel
   * PATCH /api/call-plans/:id/status
   */
  static async updateStatus(req, res, next) {
    try {
      const plan = await CallPlansService.updateCallPlanStatus(req.params.id, req.companyFilter, req.user, req.body);
      return ApiResponse.success(res, plan, 'Call plan status updated successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Copy a plan's customers/order onto a new draft for a (possibly different) date
   * POST /api/call-plans/:id/copy
   */
  static async copy(req, res, next) {
    try {
      const plan = await CallPlansService.copyCallPlan(req.params.id, req.companyFilter, req.user, req.body);
      return ApiResponse.created(res, plan, 'Call plan copied successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * The requesting user's own plan for today (company timezone) - mobile home screen.
   * GET /api/call-plans/today
   */
  static async getToday(req, res, next) {
    try {
      const plan = await CallPlansService.getTodayPlan(req.user, req.companyFilter);
      return ApiResponse.success(res, plan);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Add an unplanned visit to today's approved/in-progress plan
   * POST /api/call-plans/:id/visits
   */
  static async addVisit(req, res, next) {
    try {
      const visit = await CallPlansService.addUnplannedVisit(req.params.id, req.companyFilter, req.user, req.body);
      return ApiResponse.created(res, visit, 'Visit added successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/call-plans/visits/:visitId/check-in
   */
  static async checkIn(req, res, next) {
    try {
      const visit = await CallPlansService.checkInVisit(req.params.visitId, req.companyFilter, req.user, req.body);
      return ApiResponse.success(res, visit, 'Checked in successfully');
    } catch (error) {
      if (error.details) {
        return ApiResponse.error(res, error.message, error.statusCode || 409, error.details);
      }
      next(error);
    }
  }

  /**
   * POST /api/call-plans/visits/:visitId/check-out
   */
  static async checkOut(req, res, next) {
    try {
      const visit = await CallPlansService.checkOutVisit(req.params.visitId, req.companyFilter, req.user, req.body);
      return ApiResponse.success(res, visit, 'Checked out successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/call-plans/visits/:visitId/skip
   */
  static async skip(req, res, next) {
    try {
      const visit = await CallPlansService.skipVisit(req.params.visitId, req.companyFilter, req.user, req.body);
      return ApiResponse.success(res, visit, 'Visit skipped');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Plan vs. actual map data for one day across the company (or one rep) - Phase 4.
   * GET /api/call-plans/map
   * Query params: date (default company "today"), userId
   */
  static async getMap(req, res, next) {
    try {
      const result = await CallPlansService.getMapData(req.companyFilter, req.user, req.query);
      return ApiResponse.success(res, result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Batch replay of offline actions queued by the mobile app (Phase 3).
   * POST /api/call-plans/sync
   */
  static async sync(req, res, next) {
    try {
      const results = await CallPlansService.processSyncActions(req.user, req.companyFilter, req.body.actions);
      return ApiResponse.success(res, results, 'Synced');
    } catch (error) {
      next(error);
    }
  }
}

module.exports = CallPlansController;
