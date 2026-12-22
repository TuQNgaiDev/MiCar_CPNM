-- Run after deploying code that no longer queries these tables, with a DB backup.
-- RESTRICT deliberately prevents deletion of unexpected dependent objects.
BEGIN;

DROP TABLE IF EXISTS reviews RESTRICT;

DROP TABLE IF EXISTS contact_messages RESTRICT;

DROP TABLE IF EXISTS employee_activity_events RESTRICT;

COMMIT;
