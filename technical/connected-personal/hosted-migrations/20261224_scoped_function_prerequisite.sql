-- Install the qualified scoped synchronization functions together.
-- Restricted-trial behavior only; gates stay closed, no hosted data transfer.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';
LOCK TABLE bfit_account.customer_release_gate IN SHARE MODE;
DO $guard$
BEGIN
 IF current_user<>'postgres' OR NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled) OR EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent) OR EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_initial) OR EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_event) THEN RAISE EXCEPTION 'host prerequisite changed';END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_customer_state_gateway'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_customer_state_gateway','SET') OR has_schema_privilege('bfit_customer_state_gateway','bfit_customer_state','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_customer_history_reader'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_customer_history_reader','SET') OR has_schema_privilege('bfit_customer_history_reader','bfit_account','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_training_linker'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_training_linker','SET') OR has_schema_privilege('bfit_training_linker','bfit_account','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_customer_receipt_reader'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_customer_receipt_reader','SET') OR has_schema_privilege('bfit_customer_receipt_reader','bfit_account','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_training_controller'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_training_controller','SET') OR has_schema_privilege('bfit_training_controller','bfit_account','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
 IF to_regprocedure('bfit_account.customer_scoped_rows_valid(text,text,uuid)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_customer_state.consume_scoped_initial_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_account.customer_scoped_writer_legacy_inventory(uuid)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_account.customer_scoped_initial_write(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,text,text,text,text,text,boolean)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_account.customer_scoped_initial_receipt(uuid,text,uuid,text,text,text)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_customer_state.consume_scoped_update_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text,bigint)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_account.customer_scoped_update(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,text,text,text,text,bigint,text,boolean)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_account.customer_scoped_update_receipt(uuid,text,uuid,bigint,text,text,text)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_account.customer_scoped_history(uuid,text,text)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_customer_state.consume_scoped_revocation_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_account.customer_scoped_revoke(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,text,boolean)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_customer_state.consume_scoped_reconsent_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text,bigint,text,text)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_account.customer_scoped_reconsent(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,bigint,text,text,text,boolean)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_customer_state.consume_scoped_recovery_head_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_account.customer_scoped_recovery_head(text,text,bigint,bigint,uuid,text,bigint,text,boolean)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_account.customer_scoped_history_at_consent(uuid,text,text,bigint,bigint,bigint)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_customer_state.consume_scoped_update_at_consent_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text,bigint,bigint)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_account.customer_scoped_update_at_consent(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,bigint,text,boolean)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_account.customer_scoped_update_at_consent_receipt(uuid,text,uuid,bigint,text,text,text,bigint,bigint)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
IF to_regprocedure('bfit_account.customer_scoped_recovery_head_at_consent(text,text,bigint,bigint,uuid,text,bigint,bigint,text,boolean)') IS NOT NULL THEN RAISE EXCEPTION 'function already exists';END IF;
END $guard$;
GRANT SELECT(account_id) ON bfit_training_candidate.head TO bfit_training_controller;
CREATE POLICY scoped_reconsent_inventory ON bfit_training_candidate.head FOR SELECT TO bfit_training_controller USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=head.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
GRANT SELECT(account_id) ON bfit_training_candidate.anchor TO bfit_training_controller;
CREATE POLICY scoped_reconsent_inventory ON bfit_training_candidate.anchor FOR SELECT TO bfit_training_controller USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=anchor.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
GRANT SELECT(account_id) ON bfit_training_candidate.event TO bfit_training_controller;
CREATE POLICY scoped_reconsent_inventory ON bfit_training_candidate.event FOR SELECT TO bfit_training_controller USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=event.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
GRANT SELECT(account_id) ON bfit_training_candidate.initial_receipt TO bfit_training_controller;
CREATE POLICY scoped_reconsent_inventory ON bfit_training_candidate.initial_receipt FOR SELECT TO bfit_training_controller USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=initial_receipt.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
GRANT SELECT(account_id) ON bfit_training_candidate.customer_journal TO bfit_training_controller;
CREATE POLICY scoped_reconsent_inventory ON bfit_training_candidate.customer_journal FOR SELECT TO bfit_training_controller USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=customer_journal.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
GRANT SELECT(account_id) ON bfit_training_candidate.erasure_receipt TO bfit_training_controller;
CREATE POLICY scoped_reconsent_inventory ON bfit_training_candidate.erasure_receipt FOR SELECT TO bfit_training_controller USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=erasure_receipt.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
GRANT SELECT(account_id) ON bfit_training_candidate.restore_review TO bfit_training_controller;
CREATE POLICY scoped_reconsent_inventory ON bfit_training_candidate.restore_review FOR SELECT TO bfit_training_controller USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=restore_review.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
GRANT SELECT(user_id) ON public.bfit_account_sync_training_snapshot TO bfit_training_controller;
CREATE POLICY scoped_reconsent_inventory ON public.bfit_account_sync_training_snapshot FOR SELECT TO bfit_training_controller USING(user_id=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.auth_subject=user_id AND i.account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND i.lifecycle='active'));
GRANT USAGE ON SCHEMA bfit_customer_state TO bfit_training_linker,bfit_training_controller,bfit_customer_history_reader;
GRANT EXECUTE ON FUNCTION bfit_account.customer_trial_scope_matches(uuid,uuid) TO bfit_customer_receipt_reader;
GRANT bfit_customer_state_gateway TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_customer_state TO bfit_customer_state_gateway;
GRANT bfit_customer_history_reader TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_customer_history_reader;
GRANT bfit_training_linker TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_linker;
GRANT bfit_customer_receipt_reader TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_customer_receipt_reader;
GRANT bfit_training_controller TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_controller;
CREATE FUNCTION bfit_account.customer_scoped_rows_valid(p_domain text,p_raw text,p_sub uuid) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path TO pg_catalog AS $fn$
DECLARE item jsonb;k text;v jsonb;keys text[]:=ARRAY[]::text[];canonical text;
BEGIN
 IF p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_sub IS NULL OR p_raw IS NULL OR octet_length(p_raw)>8000000 OR NOT(p_raw IS JSON ARRAY WITH UNIQUE KEYS) THEN RETURN false;END IF;
 IF jsonb_array_length(p_raw::jsonb) NOT BETWEEN 1 AND 11 OR (p_domain='nutrition' AND jsonb_array_length(p_raw::jsonb)<>1) THEN RETURN false;END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_raw::jsonb) LOOP
  IF jsonb_typeof(item)<>'array' THEN RETURN false;END IF;
  IF jsonb_array_length(item)<>2 OR jsonb_typeof(item->0)<>'string' OR jsonb_typeof(item->1)<>'string' THEN RETURN false;END IF;
  k:=item->>0;IF k=ANY(keys) OR NOT((item->>1) IS JSON WITH UNIQUE KEYS) THEN RETURN false;END IF;
  keys:=array_append(keys,k);v:=(item->>1)::jsonb;
  IF p_domain='training' THEN
   IF NOT(k=ANY(ARRAY['bfit-first-pushup-v1','bfit-first-pullup-v1','bfit-first-pistol-squat-v1','bfit-first-5k-dev-v1','bfit-glutes-v1','bfit-mobility-draft-v1','bfit.conditioning.public.v1','bfit-50plus-v1','bfit-weekend-warrior-v1','bfit-personal-programs-v1','bfit-personal-session-history-v1'])) OR (jsonb_typeof(v)<>'object' AND NOT(k='bfit-mobility-draft-v1' AND jsonb_typeof(v)='array')) THEN RETURN false;END IF;
  ELSE
   IF k IS DISTINCT FROM 'bfit-nutrition-v1:'||p_sub::text OR octet_length(item->>1)>2000000 OR v->>'owner' IS DISTINCT FROM p_sub::text OR v->'nutrition'->>'owner' IS DISTINCT FROM p_sub::text OR v->'schema' IS DISTINCT FROM '1'::jsonb OR coalesce(v->'nutrition'->'schema','null'::jsonb) NOT IN ('1'::jsonb,'2'::jsonb) THEN RETURN false;END IF;
  END IF;
 END LOOP;
 SELECT '['||string_agg('['||to_json(x->>0)::text||','||to_json(x->>1)::text||']',',' ORDER BY (x->>0) COLLATE "C")||']' INTO canonical FROM jsonb_array_elements(p_raw::jsonb) x;
 RETURN canonical IS NOT DISTINCT FROM p_raw;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN false;
END;
$fn$;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_rows_valid(text,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_rows_valid(text,text,uuid) TO bfit_training_linker,bfit_customer_receipt_reader,bfit_customer_history_reader,bfit_training_controller;


SET LOCAL ROLE bfit_customer_state_gateway;
CREATE FUNCTION bfit_customer_state.consume_scoped_initial_confirmation(
 p_browser_hash text,p_ref text,p_browser_epoch bigint,p_generation bigint,
 p_account uuid,p_subject uuid,p_session uuid,p_operation text,
 p_ir bigint,p_cr bigint,p_ep bigint,p_token_hash text,p_request uuid,p_source_digest text,p_next_digest text,p_domain text,p_checkpoint text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog
AS $fn$
DECLARE c jsonb; t bigint; b record; v record; request_hash text; expected_binding_hash text; changed bigint;
BEGIN
 IF session_user::text <> 'bfit_customer_native_write_login'
 OR p_browser_hash IS NULL OR p_browser_hash !~ '^[a-f0-9]{64}$'
 OR p_ref IS NULL OR p_ref !~ '^[a-f0-9]{64}$'
 OR p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$'
 OR p_operation IS NULL OR p_operation<>'scoped-initial-link' OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR coalesce(p_checkpoint,'') !~ '^[a-f0-9]{64}$' OR p_request IS NULL OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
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
 request_hash:=encode(sha256(convert_to(format('["bfit-scoped-initial-review-v1","%s","%s",%s,%s,%s,"%s","%s","%s","%s",true]',p_account,p_request,p_ir,p_cr,p_ep,p_source_digest,p_next_digest,p_domain,p_checkpoint),'UTF8')),'hex');
 expected_binding_hash:=encode(sha256(convert_to(array_to_json(ARRAY['bfit-confirmation-v1',p_ref,p_subject::text,p_session::text,p_account::text,p_operation,request_hash])::text,'UTF8')),'hex');
 DELETE FROM bfit_customer_state.confirmation
 WHERE token_hash=p_token_hash AND confirmation.binding_hash=expected_binding_hash
 AND session_hash=encode(sha256(convert_to(p_ref,'UTF8')),'hex') AND issued<=t AND expires>t;
 GET DIAGNOSTICS changed=ROW_COUNT;
 RETURN changed=1;
END;
$fn$;
REVOKE ALL ON FUNCTION bfit_customer_state.consume_scoped_initial_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_customer_state.consume_scoped_initial_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text) TO bfit_training_linker;
RESET ROLE;

SET LOCAL ROLE bfit_customer_history_reader;
CREATE FUNCTION bfit_account.customer_scoped_writer_legacy_inventory(p_account uuid) RETURNS jsonb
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
 IF NOT FOUND OR life<>'active' OR ir<1 OR cr<0 OR ep<1 OR active_sync IS DISTINCT FROM false THEN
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
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_writer_legacy_inventory(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_writer_legacy_inventory(uuid) TO bfit_training_linker;
RESET ROLE;

SET LOCAL ROLE bfit_training_linker;
CREATE FUNCTION bfit_account.customer_scoped_initial_write(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_request uuid,p_ir bigint,p_cr bigint,p_ep bigint,p_token text,p_domain text,p_source text,p_checkpoint text,p_raw text,p_explicit boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;sess uuid;h text;inv jsonb;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_native_write_login' OR p_explicit IS DISTINCT FROM true OR p_request IS NULL OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR coalesce(p_source,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_checkpoint,'') !~ '^[a-f0-9]{64}$' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 sess:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF NOT bfit_account.customer_scoped_rows_valid(p_domain,p_raw,sub) THEN RETURN hold;END IF;
 h:=encode(sha256(convert_to(p_raw,'UTF8')),'hex');
 IF NOT bfit_customer_state.consume_scoped_initial_confirmation(p_browser,p_ref,p_browser_epoch,p_generation,p_account,sub,sess,'scoped-initial-link',p_ir,p_cr,p_ep,p_token,p_request,p_source,h,p_domain,p_checkpoint) THEN RETURN hold;END IF;
 inv:=bfit_account.customer_scoped_writer_legacy_inventory(p_account);
 IF inv->>'status' IS DISTINCT FROM 'candidate-history-empty' OR inv->>'identityRevision' IS DISTINCT FROM p_ir::text OR inv->>'consentRevision' IS DISTINCT FROM p_cr::text OR inv->>'epoch' IS DISTINCT FROM p_ep::text THEN RAISE EXCEPTION 'scoped inventory held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND domain=p_domain) OR EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_initial WHERE account_id=p_account AND (domain=p_domain OR request=p_request)) THEN RAISE EXCEPTION 'scoped intent held' USING ERRCODE='40001';END IF;
 INSERT INTO bfit_training_candidate.scoped_consent(account_id,domain,enabled) VALUES(p_account,p_domain,true);
 INSERT INTO bfit_training_candidate.scoped_initial(account_id,domain,request,source_digest,checkpoint_digest,digest,raw) VALUES(p_account,p_domain,p_request,p_source,p_checkpoint,h,p_raw);
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_initial i JOIN bfit_training_candidate.scoped_consent c USING(account_id,domain) WHERE i.account_id=p_account AND i.domain=p_domain AND i.request=p_request AND i.source_digest=p_source AND i.checkpoint_digest=p_checkpoint AND i.digest=h AND i.raw=p_raw AND c.enabled AND c.revision=1 AND c.epoch=1) THEN RAISE EXCEPTION 'scoped readback mismatch' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('status','committed','domain',p_domain,'revision',1,'digest',h,'releaseAdmission',false);
END;
$fn$;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_initial_write(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,text,text,text,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_initial_write(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,text,text,text,text,text,boolean) TO bfit_customer_native_write_gateway;
RESET ROLE;

SET LOCAL ROLE bfit_customer_receipt_reader;
CREATE FUNCTION bfit_account.customer_scoped_initial_receipt(p_account uuid,p_domain text,p_request uuid,p_source text,p_checkpoint text,p_digest text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;found_receipt boolean;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_receipt_login' OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_request IS NULL OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_initial i JOIN bfit_training_candidate.scoped_consent c USING(account_id,domain) WHERE i.account_id=p_account AND i.domain=p_domain AND i.request=p_request AND i.source_digest=p_source AND i.checkpoint_digest=p_checkpoint AND i.digest=p_digest AND encode(sha256(convert_to(i.raw,'UTF8')),'hex')=p_digest AND bfit_account.customer_scoped_rows_valid(i.domain,i.raw,sub) AND c.enabled AND c.revision=1 AND c.epoch=1) INTO found_receipt;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF NOT found_receipt OR bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status','receipt-verified','domain',p_domain,'revision',1,'digest',p_digest,'releaseAdmission',false);
END;
$fn$;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_initial_receipt(uuid,text,uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_initial_receipt(uuid,text,uuid,text,text,text) TO bfit_customer_receipt_gateway;
RESET ROLE;

SET LOCAL ROLE bfit_customer_state_gateway;
CREATE FUNCTION bfit_customer_state.consume_scoped_update_confirmation(
 p_browser_hash text,p_ref text,p_browser_epoch bigint,p_generation bigint,
 p_account uuid,p_subject uuid,p_session uuid,p_operation text,
 p_ir bigint,p_cr bigint,p_ep bigint,p_token_hash text,p_request uuid,p_source_digest text,p_next_digest text,p_domain text,p_checkpoint text,p_base_revision bigint
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog
AS $fn$
DECLARE c jsonb; t bigint; b record; v record; request_hash text; expected_binding_hash text; changed bigint;
BEGIN
 IF session_user::text <> 'bfit_customer_native_write_login'
 OR p_browser_hash IS NULL OR p_browser_hash !~ '^[a-f0-9]{64}$'
 OR p_ref IS NULL OR p_ref !~ '^[a-f0-9]{64}$'
 OR p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$'
 OR p_operation IS NULL OR p_operation<>'scoped-update' OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 64 OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR coalesce(p_checkpoint,'') !~ '^[a-f0-9]{64}$' OR p_request IS NULL OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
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
 request_hash:=encode(sha256(convert_to(format('["bfit-scoped-update-review-v1","%s","%s",%s,%s,%s,"%s","%s","%s","%s",%s,true]',p_account,p_request,p_ir,p_cr,p_ep,p_source_digest,p_next_digest,p_domain,p_checkpoint,p_base_revision),'UTF8')),'hex');
 expected_binding_hash:=encode(sha256(convert_to(array_to_json(ARRAY['bfit-confirmation-v1',p_ref,p_subject::text,p_session::text,p_account::text,p_operation,request_hash])::text,'UTF8')),'hex');
 DELETE FROM bfit_customer_state.confirmation
 WHERE token_hash=p_token_hash AND confirmation.binding_hash=expected_binding_hash
 AND session_hash=encode(sha256(convert_to(p_ref,'UTF8')),'hex') AND issued<=t AND expires>t;
 GET DIAGNOSTICS changed=ROW_COUNT;
 RETURN changed=1;
END;
$fn$;
REVOKE ALL ON FUNCTION bfit_customer_state.consume_scoped_update_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_customer_state.consume_scoped_update_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text,bigint) TO bfit_training_linker;
RESET ROLE;

SET LOCAL ROLE bfit_training_linker;
CREATE FUNCTION bfit_account.customer_scoped_update(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_request uuid,p_ir bigint,p_cr bigint,p_ep bigint,p_token text,p_domain text,p_source text,p_base_digest text,p_base_revision bigint,p_raw text,p_explicit boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;sess uuid;h text;inv jsonb;prev bigint;prev_hash text;prev_raw text;bytes bigint;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_native_write_login' OR p_explicit IS DISTINCT FROM true OR p_request IS NULL OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 63 OR coalesce(p_source,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 sess:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF NOT bfit_account.customer_scoped_rows_valid(p_domain,p_raw,sub) THEN RETURN hold;END IF;
 h:=encode(sha256(convert_to(p_raw,'UTF8')),'hex');
 IF h=p_base_digest THEN RETURN hold;END IF;
 IF NOT bfit_customer_state.consume_scoped_update_confirmation(p_browser,p_ref,p_browser_epoch,p_generation,p_account,sub,sess,'scoped-update',p_ir,p_cr,p_ep,p_token,p_request,p_source,h,p_domain,p_base_digest,p_base_revision) THEN RETURN hold;END IF;
 -- Existing account lock, legacy inventory and active lifecycle check.
 inv:=bfit_account.customer_scoped_writer_legacy_inventory(p_account);
 IF inv->>'status' IS DISTINCT FROM 'candidate-history-empty' OR inv->>'identityRevision' IS DISTINCT FROM p_ir::text OR inv->>'consentRevision' IS DISTINCT FROM p_cr::text OR inv->>'epoch' IS DISTINCT FROM p_ep::text THEN RAISE EXCEPTION 'scoped update held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND domain=p_domain AND enabled AND revision=1 AND epoch=1) THEN RAISE EXCEPTION 'scope held' USING ERRCODE='40001';END IF;
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_initial WHERE account_id=p_account AND request=p_request) OR EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_event WHERE account_id=p_account AND request=p_request) THEN RAISE EXCEPTION 'request held' USING ERRCODE='40001';END IF;
 SELECT x.rev,x.digest,x.raw INTO prev,prev_hash,prev_raw FROM (
 SELECT 1::bigint AS rev,i.digest,i.raw FROM bfit_training_candidate.scoped_initial i WHERE i.account_id=p_account AND i.domain=p_domain
 UNION ALL SELECT e.revision,e.digest,e.raw FROM bfit_training_candidate.scoped_event e WHERE e.account_id=p_account AND e.domain=p_domain) x ORDER BY x.rev DESC LIMIT 1;
 IF NOT FOUND OR prev IS DISTINCT FROM p_base_revision OR prev_hash IS DISTINCT FROM p_base_digest OR encode(sha256(convert_to(prev_raw,'UTF8')),'hex') IS DISTINCT FROM prev_hash THEN RAISE EXCEPTION 'revision conflict' USING ERRCODE='40001';END IF;
 -- Temporary test ceilings, not production quotas. Preserve all old versions.
 SELECT coalesce(sum(octet_length(raw)),0) INTO bytes FROM bfit_training_candidate.scoped_event WHERE account_id=p_account AND domain=p_domain;
 IF bytes+octet_length(p_raw)+(SELECT octet_length(raw) FROM bfit_training_candidate.scoped_initial WHERE account_id=p_account AND domain=p_domain)>16777216 THEN RAISE EXCEPTION 'capacity held' USING ERRCODE='40001';END IF;
 INSERT INTO bfit_training_candidate.scoped_event(account_id,domain,revision,request,source_digest,base_digest,digest,raw) VALUES(p_account,p_domain,prev+1,p_request,p_source,p_base_digest,h,p_raw);
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_event WHERE account_id=p_account AND domain=p_domain AND revision=prev+1 AND request=p_request AND source_digest=p_source AND base_digest=p_base_digest AND digest=h AND raw=p_raw) THEN RAISE EXCEPTION 'readback held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('status','committed','domain',p_domain,'revision',prev+1,'digest',h,'releaseAdmission',false);
END;
$fn$;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_update(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,text,text,text,text,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_update(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,text,text,text,text,bigint,text,boolean) TO bfit_customer_native_write_gateway;
RESET ROLE;

SET LOCAL ROLE bfit_customer_receipt_reader;
CREATE FUNCTION bfit_account.customer_scoped_update_receipt(p_account uuid,p_domain text,p_request uuid,p_revision bigint,p_source text,p_base text,p_digest text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;ok boolean;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_receipt_login' OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_request IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 2 AND 64 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_event e JOIN bfit_training_candidate.scoped_consent c USING(account_id,domain) WHERE e.account_id=p_account AND e.domain=p_domain AND e.revision=p_revision AND e.request=p_request AND e.source_digest=p_source AND e.base_digest=p_base AND e.digest=p_digest AND encode(sha256(convert_to(e.raw,'UTF8')),'hex')=p_digest AND bfit_account.customer_scoped_rows_valid(e.domain,e.raw,sub) AND c.enabled AND c.revision=1 AND c.epoch=1 AND ((p_revision=2 AND EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_initial i WHERE i.account_id=p_account AND i.domain=p_domain AND i.digest=p_base AND encode(sha256(convert_to(i.raw,'UTF8')),'hex')=p_base)) OR (p_revision>2 AND EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_event x WHERE x.account_id=p_account AND x.domain=p_domain AND x.revision=p_revision-1 AND x.digest=p_base AND encode(sha256(convert_to(x.raw,'UTF8')),'hex')=p_base)))) INTO ok;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF NOT ok OR bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status','receipt-verified','domain',p_domain,'revision',p_revision,'digest',p_digest,'releaseAdmission',false);
END;
$fn$;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_update_receipt(uuid,text,uuid,bigint,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_update_receipt(uuid,text,uuid,bigint,text,text,text) TO bfit_customer_receipt_gateway;
RESET ROLE;

SET LOCAL ROLE bfit_customer_history_reader;
CREATE FUNCTION bfit_account.customer_scoped_history(p_account uuid,p_domain text,p_mode text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid; inv jsonb; v record; rev bigint:=0; last_hash text; total bigint:=0; chain jsonb:='[]'::jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_history_login' OR p_account IS NULL OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_mode IS NULL OR p_mode NOT IN ('head','chain')
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' OR coalesce(current_setting('request.jwt.claim',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.sub',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.role',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 -- Existing inventory obtains the same account lock as writers; validates
 -- active identity, old consent disabled and no legacy destination evidence.
 inv:=bfit_account.customer_initial_history_inventory(p_account);
 IF inv->>'status' IS DISTINCT FROM 'candidate-history-empty' THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND domain=p_domain AND enabled AND revision=1 AND epoch=1) THEN RAISE EXCEPTION 'history held' USING ERRCODE='40001';END IF;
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
 IF p_mode='head' THEN RETURN jsonb_build_object('status','head-verified','accountId',p_account,'subject',sub,'domain',p_domain,'identityRevision',(inv->>'identityRevision')::bigint,'revision',rev,'digest',last_hash,'complete',true,'releaseAdmission',false);END IF;
 RETURN jsonb_build_object('status','chain-verified','accountId',p_account,'subject',sub,'domain',p_domain,'identityRevision',(inv->>'identityRevision')::bigint,'revision',rev,'digest',last_hash,'history',chain,'releaseAdmission',false);
END;
$fn$;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_history(uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_history(uuid,text,text) TO bfit_customer_history_gateway;
RESET ROLE;

SET LOCAL ROLE bfit_customer_state_gateway;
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
 request_hash:=encode(sha256(convert_to(format('["bfit-scoped-revoke-v1","%s","%s",%s,%s,%s,true]',p_account,p_domain,p_ir,p_cr,p_ep),'UTF8')),'hex');
 expected_binding_hash:=encode(sha256(convert_to(array_to_json(ARRAY['bfit-confirmation-v1',p_ref,p_subject::text,p_session::text,p_account::text,p_operation,request_hash])::text,'UTF8')),'hex');
 DELETE FROM bfit_customer_state.confirmation
 WHERE token_hash=p_token_hash AND confirmation.binding_hash=expected_binding_hash
 AND session_hash=encode(sha256(convert_to(p_ref,'UTF8')),'hex') AND issued<=t AND expires>t;
 GET DIAGNOSTICS changed=ROW_COUNT;
 RETURN changed=1;
END;
$fn$;
REVOKE ALL ON FUNCTION bfit_customer_state.consume_scoped_revocation_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_customer_state.consume_scoped_revocation_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text) TO bfit_training_controller;
RESET ROLE;

SET LOCAL ROLE bfit_training_controller;
CREATE FUNCTION bfit_account.customer_scoped_revoke(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_domain text,p_ir bigint,p_cr bigint,p_ep bigint,p_token text,p_explicit boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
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
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_revoke(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_revoke(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,text,boolean) TO bfit_customer_control_gateway;
RESET ROLE;

SET LOCAL ROLE bfit_customer_state_gateway;
CREATE FUNCTION bfit_customer_state.consume_scoped_reconsent_confirmation(
 p_browser_hash text,p_ref text,p_browser_epoch bigint,p_generation bigint,
 p_account uuid,p_subject uuid,p_session uuid,p_operation text,
 p_ir bigint,p_cr bigint,p_ep bigint,p_token_hash text,p_domain text,p_head_revision bigint,p_head_digest text,p_review_digest text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog
AS $fn$
DECLARE c jsonb; t bigint; b record; v record; request_hash text; expected_binding_hash text; changed bigint;
BEGIN
 IF session_user::text <> 'bfit_customer_control_login'
 OR p_browser_hash IS NULL OR p_browser_hash !~ '^[a-f0-9]{64}$'
 OR p_ref IS NULL OR p_ref !~ '^[a-f0-9]{64}$'
 OR p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$'
 OR p_operation IS NULL OR p_operation<>'scoped-reconsent' OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition')
 OR p_head_revision IS NULL OR p_head_revision NOT BETWEEN 1 AND 64 OR coalesce(p_head_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_review_digest,'') !~ '^[a-f0-9]{64}$'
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
 request_hash:=encode(sha256(convert_to(format('["bfit-scoped-reconsent-v1","%s","%s",%s,%s,%s,%s,"%s","%s",true]',p_account,p_domain,p_ir,p_cr,p_ep,p_head_revision,p_head_digest,p_review_digest),'UTF8')),'hex');
 expected_binding_hash:=encode(sha256(convert_to(array_to_json(ARRAY['bfit-confirmation-v1',p_ref,p_subject::text,p_session::text,p_account::text,p_operation,request_hash])::text,'UTF8')),'hex');
 DELETE FROM bfit_customer_state.confirmation
 WHERE token_hash=p_token_hash AND confirmation.binding_hash=expected_binding_hash
 AND session_hash=encode(sha256(convert_to(p_ref,'UTF8')),'hex') AND issued<=t AND expires>t;
 GET DIAGNOSTICS changed=ROW_COUNT;
 RETURN changed=1;
END;
$fn$;
REVOKE ALL ON FUNCTION bfit_customer_state.consume_scoped_reconsent_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text,bigint,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_customer_state.consume_scoped_reconsent_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text,bigint,text,text) TO bfit_training_controller;
RESET ROLE;

SET LOCAL ROLE bfit_training_controller;
CREATE FUNCTION bfit_account.customer_scoped_reconsent(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_domain text,p_ir bigint,p_cr bigint,p_ep bigint,p_head_revision bigint,p_head_digest text,p_review_digest text,p_token text,p_explicit boolean) RETURNS jsonb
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
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_reconsent(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,bigint,text,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_reconsent(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,bigint,text,text,text,boolean) TO bfit_customer_control_gateway;
RESET ROLE;

SET LOCAL ROLE bfit_customer_state_gateway;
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
REVOKE ALL ON FUNCTION bfit_customer_state.consume_scoped_recovery_head_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_customer_state.consume_scoped_recovery_head_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text) TO bfit_customer_history_reader;
RESET ROLE;

SET LOCAL ROLE bfit_customer_history_reader;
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
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_recovery_head(text,text,bigint,bigint,uuid,text,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_recovery_head(text,text,bigint,bigint,uuid,text,bigint,text,boolean) TO bfit_customer_history_gateway;
RESET ROLE;

SET LOCAL ROLE bfit_customer_history_reader;
CREATE FUNCTION bfit_account.customer_scoped_history_at_consent(p_account uuid,p_domain text,p_mode text,p_ir bigint,p_cr bigint,p_ep bigint) RETURNS jsonb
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
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_history_at_consent(uuid,text,text,bigint,bigint,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_history_at_consent(uuid,text,text,bigint,bigint,bigint) TO bfit_customer_history_gateway;
RESET ROLE;

SET LOCAL ROLE bfit_customer_state_gateway;
CREATE FUNCTION bfit_customer_state.consume_scoped_update_at_consent_confirmation(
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
REVOKE ALL ON FUNCTION bfit_customer_state.consume_scoped_update_at_consent_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text,bigint,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_customer_state.consume_scoped_update_at_consent_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text,bigint,bigint) TO bfit_training_linker;
RESET ROLE;

SET LOCAL ROLE bfit_training_linker;
CREATE FUNCTION bfit_account.customer_scoped_update_at_consent(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_request uuid,p_ir bigint,p_cr bigint,p_ep bigint,p_scope bigint,p_token text,p_domain text,p_source text,p_base_digest text,p_base_revision bigint,p_raw text,p_explicit boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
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
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_update_at_consent(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_update_at_consent(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,bigint,text,boolean) TO bfit_customer_native_write_gateway;
RESET ROLE;

SET LOCAL ROLE bfit_customer_receipt_reader;
CREATE FUNCTION bfit_account.customer_scoped_update_at_consent_receipt(p_account uuid,p_domain text,p_request uuid,p_revision bigint,p_source text,p_base text,p_digest text,p_ir bigint,p_scope bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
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
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_update_at_consent_receipt(uuid,text,uuid,bigint,text,text,text,bigint,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_update_at_consent_receipt(uuid,text,uuid,bigint,text,text,text,bigint,bigint) TO bfit_customer_receipt_gateway;
RESET ROLE;

SET LOCAL ROLE bfit_customer_history_reader;
CREATE FUNCTION bfit_account.customer_scoped_recovery_head_at_consent(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_domain text,p_ir bigint,p_scope bigint,p_token text,p_explicit boolean) RETURNS jsonb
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
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_recovery_head_at_consent(text,text,bigint,bigint,uuid,text,bigint,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_recovery_head_at_consent(text,text,bigint,bigint,uuid,text,bigint,bigint,text,boolean) TO bfit_customer_history_gateway;
RESET ROLE;

REVOKE CREATE ON SCHEMA bfit_customer_state FROM bfit_customer_state_gateway;
REVOKE bfit_customer_state_gateway FROM postgres GRANTED BY postgres RESTRICT;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_customer_history_reader;
REVOKE bfit_customer_history_reader FROM postgres GRANTED BY postgres RESTRICT;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_linker;
REVOKE bfit_training_linker FROM postgres GRANTED BY postgres RESTRICT;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_customer_receipt_reader;
REVOKE bfit_customer_receipt_reader FROM postgres GRANTED BY postgres RESTRICT;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_controller;
REVOKE bfit_training_controller FROM postgres GRANTED BY postgres RESTRICT;
DO $verify$
DECLARE f regprocedure;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_customer_state_gateway'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_customer_state_gateway','SET') OR has_schema_privilege('bfit_customer_state_gateway','bfit_customer_state','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_customer_history_reader'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_customer_history_reader','SET') OR has_schema_privilege('bfit_customer_history_reader','bfit_account','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_training_linker'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_training_linker','SET') OR has_schema_privilege('bfit_training_linker','bfit_account','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_customer_receipt_reader'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_customer_receipt_reader','SET') OR has_schema_privilege('bfit_customer_receipt_reader','bfit_account','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_training_controller'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_training_controller','SET') OR has_schema_privilege('bfit_training_controller','bfit_account','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
 f:='bfit_account.customer_scoped_rows_valid(text,text,uuid)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='postgres'::regrole AND prosecdef=false) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_training_linker',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_receipt_reader',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_history_reader',f,'EXECUTE') OR NOT has_function_privilege('bfit_training_controller',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_customer_state.consume_scoped_initial_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_customer_state_gateway'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_training_linker',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_account.customer_scoped_writer_legacy_inventory(uuid)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_customer_history_reader'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_training_linker',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_account.customer_scoped_initial_write(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,text,text,text,text,text,boolean)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_training_linker'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_native_write_gateway',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_account.customer_scoped_initial_receipt(uuid,text,uuid,text,text,text)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_customer_receipt_reader'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_receipt_gateway',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_customer_state.consume_scoped_update_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text,bigint)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_customer_state_gateway'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_training_linker',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_account.customer_scoped_update(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,text,text,text,text,bigint,text,boolean)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_training_linker'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_native_write_gateway',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_account.customer_scoped_update_receipt(uuid,text,uuid,bigint,text,text,text)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_customer_receipt_reader'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_receipt_gateway',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_account.customer_scoped_history(uuid,text,text)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_customer_history_reader'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_history_gateway',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_customer_state.consume_scoped_revocation_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_customer_state_gateway'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_training_controller',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_account.customer_scoped_revoke(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,text,boolean)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_training_controller'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_control_gateway',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_customer_state.consume_scoped_reconsent_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text,bigint,text,text)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_customer_state_gateway'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_training_controller',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_account.customer_scoped_reconsent(text,text,bigint,bigint,uuid,text,bigint,bigint,bigint,bigint,text,text,text,boolean)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_training_controller'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_control_gateway',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_customer_state.consume_scoped_recovery_head_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,text)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_customer_state_gateway'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_history_reader',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_account.customer_scoped_recovery_head(text,text,bigint,bigint,uuid,text,bigint,text,boolean)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_customer_history_reader'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_history_gateway',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_account.customer_scoped_history_at_consent(uuid,text,text,bigint,bigint,bigint)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_customer_history_reader'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_history_gateway',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_customer_state.consume_scoped_update_at_consent_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text,bigint,bigint)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_customer_state_gateway'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_training_linker',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_account.customer_scoped_update_at_consent(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,bigint,text,boolean)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_training_linker'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_native_write_gateway',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_account.customer_scoped_update_at_consent_receipt(uuid,text,uuid,bigint,text,text,text,bigint,bigint)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_customer_receipt_reader'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_receipt_gateway',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
f:='bfit_account.customer_scoped_recovery_head_at_consent(text,text,bigint,bigint,uuid,text,bigint,bigint,text,boolean)'::regprocedure;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND proowner='bfit_customer_history_reader'::regrole AND prosecdef=true) OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') OR NOT has_function_privilege('bfit_customer_history_gateway',f,'EXECUTE') THEN RAISE EXCEPTION 'scoped function permission verification failed: %',f;END IF;
END $verify$;
COMMIT;
