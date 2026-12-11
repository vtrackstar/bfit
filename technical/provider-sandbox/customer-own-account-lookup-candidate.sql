-- Private candidate only. Read-only existing-account lookup, never enrollment.
-- Separate restricted owner and RLS policy; no direct API or public grants.
CREATE ROLE bfit_customer_lookup_owner NOLOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOSUPERUSER;
GRANT USAGE ON SCHEMA bfit_account TO bfit_customer_lookup_owner;
GRANT SELECT(account_id,auth_subject,lifecycle) ON bfit_account.identity TO bfit_customer_lookup_owner;
GRANT EXECUTE ON FUNCTION bfit_account.customer_session_subject() TO bfit_customer_lookup_owner;
CREATE POLICY customer_lookup_identity_read ON bfit_account.identity FOR SELECT TO bfit_customer_lookup_owner
 USING (auth_subject=nullif(current_setting('bfit.enrollment_subject',true),'')::uuid);
CREATE FUNCTION bfit_account.customer_own_account()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $lookup$
DECLARE sub uuid; aid uuid;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF coalesce(current_setting('bfit.enrollment_subject',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.customer_session_subject();
 IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM set_config('bfit.enrollment_subject',sub::text,true);
 SELECT i.account_id INTO aid FROM bfit_account.identity i WHERE i.auth_subject=sub AND i.lifecycle IN ('active','paused');
 PERFORM set_config('bfit.enrollment_subject','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF aid IS NULL OR aid=sub THEN RETURN hold; END IF;
 RETURN jsonb_build_object('status','own-account-verified','accountId',aid,'releaseAdmission',false);
END;
$lookup$;
ALTER FUNCTION bfit_account.customer_own_account() OWNER TO bfit_customer_lookup_owner;
REVOKE ALL ON FUNCTION bfit_account.customer_own_account() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_own_account() TO bfit_customer_control_gateway;
-- No grant for direct reads, insert/update/delete, or session helper to gateway.
