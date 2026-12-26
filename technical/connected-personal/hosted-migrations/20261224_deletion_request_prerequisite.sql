-- Hosted deletion request and BFIT session retirement prerequisite.
-- No actual account deletion, provider erasure, or public release.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';
LOCK TABLE bfit_account.customer_release_gate IN SHARE MODE;
DO $guard$
BEGIN
 IF current_user<>'postgres' OR NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled) OR to_regclass('bfit_account.deletion_review_job') IS NOT NULL THEN RAISE EXCEPTION 'host prerequisite changed';END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_customer_state_gateway'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_customer_state_gateway','SET') OR has_schema_privilege('bfit_customer_state_gateway','bfit_customer_state','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_training_controller'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_training_controller','SET') OR has_schema_privilege('bfit_training_controller','bfit_account','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
 IF to_regprocedure('bfit_customer_state.consume_deletion_review_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_customer_state.retire_deletion_review_bindings(uuid,uuid)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_account.customer_confirmed_deletion_review(text,text,bigint,bigint,uuid,bigint,bigint,bigint,text,boolean)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_account.customer_retire_deletion_review_sessions(uuid,bigint)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
END $guard$;
CREATE TABLE bfit_account.deletion_review_job(
 job_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id),
 subject uuid NOT NULL,
 identity_revision bigint NOT NULL CHECK(identity_revision>=2),
 consent_revision bigint NOT NULL CHECK(consent_revision>=1),
 epoch bigint NOT NULL CHECK(epoch>=2),
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(account_id,identity_revision)
);
ALTER TABLE bfit_account.deletion_review_job ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.deletion_review_job FORCE ROW LEVEL SECURITY;
GRANT INSERT(account_id,subject,identity_revision,consent_revision,epoch),SELECT(job_id) ON bfit_account.deletion_review_job TO bfit_training_controller;
CREATE POLICY deletion_request_insert ON bfit_account.deletion_review_job FOR INSERT TO bfit_training_controller WITH CHECK(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=deletion_review_job.account_id AND i.auth_subject=subject AND i.lifecycle='deletion-review' AND i.revision=identity_revision AND c.revision=consent_revision AND c.epoch=deletion_review_job.epoch AND NOT c.enabled));
CREATE POLICY deletion_request_return ON bfit_account.deletion_review_job FOR SELECT TO bfit_training_controller USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid);

REVOKE ALL ON bfit_account.deletion_review_job FROM PUBLIC,anon,authenticated,service_role;
GRANT bfit_customer_state_gateway TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_customer_state TO bfit_customer_state_gateway;
GRANT bfit_training_controller TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_controller;
SET LOCAL ROLE bfit_customer_state_gateway;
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
REVOKE ALL ON FUNCTION bfit_customer_state.consume_deletion_review_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_customer_state.consume_deletion_review_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text) TO bfit_training_controller;
RESET ROLE;
SET LOCAL ROLE bfit_customer_state_gateway;
CREATE FUNCTION bfit_customer_state.retire_deletion_review_bindings(p_account uuid,p_subject uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE browsers bigint;credentials bigint;confirmations bigint;
BEGIN
 IF session_user::text<>'bfit_customer_control_login' OR p_account IS NULL OR p_subject IS NULL OR p_account=p_subject THEN RAISE EXCEPTION 'retirement held' USING ERRCODE='40001';END IF;
 -- Caller owns account lock. Never wait on browser/credential locks while
 -- holding it: ordinary operations acquire browser/credential first.
 PERFORM b.browser_hash FROM bfit_customer_state.browser_fence b JOIN bfit_customer_state.credential c ON c.ref=b.credential_ref WHERE c.account=p_account AND c.subject=p_subject ORDER BY b.browser_hash FOR UPDATE OF b NOWAIT;
 PERFORM c.ref FROM bfit_customer_state.credential c WHERE c.account=p_account AND c.subject=p_subject ORDER BY c.ref FOR UPDATE NOWAIT;
 IF EXISTS(SELECT 1 FROM bfit_customer_state.browser_fence b JOIN bfit_customer_state.credential c ON c.ref=b.credential_ref WHERE c.account=p_account AND c.subject=p_subject AND b.epoch>=9007199254740990) THEN RAISE EXCEPTION 'epoch capacity held' USING ERRCODE='40001';END IF;
 UPDATE bfit_customer_state.browser_fence b SET phase='idle',epoch=b.epoch+1,credential_ref=NULL,flow_hash=NULL FROM bfit_customer_state.credential c WHERE b.credential_ref=c.ref AND c.account=p_account AND c.subject=p_subject;
 GET DIAGNOSTICS browsers=ROW_COUNT;
 UPDATE bfit_customer_state.credential SET state='retired',nonce=NULL,ciphertext=NULL WHERE account=p_account AND subject=p_subject AND state<>'retired';
 GET DIAGNOSTICS credentials=ROW_COUNT;
 DELETE FROM bfit_customer_state.confirmation k WHERE EXISTS(SELECT 1 FROM bfit_customer_state.credential c WHERE c.account=p_account AND c.subject=p_subject AND k.session_hash=encode(sha256(convert_to(c.ref,'UTF8')),'hex'));
 GET DIAGNOSTICS confirmations=ROW_COUNT;
 IF EXISTS(SELECT 1 FROM bfit_customer_state.credential WHERE account=p_account AND subject=p_subject AND (state<>'retired' OR nonce IS NOT NULL OR ciphertext IS NOT NULL))
 OR EXISTS(SELECT 1 FROM bfit_customer_state.browser_fence b JOIN bfit_customer_state.credential c ON b.credential_ref=c.ref WHERE c.account=p_account AND c.subject=p_subject)
 OR EXISTS(SELECT 1 FROM bfit_customer_state.confirmation k JOIN bfit_customer_state.credential c ON k.session_hash=encode(sha256(convert_to(c.ref,'UTF8')),'hex') WHERE c.account=p_account AND c.subject=p_subject) THEN RAISE EXCEPTION 'retirement readback held' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('browsersRetired',browsers,'credentialsRetired',credentials,'confirmationsRetired',confirmations);
END;
$fn$;
REVOKE ALL ON FUNCTION bfit_customer_state.retire_deletion_review_bindings(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_customer_state.retire_deletion_review_bindings(uuid,uuid) TO bfit_training_controller;
RESET ROLE;
SET LOCAL ROLE bfit_training_controller;
CREATE FUNCTION bfit_account.customer_confirmed_deletion_review(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_ir bigint,p_cr bigint,p_ep bigint,p_token text,p_explicit boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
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
REVOKE ALL ON FUNCTION bfit_account.customer_confirmed_deletion_review(text,text,bigint,bigint,uuid,bigint,bigint,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_confirmed_deletion_review(text,text,bigint,bigint,uuid,bigint,bigint,bigint,text,boolean) TO bfit_customer_control_gateway;
RESET ROLE;
SET LOCAL ROLE bfit_training_controller;
CREATE FUNCTION bfit_account.customer_retire_deletion_review_sessions(p_account uuid,p_ir bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;counts jsonb;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_control_login' OR p_account IS NULL OR p_ir IS NULL OR p_ir<1 OR coalesce(current_setting('bfit.training_account',true),'')<>'' OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('request.jwt.claim',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.sub',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.role',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='deletion-review' AND i.revision=p_ir AND NOT c.enabled) THEN
  PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);RETURN hold;
 END IF;
 counts:=bfit_customer_state.retire_deletion_review_bindings(p_account,sub);
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('status','connected-sessions-retired','accountId',p_account,'identityRevision',p_ir,'counts',counts,'providerSessionsRevoked',false,'deletionAuthorized',false,'releaseAdmission',false);
END;
$fn$;
REVOKE ALL ON FUNCTION bfit_account.customer_retire_deletion_review_sessions(uuid,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_retire_deletion_review_sessions(uuid,bigint) TO bfit_customer_control_gateway;
RESET ROLE;
REVOKE CREATE ON SCHEMA bfit_customer_state FROM bfit_customer_state_gateway;
REVOKE bfit_customer_state_gateway FROM postgres GRANTED BY postgres RESTRICT;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_controller;
REVOKE bfit_training_controller FROM postgres GRANTED BY postgres RESTRICT;
DO $verify$
DECLARE f regprocedure;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_customer_state_gateway'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_customer_state_gateway','SET') OR has_schema_privilege('bfit_customer_state_gateway','bfit_customer_state','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_training_controller'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_training_controller','SET') OR has_schema_privilege('bfit_training_controller','bfit_account','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
 f:='bfit_customer_state.consume_deletion_review_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text)'::regprocedure; IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_customer_state_gateway'::regrole AND prosecdef) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_training_controller',f,'EXECUTE') THEN RAISE EXCEPTION 'deletion request function permission held';END IF;
f:='bfit_customer_state.retire_deletion_review_bindings(uuid,uuid)'::regprocedure; IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_customer_state_gateway'::regrole AND prosecdef) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_training_controller',f,'EXECUTE') THEN RAISE EXCEPTION 'deletion request function permission held';END IF;
f:='bfit_account.customer_confirmed_deletion_review(text,text,bigint,bigint,uuid,bigint,bigint,bigint,text,boolean)'::regprocedure; IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_training_controller'::regrole AND prosecdef) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_control_gateway',f,'EXECUTE') THEN RAISE EXCEPTION 'deletion request function permission held';END IF;
f:='bfit_account.customer_retire_deletion_review_sessions(uuid,bigint)'::regprocedure; IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_training_controller'::regrole AND prosecdef) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_control_gateway',f,'EXECUTE') THEN RAISE EXCEPTION 'deletion request function permission held';END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid='bfit_account.deletion_review_job'::regclass AND relrowsecurity AND relforcerowsecurity) OR has_table_privilege('anon','bfit_account.deletion_review_job','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','bfit_account.deletion_review_job','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('service_role','bfit_account.deletion_review_job','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'deletion job table held';END IF;
END $verify$;
COMMIT;
