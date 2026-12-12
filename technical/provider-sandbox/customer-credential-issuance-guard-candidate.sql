-- Dormant issuance guard; only install after confirming enrollment and lifecycle lock compatibility.

-- An independent no-login trigger owner may see the exact identity only.
-- Shared account lock serializes issuance with reviewed lifecycle changes.
CREATE ROLE bfit_credential_issuer_guard NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT USAGE ON SCHEMA bfit_account,bfit_customer_state TO bfit_credential_issuer_guard;
GRANT SELECT(account_id,auth_subject,lifecycle) ON bfit_account.identity TO bfit_credential_issuer_guard;
CREATE POLICY credential_issuance_identity_read ON bfit_account.identity FOR SELECT TO bfit_credential_issuer_guard USING (
 account_id=nullif(current_setting('bfit.issuance_account',true),'')::uuid
 AND auth_subject=nullif(current_setting('bfit.issuance_subject',true),'')::uuid);
CREATE FUNCTION bfit_customer_state.guard_credential_issuance()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $issue$
DECLARE allowed boolean;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.account IS DISTINCT FROM OLD.account OR NEW.subject IS DISTINCT FROM OLD.subject OR NEW.session IS DISTINCT FROM OLD.session OR NEW.ref IS DISTINCT FROM OLD.ref THEN
   RAISE EXCEPTION 'credential identity immutable' USING ERRCODE='42501';
  END IF;
  IF OLD.state='retired' AND NEW.state<>'retired' THEN RAISE EXCEPTION 'credential retired' USING ERRCODE='42501';END IF;
 END IF;
 IF NEW.state='retired' THEN RETURN NEW;END IF;
 IF coalesce(current_setting('bfit.issuance_account',true),'')<>'' OR coalesce(current_setting('bfit.issuance_subject',true),'')<>'' THEN
  RAISE EXCEPTION 'credential context occupied' USING ERRCODE='42501';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.account::text,58241029));
 PERFORM set_config('bfit.issuance_account',NEW.account::text,true);
 PERFORM set_config('bfit.issuance_subject',NEW.subject::text,true);
 SELECT EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=NEW.account AND i.auth_subject=NEW.subject AND i.lifecycle IN ('active','paused')) INTO allowed;
 PERFORM set_config('bfit.issuance_account','',true);
 PERFORM set_config('bfit.issuance_subject','',true);
 IF NOT allowed THEN RAISE EXCEPTION 'credential issuance held' USING ERRCODE='42501';END IF;
 RETURN NEW;
END;
$issue$;
ALTER FUNCTION bfit_customer_state.guard_credential_issuance() OWNER TO bfit_credential_issuer_guard;
REVOKE ALL ON FUNCTION bfit_customer_state.guard_credential_issuance() FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_state_gateway;
CREATE TRIGGER credential_issuance_fence BEFORE INSERT OR UPDATE ON bfit_customer_state.credential
FOR EACH ROW EXECUTE FUNCTION bfit_customer_state.guard_credential_issuance();
