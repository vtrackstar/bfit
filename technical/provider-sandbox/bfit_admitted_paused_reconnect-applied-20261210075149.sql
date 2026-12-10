-- Hosted sandbox migration readback; reconnect paused account.
BEGIN;
-- Reconnect to a paused account without enabling sync or changing account state.
-- Existing QA admission and all owner/session restrictions are unchanged.
GRANT bfit_account_enroller TO postgres WITH SET TRUE;
GRANT CREATE ON SCHEMA bfit_account TO bfit_account_enroller;
SET LOCAL ROLE bfit_account_enroller;
CREATE OR REPLACE FUNCTION bfit_account.enroll_admitted(p_explicit boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE sub uuid; aid uuid; lifecycle_value text; rev bigint;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_explicit IS DISTINCT FROM true OR coalesce(current_setting('bfit.enrollment_subject',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.admitted_session_subject();
 IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('bfit-enrollment:'||sub::text,0));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.enrollment_subject',sub::text,true);
 INSERT INTO bfit_account.identity(auth_subject) VALUES(sub) ON CONFLICT(auth_subject) DO NOTHING;
 SELECT i.account_id,i.lifecycle,i.revision INTO aid,lifecycle_value,rev FROM bfit_account.identity i WHERE i.auth_subject=sub;
 PERFORM set_config('bfit.enrollment_subject','',true);
 IF aid IS NULL OR lifecycle_value NOT IN ('active','paused') THEN RETURN hold; END IF;
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN jsonb_build_object('status','account-ready','accountId',aid,'revision',rev,'uploadAuthorized',false,'releaseAdmission',false);
END;
$function$
;
RESET ROLE;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_account_enroller;
GRANT bfit_account_enroller TO postgres WITH SET FALSE;
COMMIT;
