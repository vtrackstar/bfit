-- Disposable unified candidate, after scoped-restored-lifecycle-fence.
-- Explicit second revocation and epoch-4 digest-only recovery. No new consent,
-- raw history access, upload, or hosted route. Legacy epoch-2 head stays separate.
BEGIN;
CREATE OR REPLACE FUNCTION bfit_account.customer_scoped_revoke(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_domain text,p_ir bigint,p_cr bigint,p_ep bigint,p_token text,p_explicit boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;sess uuid;changed bigint;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_control_login' OR p_explicit IS DISTINCT FROM true OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_ir IS NULL OR p_ir<1 OR p_cr IS NULL OR p_cr NOT IN (1,3) OR p_ep IS DISTINCT FROM p_cr OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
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

CREATE FUNCTION bfit_account.customer_scoped_recovery_head_at_consent(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_domain text,p_ir bigint,p_scope bigint,p_token text,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid; sess uuid; inv jsonb; v record; rev bigint:=0; last_hash text; total bigint:=0;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_history_login' OR p_account IS NULL OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_explicit IS DISTINCT FROM true OR p_ir IS NULL OR p_ir<1 OR p_scope IS DISTINCT FROM 4::bigint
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

COMMIT;
