-- REVIEW ONLY. Disposable fixture qualification, never apply to hosted project.
-- Existing state gateway owns the narrow helper; no new table grants to control.
-- Locks browser then credential then consumes exact confirmation in the caller's
-- transaction. Caller must execute existing locked customer control function
-- and roll back on any hold or invalid readback.
BEGIN;
CREATE FUNCTION bfit_customer_state.consume_scoped_recovery_head_confirmation(
 p_browser_hash text,p_ref text,p_browser_epoch bigint,p_generation bigint,
 p_account uuid,p_subject uuid,p_session uuid,p_operation text,
 p_ir bigint,p_cr bigint,p_ep bigint,p_token_hash text,p_domain text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog
AS $fn$
DECLARE c jsonb; t bigint; b record; v record; request_hash text; expected_binding_hash text; changed bigint;
BEGIN
 IF session_user::text <> 'bfit_customer_history_login'
 OR p_browser_hash IS NULL OR p_browser_hash !~ '^[a-f0-9]{64}$'
 OR p_ref IS NULL OR p_ref !~ '^[a-f0-9]{64}$'
 OR p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$'
 OR p_operation IS NULL OR p_operation<>'scoped-recovery-head' OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition')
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
 request_hash:=encode(sha256(convert_to(format('["bfit-scoped-recovery-head-v1","%s","%s",%s,%s,%s,true]',p_account,p_domain,p_ir,p_cr,p_ep),'UTF8')),'hex');
 expected_binding_hash:=encode(sha256(convert_to(array_to_json(ARRAY['bfit-confirmation-v1',p_ref,p_subject::text,p_session::text,p_account::text,p_operation,request_hash])::text,'UTF8')),'hex');
 DELETE FROM bfit_customer_state.confirmation
 WHERE token_hash=p_token_hash AND confirmation.binding_hash=expected_binding_hash
 AND session_hash=encode(sha256(convert_to(p_ref,'UTF8')),'hex') AND issued<=t AND expires>t;
 GET DIAGNOSTICS changed=ROW_COUNT;
 RETURN changed=1;
END;
$fn$;
ALTER FUNCTION bfit_customer_state.consume_scoped_recovery_head_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text) OWNER TO bfit_customer_state_gateway;
REVOKE ALL ON FUNCTION bfit_customer_state.consume_scoped_recovery_head_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_customer_state TO bfit_customer_history_reader;
GRANT EXECUTE ON FUNCTION bfit_customer_state.consume_scoped_recovery_head_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text) TO bfit_customer_history_reader;
COMMIT;
-- No direct state table privileges granted to control; no enable-sync, deletion or data write admission.


-- Separate explicit digest-only recovery review. No normal history admission.
BEGIN;
CREATE FUNCTION bfit_account.customer_scoped_recovery_head(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_domain text,p_ir bigint,p_token text,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid; sess uuid; inv jsonb; v record; rev bigint:=0; last_hash text; total bigint:=0;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_history_login' OR p_account IS NULL OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_explicit IS DISTINCT FROM true OR p_ir IS NULL OR p_ir<1
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' OR coalesce(current_setting('request.jwt.claim',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.sub',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.role',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 sess:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF NOT bfit_customer_state.consume_scoped_recovery_head_confirmation(p_browser,p_ref,p_browser_epoch,p_generation,p_account,sub,sess,'scoped-recovery-head',p_ir,2,2,p_token,p_domain) THEN RETURN hold;END IF;
 -- Existing inventory obtains the same account lock as writers; validates
 -- active identity, old consent disabled and no legacy destination evidence.
 inv:=bfit_account.customer_initial_history_inventory(p_account);
 IF inv->>'status' IS DISTINCT FROM 'candidate-history-empty' OR (inv->>'identityRevision')::bigint IS DISTINCT FROM p_ir THEN RAISE EXCEPTION 'recovery scope held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND domain=p_domain AND NOT enabled AND revision=2 AND epoch=2) THEN RAISE EXCEPTION 'history held' USING ERRCODE='40001';END IF;
 FOR v IN SELECT x.* FROM (
 SELECT 1::bigint AS revision,i.digest,i.raw,NULL::text AS base_digest FROM bfit_training_candidate.scoped_initial i WHERE i.account_id=p_account AND i.domain=p_domain
 UNION ALL SELECT e.revision,e.digest,e.raw,e.base_digest FROM bfit_training_candidate.scoped_event e WHERE e.account_id=p_account AND e.domain=p_domain) x ORDER BY x.revision LOOP
  total:=total+octet_length(v.raw);
  IF v.revision<>rev+1 OR v.revision>64 OR total>16777216 OR v.base_digest IS DISTINCT FROM last_hash OR encode(sha256(convert_to(v.raw,'UTF8')),'hex') IS DISTINCT FROM v.digest OR NOT bfit_account.customer_scoped_rows_valid(p_domain,v.raw,sub) THEN RAISE EXCEPTION 'history integrity held' USING ERRCODE='40001';END IF;
  rev:=v.revision;last_hash:=v.digest;
 END LOOP;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF rev=0 OR bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RAISE EXCEPTION 'recovery scope held' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('status','recovery-head-reviewed','accountId',p_account,'subject',sub,'domain',p_domain,'identityRevision',p_ir,'scopeRevision',2,'scopeEpoch',2,'revision',rev,'digest',last_hash,'consentAuthorized',false,'uploadAuthorized',false,'releaseAdmission',false);
END;
$fn$;
ALTER FUNCTION bfit_account.customer_scoped_recovery_head(text,text,bigint,bigint,uuid,text,bigint,text,boolean) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_recovery_head(text,text,bigint,bigint,uuid,text,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_recovery_head(text,text,bigint,bigint,uuid,text,bigint,text,boolean) TO bfit_customer_history_gateway;
COMMIT;
