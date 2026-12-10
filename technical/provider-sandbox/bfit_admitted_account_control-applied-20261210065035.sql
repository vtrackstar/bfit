-- Hosted sandbox migration readback; QA-only admission.
BEGIN;
-- QA admission remains pinned to the existing disposable identity.
-- Version-bound lifecycle control; no history writes, erasure, or release authority.
CREATE FUNCTION bfit_account.control_admitted(p_account uuid,p_operation text,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; life text; ir bigint; cr bigint; ep bigint; enabled_now boolean;
 next_life text; next_enabled boolean; changed bigint; result jsonb;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR p_operation IS NULL OR p_operation NOT IN ('inspect','enable-sync','pause','resume')
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 IF p_operation='inspect' THEN
  IF p_explicit IS DISTINCT FROM false OR p_identity_revision IS NOT NULL OR p_consent_revision IS NOT NULL OR p_epoch IS NOT NULL THEN RETURN hold; END IF;
 ELSIF p_explicit IS DISTINCT FROM true OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL THEN RETURN hold;
 END IF;
 sub:=bfit_account.admitted_session_subject(); IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT i.lifecycle,i.revision,c.revision,c.epoch,c.enabled INTO life,ir,cr,ep,enabled_now
 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub;
 result:=hold;
 IF FOUND THEN
  IF p_operation='inspect' THEN
   result:=jsonb_build_object('status','account-state','lifecycle',life,'identityRevision',ir,'consentRevision',cr,'epoch',ep,'enabled',enabled_now,'uploadAuthorized',false,'releaseAdmission',false);
  ELSIF ir=p_identity_revision AND cr=p_consent_revision AND ep=p_epoch
   AND greatest(ir,cr,ep)<9007199254740991 AND life<>'deletion-review' THEN
   IF p_operation='enable-sync' AND life='active' AND NOT enabled_now THEN next_life:='active';next_enabled:=true;
   ELSIF p_operation='pause' AND life='active' THEN next_life:='paused';next_enabled:=false;
   ELSIF p_operation='resume' AND life='paused' THEN next_life:='active';next_enabled:=false;
   END IF;
   IF next_life IS NOT NULL THEN
    UPDATE bfit_account.identity SET lifecycle=next_life,revision=ir+1 WHERE account_id=p_account AND revision=ir;
    GET DIAGNOSTICS changed=ROW_COUNT;
    IF changed<>1 THEN RAISE EXCEPTION 'identity control conflict' USING ERRCODE='40001'; END IF;
    UPDATE bfit_training_candidate.consent SET enabled=next_enabled,revision=cr+1,epoch=ep+1
      WHERE account_id=p_account AND revision=cr AND epoch=ep;
    GET DIAGNOSTICS changed=ROW_COUNT;
    IF changed<>1 THEN RAISE EXCEPTION 'consent control conflict' USING ERRCODE='40001'; END IF;
    IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
     WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle=next_life AND i.revision=ir+1
     AND c.enabled=next_enabled AND c.revision=cr+1 AND c.epoch=ep+1) THEN RAISE EXCEPTION 'control readback conflict' USING ERRCODE='40001'; END IF;
    result:=jsonb_build_object('status','control-applied','lifecycle',next_life,'identityRevision',ir+1,'consentRevision',cr+1,'epoch',ep+1,'enabled',next_enabled,'uploadAuthorized',false,'releaseAdmission',false);
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true); PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.control_admitted(uuid,text,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT bfit_training_controller TO postgres WITH SET TRUE;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_controller;
ALTER FUNCTION bfit_account.control_admitted(uuid,text,bigint,bigint,bigint,boolean) OWNER TO bfit_training_controller;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_controller;
GRANT bfit_training_controller TO postgres WITH SET FALSE;
GRANT EXECUTE ON FUNCTION bfit_account.control_admitted(uuid,text,bigint,bigint,bigint,boolean) TO authenticated;
CREATE FUNCTION public.bfit_account_control(p_account uuid,p_operation text,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_explicit boolean) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT bfit_account.control_admitted(p_account,p_operation,p_identity_revision,p_consent_revision,p_epoch,p_explicit)
$$;
REVOKE ALL ON FUNCTION public.bfit_account_control(uuid,text,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bfit_account_control(uuid,text,bigint,bigint,bigint,boolean) TO authenticated;
COMMIT;
