-- Adds users.unplannedVisitAccess - a sub-permission of callPlanAccess that lets a Sale Rep
-- add an unplanned visit to their own plan from the mobile app (every other role was already
-- allowed; see addUnplannedVisit in src/services/callPlans.service.js). Defaults to false so no
-- existing Sale Rep silently gains this on deploy.
--
-- sync() only creates tables that don't exist yet and never adds columns to an existing table
-- (see migrations/013_add_call_plan.sql), so this ALTER must be run by hand on every database
-- that already has a users table (every real environment).
--
-- Safe to re-run: IF NOT EXISTS guarded.

BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS "unplannedVisitAccess" BOOLEAN NOT NULL DEFAULT false;

COMMIT;

-- Verify: column should exist on users.
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_name = 'users' AND column_name = 'unplannedVisitAccess';
