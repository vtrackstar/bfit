-- Install qualified credential retirement/lifecycle fence, no admission change.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='15s';
LOCK TABLE bfit_account.customer_release_gate IN SHARE MODE;
LOCK TABLE bfit_customer_state.credential IN SHARE ROW EXCLUSIVE MODE;
DO $guard$
BEGIN
 IF current_user<>'postgres' OR NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled) OR EXISTS(SELECT 1 FROM bfit_customer_state.credential) OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='bfit_credential_lifecycle_owner') OR to_regprocedure('bfit_customer_state.guard_credential_lifecycle()') IS NOT NULL OR EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='bfit_customer_state.credential'::regclass AND tgname='bfit_credential_lifecycle') THEN RAISE EXCEPTION 'lifecycle prerequisite changed'; END IF;
END $guard$;
CREATE ROLE bfit_credential_lifecycle_owner NOLOGIN NOINHERIT NOBYPASSRLS;
GRANT USAGE ON SCHEMA bfit_account,bfit_customer_state TO bfit_credential_lifecycle_owner;
GRANT SELECT(account_id,auth_subject,lifecycle) ON bfit_account.identity TO bfit_credential_lifecycle_owner;
CREATE POLICY credential_lifecycle_identity ON bfit_account.identity FOR SELECT TO bfit_credential_lifecycle_owner USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND lifecycle='active');
CREATE FUNCTION bfit_customer_state.guard_credential_lifecycle() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.account IS DISTINCT FROM OLD.account OR NEW.subject IS DISTINCT FROM OLD.subject OR NEW.ref IS DISTINCT FROM OLD.ref OR NEW.session IS DISTINCT FROM OLD.session OR (OLD.state='retired' AND NEW.state<>'retired') THEN RAISE EXCEPTION 'credential lifecycle held' USING ERRCODE='40001';END IF;
  IF NEW.state='retired' THEN RETURN NEW;END IF;
 END IF;
 IF NEW.state NOT IN ('ready','pending') OR coalesce(current_setting('bfit.training_account',true),'')<>'' OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR NOT pg_try_advisory_xact_lock(hashtextextended(NEW.account::text,58241029)) THEN RAISE EXCEPTION 'credential lifecycle held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject',NEW.subject::text,true);PERFORM set_config('bfit.training_account',NEW.account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=NEW.account AND i.auth_subject=NEW.subject AND i.lifecycle='active') THEN RAISE EXCEPTION 'credential lifecycle held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 RETURN NEW;
END;
$fn$;
CREATE TRIGGER bfit_credential_lifecycle BEFORE INSERT OR UPDATE ON bfit_customer_state.credential FOR EACH ROW EXECUTE FUNCTION bfit_customer_state.guard_credential_lifecycle();
ALTER TABLE bfit_customer_state.credential ENABLE ALWAYS TRIGGER bfit_credential_lifecycle;
-- The new role is nonlogin and has only three identity-column grants.
-- Preserve the automatic creator ADMIN-only membership; revoke the separate temporary SET grant.
DO $membership$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_credential_lifecycle_owner'::regrole AND member='postgres'::regrole AND grantor<>'postgres'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR (SELECT count(*) FROM pg_auth_members WHERE roleid='bfit_credential_lifecycle_owner'::regrole AND member='postgres'::regrole)<>1 THEN RAISE EXCEPTION 'unexpected new role membership'; END IF;
END $membership$;
GRANT bfit_credential_lifecycle_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_customer_state TO bfit_credential_lifecycle_owner;
ALTER FUNCTION bfit_customer_state.guard_credential_lifecycle() OWNER TO bfit_credential_lifecycle_owner;
REVOKE ALL ON FUNCTION bfit_customer_state.guard_credential_lifecycle() FROM PUBLIC,anon,authenticated,service_role;
REVOKE CREATE ON SCHEMA bfit_customer_state FROM bfit_credential_lifecycle_owner;
REVOKE bfit_credential_lifecycle_owner FROM postgres GRANTED BY postgres RESTRICT;
DO $verify$
BEGIN
 IF (SELECT count(*) FROM pg_auth_members WHERE roleid='bfit_credential_lifecycle_owner'::regrole AND member='postgres'::regrole AND grantor<>'postgres'::regrole AND admin_option AND NOT inherit_option AND NOT set_option)<>1 OR pg_has_role(current_user,'bfit_credential_lifecycle_owner','SET') OR pg_has_role(current_user,'bfit_credential_lifecycle_owner','USAGE') OR has_schema_privilege('bfit_credential_lifecycle_owner','bfit_customer_state','CREATE') OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid='bfit_customer_state.guard_credential_lifecycle()'::regprocedure AND proowner='bfit_credential_lifecycle_owner'::regrole AND prosecdef) OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='bfit_customer_state.credential'::regclass AND tgname='bfit_credential_lifecycle' AND tgenabled='A') OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='bfit_credential_lifecycle_owner' AND (rolcanlogin OR rolinherit OR rolbypassrls OR rolsuper OR rolcreaterole)) THEN RAISE EXCEPTION 'lifecycle role verification failed'; END IF;
END $verify$;
COMMIT;
