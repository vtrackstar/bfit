-- REVIEW ONLY. Disposable scoped sync CAS candidate, not a hosted migration.
-- No destructive overwrite, automatic conflict resolution, or public API.
BEGIN;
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
ALTER FUNCTION bfit_customer_state.consume_scoped_update_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text,bigint) OWNER TO bfit_customer_state_gateway;
REVOKE ALL ON FUNCTION bfit_customer_state.consume_scoped_update_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_customer_state TO bfit_training_linker;
GRANT EXECUTE ON FUNCTION bfit_customer_state.consume_scoped_update_confirmation(text,text,bigint,bigint,uuid,uuid,uuid,text,bigint,bigint,bigint,text,uuid,text,text,text,text,bigint) TO bfit_training_linker;
COMMIT;
BEGIN;
-- Retain successive scoped snapshots and their base digests as immutable events, rather than replacing the initial record.
CREATE TABLE bfit_training_candidate.scoped_event(
 account_id uuid NOT NULL, domain text NOT NULL, revision bigint NOT NULL CHECK(revision BETWEEN 2 AND 64),
 request uuid NOT NULL, source_digest text NOT NULL CHECK(source_digest ~ '^[a-f0-9]{64}$'),
 base_digest text NOT NULL CHECK(base_digest ~ '^[a-f0-9]{64}$'),
 digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'), raw text NOT NULL CHECK(octet_length(raw)<=8000000),
 PRIMARY KEY(account_id,domain,revision), UNIQUE(account_id,request),
 FOREIGN KEY(account_id,domain) REFERENCES bfit_training_candidate.scoped_initial(account_id,domain)
);
ALTER TABLE bfit_training_candidate.scoped_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.scoped_event FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_training_candidate.scoped_event FROM PUBLIC,anon,authenticated,service_role;
-- The writer role may append events but cannot update or delete existing revisions.
GRANT SELECT,INSERT ON bfit_training_candidate.scoped_event TO bfit_training_linker;
GRANT SELECT ON bfit_training_candidate.scoped_event TO bfit_customer_receipt_reader;
CREATE POLICY scoped_event_read ON bfit_training_candidate.scoped_event FOR SELECT TO bfit_training_linker,bfit_customer_receipt_reader USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_event.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
-- Require active identity and exact account/subject context for every inserted event.
CREATE POLICY scoped_event_insert ON bfit_training_candidate.scoped_event FOR INSERT TO bfit_training_linker WITH CHECK(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_event.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
CREATE FUNCTION bfit_account.customer_scoped_update(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_request uuid,p_ir bigint,p_cr bigint,p_ep bigint,p_token text,p_domain text,p_source text,p_base_digest text,p_base_revision bigint,p_raw text,p_explicit boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;sess uuid;h text;inv jsonb;prev bigint;prev_hash text;prev_raw text;bytes bigint;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_native_write_login' OR p_explicit IS DISTINCT FROM true OR p_request IS NULL OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 63 OR coalesce(p_source,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 sess:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF NOT bfit_account.customer_scoped_rows_valid(p_domain,p_raw,sub) THEN RETURN hold;END IF;
 h:=encode(sha256(convert_to(p_raw,'UTF8')),'hex');
 -- An unchanged digest is not a new revision in this candidate.
 IF h=p_base_digest THEN RETURN hold;END IF;
 -- Bind the one-use confirmation to the exact observed base and newly proposed digest.
 IF NOT bfit_customer_state.consume_scoped_update_confirmation(p_browser,p_ref,p_browser_epoch,p_generation,p_account,sub,sess,'scoped-update',p_ir,p_cr,p_ep,p_token,p_request,p_source,h,p_domain,p_base_digest,p_base_revision) THEN RETURN hold;END IF;
 -- Existing account lock, legacy inventory and active lifecycle check.
 inv:=bfit_account.customer_scoped_writer_legacy_inventory(p_account);
 IF inv->>'status' IS DISTINCT FROM 'candidate-history-empty' OR inv->>'identityRevision' IS DISTINCT FROM p_ir::text OR inv->>'consentRevision' IS DISTINCT FROM p_cr::text OR inv->>'epoch' IS DISTINCT FROM p_ep::text THEN RAISE EXCEPTION 'scoped update held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND domain=p_domain AND enabled AND revision=1 AND epoch=1) THEN RAISE EXCEPTION 'scope held' USING ERRCODE='40001';END IF;
 -- Reject request reuse across both the initial transfer and subsequent event history.
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_initial WHERE account_id=p_account AND request=p_request) OR EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_event WHERE account_id=p_account AND request=p_request) THEN RAISE EXCEPTION 'request held' USING ERRCODE='40001';END IF;
 -- Resolve the actual latest stored revision under the existing shared account lock.
 SELECT x.rev,x.digest,x.raw INTO prev,prev_hash,prev_raw FROM (
 SELECT 1::bigint AS rev,i.digest,i.raw FROM bfit_training_candidate.scoped_initial i WHERE i.account_id=p_account AND i.domain=p_domain
 UNION ALL SELECT e.revision,e.digest,e.raw FROM bfit_training_candidate.scoped_event e WHERE e.account_id=p_account AND e.domain=p_domain) x ORDER BY x.rev DESC LIMIT 1;
 -- Compare the observed revision and digest against the current head, including its byte integrity, before appending.
 IF NOT FOUND OR prev IS DISTINCT FROM p_base_revision OR prev_hash IS DISTINCT FROM p_base_digest OR encode(sha256(convert_to(prev_raw,'UTF8')),'hex') IS DISTINCT FROM prev_hash THEN RAISE EXCEPTION 'revision conflict' USING ERRCODE='40001';END IF;
 -- Temporary test ceilings, not production quotas. Preserve all old versions.
 SELECT coalesce(sum(octet_length(raw)),0) INTO bytes FROM bfit_training_candidate.scoped_event WHERE account_id=p_account AND domain=p_domain;
 -- Enforce the temporary fixture storage bound without deleting earlier revisions.
 IF bytes+octet_length(p_raw)+(SELECT octet_length(raw) FROM bfit_training_candidate.scoped_initial WHERE account_id=p_account AND domain=p_domain)>16777216 THEN RAISE EXCEPTION 'capacity held' USING ERRCODE='40001';END IF;
 -- Append exactly the next revision with its original base digest and submitted bytes.
 INSERT INTO bfit_training_candidate.scoped_event(account_id,domain,revision,request,source_digest,base_digest,digest,raw) VALUES(p_account,p_domain,prev+1,p_request,p_source,p_base_digest,h,p_raw);
 -- Verify the exact stored event before returning an acknowledgement.
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_event WHERE account_id=p_account AND domain=p_domain AND revision=prev+1 AND request=p_request AND source_digest=p_source AND base_digest=p_base_digest AND digest=h AND raw=p_raw) THEN RAISE EXCEPTION 'readback held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('status','committed','domain',p_domain,'revision',prev+1,'digest',h,'releaseAdmission',false);
END;
$fn$;
-- Reconcile an exact retained update through a separate read-only receipt function.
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
ALTER FUNCTION bfit_account.customer_scoped_update(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,text,text,text,text,bigint,text,boolean) OWNER TO bfit_training_linker;
ALTER FUNCTION bfit_account.customer_scoped_update_receipt(uuid,text,uuid,bigint,text,text,text) OWNER TO bfit_customer_receipt_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_update(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,text,text,text,text,bigint,text,boolean),bfit_account.customer_scoped_update_receipt(uuid,text,uuid,bigint,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_update(text,text,bigint,bigint,uuid,uuid,bigint,bigint,bigint,text,text,text,text,bigint,text,boolean) TO bfit_customer_native_write_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_update_receipt(uuid,text,uuid,bigint,text,text,text) TO bfit_customer_receipt_gateway;
COMMIT;
-- No automatic sync; full semantic merge, read authority, lifecycle and
-- production storage budget remain prerequisites. Old writers must be fenced.
