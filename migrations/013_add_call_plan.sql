-- Adds the Call Plan module (Phase 1 -- planning only: check-in/out columns on
-- call_plan_visits aren't written by the backend yet, but the full shape is created now so
-- Phase 2 doesn't need another migration for its own columns).
--
-- Two opt-in switches, same pattern as Credit Control / Expense Tracker:
--   1. companies.callPlanEnabled - superadmin-controlled, for the whole tenant.
--   2. users.callPlanAccess      - the tenant admin grants this per user. UNLIKE Credit
--      Control/Expense Tracker, a Sale Rep CAN be granted this one.
--
-- companies.timezone is new too: Call Plan's "today" (plan dates, auto-close) is always
-- computed in the company's own timezone, never server UTC (the app server runs UTC).
--
-- call_plans/call_plan_visits are created here rather than left to sequelize.sync(), so their
-- indexes/constraints land in the same run. sync() only creates tables that don't exist yet and
-- never adds columns/constraints to an existing table, so the ALTERs here must be run by hand on
-- every database that already has companies/users/sales/customers (every real environment).
--
-- Must be run before the backend that uses these columns is deployed.
-- Safe to re-run: every statement is IF NOT EXISTS (or guarded before ADD CONSTRAINT).

BEGIN;

ALTER TABLE companies ADD COLUMN IF NOT EXISTS "callPlanEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS "timezone" VARCHAR(50) NOT NULL DEFAULT 'Asia/Yangon';
ALTER TABLE users ADD COLUMN IF NOT EXISTS "callPlanAccess" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS "callPlanVisitId" INTEGER NULL;

CREATE TABLE IF NOT EXISTS call_plans (
  id SERIAL PRIMARY KEY,
  "planNumber" VARCHAR(50) NOT NULL UNIQUE,
  "companyId" INTEGER NOT NULL REFERENCES companies(id),
  "userId" INTEGER NOT NULL REFERENCES users(id),
  "createdById" INTEGER NOT NULL REFERENCES users(id),
  "approvedById" INTEGER REFERENCES users(id),
  "planDate" DATE NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  notes TEXT,
  "rejectionReason" TEXT,
  "submittedAt" TIMESTAMP WITH TIME ZONE,
  "approvedAt" TIMESTAMP WITH TIME ZONE,
  "startedAt" TIMESTAMP WITH TIME ZONE,
  "completedAt" TIMESTAMP WITH TIME ZONE,
  "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- One non-cancelled plan per rep per date - a cancelled plan can be replaced by a new one for
-- the same rep/date, hence the partial index rather than a plain unique constraint.
CREATE UNIQUE INDEX IF NOT EXISTS call_plans_user_date_unique
  ON call_plans ("companyId", "userId", "planDate") WHERE status <> 'cancelled';
CREATE INDEX IF NOT EXISTS call_plans_company_date_idx ON call_plans ("companyId", "planDate");

CREATE TABLE IF NOT EXISTS call_plan_visits (
  id SERIAL PRIMARY KEY,
  "companyId" INTEGER NOT NULL REFERENCES companies(id),
  "callPlanId" INTEGER NOT NULL REFERENCES call_plans(id) ON DELETE CASCADE,
  "customerId" INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  sequence SMALLINT NOT NULL,
  "plannedTime" TIME,
  objective VARCHAR(30),
  "isUnplanned" BOOLEAN NOT NULL DEFAULT false,
  status VARCHAR(20) NOT NULL DEFAULT 'planned',
  "checkInAt" TIMESTAMP WITH TIME ZONE,
  "checkInLat" DECIMAL(10,7),
  "checkInLng" DECIMAL(10,7),
  "checkInAccuracyM" INTEGER,
  "checkOutAt" TIMESTAMP WITH TIME ZONE,
  "checkOutLat" DECIMAL(10,7),
  "checkOutLng" DECIMAL(10,7),
  "checkOutAccuracyM" INTEGER,
  "locationStatus" VARCHAR(20),
  outcome VARCHAR(30),
  notes TEXT,
  "skipReason" VARCHAR(255),
  "serverCheckInAt" TIMESTAMP WITH TIME ZONE,
  "serverCheckOutAt" TIMESTAMP WITH TIME ZONE,
  "clientUuid" UUID UNIQUE,
  "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE ("callPlanId", "customerId")
);

CREATE INDEX IF NOT EXISTS call_plan_visits_plan_seq_idx ON call_plan_visits ("callPlanId", sequence);
CREATE INDEX IF NOT EXISTS call_plan_visits_company_customer_checkin_idx ON call_plan_visits ("companyId", "customerId", "checkInAt");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_call_plan_visit_fk') THEN
    ALTER TABLE sales ADD CONSTRAINT sales_call_plan_visit_fk
      FOREIGN KEY ("callPlanVisitId") REFERENCES call_plan_visits(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS sales_call_plan_visit_id_idx ON sales ("callPlanVisitId");

COMMIT;

-- Verify: new columns should exist on companies/users/sales, and both new tables plus their
-- indexes/constraint should be listed.
SELECT table_name, column_name
FROM information_schema.columns
WHERE (table_name = 'companies' AND column_name IN ('callPlanEnabled', 'timezone'))
   OR (table_name = 'users' AND column_name = 'callPlanAccess')
   OR (table_name = 'sales' AND column_name = 'callPlanVisitId')
ORDER BY table_name, column_name;

SELECT table_name FROM information_schema.tables WHERE table_name IN ('call_plans', 'call_plan_visits');

SELECT indexname FROM pg_indexes WHERE indexname IN (
  'call_plans_user_date_unique', 'call_plans_company_date_idx',
  'call_plan_visits_plan_seq_idx', 'call_plan_visits_company_customer_checkin_idx',
  'sales_call_plan_visit_id_idx'
);

SELECT conname FROM pg_constraint WHERE conname = 'sales_call_plan_visit_fk';
