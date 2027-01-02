-- Disposable candidate, no hosted migration, no live Stripe access.
-- Immutable batches in existing account namespace. Fixture entitlement
-- is not a real grant. Only restricted native-write host lane may call.
BEGIN;
-- Store original imported batches in a separate append-only account ledger; native workout revisions remain independent.
CREATE TABLE bfit_training_candidate.imported_history_batch(
 account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id),
 revision bigint NOT NULL CHECK(revision BETWEEN 1 AND 1000),
 batch_id text NOT NULL CHECK(batch_id ~ '^import-[a-zA-Z0-9-]{8,100}$'),
 raw text NOT NULL CHECK(octet_length(raw) BETWEEN 1 AND 20000000),
 digest text NOT NULL CHECK(digest=encode(sha256(convert_to(raw,'UTF8')),'hex')),
 -- Uniqueness applies within one account, both to the revision sequence and to the imported batch identity.
 PRIMARY KEY(account_id,revision),UNIQUE(account_id,batch_id)
);
-- This fixture-only entitlement binds the account, provider session, identity revision and active training scope; it is not live billing authority.
CREATE TABLE bfit_training_candidate.imported_history_fixture_grant(
 account_id uuid PRIMARY KEY REFERENCES bfit_account.identity(account_id),
 subject uuid NOT NULL,session_id uuid NOT NULL,identity_revision bigint NOT NULL,
 scope_epoch bigint NOT NULL,entitlement_revision bigint NOT NULL CHECK(entitlement_revision>0),
 valid_until bigint NOT NULL
);
ALTER TABLE bfit_training_candidate.imported_history_batch ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.imported_history_batch FORCE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.imported_history_fixture_grant ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.imported_history_fixture_grant FORCE ROW LEVEL SECURITY;
-- The linker may append and read but has no update or delete grant on existing imported batches.
GRANT SELECT,INSERT ON bfit_training_candidate.imported_history_batch TO bfit_training_linker;
GRANT SELECT ON bfit_training_candidate.imported_history_fixture_grant TO bfit_training_linker;
-- The owner account and current active subject must both match the transaction-local context.
CREATE POLICY imported_history_read ON bfit_training_candidate.imported_history_batch FOR SELECT TO bfit_training_linker USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=imported_history_batch.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
-- Apply the same ownership boundary to inserted rows; the restricted role alone is insufficient.
CREATE POLICY imported_history_insert ON bfit_training_candidate.imported_history_batch FOR INSERT TO bfit_training_linker WITH CHECK(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=imported_history_batch.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
CREATE POLICY imported_fixture_grant_read ON bfit_training_candidate.imported_history_fixture_grant FOR SELECT TO bfit_training_linker USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid);
-- Read locks the same account key as native sync, lifecycle and deletion.
-- Trusted server validates the returned complete native snapshot and ledger.
CREATE FUNCTION bfit_account.customer_imported_history_state(p_account uuid,p_ir bigint,p_scope bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;sess uuid;v record;g record;rows jsonb;rev bigint;total bigint;now_sec bigint;result jsonb;inv jsonb;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_native_write_login' OR p_account IS NULL OR p_ir IS NULL OR p_ir<1 OR p_scope IS NULL OR p_scope NOT BETWEEN 1 AND 9007199254740990 OR p_scope%2<>1 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 -- Hold if the incompatible legacy destination is occupied or the identity revision differs.
 inv:=bfit_account.customer_scoped_writer_legacy_inventory(p_account);
 IF inv->>'status' IS DISTINCT FROM 'candidate-history-empty' OR inv->>'identityRevision' IS DISTINCT FROM p_ir::text THEN RETURN hold;END IF;
 sess:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 result:=hold;
 -- Only the exact enabled training consent episode admits the state read.
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent s WHERE s.account_id=p_account AND s.domain='training' AND s.enabled AND s.revision=p_scope AND s.epoch=p_scope) THEN
  SELECT x.* INTO v FROM (SELECT 1::bigint revision,digest,raw FROM bfit_training_candidate.scoped_initial WHERE account_id=p_account AND domain='training' UNION ALL SELECT revision,digest,raw FROM bfit_training_candidate.scoped_event WHERE account_id=p_account AND domain='training') x ORDER BY revision DESC LIMIT 1;
  -- Require bounded retained bytes and compare batch count with maximum revision to reject gaps in the ledger.
  SELECT count(*),coalesce(sum(octet_length(raw)),0),coalesce(jsonb_agg(raw ORDER BY revision),'[]'::jsonb) INTO rev,total,rows FROM bfit_training_candidate.imported_history_batch WHERE account_id=p_account;
  IF v.revision IS NOT NULL AND v.digest=encode(sha256(convert_to(v.raw,'UTF8')),'hex') AND bfit_account.customer_scoped_rows_valid('training',v.raw,sub) AND total<=20000000 AND rev=(SELECT coalesce(max(revision),0) FROM bfit_training_candidate.imported_history_batch WHERE account_id=p_account) THEN
   now_sec:=floor(extract(epoch FROM clock_timestamp()))::bigint;
   -- A fixture entitlement is short-lived and bound to this exact identity and scope.
   SELECT entitlement_revision,valid_until INTO g FROM bfit_training_candidate.imported_history_fixture_grant WHERE account_id=p_account AND subject=sub AND session_id=sess AND identity_revision=p_ir AND scope_epoch=p_scope AND valid_until>now_sec AND valid_until<=now_sec+900;
   result:=jsonb_build_object('status','history-state-verified','accountId',p_account,'subject',sub,'identityRevision',p_ir,'scopeEpoch',p_scope,'nativeRevision',v.revision,'nativeDigest',v.digest,'nativeRaw',v.raw,'historyRevision',rev,'batchRows',rows,'fixtureGrant',CASE WHEN g.entitlement_revision IS NULL THEN NULL ELSE jsonb_build_object('revision',g.entitlement_revision,'validUntil',g.valid_until) END,'releaseAdmission',false);
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub OR bfit_account.customer_scoped_writer_legacy_inventory(p_account) IS DISTINCT FROM inv THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN result;
END $fn$;
ALTER FUNCTION bfit_account.customer_imported_history_state(uuid,bigint,bigint) OWNER TO bfit_training_linker;
REVOKE ALL ON FUNCTION bfit_account.customer_imported_history_state(uuid,bigint,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_imported_history_state(uuid,bigint,bigint) TO bfit_customer_native_write_gateway;
CREATE FUNCTION bfit_account.customer_imported_history_append(p_account uuid,p_ir bigint,p_scope bigint,p_revision bigint,p_native_revision bigint,p_native_digest text,p_entitlement_revision bigint,p_batch_raw text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE state jsonb;b jsonb;sub uuid;changed bigint;h text;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_native_write_login' OR p_revision IS NULL OR p_revision NOT BETWEEN 0 AND 999 OR p_native_revision IS NULL OR p_entitlement_revision IS NULL OR p_entitlement_revision<1 OR p_batch_raw IS NULL OR octet_length(p_batch_raw) NOT BETWEEN 1 AND 20000000 OR coalesce(p_native_digest,'')!~'^[a-f0-9]{64}$' THEN RETURN hold;END IF;
 -- Reuse the locked state reader before append and again for exact readback.
 state:=bfit_account.customer_imported_history_state(p_account,p_ir,p_scope);
 -- Compare both native and imported ledger heads and the fixture entitlement before adding a batch.
 IF state->>'status' IS DISTINCT FROM 'history-state-verified' OR (state->>'historyRevision')::bigint IS DISTINCT FROM p_revision OR (state->>'nativeRevision')::bigint IS DISTINCT FROM p_native_revision OR state->>'nativeDigest' IS DISTINCT FROM p_native_digest OR (state->'fixtureGrant'->>'revision')::bigint IS DISTINCT FROM p_entitlement_revision THEN RETURN hold;END IF;
 b:=p_batch_raw::jsonb;
 IF jsonb_typeof(b) IS DISTINCT FROM 'object' OR coalesce(b->>'id','')!~'^import-[a-zA-Z0-9-]{8,100}$' OR jsonb_typeof(b->'sourceText') IS DISTINCT FROM 'string' OR octet_length(b->>'sourceText') NOT BETWEEN 1 AND 500000 OR jsonb_typeof(b->'sessions') IS DISTINCT FROM 'array' OR jsonb_typeof(b->'omissions') IS DISTINCT FROM 'array' THEN RETURN hold;END IF;
 IF jsonb_array_length(b->'sessions') NOT BETWEEN 1 AND 10000 THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 -- Reject duplicate batch IDs and aggregate byte overflow rather than truncating or overwriting history.
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.imported_history_batch WHERE account_id=p_account AND batch_id=b->>'id') OR (SELECT coalesce(sum(octet_length(raw)),0) FROM bfit_training_candidate.imported_history_batch WHERE account_id=p_account)+octet_length(p_batch_raw)>20000000 THEN RAISE EXCEPTION 'history held' USING ERRCODE='40001';END IF;
 h:=encode(sha256(convert_to(p_batch_raw,'UTF8')),'hex');
 -- Append the next revision and digest of the exact submitted bytes.
 INSERT INTO bfit_training_candidate.imported_history_batch(account_id,revision,batch_id,raw,digest) VALUES(p_account,p_revision+1,b->>'id',p_batch_raw,h);
 GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'append held' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 -- Reuse the locked state reader before append and again for exact readback.
 state:=bfit_account.customer_imported_history_state(p_account,p_ir,p_scope);
 -- Validate the new batch at its original array offset and recheck the native head and entitlement; a mismatch aborts.
 IF (state->>'historyRevision')::bigint IS DISTINCT FROM p_revision+1 OR (state->'fixtureGrant'->>'revision')::bigint IS DISTINCT FROM p_entitlement_revision OR state->>'nativeDigest' IS DISTINCT FROM p_native_digest OR state->'batchRows'->>p_revision::integer IS DISTINCT FROM p_batch_raw THEN RAISE EXCEPTION 'append readback held' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('status','history-batch-committed','revision',p_revision+1,'digest',h,'releaseAdmission',false);
END $fn$;
ALTER FUNCTION bfit_account.customer_imported_history_append(uuid,bigint,bigint,bigint,bigint,text,bigint,text) OWNER TO bfit_training_linker;
REVOKE ALL ON FUNCTION bfit_account.customer_imported_history_append(uuid,bigint,bigint,bigint,bigint,text,bigint,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_imported_history_append(uuid,bigint,bigint,bigint,bigint,text,bigint,text) TO bfit_customer_native_write_gateway;
COMMIT;
