-- Revoke default EXECUTE as the actual function owner, not as postgres.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='15s';
LOCK TABLE bfit_account.customer_release_gate IN SHARE MODE;
DO $guard$
BEGIN
 IF current_user<>'postgres' OR NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled) OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid='bfit_customer_state.guard_credential_lifecycle()'::regprocedure AND proowner='bfit_credential_lifecycle_owner'::regrole AND prosecdef) OR NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_credential_lifecycle_owner'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR (SELECT count(*) FROM pg_auth_members WHERE roleid='bfit_credential_lifecycle_owner'::regrole AND member='postgres'::regrole)<>1 THEN RAISE EXCEPTION 'owner ACL prerequisite changed'; END IF;
END $guard$;
GRANT bfit_credential_lifecycle_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
SET LOCAL ROLE bfit_credential_lifecycle_owner;
REVOKE ALL ON FUNCTION bfit_customer_state.guard_credential_lifecycle() FROM PUBLIC,anon,authenticated,service_role;
RESET ROLE;
REVOKE bfit_credential_lifecycle_owner FROM postgres GRANTED BY postgres RESTRICT;
DO $verify$
BEGIN
 IF has_function_privilege('anon','bfit_customer_state.guard_credential_lifecycle()','EXECUTE') OR has_function_privilege('authenticated','bfit_customer_state.guard_credential_lifecycle()','EXECUTE') OR has_function_privilege('service_role','bfit_customer_state.guard_credential_lifecycle()','EXECUTE') OR pg_has_role(current_user,'bfit_credential_lifecycle_owner','SET') OR has_schema_privilege('bfit_credential_lifecycle_owner','bfit_customer_state','CREATE') OR (SELECT count(*) FROM pg_auth_members WHERE roleid='bfit_credential_lifecycle_owner'::regrole AND member='postgres'::regrole)<>1 THEN RAISE EXCEPTION 'owner ACL verification failed'; END IF;
END $verify$;
COMMIT;
