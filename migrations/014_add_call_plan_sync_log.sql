-- Call Plan Phase 3: offline sync support.
--
-- call_plan_sync_log records one row per successfully-processed sync action (check_in,
-- check_out, skip, add_visit), keyed by the mobile app's own clientUuid. A replayed action
-- (same clientUuid resubmitted because the device never saw the first response) is detected
-- by this table and its original result is returned instead of being reprocessed - this
-- matters because check_in/check_out/skip mutate an existing visit row by id, so blindly
-- reprocessing would otherwise fail validation ("already checked in") on the second attempt
-- even though the first attempt actually succeeded server-side.
--
-- Safe to re-run: table/index creation is IF NOT EXISTS.

BEGIN;

CREATE TABLE IF NOT EXISTS call_plan_sync_log (
  id SERIAL PRIMARY KEY,
  "companyId" INTEGER NOT NULL REFERENCES companies(id),
  "clientUuid" UUID NOT NULL UNIQUE,
  "actionType" VARCHAR(20) NOT NULL,
  "visitId" INTEGER REFERENCES call_plan_visits(id) ON DELETE SET NULL,
  "resultJson" JSONB NOT NULL,
  "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS call_plan_sync_log_company_idx ON call_plan_sync_log ("companyId");

COMMIT;

-- Verify: table and index should be listed.
SELECT table_name FROM information_schema.tables WHERE table_name = 'call_plan_sync_log';
SELECT indexname FROM pg_indexes WHERE indexname = 'call_plan_sync_log_company_idx';
