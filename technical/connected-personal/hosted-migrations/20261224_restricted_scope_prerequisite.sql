-- Hosted restricted-trial predicate grant, independent of the control helper.
BEGIN;
SET LOCAL lock_timeout='2s';
LOCK TABLE bfit_account.customer_release_gate IN SHARE MODE;
DO $guard$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled)
 OR to_regprocedure('bfit_account.customer_trial_scope_matches(uuid,uuid)') IS NULL
 THEN RAISE EXCEPTION 'host scope prerequisite changed'; END IF;
END $guard$;
GRANT EXECUTE ON FUNCTION bfit_account.customer_trial_scope_matches(uuid,uuid) TO bfit_customer_control_gateway;
COMMIT;
