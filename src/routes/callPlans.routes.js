const express = require('express');
const CallPlansController = require('../controllers/callPlans.controller');
const { authenticate, checkSaleRep } = require('../middleware/auth');
const { companyScope, requireCallPlanAccess } = require('../middleware/companyScope');
const { callPlanValidation, paginationValidation } = require('../middleware/validate');

const router = express.Router();

// All routes require authentication, company scope, and Call Plan access (company flag +
// user access/admin role - Sale Rep included, unlike Credit Control/Expense Tracker).
router.use(authenticate);
router.use(companyScope);
router.use(requireCallPlanAccess);
router.use(checkSaleRep);

// /map is Phase 4. /eligible-reps and /today must come before /:id so Express doesn't match
// them as an :id param.
router.get('/eligible-reps', CallPlansController.getEligibleReps);
router.get('/today', CallPlansController.getToday);
router.get('/', paginationValidation, CallPlansController.getAll);
router.post('/', callPlanValidation.create, CallPlansController.create);
router.post('/sync', callPlanValidation.sync, CallPlansController.sync);

// Visit-level execution actions (Phase 2) - path starts with "visits", so it never collides
// with "/:id/...".
router.post('/visits/:visitId/check-in', callPlanValidation.checkIn, CallPlansController.checkIn);
router.post('/visits/:visitId/check-out', callPlanValidation.checkOut, CallPlansController.checkOut);
router.post('/visits/:visitId/skip', callPlanValidation.skip, CallPlansController.skip);

router.get('/:id', CallPlansController.getById);
router.put('/:id', callPlanValidation.update, CallPlansController.update);
router.patch('/:id/status', callPlanValidation.statusUpdate, CallPlansController.updateStatus);
router.post('/:id/copy', callPlanValidation.copy, CallPlansController.copy);
router.post('/:id/visits', callPlanValidation.addVisit, CallPlansController.addVisit);

module.exports = router;
