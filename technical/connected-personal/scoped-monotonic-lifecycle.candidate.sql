-- Disposable unified candidate: monotonic scope versions, not a hosted migration.
-- Odd versions are enabled, even versions revoked; max even is terminal.
-- Legacy epoch-1/2 endpoints remain fenced. Existing confirmation hashes
-- already bind exact old revision and epoch; no token format change.
BEGIN;
ALTER TABLE bfit_training_candidate.scoped_consent DROP CONSTRAINT scoped_consent_lifecycle;
ALTER TABLE bfit_training_candidate.scoped_consent ADD CONSTRAINT scoped_consent_lifecycle CHECK(revision=epoch AND ((enabled AND (revision BETWEEN 1 AND 9007199254740990 AND revision%2=1)) OR (NOT enabled AND (revision BETWEEN 2 AND 9007199254740990 AND revision%2=0))));
ALTER TABLE bfit_training_candidate.scoped_event DROP CONSTRAINT scoped_event_scope_epoch_check;
ALTER TABLE bfit_training_candidate.scoped_event ADD CONSTRAINT scoped_event_scope_epoch_check CHECK((scope_epoch BETWEEN 1 AND 9007199254740990 AND scope_epoch%2=1));
ALTER POLICY scoped_control_revoke ON bfit_training_candidate.scoped_consent USING(enabled AND revision=epoch AND (revision BETWEEN 1 AND 9007199254740990 AND revision%2=1) AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused'))) WITH CHECK(NOT enabled AND revision=epoch AND (revision BETWEEN 2 AND 9007199254740990 AND revision%2=0) AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
ALTER POLICY scoped_control_reconsent ON bfit_training_candidate.scoped_consent USING(NOT enabled AND revision=epoch AND (revision BETWEEN 2 AND 9007199254740988 AND revision%2=0) AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active')) WITH CHECK(enabled AND revision=epoch AND (revision BETWEEN 3 AND 9007199254740990 AND revision%2=1) AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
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
     UPDATE bfit_training_candidate.scoped_consent SET enabled=false,revision=revision+1,epoch=epoch+1 WHERE account_id=p_account AND enabled AND revision=epoch AND (revision BETWEEN 1 AND 9007199254740990 AND revision%2=1);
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
 UPDATE bfit_training_candidate.scoped_consent SET enabled=false,revision=revision+1,epoch=epoch+1 WHERE account_id=p_account AND enabled AND revision=epoch AND (revision BETWEEN 1 AND 9007199254740990 AND revision%2=1);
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

CREATE OR REPLACE FUNCTION bfit_account.customer_scoped_revoke(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_domain text,p_ir bigint,p_cr bigint,p_ep bigint,p_token text,p_explicit boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;sess uuid;changed bigint;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_control_login' OR p_explicit IS DISTINCT FROM true OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_ir IS NULL OR p_ir<1 OR p_cr IS NULL OR NOT (p_cr BETWEEN 1 AND 9007199254740990 AND p_cr%2=1) OR p_ep IS DISTINCT FROM p_cr OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 sess:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF NOT bfit_customer_state.consume_scoped_revocation_confirmation(p_browser,p_ref,p_browser_epoch,p_generation,p_account,sub,sess,'scoped-revoke',p_ir,p_cr,p_ep,p_token,p_domain) THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=p_account AND i.auth_subject=sub AND i.revision=p_ir AND i.lifecycle IN ('active','paused')) THEN RAISE EXCEPTION 'identity held' USING ERRCODE='40001';END IF;
 UPDATE bfit_training_candidate.scoped_consent SET enabled=false,revision=p_cr+1,epoch=p_ep+1 WHERE account_id=p_account AND domain=p_domain AND enabled AND revision=p_cr AND epoch=p_ep;
 GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'scope changed' USING ERRCODE='40001';END IF;
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND domain=p_domain AND NOT enabled AND revision=p_cr+1 AND epoch=p_ep+1) THEN RAISE EXCEPTION 'revocation readback held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('status','scope-revoked','domain',p_domain,'identityRevision',p_ir,'scopeRevision',p_cr+1,'scopeEpoch',p_ep+1,'enabled',false,'releaseAdmission',false);
END;
$fn$;
ALTER FUNCTION bfit_account.customer_scoped_revoke(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,text,boolean) OWNER TO bfit_training_controller;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_revoke(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_revoke(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,text,boolean) TO bfit_customer_control_gateway;

CREATE OR REPLACE FUNCTION bfit_account.customer_scoped_recovery_head_at_consent(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_domain text,p_ir bigint,p_scope bigint,p_token text,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid; sess uuid; inv jsonb; v record; rev bigint:=0; last_hash text; total bigint:=0;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_history_login' OR p_account IS NULL OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_explicit IS DISTINCT FROM true OR p_ir IS NULL OR p_ir<1 OR p_scope IS NULL OR NOT (p_scope BETWEEN 4 AND 9007199254740990 AND p_scope%2=0)
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' OR coalesce(current_setting('request.jwt.claim',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.sub',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.role',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 sess:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF NOT bfit_customer_state.consume_scoped_recovery_head_confirmation(p_browser,p_ref,p_browser_epoch,p_generation,p_account,sub,sess,'scoped-recovery-head',p_ir,p_scope,p_scope,p_token,p_domain) THEN RETURN hold;END IF;
 -- Existing inventory obtains the same account lock as writers; validates
 -- active identity, old consent disabled and no legacy destination evidence.
 inv:=bfit_account.customer_initial_history_inventory(p_account);
 IF inv->>'status' IS DISTINCT FROM 'candidate-history-empty' OR (inv->>'identityRevision')::bigint IS DISTINCT FROM p_ir THEN RAISE EXCEPTION 'recovery scope held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND domain=p_domain AND NOT enabled AND revision=p_scope AND epoch=p_scope) THEN RAISE EXCEPTION 'history held' USING ERRCODE='40001';END IF;
 FOR v IN SELECT x.* FROM (
 SELECT 1::bigint AS revision,i.digest,i.raw,NULL::text AS base_digest FROM bfit_training_candidate.scoped_initial i WHERE i.account_id=p_account AND i.domain=p_domain
 UNION ALL SELECT e.revision,e.digest,e.raw,e.base_digest FROM bfit_training_candidate.scoped_event e WHERE e.account_id=p_account AND e.domain=p_domain) x ORDER BY x.revision LOOP
  total:=total+octet_length(v.raw);
  IF v.revision<>rev+1 OR v.revision>64 OR total>16777216 OR v.base_digest IS DISTINCT FROM last_hash OR encode(sha256(convert_to(v.raw,'UTF8')),'hex') IS DISTINCT FROM v.digest OR NOT bfit_account.customer_scoped_rows_valid(p_domain,v.raw,sub) THEN RAISE EXCEPTION 'history integrity held' USING ERRCODE='40001';END IF;
  rev:=v.revision;last_hash:=v.digest;
 END LOOP;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF rev=0 OR bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RAISE EXCEPTION 'recovery scope held' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('status','recovery-head-reviewed','accountId',p_account,'subject',sub,'domain',p_domain,'identityRevision',p_ir,'scopeRevision',p_scope,'scopeEpoch',p_scope,'revision',rev,'digest',last_hash,'consentAuthorized',false,'uploadAuthorized',false,'releaseAdmission',false);
END;
$fn$;
ALTER FUNCTION bfit_account.customer_scoped_recovery_head_at_consent(text,text,bigint,bigint,uuid,text,bigint,bigint,text,boolean) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_recovery_head_at_consent(text,text,bigint,bigint,uuid,text,bigint,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_recovery_head_at_consent(text,text,bigint,bigint,uuid,text,bigint,bigint,text,boolean) TO bfit_customer_history_gateway;

CREATE OR REPLACE FUNCTION bfit_account.customer_scoped_reconsent(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_domain text,p_ir bigint,p_cr bigint,p_ep bigint,p_head_revision bigint,p_head_digest text,p_review_digest text,p_token text,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;sess uuid;v record;rev bigint:=0;last_hash text;total bigint:=0;changed bigint;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_control_login' OR p_explicit IS DISTINCT FROM true OR p_account IS NULL OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_ir IS NULL OR p_ir<1 OR p_cr IS NULL OR NOT (p_cr BETWEEN 2 AND 9007199254740988 AND p_cr%2=0) OR p_ep IS DISTINCT FROM p_cr OR p_head_revision IS NULL OR p_head_revision NOT BETWEEN 1 AND 64 OR coalesce(p_head_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_review_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 sess:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF NOT bfit_customer_state.consume_scoped_reconsent_confirmation(p_browser,p_ref,p_browser_epoch,p_generation,p_account,sub,sess,'scoped-reconsent',p_ir,p_cr,p_ep,p_token,p_domain,p_head_revision,p_head_digest,p_review_digest) THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=p_account AND i.auth_subject=sub AND i.revision=p_ir AND i.lifecycle='active' AND NOT c.enabled) THEN RAISE EXCEPTION 'identity held' USING ERRCODE='40001';END IF;
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.head WHERE account_id=p_account) OR EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account) OR EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account) OR EXISTS(SELECT 1 FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account) OR EXISTS(SELECT 1 FROM bfit_training_candidate.customer_journal WHERE account_id=p_account) OR EXISTS(SELECT 1 FROM bfit_training_candidate.erasure_receipt WHERE account_id=p_account) OR EXISTS(SELECT 1 FROM bfit_training_candidate.restore_review WHERE account_id=p_account) OR EXISTS(SELECT 1 FROM public.bfit_account_sync_training_snapshot WHERE user_id=sub) THEN RAISE EXCEPTION 'legacy inventory held' USING ERRCODE='40001';END IF;
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND domain=p_domain AND NOT enabled AND revision=p_cr AND epoch=p_ep) THEN RAISE EXCEPTION 'scope held' USING ERRCODE='40001';END IF;
 FOR v IN SELECT x.* FROM (SELECT 1::bigint AS revision,i.digest,i.raw,NULL::text AS base_digest FROM bfit_training_candidate.scoped_initial i WHERE i.account_id=p_account AND i.domain=p_domain UNION ALL SELECT e.revision,e.digest,e.raw,e.base_digest FROM bfit_training_candidate.scoped_event e WHERE e.account_id=p_account AND e.domain=p_domain) x ORDER BY x.revision LOOP
  total:=total+octet_length(v.raw);
  IF v.revision<>rev+1 OR v.revision>64 OR total>16777216 OR v.base_digest IS DISTINCT FROM last_hash OR encode(sha256(convert_to(v.raw,'UTF8')),'hex') IS DISTINCT FROM v.digest OR NOT bfit_account.customer_scoped_rows_valid(p_domain,v.raw,sub) THEN RAISE EXCEPTION 'history held' USING ERRCODE='40001';END IF;
  rev:=v.revision;last_hash:=v.digest;
 END LOOP;
 IF rev IS DISTINCT FROM p_head_revision OR last_hash IS DISTINCT FROM p_head_digest THEN RAISE EXCEPTION 'recovery head changed' USING ERRCODE='40001';END IF;
 UPDATE bfit_training_candidate.scoped_consent SET enabled=true,revision=p_cr+1,epoch=p_ep+1 WHERE account_id=p_account AND domain=p_domain AND NOT enabled AND revision=p_cr AND epoch=p_ep;
 GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'scope changed' USING ERRCODE='40001';END IF;
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND domain=p_domain AND enabled AND revision=p_cr+1 AND epoch=p_ep+1) THEN RAISE EXCEPTION 'readback held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('status','scope-reconsented','domain',p_domain,'identityRevision',p_ir,'scopeRevision',p_cr+1,'scopeEpoch',p_ep+1,'enabled',true,'uploadAuthorized',false,'releaseAdmission',false);
END $fn$;
ALTER FUNCTION bfit_account.customer_scoped_reconsent(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,bigint,text,text,text,boolean) OWNER TO bfit_training_controller;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_reconsent(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,bigint,text,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_reconsent(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,bigint,text,text,text,boolean) TO bfit_customer_control_gateway;
CREATE OR REPLACE FUNCTION bfit_account.customer_scoped_history_at_consent(p_account uuid,p_domain text,p_mode text,p_ir bigint,p_cr bigint,p_ep bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid; inv jsonb; v record; rev bigint:=0; last_hash text; total bigint:=0; chain jsonb:='[]'::jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_history_login' OR p_account IS NULL OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_ir IS NULL OR p_ir<1 OR p_cr IS NULL OR p_ep IS NULL OR p_cr<>p_ep OR NOT (p_cr BETWEEN 1 AND 9007199254740990 AND p_cr%2=1) OR p_mode IS NULL OR p_mode NOT IN ('head','chain')
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' OR coalesce(current_setting('request.jwt.claim',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.sub',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.role',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 -- Existing inventory obtains the same account lock as writers; validates
 -- active identity, old consent disabled and no legacy destination evidence.
 inv:=bfit_account.customer_initial_history_inventory(p_account);
 IF inv->>'status' IS DISTINCT FROM 'candidate-history-empty' OR inv->>'identityRevision' IS DISTINCT FROM p_ir::text THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND domain=p_domain AND enabled AND revision=p_cr AND epoch=p_ep) THEN RAISE EXCEPTION 'history held' USING ERRCODE='40001';END IF;
 FOR v IN SELECT x.* FROM (
 SELECT 1::bigint AS revision,i.digest,i.raw,NULL::text AS base_digest FROM bfit_training_candidate.scoped_initial i WHERE i.account_id=p_account AND i.domain=p_domain
 UNION ALL SELECT e.revision,e.digest,e.raw,e.base_digest FROM bfit_training_candidate.scoped_event e WHERE e.account_id=p_account AND e.domain=p_domain) x ORDER BY x.revision LOOP
  total:=total+octet_length(v.raw);
  IF v.revision<>rev+1 OR v.revision>64 OR total>16777216 OR v.base_digest IS DISTINCT FROM last_hash OR encode(sha256(convert_to(v.raw,'UTF8')),'hex') IS DISTINCT FROM v.digest OR NOT bfit_account.customer_scoped_rows_valid(p_domain,v.raw,sub) THEN RAISE EXCEPTION 'history integrity held' USING ERRCODE='40001';END IF;
  rev:=v.revision;last_hash:=v.digest;
  IF p_mode='chain' THEN chain:=chain||jsonb_build_array(jsonb_build_object('accountId',p_account,'subject',sub,'domain',p_domain,'revision',rev,'baseDigest',v.base_digest,'digest',v.digest,'raw',v.raw));END IF;
 END LOOP;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF rev=0 OR bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 IF p_mode='head' THEN RETURN jsonb_build_object('status','head-verified','accountId',p_account,'subject',sub,'domain',p_domain,'identityRevision',p_ir,'scopeRevision',p_cr,'scopeEpoch',p_ep,'revision',rev,'digest',last_hash,'complete',true,'releaseAdmission',false);END IF;
 RETURN jsonb_build_object('status','chain-verified','accountId',p_account,'subject',sub,'domain',p_domain,'identityRevision',p_ir,'scopeRevision',p_cr,'scopeEpoch',p_ep,'revision',rev,'digest',last_hash,'history',chain,'releaseAdmission',false);
END;
$fn$;
ALTER FUNCTION bfit_account.customer_scoped_history_at_consent(uuid,text,text,bigint,bigint,bigint) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_history_at_consent(uuid,text,text,bigint,bigint,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_history_at_consent(uuid,text,text,bigint,bigint,bigint) TO bfit_customer_history_gateway;
CREATE OR REPLACE FUNCTION bfit_customer_state.consume_scoped_update_at_consent_confirmation(
 p_browser_hash text,p_ref text,p_browser_epoch bigint,p_generation bigint,
 p_account uuid,p_subject uuid,p_session uuid,p_operation text,
 p_ir bigint,p_cr bigint,p_ep bigint,p_token_hash text,p_request uuid,p_source_digest text,p_next_digest text,p_domain text,p_checkpoint text,p_base_revision bigint,p_scope bigint
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog
AS $fn$
DECLARE c jsonb; t bigint; b record; v record; request_hash text; expected_binding_hash text; changed bigint;
BEGIN
 IF session_user::text <> 'bfit_customer_native_write_login'
 OR p_browser_hash IS NULL OR p_browser_hash !~ '^[a-f0-9]{64}$'
 OR p_ref IS NULL OR p_ref !~ '^[a-f0-9]{64}$'
 OR p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$'
 OR p_scope IS NULL OR NOT (p_scope BETWEEN 3 AND 9007199254740990 AND p_scope%2=1) OR p_operation IS NULL OR p_operation<>'scoped-update' OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 64 OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR coalesce(p_checkpoint,'') !~ '^[a-f0-9]{64}$' OR p_request IS NULL OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_account IS NULL OR p_subject IS NULL OR p_session IS NULL OR p_account=p_subject
 OR p_browser_epoch IS NULL OR p_browser_epoch<0 OR p_generation IS NULL OR p_generation<0
 OR p_ir IS NULL OR p_ir<1 OR p_cr IS NULL OR p_cr<0 OR p_ep IS NULL OR p_ep<1
 OR greatest(p_ir,p_cr,p_ep,p_browser_epoch,p_generation)>=9007199254740991
 OR coalesce(current_setting('request.jwt.claim',true),'')<>''
 OR coalesce(current_setting('request.jwt.claim.sub',true),'')<>''
 OR coalesce(current_setting('request.jwt.claim.role',true),'')<>'' THEN RETURN false; END IF;
 c:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;
 IF c IS NULL OR c->>'sub' IS DISTINCT FROM p_subject::text OR c->>'session_id' IS DISTINCT FROM p_session::text
 OR c->>'role' IS DISTINCT FROM 'authenticated' OR c->>'aud' IS DISTINCT FROM 'authenticated'
 OR c->'is_anonymous' IS DISTINCT FROM 'false'::jsonb
 OR jsonb_typeof(c->'iat') IS DISTINCT FROM 'number' OR jsonb_typeof(c->'exp') IS DISTINCT FROM 'number'
 THEN RETURN false; END IF;
 SELECT phase,epoch,credential_ref INTO b FROM bfit_customer_state.browser_fence WHERE browser_hash=p_browser_hash FOR UPDATE;
 IF NOT FOUND OR b.phase<>'active' OR b.epoch<>p_browser_epoch OR b.credential_ref IS DISTINCT FROM p_ref THEN RETURN false; END IF;
 SELECT account,subject,session,generation,issued_at,expires_at,local_until,state INTO v FROM bfit_customer_state.credential WHERE ref=p_ref FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 t:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF v.account<>p_account OR v.subject<>p_subject OR v.session<>p_session OR v.generation<>p_generation OR v.state<>'ready'
 OR v.issued_at>t OR t-v.issued_at>300 OR t>=least(v.expires_at,v.local_until)
 OR c->>'iat' IS DISTINCT FROM v.issued_at::text OR c->>'exp' IS DISTINCT FROM v.expires_at::text THEN RETURN false; END IF;
 -- All interpolated values are fixed enums, UUIDs and validated integers.
 request_hash:=encode(sha256(convert_to(format('["bfit-scoped-update-at-consent-v1","%s","%s",%s,%s,%s,"%s","%s","%s","%s",%s,%s,true]',p_account,p_request,p_ir,p_cr,p_ep,p_source_digest,p_next_digest,p_domain,p_checkpoint,p_base_revision,p_scope),'UTF8')),'hex');
 expected_binding_hash:=encode(sha256(convert_to(array_to_json(ARRAY['bfit-confirmation-v1',p_ref,p_subject::text,p_session::text,p_account::text,p_operation,request_hash])::text,'UTF8')),'hex');
 DELETE FROM bfit_customer_state.confirmation
 WHERE token_hash=p_token_hash AND confirmation.binding_hash=expected_binding_hash
 AND session_hash=encode(sha256(convert_to(p_ref,'UTF8')),'hex') AND issued<=t AND expires>t;
 GET DIAGNOSTICS changed=ROW_COUNT;
 RETURN changed=1;
END;
$fn$;
ALTER FUNCTION bfit_customer_state.consume_scoped_update_at_consent_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text,bigint,bigint) OWNER TO bfit_customer_state_gateway;
REVOKE ALL ON FUNCTION bfit_customer_state.consume_scoped_update_at_consent_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text,bigint,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_customer_state TO bfit_training_linker;
GRANT EXECUTE ON FUNCTION bfit_customer_state.consume_scoped_update_at_consent_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text,bigint,bigint) TO bfit_training_linker;
CREATE OR REPLACE FUNCTION bfit_account.customer_scoped_update_at_consent(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_request uuid,p_ir bigint,p_cr bigint,p_ep bigint,p_scope bigint,p_token text,p_domain text,p_source text,p_base_digest text,p_base_revision bigint,p_raw text,p_explicit boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;sess uuid;h text;inv jsonb;prev bigint;prev_hash text;prev_raw text;bytes bigint;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_native_write_login' OR p_scope IS NULL OR NOT (p_scope BETWEEN 3 AND 9007199254740990 AND p_scope%2=1) OR p_explicit IS DISTINCT FROM true OR p_request IS NULL OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 63 OR coalesce(p_source,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 sess:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF NOT bfit_account.customer_scoped_rows_valid(p_domain,p_raw,sub) THEN RETURN hold;END IF;
 h:=encode(sha256(convert_to(p_raw,'UTF8')),'hex');
 IF h=p_base_digest THEN RETURN hold;END IF;
 IF NOT bfit_customer_state.consume_scoped_update_at_consent_confirmation(p_browser,p_ref,p_browser_epoch,p_generation,p_account,sub,sess,'scoped-update',p_ir,p_cr,p_ep,p_token,p_request,p_source,h,p_domain,p_base_digest,p_base_revision,p_scope) THEN RETURN hold;END IF;
 -- Existing account lock, legacy inventory and active lifecycle check.
 inv:=bfit_account.customer_scoped_writer_legacy_inventory(p_account);
 IF inv->>'status' IS DISTINCT FROM 'candidate-history-empty' OR inv->>'identityRevision' IS DISTINCT FROM p_ir::text OR inv->>'consentRevision' IS DISTINCT FROM p_cr::text OR inv->>'epoch' IS DISTINCT FROM p_ep::text THEN RAISE EXCEPTION 'scoped update held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND domain=p_domain AND enabled AND revision=p_scope AND epoch=p_scope) THEN RAISE EXCEPTION 'scope held' USING ERRCODE='40001';END IF;
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_initial WHERE account_id=p_account AND request=p_request) OR EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_event WHERE account_id=p_account AND request=p_request) THEN RAISE EXCEPTION 'request held' USING ERRCODE='40001';END IF;
 SELECT x.rev,x.digest,x.raw INTO prev,prev_hash,prev_raw FROM (
 SELECT 1::bigint AS rev,i.digest,i.raw FROM bfit_training_candidate.scoped_initial i WHERE i.account_id=p_account AND i.domain=p_domain
 UNION ALL SELECT e.revision,e.digest,e.raw FROM bfit_training_candidate.scoped_event e WHERE e.account_id=p_account AND e.domain=p_domain) x ORDER BY x.rev DESC LIMIT 1;
 IF NOT FOUND OR prev IS DISTINCT FROM p_base_revision OR prev_hash IS DISTINCT FROM p_base_digest OR encode(sha256(convert_to(prev_raw,'UTF8')),'hex') IS DISTINCT FROM prev_hash THEN RAISE EXCEPTION 'revision conflict' USING ERRCODE='40001';END IF;
 -- Temporary test ceilings, not production quotas. Preserve all old versions.
 SELECT coalesce(sum(octet_length(raw)),0) INTO bytes FROM bfit_training_candidate.scoped_event WHERE account_id=p_account AND domain=p_domain;
 IF bytes+octet_length(p_raw)+(SELECT octet_length(raw) FROM bfit_training_candidate.scoped_initial WHERE account_id=p_account AND domain=p_domain)>16777216 THEN RAISE EXCEPTION 'capacity held' USING ERRCODE='40001';END IF;
 INSERT INTO bfit_training_candidate.scoped_event(account_id,domain,revision,request,source_digest,base_digest,digest,raw,scope_epoch) VALUES(p_account,p_domain,prev+1,p_request,p_source,p_base_digest,h,p_raw,p_scope);
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_event WHERE account_id=p_account AND domain=p_domain AND revision=prev+1 AND request=p_request AND source_digest=p_source AND base_digest=p_base_digest AND digest=h AND raw=p_raw AND scope_epoch=p_scope) THEN RAISE EXCEPTION 'readback held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('status','committed','domain',p_domain,'revision',prev+1,'digest',h,'scopeEpoch',p_scope,'releaseAdmission',false);
END;
$fn$;
-- The receipt checks the current identity revision under the existing subject/account RLS policy.
GRANT SELECT(revision) ON bfit_account.identity TO bfit_customer_receipt_reader;
CREATE OR REPLACE FUNCTION bfit_account.customer_scoped_update_at_consent_receipt(p_account uuid,p_domain text,p_request uuid,p_revision bigint,p_source text,p_base text,p_digest text,p_ir bigint,p_scope bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;ok boolean;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_receipt_login' OR p_ir IS NULL OR p_ir<1 OR p_scope IS NULL OR NOT (p_scope BETWEEN 3 AND 9007199254740990 AND p_scope%2=1) OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_request IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 2 AND 64 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_event e JOIN bfit_training_candidate.scoped_consent c USING(account_id,domain) WHERE e.account_id=p_account AND e.domain=p_domain AND e.revision=p_revision AND e.request=p_request AND e.source_digest=p_source AND e.base_digest=p_base AND e.digest=p_digest AND encode(sha256(convert_to(e.raw,'UTF8')),'hex')=p_digest AND bfit_account.customer_scoped_rows_valid(e.domain,e.raw,sub) AND e.scope_epoch=p_scope AND c.enabled AND c.revision=p_scope AND c.epoch=p_scope AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=p_account AND i.auth_subject=sub AND i.revision=p_ir AND i.lifecycle='active') AND ((p_revision=2 AND EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_initial i WHERE i.account_id=p_account AND i.domain=p_domain AND i.digest=p_base AND encode(sha256(convert_to(i.raw,'UTF8')),'hex')=p_base)) OR (p_revision>2 AND EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_event x WHERE x.account_id=p_account AND x.domain=p_domain AND x.revision=p_revision-1 AND x.digest=p_base AND encode(sha256(convert_to(x.raw,'UTF8')),'hex')=p_base)))) INTO ok;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF NOT ok OR bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status','receipt-verified','domain',p_domain,'revision',p_revision,'digest',p_digest,'scopeEpoch',p_scope,'releaseAdmission',false);
END;
$fn$;
ALTER FUNCTION bfit_account.customer_scoped_update_at_consent(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,bigint,text,boolean) OWNER TO bfit_training_linker;
ALTER FUNCTION bfit_account.customer_scoped_update_at_consent_receipt(uuid,text,uuid,bigint,text,text,text,bigint,bigint) OWNER TO bfit_customer_receipt_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_update_at_consent(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,bigint,text,boolean),bfit_account.customer_scoped_update_at_consent_receipt(uuid,text,uuid,bigint,text,text,text,bigint,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_update_at_consent(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,bigint,text,boolean) TO bfit_customer_native_write_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_update_at_consent_receipt(uuid,text,uuid,bigint,text,text,text,bigint,bigint) TO bfit_customer_receipt_gateway;
COMMIT;
