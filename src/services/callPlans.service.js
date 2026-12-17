const { Op } = require('sequelize');
const { CallPlan, CallPlanVisit, CallPlanSyncLog, Customer, User, Company, Sale, sequelize } = require('../models');
const {
  ROLES,
  CALL_PLAN_STATUS,
  CALL_PLAN_TRANSITIONS,
  CALL_PLAN_MAX_DAYS_AHEAD,
  CUSTOMER_TYPE,
  VISIT_STATUS,
  VISIT_OUTCOME,
  LOCATION_STATUS,
  CALL_PLAN_CLIENT_TIME_TOLERANCE_MINUTES,
} = require('../utils/constants');

const VISIT_CUSTOMER_ATTRS = ['id', 'name', 'customerCode', 'phone', 'address', 'city'];

const fail = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

/**
 * "End day" - any open (checked_in) visit is auto-closed and any never-visited planned stop
 * is marked missed, atomically with the plan's own status change. Shared by the rep's manual
 * "End day" action (updateCallPlanStatus) and the lazy auto-close of plans whose date has
 * already passed without one (closeStalePlans).
 */
const completePlanAtomically = async (plan, transaction) => {
  // Lock the rep's own User row (not for its data, just to serialize) so this can never race
  // a concurrent checkOutVisit for the same rep - see the matching lock there.
  await User.findOne({ where: { id: plan.userId }, lock: transaction.LOCK.UPDATE, transaction });

  await CallPlanVisit.update(
    { status: VISIT_STATUS.COMPLETED, outcome: VISIT_OUTCOME.AUTO_CLOSED, checkOutAt: new Date(), serverCheckOutAt: new Date() },
    { where: { callPlanId: plan.id, status: VISIT_STATUS.CHECKED_IN }, transaction }
  );
  await CallPlanVisit.update(
    { status: VISIT_STATUS.MISSED },
    { where: { callPlanId: plan.id, status: VISIT_STATUS.PLANNED }, transaction }
  );
  await plan.update({ status: CALL_PLAN_STATUS.COMPLETED, completedAt: new Date() }, { transaction });
};

/**
 * "Today" for Call Plan purposes (plan date range checks, and later auto-close) is always the
 * company's own calendar day, never the app server's UTC clock (Render runs UTC, but a tenant
 * is almost never in UTC).
 */
const getCompanyToday = (company) => new Intl.DateTimeFormat('en-CA', { timeZone: company.timezone }).format(new Date());

/**
 * Only admin/superadmin always get to approve or reject. A manager needs callPlanAccess too
 * (granted the same way as any other role) - staff and sale_rep can never approve, regardless
 * of their own callPlanAccess value, since that flag only grants them the ability to run
 * plans, not to approve others'.
 */
const canApproveCallPlan = (user) =>
  user.role === ROLES.SUPERADMIN ||
  user.role === ROLES.ADMIN ||
  (user.role === ROLES.MANAGER && !!user.callPlanAccess);

// companyId is embedded here (not just used to scope the count query below) so that two
// different companies can never produce the same planNumber string - the column's unique
// constraint is global, not per-company.
const planNumberFor = (companyId, planDate, seq) => `CP-${companyId}-${planDate.replace(/-/g, '')}-${String(seq).padStart(4, '0')}`;

const MAX_PLAN_NUMBER_ATTEMPTS = 5;

/**
 * Two concurrent creates for the same company+date can both read the same count and attempt
 * the same planNumber - retry the whole transaction with a freshly-read count rather than
 * surfacing the raw unique-constraint violation (which errorHandler.js would still turn into
 * a clean 409, but there's no reason not to just succeed on retry instead).
 */
const withPlanNumberRetry = async (run) => {
  for (let attempt = 1; attempt <= MAX_PLAN_NUMBER_ATTEMPTS; attempt++) {
    try {
      return await sequelize.transaction(run);
    } catch (err) {
      const isPlanNumberClash = err.name === 'SequelizeUniqueConstraintError' && err.fields && 'planNumber' in err.fields;
      if (!isPlanNumberClash || attempt === MAX_PLAN_NUMBER_ATTEMPTS) throw err;
    }
  }
};

/**
 * Resolves and authorizes the user a plan is being created/copied for.
 * - Sale Rep: always forced to themself, regardless of what was sent.
 * - Everyone else: defaults to themself when no userId is given; a different target must
 *   belong to the same company and either be admin or already have callPlanAccess.
 */
const resolveTargetUser = async (requestingUser, companyId, userId) => {
  if (requestingUser.role === ROLES.SALE_REP) {
    return requestingUser.id;
  }

  const targetUserId = userId ? parseInt(userId) : requestingUser.id;
  if (targetUserId === requestingUser.id) {
    return targetUserId;
  }

  const target = await User.findOne({ where: { id: targetUserId, companyId } });
  if (!target) {
    fail('Target user not found in this company', 404);
  }
  if (target.role !== ROLES.ADMIN && !target.callPlanAccess) {
    fail('That user does not have Call Plan access', 400);
  }
  return targetUserId;
};

/**
 * Validates planDate is within [today, today + CALL_PLAN_MAX_DAYS_AHEAD] in the company's own
 * timezone, and that every visit's customer is active, of type customer/both, and belongs to
 * this company, with no duplicate customer across the plan.
 */
const validatePlanInputs = async (company, planDate, visits) => {
  const today = getCompanyToday(company);
  const maxDate = new Date(`${today}T00:00:00Z`);
  maxDate.setUTCDate(maxDate.getUTCDate() + CALL_PLAN_MAX_DAYS_AHEAD);
  const maxDateStr = maxDate.toISOString().split('T')[0];

  if (planDate < today || planDate > maxDateStr) {
    fail(`Plan date must be between ${today} and ${maxDateStr}`, 400);
  }

  const customerIds = [...new Set(visits.map((v) => parseInt(v.customerId)))];
  const customers = await Customer.findAll({
    where: {
      id: customerIds,
      companyId: company.id,
      status: 'active',
      type: { [Op.in]: [CUSTOMER_TYPE.CUSTOMER, CUSTOMER_TYPE.BOTH] },
    },
  });

  if (customers.length !== customerIds.length) {
    fail('One or more customers are invalid, inactive, or not a customer of this company', 400);
  }
};

/**
 * A visit action's clientTime (the device clock at the moment of the action) must be on the
 * plan's date in the company's own timezone, and no more than a few minutes in the future
 * (clock drift) - never rejected for being "late" on the same day. Returns the parsed Date.
 */
const assertClientTimeValid = (company, clientTime, planDate) => {
  const parsed = new Date(clientTime);
  if (isNaN(parsed.getTime())) {
    fail('Valid clientTime is required', 400);
  }

  const diffMinutes = (parsed.getTime() - Date.now()) / 60000;
  if (diffMinutes > CALL_PLAN_CLIENT_TIME_TOLERANCE_MINUTES) {
    fail('clientTime cannot be in the future', 400);
  }

  const clientDate = new Intl.DateTimeFormat('en-CA', { timeZone: company.timezone }).format(parsed);
  if (clientDate !== planDate) {
    fail('clientTime must be on the plan date', 400);
  }

  return parsed;
};

/**
 * Loads a visit (scoped by companyFilter) with its plan, and checks it's the plan's own rep
 * acting - execution actions (check-in/out/skip) are never done on someone else's behalf.
 */
const loadOwnVisit = async (visitId, companyFilter, requestingUser) => {
  const visit = await CallPlanVisit.findOne({
    where: { id: visitId, ...companyFilter },
    include: [{ model: CallPlan, as: 'callPlan' }],
  });
  if (!visit) fail('Visit not found', 404);
  if (visit.callPlan.userId !== requestingUser.id) {
    fail('You can only act on your own visits', 403);
  }
  return visit;
};

const assertNoExistingPlan = async (companyId, userId, planDate, excludeId = null) => {
  const where = { companyId, userId, planDate, status: { [Op.ne]: CALL_PLAN_STATUS.CANCELLED } };
  if (excludeId) where.id = { [Op.ne]: excludeId };
  const existing = await CallPlan.findOne({ where });
  if (existing) {
    fail(`${existing.status === CALL_PLAN_STATUS.DRAFT ? 'A draft' : 'A'} plan already exists for this rep on ${planDate} (${existing.planNumber})`, 409);
  }
};

class CallPlansService {
  static canApproveCallPlan(user) {
    return canApproveCallPlan(user);
  }

  static getCompanyToday(company) {
    return getCompanyToday(company);
  }

  static async createCallPlan(requestingUser, companyId, data) {
    const { planDate, notes, visits, submit } = data;
    const company = await Company.findByPk(companyId);
    if (!company) fail('Company not found', 404);

    const targetUserId = await resolveTargetUser(requestingUser, companyId, data.userId);
    await validatePlanInputs(company, planDate, visits);
    await assertNoExistingPlan(companyId, targetUserId, planDate);

    const status = submit ? CALL_PLAN_STATUS.SUBMITTED : CALL_PLAN_STATUS.DRAFT;

    return withPlanNumberRetry(async (transaction) => {
      const countToday = await CallPlan.count({ where: { companyId, planDate }, transaction });
      const planNumber = planNumberFor(companyId, planDate, countToday + 1);

      const plan = await CallPlan.create(
        {
          planNumber,
          companyId,
          userId: targetUserId,
          createdById: requestingUser.id,
          planDate,
          status,
          notes: notes || null,
          submittedAt: submit ? new Date() : null,
        },
        { transaction }
      );

      await CallPlanVisit.bulkCreate(
        visits.map((v, index) => ({
          companyId,
          callPlanId: plan.id,
          customerId: parseInt(v.customerId),
          sequence: index + 1,
          plannedTime: v.plannedTime || null,
          objective: v.objective || null,
        })),
        { transaction }
      );

      return plan;
    });
  }

  static async updateCallPlan(id, companyFilter, requestingUser, data) {
    const plan = await CallPlan.findOne({ where: { id, ...companyFilter } });
    if (!plan) fail('Call plan not found', 404);

    if (![CALL_PLAN_STATUS.DRAFT, CALL_PLAN_STATUS.REJECTED].includes(plan.status)) {
      fail('Only a draft or rejected plan can be edited', 400);
    }
    if (requestingUser.role === ROLES.SALE_REP && plan.userId !== requestingUser.id && plan.createdById !== requestingUser.id) {
      fail('You can only edit your own plans', 403);
    }

    const { planDate, notes, visits } = data;
    const company = await Company.findByPk(plan.companyId);
    const targetUserId = await resolveTargetUser(requestingUser, plan.companyId, data.userId !== undefined ? data.userId : plan.userId);

    await validatePlanInputs(company, planDate, visits);
    await assertNoExistingPlan(plan.companyId, targetUserId, planDate, plan.id);

    return sequelize.transaction(async (transaction) => {
      await plan.update({ userId: targetUserId, planDate, notes: notes || null }, { transaction });
      await CallPlanVisit.destroy({ where: { callPlanId: plan.id }, transaction });
      await CallPlanVisit.bulkCreate(
        visits.map((v, index) => ({
          companyId: plan.companyId,
          callPlanId: plan.id,
          customerId: parseInt(v.customerId),
          sequence: index + 1,
          plannedTime: v.plannedTime || null,
          objective: v.objective || null,
        })),
        { transaction }
      );
      return plan;
    });
  }

  static async updateCallPlanStatus(id, companyFilter, requestingUser, { status, reason }) {
    const plan = await CallPlan.findOne({ where: { id, ...companyFilter } });
    if (!plan) fail('Call plan not found', 404);

    const validNext = CALL_PLAN_TRANSITIONS[plan.status] || [];
    if (!validNext.includes(status)) {
      fail(`Cannot transition from ${plan.status} to ${status}`, 400);
    }

    const isOwnPlan = plan.userId === requestingUser.id || plan.createdById === requestingUser.id;

    // "End day" - only the rep running the plan, or an admin/manager with access, may end it.
    // Any open (checked_in) visit is auto-closed and any never-visited planned stop is marked
    // missed, atomically with the plan's own status change.
    if (status === CALL_PLAN_STATUS.COMPLETED) {
      if (plan.userId !== requestingUser.id && !canApproveCallPlan(requestingUser)) {
        fail('You cannot end this plan', 403);
      }

      return sequelize.transaction(async (transaction) => {
        await completePlanAtomically(plan, transaction);
        return plan;
      });
    }

    const updates = { status };

    if (status === CALL_PLAN_STATUS.SUBMITTED) {
      if (requestingUser.role === ROLES.SALE_REP && plan.userId !== requestingUser.id) {
        fail('You can only submit your own plans', 403);
      }
      updates.submittedAt = new Date();
    } else if (status === CALL_PLAN_STATUS.APPROVED) {
      if (!canApproveCallPlan(requestingUser)) fail('You cannot approve plans', 403);
      updates.approvedById = requestingUser.id;
      updates.approvedAt = new Date();
    } else if (status === CALL_PLAN_STATUS.REJECTED) {
      if (!canApproveCallPlan(requestingUser)) fail('You cannot reject plans', 403);
      if (!reason) fail('A reason is required to reject a plan', 400);
      updates.approvedById = requestingUser.id;
      updates.rejectionReason = reason;
    } else if (status === CALL_PLAN_STATUS.DRAFT) {
      // rejected -> draft: only the creator or the plan's own rep.
      if (!isOwnPlan) fail('You cannot edit this plan', 403);
      updates.rejectionReason = null;
    } else if (status === CALL_PLAN_STATUS.CANCELLED) {
      const canManage = canApproveCallPlan(requestingUser);
      if (!canManage) {
        if (!isOwnPlan) fail('You cannot cancel this plan', 403);
        if (plan.status === CALL_PLAN_STATUS.APPROVED) fail('Only an admin or manager can cancel an approved plan', 403);
      }
    } else {
      // in_progress is driven by the first check-in (Phase 2), never set directly here.
      fail(`Cannot set status to ${status} directly`, 400);
    }

    await plan.update(updates);
    return plan;
  }

  static async copyCallPlan(id, companyFilter, requestingUser, data) {
    const source = await CallPlan.findOne({
      where: { id, ...companyFilter },
      include: [{ model: CallPlanVisit, as: 'visits' }],
    });
    if (!source) fail('Call plan not found', 404);

    const { planDate } = data;
    const company = await Company.findByPk(source.companyId);
    const targetUserId = await resolveTargetUser(requestingUser, source.companyId, data.userId !== undefined ? data.userId : source.userId);

    const visits = source.visits
      .slice()
      .sort((a, b) => a.sequence - b.sequence)
      .map((v) => ({ customerId: v.customerId, plannedTime: v.plannedTime, objective: v.objective }));

    await validatePlanInputs(company, planDate, visits);
    await assertNoExistingPlan(source.companyId, targetUserId, planDate);

    return withPlanNumberRetry(async (transaction) => {
      const countThatDay = await CallPlan.count({ where: { companyId: source.companyId, planDate }, transaction });
      const planNumber = planNumberFor(source.companyId, planDate, countThatDay + 1);

      const plan = await CallPlan.create(
        {
          planNumber,
          companyId: source.companyId,
          userId: targetUserId,
          createdById: requestingUser.id,
          planDate,
          status: CALL_PLAN_STATUS.DRAFT,
        },
        { transaction }
      );

      await CallPlanVisit.bulkCreate(
        visits.map((v, index) => ({
          companyId: source.companyId,
          callPlanId: plan.id,
          customerId: v.customerId,
          sequence: index + 1,
          plannedTime: v.plannedTime,
          objective: v.objective,
        })),
        { transaction }
      );

      return plan;
    });
  }

  /**
   * The requesting user's own plan for "today" (company timezone), whatever its status -
   * mobile's home screen renders a status banner for draft/submitted/rejected too, not just
   * approved/in_progress. null when there is none (every plan for today was cancelled, or
   * none exists).
   */
  static async getTodayPlan(requestingUser, companyFilter) {
    const companyId = companyFilter.companyId || requestingUser.companyId;
    const company = await Company.findByPk(companyId);
    if (!company) fail('Company not found', 404);

    await CallPlansService.closeStalePlans(company);

    const today = getCompanyToday(company);

    return CallPlan.findOne({
      where: { ...companyFilter, userId: requestingUser.id, planDate: today, status: { [Op.ne]: CALL_PLAN_STATUS.CANCELLED } },
      include: [
        { model: User, as: 'rep', attributes: ['id', 'name'] },
        {
          model: CallPlanVisit,
          as: 'visits',
          include: [{ model: Customer, as: 'customer', attributes: VISIT_CUSTOMER_ATTRS }],
        },
      ],
      order: [
        ['id', 'DESC'],
        [{ model: CallPlanVisit, as: 'visits' }, 'sequence', 'ASC'],
      ],
    });
  }

  /**
   * Auto-closes every plan in the company whose date has already passed without the rep
   * ending the day (edge case #3 in the design doc). Only approved/in_progress plans are
   * affected - a draft/submitted/rejected plan whose date passed just stays in that status,
   * there's nothing to auto-run for it. Called lazily (see closeStalePlansForRequest) from
   * every call-plan list/today request, plus the optional src/scripts/closeCallPlans.js
   * safety net for a company nobody happens to query on a given day.
   */
  static async closeStalePlans(company) {
    const today = getCompanyToday(company);
    const stalePlans = await CallPlan.findAll({
      where: {
        companyId: company.id,
        planDate: { [Op.lt]: today },
        status: { [Op.in]: [CALL_PLAN_STATUS.APPROVED, CALL_PLAN_STATUS.IN_PROGRESS] },
      },
    });

    for (const plan of stalePlans) {
      await sequelize.transaction((transaction) => completePlanAtomically(plan, transaction));
    }
  }

  /**
   * Resolves the single company a list-style request is scoped to and lazily auto-closes its
   * stale plans - skipped when no single company is resolvable (superadmin's unscoped
   * cross-company view has no one "today" to compute against).
   */
  static async closeStalePlansForRequest(companyFilter, requestingUser) {
    const companyId = companyFilter.companyId || requestingUser.companyId;
    if (!companyId) return;

    const company = await Company.findByPk(companyId);
    if (!company) return;

    await CallPlansService.closeStalePlans(company);
  }

  /**
   * Adds an unplanned visit to the rep's own, already-approved/in-progress plan for today.
   * Deliberately NOT available to a Sale Rep (user correction to the original design: a rep
   * runs only what was planned and approved; a manager/admin running their own plan keeps it).
   */
  static async addUnplannedVisit(id, companyFilter, requestingUser, data) {
    const plan = await CallPlan.findOne({ where: { id, ...companyFilter } });
    if (!plan) fail('Call plan not found', 404);

    if (plan.userId !== requestingUser.id) {
      fail('You can only add visits to your own plan', 403);
    }
    if (requestingUser.role === ROLES.SALE_REP && !requestingUser.unplannedVisitAccess) {
      fail('Sale Rep cannot add an unplanned visit', 403);
    }
    if (![CALL_PLAN_STATUS.APPROVED, CALL_PLAN_STATUS.IN_PROGRESS].includes(plan.status)) {
      fail('Visits can only be added to an approved or in-progress plan', 400);
    }

    const company = await Company.findByPk(plan.companyId);
    if (plan.planDate !== getCompanyToday(company)) {
      fail("Unplanned visits can only be added to today's plan", 400);
    }

    // Idempotent replay (offline sync, Phase 3): the device may resend this exact action
    // because it never saw the first response, even though the visit was actually created -
    // return that same visit instead of failing the "already in the plan" / unique-clientUuid
    // check below as if it were a genuine new attempt.
    if (data.clientUuid) {
      const replay = await CallPlanVisit.findOne({
        where: { callPlanId: plan.id, clientUuid: data.clientUuid },
        include: [{ model: Customer, as: 'customer', attributes: VISIT_CUSTOMER_ATTRS }],
      });
      if (replay) return replay;
    }

    const customer = await Customer.findOne({
      where: {
        id: data.customerId,
        companyId: plan.companyId,
        status: 'active',
        type: { [Op.in]: [CUSTOMER_TYPE.CUSTOMER, CUSTOMER_TYPE.BOTH] },
      },
    });
    if (!customer) fail('Customer is invalid, inactive, or not a customer of this company', 400);

    const existing = await CallPlanVisit.findOne({ where: { callPlanId: plan.id, customerId: customer.id } });
    if (existing) fail('This customer is already in the plan', 409);

    const maxSequence = (await CallPlanVisit.max('sequence', { where: { callPlanId: plan.id } })) || 0;

    const visit = await CallPlanVisit.create({
      companyId: plan.companyId,
      callPlanId: plan.id,
      customerId: customer.id,
      sequence: maxSequence + 1,
      objective: data.objective || null,
      isUnplanned: true,
      clientUuid: data.clientUuid || null,
    });

    return CallPlanVisit.findByPk(visit.id, {
      include: [{ model: Customer, as: 'customer', attributes: VISIT_CUSTOMER_ATTRS }],
    });
  }

  /**
   * Check in to a planned stop: GPS/time are recorded but never block the check-in (Decision
   * #3 in the design doc) - a missing/denied fix just stores locationStatus='unavailable'.
   * First check-in of the day moves the plan approved -> in_progress.
   */
  static async checkInVisit(visitId, companyFilter, requestingUser, data) {
    const visit = await loadOwnVisit(visitId, companyFilter, requestingUser);
    const plan = visit.callPlan;

    if (![CALL_PLAN_STATUS.APPROVED, CALL_PLAN_STATUS.IN_PROGRESS].includes(plan.status)) {
      fail('Plan must be approved or in progress to check in', 400);
    }
    if (visit.status !== VISIT_STATUS.PLANNED) {
      fail(`Cannot check in - visit is already ${visit.status}`, 400);
    }

    const company = await Company.findByPk(plan.companyId);
    if (plan.planDate !== getCompanyToday(company)) {
      fail('Can only check in on the plan date', 400);
    }
    const clientTime = assertClientTimeValid(company, data.clientTime, plan.planDate);

    // Only one open visit per rep at a time - the app should prompt to check out of it first.
    // Fast pre-check outside any transaction, so the common non-racing case fails without
    // the overhead of opening one; re-asserted authoritatively inside the transaction below.
    const openVisit = await CallPlanVisit.findOne({
      where: { status: VISIT_STATUS.CHECKED_IN },
      include: [{ model: CallPlan, as: 'callPlan', where: { userId: requestingUser.id }, attributes: [] }],
    });
    if (openVisit) {
      const error = new Error('You already have an open check-in - check out first');
      error.statusCode = 409;
      error.details = { openVisitId: openVisit.id };
      throw error;
    }

    const hasLocation = data.lat != null && data.lng != null;

    return sequelize.transaction(async (transaction) => {
      // Two near-simultaneous check-ins for the same rep would otherwise both pass the
      // pre-check above (neither's visit is CHECKED_IN yet, so there's no row for a
      // FOR UPDATE on the open-visit query itself to lock). Lock the rep's own User row
      // instead - not for its data, just to serialize the two transactions - so the second
      // one blocks until the first commits, then re-checks and correctly sees it.
      await User.findOne({ where: { id: requestingUser.id }, lock: transaction.LOCK.UPDATE, transaction });

      const stillOpenVisit = await CallPlanVisit.findOne({
        where: { status: VISIT_STATUS.CHECKED_IN },
        include: [{ model: CallPlan, as: 'callPlan', where: { userId: requestingUser.id }, attributes: [] }],
        transaction,
      });
      if (stillOpenVisit) {
        const error = new Error('You already have an open check-in - check out first');
        error.statusCode = 409;
        error.details = { openVisitId: stillOpenVisit.id };
        throw error;
      }

      await visit.update(
        {
          status: VISIT_STATUS.CHECKED_IN,
          checkInAt: clientTime,
          checkInLat: hasLocation ? data.lat : null,
          checkInLng: hasLocation ? data.lng : null,
          checkInAccuracyM: hasLocation ? (data.accuracyM ?? null) : null,
          locationStatus: hasLocation ? LOCATION_STATUS.OK : LOCATION_STATUS.UNAVAILABLE,
          serverCheckInAt: new Date(),
        },
        { transaction }
      );

      if (plan.status === CALL_PLAN_STATUS.APPROVED) {
        await plan.update({ status: CALL_PLAN_STATUS.IN_PROGRESS, startedAt: new Date() }, { transaction });
      }

      return visit;
    });
  }

  /**
   * Skip a planned stop (never visited) with a reason - only a visit still in 'planned' can be
   * skipped; a visit already checked in must be checked out instead.
   */
  static async skipVisit(visitId, companyFilter, requestingUser, data) {
    const visit = await loadOwnVisit(visitId, companyFilter, requestingUser);
    const plan = visit.callPlan;

    if (![CALL_PLAN_STATUS.APPROVED, CALL_PLAN_STATUS.IN_PROGRESS].includes(plan.status)) {
      fail('Plan must be approved or in progress to skip a visit', 400);
    }
    if (visit.status !== VISIT_STATUS.PLANNED) {
      fail(`Cannot skip - visit is already ${visit.status}`, 400);
    }

    const company = await Company.findByPk(plan.companyId);
    if (plan.planDate !== getCompanyToday(company)) {
      fail('Can only skip a visit on the plan date', 400);
    }
    assertClientTimeValid(company, data.clientTime, plan.planDate);

    return sequelize.transaction(async (transaction) => {
      await visit.update({ status: VISIT_STATUS.SKIPPED, skipReason: data.reason.trim() }, { transaction });

      if (plan.status === CALL_PLAN_STATUS.APPROVED) {
        await plan.update({ status: CALL_PLAN_STATUS.IN_PROGRESS, startedAt: new Date() }, { transaction });
      }

      return visit;
    });
  }

  /**
   * Check out of the currently checked-in stop with an outcome. A visit with a linked,
   * non-cancelled sale defaults to 'order_taken' when no outcome is sent.
   */
  static async checkOutVisit(visitId, companyFilter, requestingUser, data) {
    const visit = await loadOwnVisit(visitId, companyFilter, requestingUser);
    const plan = visit.callPlan;

    if (visit.status !== VISIT_STATUS.CHECKED_IN) {
      fail(`Cannot check out - visit is ${visit.status}, not checked in`, 400);
    }

    const company = await Company.findByPk(plan.companyId);
    const clientTime = assertClientTimeValid(company, data.clientTime, plan.planDate);

    let outcome = data.outcome;
    if (!outcome) {
      const linkedSale = await Sale.findOne({ where: { callPlanVisitId: visit.id, status: { [Op.ne]: 'cancelled' } } });
      outcome = linkedSale ? VISIT_OUTCOME.ORDER_TAKEN : null;
    }
    if (!outcome) fail('An outcome is required to check out', 400);
    if (outcome === VISIT_OUTCOME.OTHER && !data.notes?.trim()) {
      fail('Notes are required when the outcome is Other', 400);
    }

    const hasLocation = data.lat != null && data.lng != null;

    return sequelize.transaction(async (transaction) => {
      // Same convention as checkInVisit's own race fix - lock the rep's own User row so this
      // can never race a concurrent closeStalePlans sweep auto-closing this same visit right
      // at the plan-date boundary.
      await User.findOne({ where: { id: requestingUser.id }, lock: transaction.LOCK.UPDATE, transaction });

      await visit.reload({ transaction });
      if (visit.status !== VISIT_STATUS.CHECKED_IN) {
        fail(`This visit was already closed (now ${visit.status}) - refresh to see its current state`, 409);
      }

      await visit.update(
        {
          status: VISIT_STATUS.COMPLETED,
          checkOutAt: clientTime,
          checkOutLat: hasLocation ? data.lat : null,
          checkOutLng: hasLocation ? data.lng : null,
          checkOutAccuracyM: hasLocation ? (data.accuracyM ?? null) : null,
          locationStatus: hasLocation ? LOCATION_STATUS.OK : (visit.locationStatus || LOCATION_STATUS.UNAVAILABLE),
          serverCheckOutAt: new Date(),
          outcome,
          notes: data.notes?.trim() || visit.notes,
        },
        { transaction }
      );

      return visit;
    });
  }

  /**
   * Replays a batch of offline actions queued by the mobile app (Phase 3), in the order the
   * device queued them. Each action runs in its own try/catch so one failure doesn't abort
   * the rest of the batch - a later action can legitimately depend on an earlier one in the
   * same batch (e.g. check-in then check-out of the same visit).
   *
   * Idempotent by clientUuid via call_plan_sync_log: a replayed action (the device queued it
   * again because it never saw the first response) returns the original result instead of
   * being reprocessed - this matters because check_in/check_out/skip mutate an existing visit
   * by id and would otherwise fail validation ("already checked in") on the second attempt
   * even though the first one actually succeeded. add_visit has its own, visit-row-level
   * idempotency check too (see addUnplannedVisit).
   */
  static async processSyncActions(requestingUser, companyFilter, actions) {
    const companyId = companyFilter.companyId || requestingUser.companyId;
    const results = [];

    for (const action of actions) {
      const { clientUuid, type, visitId, callPlanId, payload = {} } = action;

      const logged = await CallPlanSyncLog.findOne({ where: { clientUuid } });
      if (logged) {
        results.push({ clientUuid, ...logged.resultJson });
        continue;
      }

      try {
        const visit = await CallPlansService.runSyncAction(type, { visitId, callPlanId, payload, clientUuid }, companyFilter, requestingUser);
        const result = { ok: true, visitId: visit.id };
        await CallPlanSyncLog.create({ companyId, clientUuid, actionType: type, visitId: visit.id, resultJson: result });
        results.push({ clientUuid, ...result });
      } catch (error) {
        // Same operational/non-operational split errorHandler.js uses: a fail()-thrown error
        // (has .statusCode) carries a safe, intentional message - anything else (e.g. a race
        // on add_visit's clientUuid losing to the unique constraint) is logged server-side and
        // never echoed back raw.
        if (error.statusCode) {
          results.push({ clientUuid, ok: false, message: error.message });
        } else {
          console.error('Sync action failed:', error);
          results.push({ clientUuid, ok: false, message: 'This action could not be processed' });
        }
      }
    }

    return results;
  }

  /**
   * Plan-vs-actual map data for a single day (Phase 4). One row per visit across every rep
   * (or one rep, via userId) with a plan that date, carrying enough to place/colour/order a
   * marker and show its popup - sequence is the visit's ACTUAL order (by check-in time, visits
   * never checked in sort last by their planned sequence), not the planned sequence, since the
   * map shows what happened, not what was planned.
   */
  static async getMapData(companyFilter, requestingUser, { date, userId }) {
    const companyId = companyFilter.companyId || requestingUser.companyId;
    const company = await Company.findByPk(companyId);
    if (!company) fail('Company not found', 404);

    await CallPlansService.closeStalePlans(company);

    const planDate = date || getCompanyToday(company);

    const whereClause = { ...companyFilter, planDate, status: { [Op.ne]: CALL_PLAN_STATUS.CANCELLED } };
    if (userId) whereClause.userId = parseInt(userId);

    const plans = await CallPlan.findAll({
      where: whereClause,
      include: [
        { model: User, as: 'rep', attributes: ['id', 'name'] },
        {
          model: CallPlanVisit,
          as: 'visits',
          include: [
            { model: Customer, as: 'customer', attributes: ['id', 'name', 'customerCode'] },
            { model: Sale, as: 'sales', attributes: ['id', 'total', 'status'] },
          ],
        },
      ],
    });

    const rows = [];
    for (const plan of plans) {
      const visits = plan.visits
        .slice()
        .sort((a, b) => {
          // Actual order: by check-in time when present, else fall back to planned sequence
          // (keeps never-visited stops in a stable, sensible position in the side list).
          if (a.checkInAt && b.checkInAt) return new Date(a.checkInAt) - new Date(b.checkInAt);
          if (a.checkInAt) return -1;
          if (b.checkInAt) return 1;
          return a.sequence - b.sequence;
        });

      visits.forEach((visit, index) => {
        const salesTotal = (visit.sales || [])
          .filter((s) => s.status !== 'cancelled')
          .reduce((sum, s) => sum + parseFloat(s.total || 0), 0);

        rows.push({
          visitId: visit.id,
          rep: { id: plan.userId, name: plan.rep?.name || 'Unknown' },
          customer: visit.customer ? { id: visit.customer.id, name: visit.customer.name, customerCode: visit.customer.customerCode } : null,
          plannedSequence: visit.sequence,
          actualSequence: visit.checkInAt ? index + 1 : null,
          status: visit.status,
          isUnplanned: visit.isUnplanned,
          checkInAt: visit.checkInAt,
          checkInLat: visit.checkInLat,
          checkInLng: visit.checkInLng,
          checkOutAt: visit.checkOutAt,
          outcome: visit.outcome,
          locationStatus: visit.locationStatus,
          salesTotal,
        });
      });
    }

    return { planDate, visits: rows };
  }

  static async runSyncAction(type, { visitId, callPlanId, payload, clientUuid }, companyFilter, requestingUser) {
    switch (type) {
      case 'check_in':
        return CallPlansService.checkInVisit(visitId, companyFilter, requestingUser, payload);
      case 'check_out':
        return CallPlansService.checkOutVisit(visitId, companyFilter, requestingUser, payload);
      case 'skip':
        return CallPlansService.skipVisit(visitId, companyFilter, requestingUser, payload);
      case 'add_visit':
        return CallPlansService.addUnplannedVisit(callPlanId, companyFilter, requestingUser, { ...payload, clientUuid });
      default:
        fail(`Unknown sync action type: ${type}`, 400);
    }
  }
}

module.exports = CallPlansService;
