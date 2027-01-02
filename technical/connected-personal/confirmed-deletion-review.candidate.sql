-- REVIEW ONLY. Disposable fixture qualification, never apply to hosted project.
-- Existing state gateway owns the narrow helper; no new table grants to control.
-- Locks browser then credential then consumes exact confirmation in the caller's
-- transaction. Caller must execute existing locked customer control function
-- and roll back on any hold or invalid readback.
BEGIN;
CREATE FUNCTION bfit_customer_state.consume_deletion_review_confirmation(
 p_browser_hash text,p_ref text,p_browser_epoch bigint,p_generation bigint,
 p_account uuid,p_subject uuid,p_session uuid,p_operation text,
 p_ir bigint,p_cr bigint,p_ep bigint,p_token_hash text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog
AS $fn$
DECLARE c jsonb; t bigint; b record; v record; request_hash text; expected_binding_hash text; changed bigint;
BEGIN
 IF session_user::text <> 'bfit_customer_control_login'
 OR p_browser_hash IS NULL OR p_browser_hash !~ '^[a-f0-9]{64}$'
 OR p_ref IS NULL OR p_ref !~ '^[a-f0-9]{64}$'
 OR p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$'
 OR p_operation IS NULL OR p_operation<>'request-deletion'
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
 -- Lock and verify the exact current browser before consuming the deletion-review confirmation.
 SELECT phase,epoch,credential_ref INTO b FROM bfit_customer_state.browser_fence WHERE browser_hash=p_browser_hash FOR UPDATE;
 IF NOT FOUND OR b.phase<>'active' OR b.epoch<>p_browser_epoch OR b.credential_ref IS DISTINCT FROM p_ref THEN RETURN false; END IF;
 -- Validate the retained credential generation and provider claim times under lock.
 SELECT account,subject,session,generation,issued_at,expires_at,local_until,state INTO v FROM bfit_customer_state.credential WHERE ref=p_ref FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 t:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF v.account<>p_account OR v.subject<>p_subject OR v.session<>p_session OR v.generation<>p_generation OR v.state<>'ready'
 OR v.issued_at>t OR t-v.issued_at>300 OR t>=least(v.expires_at,v.local_until)
 OR c->>'iat' IS DISTINCT FROM v.issued_at::text OR c->>'exp' IS DISTINCT FROM v.expires_at::text THEN RETURN false; END IF;
 -- All interpolated values are fixed enums, UUIDs and validated integers.
 -- Bind the one-use confirmation to this account, operation and observed lifecycle revisions.
 request_hash:=encode(sha256(convert_to(format('["bfit-control-review-v1","%s","%s",%s,%s,%s,true]',p_account,p_operation,p_ir,p_cr,p_ep),'UTF8')),'hex');
 expected_binding_hash:=encode(sha256(convert_to(array_to_json(ARRAY['bfit-confirmation-v1',p_ref,p_subject::text,p_session::text,p_account::text,p_operation,request_hash])::text,'UTF8')),'hex');
 -- Consume the matching unexpired confirmation within the caller's transaction.
 DELETE FROM bfit_customer_state.confirmation
 WHERE token_hash=p_token_hash AND confirmation.binding_hash=expected_binding_hash
 AND session_hash=encode(sha256(convert_to(p_ref,'UTF8')),'hex') AND issued<=t AND expires>t;
 GET DIAGNOSTICS changed=ROW_COUNT;
 RETURN changed=1;
END;
$fn$;
ALTER FUNCTION bfit_customer_state.consume_deletion_review_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text) OWNER TO bfit_customer_state_gateway;
REVOKE ALL ON FUNCTION bfit_customer_state.consume_deletion_review_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_customer_state TO bfit_training_controller;
GRANT EXECUTE ON FUNCTION bfit_customer_state.consume_deletion_review_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text) TO bfit_training_controller;
COMMIT;
-- No direct state table privileges granted to control; no enable-sync, deletion or data write admission.

-- REVIEW ONLY: atomically request deletion review, never erase data.
BEGIN;
CREATE FUNCTION bfit_account.customer_confirmed_deletion_review(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_ir bigint,p_cr bigint,p_ep bigint,p_token text,p_explicit boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;sess uuid;changed bigint;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_control_login' OR p_explicit IS DISTINCT FROM true OR p_account IS NULL OR p_ir IS NULL OR p_ir<1 OR p_cr IS NULL OR p_cr<0 OR p_ep IS NULL OR p_ep<1 OR greatest(p_ir,p_cr,p_ep)>=9007199254740991 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 sess:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF NOT bfit_customer_state.consume_deletion_review_confirmation(p_browser,p_ref,p_browser_epoch,p_generation,p_account,sub,sess,'request-deletion',p_ir,p_cr,p_ep,p_token) THEN RETURN hold;END IF;
 -- Use the shared account lock after acquiring browser and credential evidence.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 -- Require the reviewed identity and consent revisions before changing lifecycle.
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused') AND i.revision=p_ir AND c.revision=p_cr AND c.epoch=p_ep) THEN RAISE EXCEPTION 'review changed' USING ERRCODE='40001';END IF;
 -- This early candidate closes epoch-one grants and refuses any remaining enabled scope; later lifecycle candidates extend the epoch model.
 UPDATE bfit_training_candidate.scoped_consent SET enabled=false,revision=2,epoch=2 WHERE account_id=p_account AND enabled AND revision=1 AND epoch=1;
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND enabled) THEN RAISE EXCEPTION 'scope held' USING ERRCODE='40001';END IF;
 -- Advance disabled global consent and identity lifecycle together; conflicts abort the transaction.
 UPDATE bfit_training_candidate.consent SET enabled=false,revision=p_cr+1,epoch=p_ep+1 WHERE account_id=p_account AND revision=p_cr AND epoch=p_ep;
 GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'consent held' USING ERRCODE='40001';END IF;
 -- Enter deletion review only; no training payload is erased by this transition.
 UPDATE bfit_account.identity SET lifecycle='deletion-review',revision=p_ir+1 WHERE account_id=p_account AND auth_subject=sub AND revision=p_ir;
 GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'identity held' USING ERRCODE='40001';END IF;
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='deletion-review' AND i.revision=p_ir+1) THEN RAISE EXCEPTION 'readback held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 -- Return the exact successor revisions without claiming deletion authorization or release admission.
 RETURN jsonb_build_object('status','deletion-review-requested','accountId',p_account,'identityRevision',p_ir+1,'consentRevision',p_cr+1,'epoch',p_ep+1,'deletionAuthorized',false,'releaseAdmission',false);
END;
$fn$;
ALTER FUNCTION bfit_account.customer_confirmed_deletion_review(text,text,bigint,bigint,uuid,bigint,bigint,bigint,text,boolean) OWNER TO bfit_training_controller;
REVOKE ALL ON FUNCTION bfit_account.customer_confirmed_deletion_review(text,text,bigint,bigint,uuid,bigint,bigint,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_confirmed_deletion_review(text,text,bigint,bigint,uuid,bigint,bigint,bigint,text,boolean) TO bfit_customer_control_gateway;
COMMIT;
