-- REVIEW ONLY. Disposable fixture qualification, never apply to hosted project.
-- Existing state gateway owns the narrow helper; no new table grants to control.
-- Locks browser then credential then consumes exact confirmation in the caller's
-- transaction. Caller must execute existing locked customer control function
-- and roll back on any hold or invalid readback.
BEGIN;
CREATE FUNCTION bfit_customer_state.consume_mixed_initial_confirmation(
 p_browser_hash text,p_ref text,p_browser_epoch bigint,p_generation bigint,
 p_account uuid,p_subject uuid,p_session uuid,p_operation text,
 p_ir bigint,p_cr bigint,p_ep bigint,p_token_hash text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog
AS $fn$
DECLARE c jsonb; t bigint; b record; v record; request_hash text; expected_binding_hash text; changed bigint;
BEGIN
 IF session_user::text <> 'bfit_customer_native_write_login'
 OR p_browser_hash IS NULL OR p_browser_hash !~ '^[a-f0-9]{64}$'
 OR p_ref IS NULL OR p_ref !~ '^[a-f0-9]{64}$'
 OR p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$'
 OR p_operation IS NULL OR p_operation<>'mixed-initial-link' OR p_request IS NULL OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}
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
 request_hash:=encode(sha256(convert_to(format('["bfit-mixed-initial-review-v1","%s","%s",%s,%s,%s,"%s","%s",true,true]',p_account,p_request,p_ir,p_cr,p_ep,p_source_digest,p_next_digest),'UTF8')),'hex');
 expected_binding_hash:=encode(sha256(convert_to(array_to_json(ARRAY['bfit-confirmation-v1',p_ref,p_subject::text,p_session::text,p_account::text,p_operation,request_hash])::text,'UTF8')),'hex');
 DELETE FROM bfit_customer_state.confirmation
 WHERE token_hash=p_token_hash AND confirmation.binding_hash=expected_binding_hash
 AND session_hash=encode(sha256(convert_to(p_ref,'UTF8')),'hex') AND issued<=t AND expires>t;
 GET DIAGNOSTICS changed=ROW_COUNT;
 RETURN changed=1;
END;
$fn$;
ALTER FUNCTION bfit_customer_state.consume_mixed_initial_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text) OWNER TO bfit_customer_state_gateway;
REVOKE ALL ON FUNCTION bfit_customer_state.consume_mixed_initial_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_customer_state TO bfit_customer_native_write_gateway;
GRANT EXECUTE ON FUNCTION bfit_customer_state.consume_mixed_initial_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text) TO bfit_customer_native_write_gateway;
COMMIT;
-- No direct state table privileges granted to control; no enable-sync, deletion or data write admission.
 OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}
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
 request_hash:=encode(sha256(convert_to(format('["bfit-control-review-v1","%s","%s",%s,%s,%s,true]',p_account,p_operation,p_ir,p_cr,p_ep),'UTF8')),'hex');
 expected_binding_hash:=encode(sha256(convert_to(array_to_json(ARRAY['bfit-confirmation-v1',p_ref,p_subject::text,p_session::text,p_account::text,p_operation,request_hash])::text,'UTF8')),'hex');
 DELETE FROM bfit_customer_state.confirmation
 WHERE token_hash=p_token_hash AND confirmation.binding_hash=expected_binding_hash
 AND session_hash=encode(sha256(convert_to(p_ref,'UTF8')),'hex') AND issued<=t AND expires>t;
 GET DIAGNOSTICS changed=ROW_COUNT;
 RETURN changed=1;
END;
$fn$;
ALTER FUNCTION bfit_customer_state.consume_mixed_initial_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text) OWNER TO bfit_customer_state_gateway;
REVOKE ALL ON FUNCTION bfit_customer_state.consume_mixed_initial_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_customer_state TO bfit_customer_native_write_gateway;
GRANT EXECUTE ON FUNCTION bfit_customer_state.consume_mixed_initial_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text) TO bfit_customer_native_write_gateway;
COMMIT;
-- No direct state table privileges granted to control; no enable-sync, deletion or data write admission.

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
 request_hash:=encode(sha256(convert_to(format('["bfit-control-review-v1","%s","%s",%s,%s,%s,true]',p_account,p_operation,p_ir,p_cr,p_ep),'UTF8')),'hex');
 expected_binding_hash:=encode(sha256(convert_to(array_to_json(ARRAY['bfit-confirmation-v1',p_ref,p_subject::text,p_session::text,p_account::text,p_operation,request_hash])::text,'UTF8')),'hex');
 DELETE FROM bfit_customer_state.confirmation
 WHERE token_hash=p_token_hash AND confirmation.binding_hash=expected_binding_hash
 AND session_hash=encode(sha256(convert_to(p_ref,'UTF8')),'hex') AND issued<=t AND expires>t;
 GET DIAGNOSTICS changed=ROW_COUNT;
 RETURN changed=1;
END;
$fn$;
ALTER FUNCTION bfit_customer_state.consume_mixed_initial_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text) OWNER TO bfit_customer_state_gateway;
REVOKE ALL ON FUNCTION bfit_customer_state.consume_mixed_initial_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_customer_state TO bfit_customer_native_write_gateway;
GRANT EXECUTE ON FUNCTION bfit_customer_state.consume_mixed_initial_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text) TO bfit_customer_native_write_gateway;
COMMIT;
-- No direct state table privileges granted to control; no enable-sync, deletion or data write admission.

BEGIN;
CREATE FUNCTION bfit_account.customer_mixed_writer_inventory(p_account uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid; ir bigint; cr bigint; ep bigint; active_sync boolean; life text; occupied boolean; legacy_occupied boolean;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_native_write_login' OR p_account IS NULL
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>''
 OR coalesce(current_setting('request.jwt.claim',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.sub',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.role',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();
 IF sub IS NULL OR p_account=sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT i.revision,c.revision,c.epoch,c.enabled,i.lifecycle INTO ir,cr,ep,active_sync,life
 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub;
 IF NOT FOUND OR life<>'active' OR ir<1 OR cr<0 OR ep<1 OR active_sync IS DISTINCT FROM true THEN
  PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);RETURN hold;
 END IF;
 SELECT EXISTS(SELECT 1 FROM bfit_training_candidate.head WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.customer_journal WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.erasure_receipt WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.restore_review WHERE account_id=p_account) INTO occupied;
 SELECT EXISTS(SELECT 1 FROM public.bfit_account_sync_training_snapshot WHERE user_id=sub) INTO legacy_occupied;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',CASE WHEN occupied OR legacy_occupied THEN 'candidate-history-present' ELSE 'candidate-history-empty' END,'accountId',p_account,'identityRevision',ir,'consentRevision',cr,'epoch',ep,'legacyInventoryVerified',true,'legacySnapshotPresent',legacy_occupied,'uploadAuthorized',false,'releaseAdmission',false);
END;
$fn$;
ALTER FUNCTION bfit_account.customer_mixed_writer_inventory(uuid) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_writer_inventory(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_mixed_writer_inventory(uuid) TO bfit_customer_native_write_gateway;

COMMIT;
-- Review only; legacy writer and direct gateway paths still require fencing.
