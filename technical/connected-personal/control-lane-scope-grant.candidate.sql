-- REVIEW ONLY. Never apply automatically to hosted infrastructure.
-- Existing boolean predicate checks trial approval, subject/account, login and expiry.
-- No new RLS policy, role, Auth/QA/identity SELECT or mutating function access.
BEGIN;
GRANT EXECUTE ON FUNCTION bfit_account.customer_trial_scope_matches(uuid,uuid) TO bfit_customer_control_gateway;
COMMIT;
-- Rollback: REVOKE EXECUTE ON FUNCTION bfit_account.customer_trial_scope_matches(uuid,uuid) FROM bfit_customer_control_gateway;
