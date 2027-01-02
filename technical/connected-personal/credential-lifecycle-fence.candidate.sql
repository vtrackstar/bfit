-- REVIEW ONLY. Disposable account lifecycle fence for credential publication.
-- State paths acquire browser/credential locks first. Try the shared account
-- lock without waiting, preserving the opposite-order retirement safety rule.
BEGIN;
-- Use a non-login owner with no inherited privileges or RLS bypass for this narrow trigger.
CREATE ROLE bfit_credential_lifecycle_owner NOLOGIN NOINHERIT NOBYPASSRLS;
GRANT USAGE ON SCHEMA bfit_account,bfit_customer_state TO bfit_credential_lifecycle_owner;
GRANT SELECT(account_id,auth_subject,lifecycle) ON bfit_account.identity TO bfit_credential_lifecycle_owner;
-- The trigger can observe only the exact active account and subject in its scoped context.
CREATE POLICY credential_lifecycle_identity ON bfit_account.identity FOR SELECT TO bfit_credential_lifecycle_owner USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND lifecycle='active');
CREATE FUNCTION bfit_customer_state.guard_credential_lifecycle() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
BEGIN
 IF TG_OP='UPDATE' THEN
  -- Credential identity fields cannot be reassigned and a retired credential cannot return to an active state.
  IF NEW.account IS DISTINCT FROM OLD.account OR NEW.subject IS DISTINCT FROM OLD.subject OR NEW.ref IS DISTINCT FROM OLD.ref OR NEW.session IS DISTINCT FROM OLD.session OR (OLD.state='retired' AND NEW.state<>'retired') THEN RAISE EXCEPTION 'credential lifecycle held' USING ERRCODE='40001';END IF;
  -- Permit the retirement transition without requiring the account to remain active.
  IF NEW.state='retired' THEN RETURN NEW;END IF;
 END IF;
 -- New or renewed credentials require a clean context and the nonblocking account lock; contention fails closed.
 IF NEW.state NOT IN ('ready','pending') OR coalesce(current_setting('bfit.training_account',true),'')<>'' OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR NOT pg_try_advisory_xact_lock(hashtextextended(NEW.account::text,58241029)) THEN RAISE EXCEPTION 'credential lifecycle held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject',NEW.subject::text,true);PERFORM set_config('bfit.training_account',NEW.account::text,true);
 -- Require the actual identity lifecycle to be active before credential publication.
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=NEW.account AND i.auth_subject=NEW.subject AND i.lifecycle='active') THEN RAISE EXCEPTION 'credential lifecycle held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 RETURN NEW;
END;
$fn$;
ALTER FUNCTION bfit_customer_state.guard_credential_lifecycle() OWNER TO bfit_credential_lifecycle_owner;
REVOKE ALL ON FUNCTION bfit_customer_state.guard_credential_lifecycle() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER bfit_credential_lifecycle BEFORE INSERT OR UPDATE ON bfit_customer_state.credential FOR EACH ROW EXECUTE FUNCTION bfit_customer_state.guard_credential_lifecycle();
-- Keep the lifecycle guard enabled for all replication-role modes; this is not a substitute for provider verification.
ALTER TABLE bfit_customer_state.credential ENABLE ALWAYS TRIGGER bfit_credential_lifecycle;
COMMIT;
-- Does not admit a session or replace provider verification. Pending PKCE
-- and browser flow cleanup and hosted role compatibility remain separate.
