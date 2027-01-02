-- REVIEW ONLY; never apply to hosted project. Immutable domain initial records.
-- REVIEW ONLY. Disposable fixture qualification, never apply to hosted project.
-- Existing state gateway owns the narrow helper; no new table grants to control.
-- Locks browser then credential then consumes exact confirmation in the caller's
-- transaction. Caller must execute existing locked customer control function
-- and roll back on any hold or invalid readback.
BEGIN;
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
ALTER FUNCTION bfit_customer_state.consume_scoped_initial_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text) OWNER TO bfit_customer_state_gateway;
REVOKE ALL ON FUNCTION bfit_customer_state.consume_scoped_initial_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_customer_state TO bfit_training_linker;
GRANT EXECUTE ON FUNCTION bfit_customer_state.consume_scoped_initial_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text) TO bfit_training_linker;
COMMIT;
-- No direct state table privileges granted to control; no enable-sync, deletion or data write admission.

BEGIN;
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
 -- Check the older training snapshot authority independently; its presence blocks the initial scoped transfer.
 SELECT EXISTS(SELECT 1 FROM public.bfit_account_sync_training_snapshot WHERE user_id=sub) INTO legacy_occupied;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',CASE WHEN occupied OR legacy_occupied THEN 'candidate-history-present' ELSE 'candidate-history-empty' END,'accountId',p_account,'identityRevision',ir,'consentRevision',cr,'epoch',ep,'legacyInventoryVerified',true,'legacySnapshotPresent',legacy_occupied,'uploadAuthorized',false,'releaseAdmission',false);
END;
$fn$;
ALTER FUNCTION bfit_account.customer_scoped_writer_legacy_inventory(uuid) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_writer_legacy_inventory(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_writer_legacy_inventory(uuid) TO bfit_training_linker;

CREATE TABLE bfit_training_candidate.scoped_consent(account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id),domain text NOT NULL CHECK(domain IN ('training','nutrition')),revision bigint NOT NULL DEFAULT 1 CHECK(revision=1),epoch bigint NOT NULL DEFAULT 1 CHECK(epoch=1),enabled boolean NOT NULL CHECK(enabled),PRIMARY KEY(account_id,domain));
-- The first payload is unique per account and scope, and its request identity is unique within the account.
CREATE TABLE bfit_training_candidate.scoped_initial(account_id uuid NOT NULL,domain text NOT NULL,request uuid NOT NULL,source_digest text NOT NULL CHECK(source_digest ~ '^[a-f0-9]{64}$'),checkpoint_digest text NOT NULL CHECK(checkpoint_digest ~ '^[a-f0-9]{64}$'),digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),raw text NOT NULL CHECK(octet_length(raw)<=8000000),PRIMARY KEY(account_id,domain),UNIQUE(account_id,request),FOREIGN KEY(account_id,domain) REFERENCES bfit_training_candidate.scoped_consent(account_id,domain));
ALTER TABLE bfit_training_candidate.scoped_consent ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.scoped_consent FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_training_candidate.scoped_consent FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON bfit_training_candidate.scoped_consent TO bfit_training_linker;
GRANT SELECT ON bfit_training_candidate.scoped_consent TO bfit_customer_receipt_reader;
CREATE POLICY scoped_read ON bfit_training_candidate.scoped_consent FOR SELECT TO bfit_training_linker,bfit_customer_receipt_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE POLICY scoped_insert ON bfit_training_candidate.scoped_consent FOR INSERT TO bfit_training_linker WITH CHECK (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
ALTER TABLE bfit_training_candidate.scoped_initial ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.scoped_initial FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_training_candidate.scoped_initial FROM PUBLIC,anon,authenticated,service_role;
-- The initial record is append-only under the linker grant; receipt readers receive SELECT only.
GRANT SELECT,INSERT ON bfit_training_candidate.scoped_initial TO bfit_training_linker;
GRANT SELECT ON bfit_training_candidate.scoped_initial TO bfit_customer_receipt_reader;
CREATE POLICY scoped_read ON bfit_training_candidate.scoped_initial FOR SELECT TO bfit_training_linker,bfit_customer_receipt_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_initial.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
-- Enforce scoped account and subject ownership for insertion; later lifecycle fences narrow read admission further.
CREATE POLICY scoped_insert ON bfit_training_candidate.scoped_initial FOR INSERT TO bfit_training_linker WITH CHECK (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_initial.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
-- Structural SQL validation only; full semantic replay is a required upstream gate.
-- This structural validator is not the full training semantic validator; the caller must perform upstream replay and review.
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
CREATE FUNCTION bfit_account.customer_scoped_initial_write(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_request uuid,p_ir bigint,p_cr bigint,p_ep bigint,p_token text,p_domain text,p_source text,p_checkpoint text,p_raw text,p_explicit boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;sess uuid;h text;inv jsonb;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_native_write_login' OR p_explicit IS DISTINCT FROM true OR p_request IS NULL OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR coalesce(p_source,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_checkpoint,'') !~ '^[a-f0-9]{64}$' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 sess:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF NOT bfit_account.customer_scoped_rows_valid(p_domain,p_raw,sub) THEN RETURN hold;END IF;
 -- Hash the exact bytes that will be persisted and bind the confirmation to that digest.
 h:=encode(sha256(convert_to(p_raw,'UTF8')),'hex');
 IF NOT bfit_customer_state.consume_scoped_initial_confirmation(p_browser,p_ref,p_browser_epoch,p_generation,p_account,sub,sess,'scoped-initial-link',p_ir,p_cr,p_ep,p_token,p_request,p_source,h,p_domain,p_checkpoint) THEN RETURN hold;END IF;
 inv:=bfit_account.customer_scoped_writer_legacy_inventory(p_account);
 -- Recheck the locked legacy inventory and exact account lifecycle revisions after consuming confirmation.
 IF inv->>'status' IS DISTINCT FROM 'candidate-history-empty' OR inv->>'identityRevision' IS DISTINCT FROM p_ir::text OR inv->>'consentRevision' IS DISTINCT FROM p_cr::text OR inv->>'epoch' IS DISTINCT FROM p_ep::text THEN RAISE EXCEPTION 'scoped inventory held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 -- Do not create a second initial record or reuse an existing request identity.
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND domain=p_domain) OR EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_initial WHERE account_id=p_account AND (domain=p_domain OR request=p_request)) THEN RAISE EXCEPTION 'scoped intent held' USING ERRCODE='40001';END IF;
 -- Create the first scoped consent and initial payload within the same transaction.
 INSERT INTO bfit_training_candidate.scoped_consent(account_id,domain,enabled) VALUES(p_account,p_domain,true);
 INSERT INTO bfit_training_candidate.scoped_initial(account_id,domain,request,source_digest,checkpoint_digest,digest,raw) VALUES(p_account,p_domain,p_request,p_source,p_checkpoint,h,p_raw);
 -- Require exact payload, request and enabled consent readback before acknowledging the first revision.
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_initial i JOIN bfit_training_candidate.scoped_consent c USING(account_id,domain) WHERE i.account_id=p_account AND i.domain=p_domain AND i.request=p_request AND i.source_digest=p_source AND i.checkpoint_digest=p_checkpoint AND i.digest=h AND i.raw=p_raw AND c.enabled AND c.revision=1 AND c.epoch=1) THEN RAISE EXCEPTION 'scoped readback mismatch' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('status','committed','domain',p_domain,'revision',1,'digest',h,'releaseAdmission',false);
END;
$fn$;
-- Independent receipt verification reads the retained exact write evidence; it does not recreate the initial transfer.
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
ALTER FUNCTION bfit_account.customer_scoped_initial_write(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,text,text,text,text,text,boolean) OWNER TO bfit_training_linker;
ALTER FUNCTION bfit_account.customer_scoped_initial_receipt(uuid,text,uuid,text,text,text) OWNER TO bfit_customer_receipt_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_rows_valid(text,text,uuid),bfit_account.customer_scoped_initial_write(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,text,text,text,text,text,boolean),bfit_account.customer_scoped_initial_receipt(uuid,text,uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_rows_valid(text,text,uuid) TO bfit_training_linker,bfit_customer_receipt_reader;
GRANT EXECUTE ON FUNCTION bfit_account.customer_trial_scope_matches(uuid,uuid) TO bfit_customer_receipt_reader;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_initial_write(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,text,text,text,text,text,boolean) TO bfit_customer_native_write_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_initial_receipt(uuid,text,uuid,text,text,text) TO bfit_customer_receipt_gateway;
COMMIT;
-- Hold release until legacy writer fencing, semantic adapter, lifecycle and CAS.
