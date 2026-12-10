-- Hosted sandbox migration readback; QA-only admission.
BEGIN;
-- Real portable-account enrollment and disabled consent initialization.
-- Current admission: pinned disposable QA subject only. No production release.
CREATE FUNCTION bfit_account.admitted_session_subject() RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; sid uuid;
BEGIN
 IF NOT bfit_account.qa_session_active() THEN RETURN NULL; END IF;
 sub:=auth.uid(); sid:=(auth.jwt()->>'session_id')::uuid;
 PERFORM 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id
 JOIN bfit_account.qa_native_subject q ON q.subject=u.id
 WHERE s.id=sid AND s.user_id=sub AND u.id=sub
 AND u.email='bfit-qa-test@example.com' AND u.role='authenticated'
 AND u.is_anonymous IS FALSE AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
 AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
 AND (s.not_after IS NULL OR s.not_after>clock_timestamp())
 FOR SHARE OF s,u,q;
 IF NOT FOUND OR (auth.jwt()->>'exp')::bigint<=extract(epoch from clock_timestamp()) THEN RETURN NULL; END IF;
 RETURN sub;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.admitted_session_subject() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.admitted_session_subject() TO bfit_account_enroller,bfit_training_controller;

CREATE FUNCTION bfit_account.enroll_admitted(p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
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
 IF aid IS NULL OR lifecycle_value<>'active' THEN RETURN hold; END IF;
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN jsonb_build_object('status','account-ready','accountId',aid,'revision',rev,'uploadAuthorized',false,'releaseAdmission',false);
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.enroll_admitted(boolean) FROM PUBLIC,anon,authenticated,service_role;
-- PostgreSQL 17 grants creator ADMIN but not SET by default. Temporarily allow
-- the existing database administrator to transfer ownership, then restore
-- the original membership flags in the same transaction. No API role membership.
GRANT bfit_account_enroller TO postgres WITH SET TRUE;
GRANT CREATE ON SCHEMA bfit_account TO bfit_account_enroller;
ALTER FUNCTION bfit_account.enroll_admitted(boolean) OWNER TO bfit_account_enroller;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_account_enroller;
GRANT bfit_account_enroller TO postgres WITH SET FALSE;

CREATE FUNCTION bfit_account.initialize_admitted_consent(p_account uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; life text; ir bigint; cv bfit_training_candidate.consent%ROWTYPE;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.admitted_session_subject();
 IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT i.lifecycle,i.revision INTO life,ir FROM bfit_account.identity i WHERE i.account_id=p_account AND i.auth_subject=sub;
 IF life='active' AND ir=1 THEN
  INSERT INTO bfit_training_candidate.consent(account_id,enabled,revision,epoch)
  VALUES(p_account,false,0,1) ON CONFLICT(account_id) DO NOTHING;
  SELECT * INTO cv FROM bfit_training_candidate.consent WHERE account_id=p_account;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);
 PERFORM set_config('bfit.training_account','',true);
 IF cv.account_id IS NULL OR cv.enabled IS DISTINCT FROM false OR cv.revision<>0 OR cv.epoch<>1 THEN RETURN hold; END IF;
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN '{"status":"consent-initialized","enabled":false,"revision":0,"epoch":1,"releaseAdmission":false}'::jsonb;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.initialize_admitted_consent(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT bfit_training_controller TO postgres WITH SET TRUE;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_controller;
ALTER FUNCTION bfit_account.initialize_admitted_consent(uuid) OWNER TO bfit_training_controller;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_controller;
GRANT bfit_training_controller TO postgres WITH SET FALSE;

GRANT EXECUTE ON FUNCTION bfit_account.enroll_admitted(boolean),bfit_account.initialize_admitted_consent(uuid) TO authenticated;
CREATE FUNCTION public.bfit_account_enroll(p_explicit boolean) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT bfit_account.enroll_admitted(p_explicit)
$$;
CREATE FUNCTION public.bfit_account_initialize_consent(p_account uuid) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT bfit_account.initialize_admitted_consent(p_account)
$$;
REVOKE ALL ON FUNCTION public.bfit_account_enroll(boolean),public.bfit_account_initialize_consent(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bfit_account_enroll(boolean),public.bfit_account_initialize_consent(uuid) TO authenticated;
COMMIT;
