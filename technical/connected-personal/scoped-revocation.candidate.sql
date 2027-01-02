-- REVIEW ONLY. Disposable fixture qualification, never apply to hosted project.
-- Existing state gateway owns the narrow helper; no new table grants to control.
-- Locks browser then credential then consumes exact confirmation in the caller's
-- transaction. Caller must execute existing locked customer control function
-- and roll back on any hold or invalid readback.
BEGIN;
CREATE FUNCTION bfit_customer_state.consume_scoped_revocation_confirmation(
 p_browser_hash text,p_ref text,p_browser_epoch bigint,p_generation bigint,
 p_account uuid,p_subject uuid,p_session uuid,p_operation text,
 p_ir bigint,p_cr bigint,p_ep bigint,p_token_hash text,p_domain text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog
AS $fn$
DECLARE c jsonb; t bigint; b record; v record; request_hash text; expected_binding_hash text; changed bigint;
BEGIN
 IF session_user::text <> 'bfit_customer_control_login'
 OR p_browser_hash IS NULL OR p_browser_hash !~ '^[a-f0-9]{64}$'
 OR p_ref IS NULL OR p_ref !~ '^[a-f0-9]{64}$'
 OR p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$'
 OR p_operation IS NULL OR p_operation<>'scoped-revoke' OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition')
 OR p_account IS NULL OR p_subject IS NULL OR p_session IS NULL OR p_account=p_subject
 OR p_browser_epoch IS NULL OR p_browser_epoch<0 OR p_generation IS NULL OR p_generation<0
 OR p_ir IS NULL OR p_ir<1 OR p_cr IS NULL OR p_cr<0 OR p_ep IS NULL OR p_ep<1
 OR greatest(p_ir,p_cr,p_ep,p_browser_epoch,p_generation)>=9007199254740991
 OR coalesce(current_setting('request.jwt.claim',true),'')<>''
 OR coalesce(current_setting('request.jwt.claim.sub',true),'')<>''
 OR coalesce(current_setting('request.jwt.claim.role',true),'')<>'' THEN RETURN false; END IF;
 -- Bind the transaction-local verified claims to the requested subject and provider session.
 c:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;
 IF c IS NULL OR c->>'sub' IS DISTINCT FROM p_subject::text OR c->>'session_id' IS DISTINCT FROM p_session::text
 OR c->>'role' IS DISTINCT FROM 'authenticated' OR c->>'aud' IS DISTINCT FROM 'authenticated'
 OR c->'is_anonymous' IS DISTINCT FROM 'false'::jsonb
 OR jsonb_typeof(c->'iat') IS DISTINCT FROM 'number' OR jsonb_typeof(c->'exp') IS DISTINCT FROM 'number'
 THEN RETURN false; END IF;
 -- Acquire the browser fence first and require the exact active epoch and credential reference.
 SELECT phase,epoch,credential_ref INTO b FROM bfit_customer_state.browser_fence WHERE browser_hash=p_browser_hash FOR UPDATE;
 IF NOT FOUND OR b.phase<>'active' OR b.epoch<>p_browser_epoch OR b.credential_ref IS DISTINCT FROM p_ref THEN RETURN false; END IF;
 -- Lock the credential next; a stale generation or expired local lifetime cannot consume confirmation.
 SELECT account,subject,session,generation,issued_at,expires_at,local_until,state INTO v FROM bfit_customer_state.credential WHERE ref=p_ref FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 t:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF v.account<>p_account OR v.subject<>p_subject OR v.session<>p_session OR v.generation<>p_generation OR v.state<>'ready'
 OR v.issued_at>t OR t-v.issued_at>300 OR t>=least(v.expires_at,v.local_until)
 OR c->>'iat' IS DISTINCT FROM v.issued_at::text OR c->>'exp' IS DISTINCT FROM v.expires_at::text THEN RETURN false; END IF;
 -- All interpolated values are fixed enums, UUIDs and validated integers.
 -- Bind confirmation to the selected scope and exact observed revisions, not a general permission to revoke.
 request_hash:=encode(sha256(convert_to(format('["bfit-scoped-revoke-v1","%s","%s",%s,%s,%s,true]',p_account,p_domain,p_ir,p_cr,p_ep),'UTF8')),'hex');
 expected_binding_hash:=encode(sha256(convert_to(array_to_json(ARRAY['bfit-confirmation-v1',p_ref,p_subject::text,p_session::text,p_account::text,p_operation,request_hash])::text,'UTF8')),'hex');
 -- Consume only the matching unexpired confirmation inside the caller's transaction.
 DELETE FROM bfit_customer_state.confirmation
 WHERE token_hash=p_token_hash AND confirmation.binding_hash=expected_binding_hash
 AND session_hash=encode(sha256(convert_to(p_ref,'UTF8')),'hex') AND issued<=t AND expires>t;
 GET DIAGNOSTICS changed=ROW_COUNT;
 -- A successful confirmation consumption must affect exactly one row.
 RETURN changed=1;
END;
$fn$;
ALTER FUNCTION bfit_customer_state.consume_scoped_revocation_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text) OWNER TO bfit_customer_state_gateway;
REVOKE ALL ON FUNCTION bfit_customer_state.consume_scoped_revocation_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_customer_state TO bfit_training_controller;
GRANT EXECUTE ON FUNCTION bfit_customer_state.consume_scoped_revocation_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text) TO bfit_training_controller;
COMMIT;
-- No direct state table privileges granted to control; no enable-sync, deletion or data write admission.

-- One-way revocation candidate. Existing data readers and writers require
-- enabled=true and revision=epoch=1; revoked scope is denied by all of them.
BEGIN;
ALTER TABLE bfit_training_candidate.scoped_consent DROP CONSTRAINT scoped_consent_revision_check,DROP CONSTRAINT scoped_consent_epoch_check,DROP CONSTRAINT scoped_consent_enabled_check;
-- The initial revocation candidate admits only the original enabled episode and its disabled successor.
ALTER TABLE bfit_training_candidate.scoped_consent ADD CONSTRAINT scoped_consent_lifecycle CHECK((enabled AND revision=1 AND epoch=1) OR (NOT enabled AND revision=2 AND epoch=2));
GRANT SELECT(account_id,domain,revision,epoch,enabled),UPDATE(revision,epoch,enabled) ON bfit_training_candidate.scoped_consent TO bfit_training_controller;
CREATE POLICY scoped_control_read ON bfit_training_candidate.scoped_consent FOR SELECT TO bfit_training_controller USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
-- The controller may transition only the currently scoped enabled row to its disabled successor; this is not a payload write grant.
CREATE POLICY scoped_control_revoke ON bfit_training_candidate.scoped_consent FOR UPDATE TO bfit_training_controller USING(enabled AND revision=1 AND epoch=1 AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused'))) WITH CHECK(NOT enabled AND revision=2 AND epoch=2 AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE FUNCTION bfit_account.customer_scoped_revoke(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_domain text,p_ir bigint,p_cr bigint,p_ep bigint,p_token text,p_explicit boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;sess uuid;changed bigint;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_control_login' OR p_explicit IS DISTINCT FROM true OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_ir IS NULL OR p_ir<1 OR p_cr IS DISTINCT FROM 1::bigint OR p_ep IS DISTINCT FROM 1::bigint OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 -- Use the verified session binding for the exact confirmation operation.
 sess:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF NOT bfit_customer_state.consume_scoped_revocation_confirmation(p_browser,p_ref,p_browser_epoch,p_generation,p_account,sub,sess,'scoped-revoke',p_ir,p_cr,p_ep,p_token,p_domain) THEN RETURN hold;END IF;
 -- Take the account lock after the browser and credential locks to preserve the established acquisition order.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=p_account AND i.auth_subject=sub AND i.revision=p_ir AND i.lifecycle IN ('active','paused')) THEN RAISE EXCEPTION 'identity held' USING ERRCODE='40001';END IF;
 -- Revoke only the reviewed domain and exact prior revision; retain its stored records.
 UPDATE bfit_training_candidate.scoped_consent SET enabled=false,revision=2,epoch=2 WHERE account_id=p_account AND domain=p_domain AND enabled AND revision=p_cr AND epoch=p_ep;
 GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'scope changed' USING ERRCODE='40001';END IF;
 -- Verify the disabled successor before clearing the transaction-local context.
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND domain=p_domain AND NOT enabled AND revision=2 AND epoch=2) THEN RAISE EXCEPTION 'revocation readback held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 -- Return disabled scope evidence, never deletion, renewed consent or release admission.
 RETURN jsonb_build_object('status','scope-revoked','domain',p_domain,'identityRevision',p_ir,'scopeRevision',2,'scopeEpoch',2,'enabled',false,'releaseAdmission',false);
END;
$fn$;
ALTER FUNCTION bfit_account.customer_scoped_revoke(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,text,boolean) OWNER TO bfit_training_controller;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_revoke(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_revoke(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,text,boolean) TO bfit_customer_control_gateway;
COMMIT;
-- No resume, deletion, payload grants or hosted migration.
