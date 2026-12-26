-- Disposable qualification candidate, after first reconsent candidate.
-- Retire active grants monotonically on global pause/deletion, including
-- restored epoch 3. Resume must not reactivate any scoped grant.
-- Epoch 4 is revoked only: second reconsent and hosted admission remain held.
BEGIN;
ALTER TABLE bfit_training_candidate.scoped_consent DROP CONSTRAINT scoped_consent_lifecycle;
ALTER TABLE bfit_training_candidate.scoped_consent ADD CONSTRAINT scoped_consent_lifecycle CHECK(revision=epoch AND ((enabled AND revision IN (1,3)) OR (NOT enabled AND revision IN (2,4))));
ALTER POLICY scoped_control_revoke ON bfit_training_candidate.scoped_consent USING(enabled AND revision=epoch AND revision IN (1,3) AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused'))) WITH CHECK(NOT enabled AND revision=epoch AND revision IN (2,4) AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE OR REPLACE FUNCTION bfit_account.customer_consent_control(p_account uuid, p_operation text, p_identity_revision bigint, p_consent_revision bigint, p_epoch bigint, p_explicit boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE sub uuid; life text; ir bigint; cr bigint; ep bigint; enabled_now boolean;
 next_life text; next_enabled boolean; changed bigint;
 result jsonb; hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_operation IS NULL OR p_operation NOT IN ('inspect','initialize','enable-sync','pause','resume')
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 IF p_operation IN ('inspect','initialize') THEN
  IF p_explicit IS DISTINCT FROM (p_operation='initialize') OR p_identity_revision IS NOT NULL OR p_consent_revision IS NOT NULL OR p_epoch IS NOT NULL THEN RETURN hold; END IF;
 ELSIF p_explicit IS DISTINCT FROM true OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL THEN RETURN hold; END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 IF bfit_account.customer_trial_scope_matches(sub,NULL) THEN
  IF NOT bfit_account.customer_trial_scope_matches(sub,p_account) OR p_operation NOT IN ('inspect','enable-sync','pause','resume','request-deletion') THEN RETURN hold; END IF;
 ELSIF p_operation NOT IN ('inspect','initialize') AND bfit_account.customer_public_release_enabled() IS DISTINCT FROM true THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 IF p_operation='initialize' THEN
  INSERT INTO bfit_training_candidate.consent(account_id,enabled,revision,epoch)
   SELECT i.account_id,false,0,1 FROM bfit_account.identity i
   WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=1
   ON CONFLICT(account_id) DO NOTHING;
 END IF;
 SELECT i.lifecycle,i.revision,c.revision,c.epoch,c.enabled INTO life,ir,cr,ep,enabled_now
 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub;
 result:=hold;
 IF FOUND THEN
  IF p_operation IN ('inspect','initialize') AND life IN ('active','paused') THEN
   result:=jsonb_build_object('status','account-state','lifecycle',life,'identityRevision',ir,'consentRevision',cr,'epoch',ep,'enabled',enabled_now,'uploadAuthorized',false,'releaseAdmission',false);
  ELSIF ir=p_identity_revision AND cr=p_consent_revision AND ep=p_epoch
    AND greatest(ir,cr,ep)<9007199254740991 THEN
   IF p_operation='enable-sync' AND life='active' AND NOT enabled_now AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account) THEN next_life:='active';next_enabled:=true;
   ELSIF p_operation='pause' AND life='active' THEN next_life:='paused';next_enabled:=false;
   ELSIF p_operation='resume' AND life='paused' THEN next_life:='active';next_enabled:=false;
   END IF;
   IF next_life IS NOT NULL THEN
    -- Global suspension or deletion review closes existing scoped grants.
    -- Resume never silently re-enables them.
    IF p_operation='pause' THEN
     UPDATE bfit_training_candidate.scoped_consent SET enabled=false,revision=revision+1,epoch=epoch+1 WHERE account_id=p_account AND enabled AND revision=epoch AND revision IN (1,3);
     IF EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND enabled) THEN RAISE EXCEPTION 'scope held' USING ERRCODE='40001';END IF;
    END IF;
    UPDATE bfit_account.identity SET lifecycle=next_life,revision=ir+1 WHERE account_id=p_account AND auth_subject=sub AND revision=ir;
    GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'identity conflict' USING ERRCODE='40001';END IF;
    UPDATE bfit_training_candidate.consent SET enabled=next_enabled,revision=cr+1,epoch=ep+1 WHERE account_id=p_account AND revision=cr AND epoch=ep;
    GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'consent conflict' USING ERRCODE='40001';END IF;
    IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
      WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle=next_life AND i.revision=ir+1 AND c.enabled=next_enabled AND c.revision=cr+1 AND c.epoch=ep+1)
      THEN RAISE EXCEPTION 'control readback conflict' USING ERRCODE='40001';END IF;
    result:=jsonb_build_object('status','control-applied','lifecycle',next_life,'identityRevision',ir+1,'consentRevision',cr+1,'epoch',ep+1,'enabled',next_enabled,'uploadAuthorized',false,'releaseAdmission',false);
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN result;
END;
$function$
;

CREATE OR REPLACE FUNCTION bfit_account.customer_confirmed_deletion_review(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_ir bigint,p_cr bigint,p_ep bigint,p_token text,p_explicit boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;sess uuid;changed bigint;job uuid;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_control_login' OR p_explicit IS DISTINCT FROM true OR p_account IS NULL OR p_ir IS NULL OR p_ir<1 OR p_cr IS NULL OR p_cr<0 OR p_ep IS NULL OR p_ep<1 OR greatest(p_ir,p_cr,p_ep)>=9007199254740991 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 sess:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF NOT bfit_customer_state.consume_deletion_review_confirmation(p_browser,p_ref,p_browser_epoch,p_generation,p_account,sub,sess,'request-deletion',p_ir,p_cr,p_ep,p_token) THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused') AND i.revision=p_ir AND c.revision=p_cr AND c.epoch=p_ep) THEN RAISE EXCEPTION 'review changed' USING ERRCODE='40001';END IF;
 UPDATE bfit_training_candidate.scoped_consent SET enabled=false,revision=revision+1,epoch=epoch+1 WHERE account_id=p_account AND enabled AND revision=epoch AND revision IN (1,3);
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND enabled) THEN RAISE EXCEPTION 'scope held' USING ERRCODE='40001';END IF;
 UPDATE bfit_training_candidate.consent SET enabled=false,revision=p_cr+1,epoch=p_ep+1 WHERE account_id=p_account AND revision=p_cr AND epoch=p_ep;
 GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'consent held' USING ERRCODE='40001';END IF;
 UPDATE bfit_account.identity SET lifecycle='deletion-review',revision=p_ir+1 WHERE account_id=p_account AND auth_subject=sub AND revision=p_ir;
 GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'identity held' USING ERRCODE='40001';END IF;
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='deletion-review' AND i.revision=p_ir+1) THEN RAISE EXCEPTION 'readback held' USING ERRCODE='40001';END IF;
 INSERT INTO bfit_account.deletion_review_job(account_id,subject,identity_revision,consent_revision,epoch) VALUES(p_account,sub,p_ir+1,p_cr+1,p_ep+1) RETURNING job_id INTO job;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('status','deletion-review-requested','jobId',job,'accountId',p_account,'identityRevision',p_ir+1,'consentRevision',p_cr+1,'epoch',p_ep+1,'deletionAuthorized',false,'releaseAdmission',false);
END;
$fn$;

COMMIT;
