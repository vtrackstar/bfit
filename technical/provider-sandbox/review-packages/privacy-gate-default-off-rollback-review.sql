BEGIN;
-- BFit privacy gate: qualified isolated source replacement, default-off hosted staging only.
-- No key, admission, consent, or training writes. External transaction required.
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
DO $pre$ BEGIN
 IF current_user <> 'postgres' OR session_user <> current_user OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=current_user AND NOT rolsuper AND rolcreaterole AND rolbypassrls) THEN RAISE EXCEPTION 'administrator mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM bfit_mixed_gate_fixture.admission) OR EXISTS(SELECT 1 FROM bfit_mixed_key_fixture.keyring) OR EXISTS(SELECT 1 FROM bfit_mixed_erasure_fixture.review) OR EXISTS(SELECT 1 FROM bfit_training_candidate.consent WHERE enabled) OR EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE body->>'format'='mixed-history-v1') OR EXISTS(SELECT 1 FROM bfit_training_candidate.erasure_receipt) THEN RAISE EXCEPTION 'QA baseline not dormant'; END IF;
 IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='bfit_mixed_gate_fixture' AND table_name='admission' AND column_name='restore_enabled') OR has_schema_privilege('bfit_training_reader','bfit_account','CREATE') THEN RAISE EXCEPTION 'privacy baseline drift'; END IF;
 IF encode(sha256(convert_to(pg_get_functiondef('bfit_mixed_gate_fixture.allowed(uuid,uuid,text)'::regprocedure),'UTF8')),'hex') <> 'fac51f43faa5343437290f5b06c288e72093fcce81d74eeea20c54afc0dd4c48' OR encode(sha256(convert_to(pg_get_functiondef('bfit_account.fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean)'::regprocedure),'UTF8')),'hex') <> 'c8c661744596c664a2cc1d951c43557c8e86b90c1930850f0669498ed99da69a' THEN RAISE EXCEPTION 'exact source drift'; END IF;
 IF (SELECT count(*) FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles g ON g.oid=m.grantor JOIN pg_roles u ON u.oid=m.member WHERE u.rolname=current_user AND g.rolname=current_user AND r.rolname='bfit_training_reader' AND NOT m.admin_option AND m.inherit_option AND NOT m.set_option)<>1 THEN RAISE EXCEPTION 'reader membership drift'; END IF;
 END; $pre$;
CREATE TEMP TABLE bfit_privacy_train_before ON COMMIT DROP AS SELECT 'head' AS name,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(v)::text,chr(10) ORDER BY to_jsonb(v)::text),''),'UTF8')),'hex') AS digest FROM bfit_training_candidate.head v
UNION ALL
SELECT 'anchor' AS name,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(v)::text,chr(10) ORDER BY to_jsonb(v)::text),''),'UTF8')),'hex') AS digest FROM bfit_training_candidate.anchor v
UNION ALL
SELECT 'event' AS name,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(v)::text,chr(10) ORDER BY to_jsonb(v)::text),''),'UTF8')),'hex') AS digest FROM bfit_training_candidate.event v
UNION ALL
SELECT 'initial_receipt' AS name,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(v)::text,chr(10) ORDER BY to_jsonb(v)::text),''),'UTF8')),'hex') AS digest FROM bfit_training_candidate.initial_receipt v
UNION ALL
SELECT 'consent' AS name,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(v)::text,chr(10) ORDER BY to_jsonb(v)::text),''),'UTF8')),'hex') AS digest FROM bfit_training_candidate.consent v
UNION ALL
SELECT 'restore_review' AS name,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(v)::text,chr(10) ORDER BY to_jsonb(v)::text),''),'UTF8')),'hex') AS digest FROM bfit_training_candidate.restore_review v
UNION ALL
SELECT 'erasure_receipt' AS name,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(v)::text,chr(10) ORDER BY to_jsonb(v)::text),''),'UTF8')),'hex') AS digest FROM bfit_training_candidate.erasure_receipt v;
CREATE TEMP TABLE bfit_privacy_members_before ON COMMIT DROP AS SELECT r.rolname::text role_name,g.rolname::text grantor,m.admin_option,m.inherit_option,m.set_option FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles g ON g.oid=m.grantor JOIN pg_roles u ON u.oid=m.member WHERE u.rolname=current_user AND (r.rolname LIKE 'bfit_training_%' OR r.rolname LIKE 'bfit_fixture_%');
CREATE TEMP TABLE bfit_privacy_acl_before ON COMMIT DROP AS SELECT p.oid::text key, jsonb_build_array(p.proowner,p.proacl::text,p.prosecdef,p.proconfig) val FROM pg_proc p WHERE p.oid IN ('bfit_mixed_gate_fixture.allowed(uuid,uuid,text)'::regprocedure,'bfit_account.fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean)'::regprocedure) UNION ALL SELECT 'schema:'||nspname,jsonb_build_array(nspowner,nspacl::text) FROM pg_namespace WHERE nspname IN ('bfit_account','bfit_mixed_gate_fixture') UNION ALL SELECT 'table:admission',jsonb_build_array(relowner,relacl::text,relrowsecurity,relforcerowsecurity) FROM pg_class WHERE oid='bfit_mixed_gate_fixture.admission'::regclass;
GRANT bfit_training_reader TO CURRENT_USER WITH SET TRUE, INHERIT TRUE GRANTED BY CURRENT_USER;
SET LOCAL ROLE bfit_fixture_mixed_gate_owner;
ALTER TABLE bfit_mixed_gate_fixture.admission ADD COLUMN restore_enabled boolean NOT NULL DEFAULT false, ADD CONSTRAINT mixed_restore_requires_read CHECK(NOT restore_enabled OR read_enabled);
CREATE OR REPLACE FUNCTION bfit_mixed_gate_fixture.allowed(a uuid, s uuid, mode text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE g bfit_mixed_gate_fixture.admission%ROWTYPE;
BEGIN
 IF a IS NULL OR s IS NULL OR mode IS NULL OR mode NOT IN ('read','write','restore') THEN RETURN false;END IF;
 SELECT * INTO g FROM bfit_mixed_gate_fixture.admission WHERE singleton AND account_id=a AND subject=s FOR SHARE;
 IF NOT FOUND THEN RETURN false;END IF;
 RETURN g.read_enabled AND CASE mode WHEN 'read' THEN true WHEN 'write' THEN g.write_enabled WHEN 'restore' THEN g.restore_enabled ELSE false END;
END;
$function$;
RESET ROLE;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_reader;
SET LOCAL ROLE bfit_training_reader;
CREATE OR REPLACE FUNCTION bfit_account.fixture_mixed_restore(p_account uuid, p_operation text, p_identity_revision bigint, p_consent_revision bigint, p_epoch bigint, p_revision bigint, p_digest text, p_device uuid, p_observation_digest text, p_handle text, p_explicit boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE sub uuid; sid uuid; h bfit_training_candidate.head%ROWTYPE; a bfit_training_candidate.initial_receipt%ROWTYPE; prior bfit_training_candidate.restore_review%ROWTYPE; raw text; initial_raw text; binding jsonb; metadata jsonb; review_handle text; issued bigint; changed bigint; result jsonb;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR p_device IS NULL OR p_operation IS NULL OR p_operation NOT IN ('preview','confirm','cancel')
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 2 AND 401
 OR p_digest IS NULL OR p_digest !~ '^[a-f0-9]{64}$' OR p_observation_digest IS NULL OR p_observation_digest !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 IF p_operation='preview' THEN
  IF p_handle IS NOT NULL OR p_explicit IS DISTINCT FROM false THEN RETURN hold; END IF;
 ELSIF p_handle IS NULL OR p_handle !~ '^[a-f0-9]{64}$' OR p_explicit IS DISTINCT FROM true THEN RETURN hold;
 END IF;
 sub:=bfit_account.admitted_session_subject();IF sub IS NULL THEN RETURN hold; END IF;
 sid:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF sid IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF NOT bfit_mixed_gate_fixture.allowed(p_account,sub,'restore') THEN RETURN hold;END IF;
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 result:=hold;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF h.revision=p_revision AND h.digest=p_digest AND h.generation=0 THEN
   SELECT * INTO a FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account;
   -- Metadata fence only. The portable server independently verifies the
   -- actual chain before preview and after confirm. Never claim that a
   -- metadata handle proves the training bytes or destination.
   IF a.account_id IS NULL OR a.revision<>1 OR NOT EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1 AND digest=a.digest)
    OR NOT EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND revision=p_revision AND next_digest=p_digest AND body->>'format'='mixed-history-v1')
    OR (SELECT count(*) FROM bfit_training_candidate.event WHERE account_id=p_account)<>p_revision-1 THEN
    RAISE EXCEPTION 'restore review history mismatch' USING ERRCODE='40001';
   END IF;
   binding:=jsonb_build_object('scope','qa-mixed-restore-review-v1','account',p_account,'subject',sub,'sessionId',sid,'identityRevision',p_identity_revision,'consentRevision',p_consent_revision,'epoch',p_epoch,'generation',h.generation,'revision',p_revision,'digest',p_digest,'device',p_device,'observationDigest',p_observation_digest);
   IF p_operation='preview' THEN
    issued:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
    metadata:=jsonb_build_object('binding',binding,'issuedAt',issued,'nonce',gen_random_uuid());
    review_handle:=encode(sha256(convert_to(metadata::text,'UTF8')),'hex');
    INSERT INTO bfit_training_candidate.restore_review(account_id,review_digest,body,consumed) VALUES(p_account,review_handle,metadata,false)
    ON CONFLICT(account_id) DO UPDATE SET review_digest=excluded.review_digest,body=excluded.body,consumed=false;
    result:=jsonb_build_object('status','restore-preview','reviewDigest',review_handle,'revision',p_revision,'digest',p_digest,'historyVerified',false,'expiresInSeconds',120,'destinationVerified',false,'restoreAuthorized',false,'releaseAdmission',false);
   ELSE
    SELECT * INTO prior FROM bfit_training_candidate.restore_review WHERE account_id=p_account FOR UPDATE;
    IF prior.account_id IS NOT NULL AND prior.consumed IS FALSE AND prior.review_digest=p_handle
    AND prior.body->'binding'=binding AND encode(sha256(convert_to(prior.body::text,'UTF8')),'hex')=p_handle
    AND floor(extract(epoch from clock_timestamp())*1000)::bigint-(prior.body->>'issuedAt')::bigint BETWEEN 0 AND 120000 THEN
     UPDATE bfit_training_candidate.restore_review SET consumed=true WHERE account_id=p_account AND review_digest=p_handle AND NOT consumed;
     GET DIAGNOSTICS changed=ROW_COUNT;
     IF changed<>1 THEN RAISE EXCEPTION 'restore review conflict' USING ERRCODE='40001'; END IF;
     IF p_operation='cancel' THEN
      result:='{"status":"restore-review-cancelled","releaseAdmission":false}'::jsonb;
     ELSE
      result:=jsonb_build_object('status','restore-copy-reviewed','revision',p_revision,'digest',p_digest,'historyVerified',false,'destinationVerified',false,'localRecordsChanged',false,'restoreAuthorized',false,'applyAuthorized',false,'trainingAuthorized',false,'releaseAdmission',false);
     END IF;
    END IF;
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN result;
END;
$function$;
RESET ROLE;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_reader;
GRANT bfit_training_reader TO CURRENT_USER WITH SET FALSE GRANTED BY CURRENT_USER;
DO $post$ BEGIN
 IF EXISTS(SELECT 1 FROM bfit_mixed_gate_fixture.admission) OR EXISTS(SELECT 1 FROM bfit_mixed_key_fixture.keyring) OR EXISTS(SELECT 1 FROM bfit_mixed_erasure_fixture.review) OR EXISTS(SELECT 1 FROM bfit_training_candidate.consent WHERE enabled) OR EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE body->>'format'='mixed-history-v1') OR EXISTS(SELECT 1 FROM bfit_training_candidate.erasure_receipt) THEN RAISE EXCEPTION 'unexpected activation'; END IF;
 IF has_schema_privilege('bfit_training_reader','bfit_account','CREATE') OR NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='bfit_mixed_gate_fixture' AND table_name='admission' AND column_name='restore_enabled' AND column_default='false' AND is_nullable='NO') THEN RAISE EXCEPTION 'privacy staging defaults mismatch'; END IF;
 IF pg_get_functiondef('bfit_mixed_gate_fixture.allowed(uuid,uuid,text)'::regprocedure) IS DISTINCT FROM $gnew$CREATE OR REPLACE FUNCTION bfit_mixed_gate_fixture.allowed(a uuid, s uuid, mode text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE g bfit_mixed_gate_fixture.admission%ROWTYPE;
BEGIN
 IF a IS NULL OR s IS NULL OR mode IS NULL OR mode NOT IN ('read','write','restore') THEN RETURN false;END IF;
 SELECT * INTO g FROM bfit_mixed_gate_fixture.admission WHERE singleton AND account_id=a AND subject=s FOR SHARE;
 IF NOT FOUND THEN RETURN false;END IF;
 RETURN g.read_enabled AND CASE mode WHEN 'read' THEN true WHEN 'write' THEN g.write_enabled WHEN 'restore' THEN g.restore_enabled ELSE false END;
END;
$function$
$gnew$ OR pg_get_functiondef('bfit_account.fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean)'::regprocedure) IS DISTINCT FROM $rnew$CREATE OR REPLACE FUNCTION bfit_account.fixture_mixed_restore(p_account uuid, p_operation text, p_identity_revision bigint, p_consent_revision bigint, p_epoch bigint, p_revision bigint, p_digest text, p_device uuid, p_observation_digest text, p_handle text, p_explicit boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE sub uuid; sid uuid; h bfit_training_candidate.head%ROWTYPE; a bfit_training_candidate.initial_receipt%ROWTYPE; prior bfit_training_candidate.restore_review%ROWTYPE; raw text; initial_raw text; binding jsonb; metadata jsonb; review_handle text; issued bigint; changed bigint; result jsonb;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR p_device IS NULL OR p_operation IS NULL OR p_operation NOT IN ('preview','confirm','cancel')
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 2 AND 401
 OR p_digest IS NULL OR p_digest !~ '^[a-f0-9]{64}$' OR p_observation_digest IS NULL OR p_observation_digest !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 IF p_operation='preview' THEN
  IF p_handle IS NOT NULL OR p_explicit IS DISTINCT FROM false THEN RETURN hold; END IF;
 ELSIF p_handle IS NULL OR p_handle !~ '^[a-f0-9]{64}$' OR p_explicit IS DISTINCT FROM true THEN RETURN hold;
 END IF;
 sub:=bfit_account.admitted_session_subject();IF sub IS NULL THEN RETURN hold; END IF;
 sid:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF sid IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF NOT bfit_mixed_gate_fixture.allowed(p_account,sub,'restore') THEN RETURN hold;END IF;
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 result:=hold;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF h.revision=p_revision AND h.digest=p_digest AND h.generation=0 THEN
   SELECT * INTO a FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account;
   -- Metadata fence only. The portable server independently verifies the
   -- actual chain before preview and after confirm. Never claim that a
   -- metadata handle proves the training bytes or destination.
   IF a.account_id IS NULL OR a.revision<>1 OR NOT EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1 AND digest=a.digest)
    OR NOT EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND revision=p_revision AND next_digest=p_digest AND body->>'format'='mixed-history-v1')
    OR (SELECT count(*) FROM bfit_training_candidate.event WHERE account_id=p_account)<>p_revision-1 THEN
    RAISE EXCEPTION 'restore review history mismatch' USING ERRCODE='40001';
   END IF;
   binding:=jsonb_build_object('scope','qa-mixed-restore-review-v1','account',p_account,'subject',sub,'sessionId',sid,'identityRevision',p_identity_revision,'consentRevision',p_consent_revision,'epoch',p_epoch,'generation',h.generation,'revision',p_revision,'digest',p_digest,'device',p_device,'observationDigest',p_observation_digest);
   IF p_operation='preview' THEN
    issued:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
    metadata:=jsonb_build_object('binding',binding,'issuedAt',issued,'nonce',gen_random_uuid());
    review_handle:=encode(sha256(convert_to(metadata::text,'UTF8')),'hex');
    INSERT INTO bfit_training_candidate.restore_review(account_id,review_digest,body,consumed) VALUES(p_account,review_handle,metadata,false)
    ON CONFLICT(account_id) DO UPDATE SET review_digest=excluded.review_digest,body=excluded.body,consumed=false;
    result:=jsonb_build_object('status','restore-preview','reviewDigest',review_handle,'revision',p_revision,'digest',p_digest,'historyVerified',false,'expiresInSeconds',120,'destinationVerified',false,'restoreAuthorized',false,'releaseAdmission',false);
   ELSE
    SELECT * INTO prior FROM bfit_training_candidate.restore_review WHERE account_id=p_account FOR UPDATE;
    IF prior.account_id IS NOT NULL AND prior.consumed IS FALSE AND prior.review_digest=p_handle
    AND prior.body->'binding'=binding AND encode(sha256(convert_to(prior.body::text,'UTF8')),'hex')=p_handle
    AND floor(extract(epoch from clock_timestamp())*1000)::bigint-(prior.body->>'issuedAt')::bigint BETWEEN 0 AND 120000 THEN
     UPDATE bfit_training_candidate.restore_review SET consumed=true WHERE account_id=p_account AND review_digest=p_handle AND NOT consumed;
     GET DIAGNOSTICS changed=ROW_COUNT;
     IF changed<>1 THEN RAISE EXCEPTION 'restore review conflict' USING ERRCODE='40001'; END IF;
     IF p_operation='cancel' THEN
      result:='{"status":"restore-review-cancelled","releaseAdmission":false}'::jsonb;
     ELSE
      result:=jsonb_build_object('status','restore-copy-reviewed','revision',p_revision,'digest',p_digest,'historyVerified',false,'destinationVerified',false,'localRecordsChanged',false,'restoreAuthorized',false,'applyAuthorized',false,'trainingAuthorized',false,'releaseAdmission',false);
     END IF;
    END IF;
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN result;
END;
$function$
$rnew$ THEN RAISE EXCEPTION 'post function mismatch'; END IF;
 IF EXISTS(WITH after AS (SELECT 'head' AS name,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(v)::text,chr(10) ORDER BY to_jsonb(v)::text),''),'UTF8')),'hex') AS digest FROM bfit_training_candidate.head v
UNION ALL
SELECT 'anchor' AS name,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(v)::text,chr(10) ORDER BY to_jsonb(v)::text),''),'UTF8')),'hex') AS digest FROM bfit_training_candidate.anchor v
UNION ALL
SELECT 'event' AS name,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(v)::text,chr(10) ORDER BY to_jsonb(v)::text),''),'UTF8')),'hex') AS digest FROM bfit_training_candidate.event v
UNION ALL
SELECT 'initial_receipt' AS name,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(v)::text,chr(10) ORDER BY to_jsonb(v)::text),''),'UTF8')),'hex') AS digest FROM bfit_training_candidate.initial_receipt v
UNION ALL
SELECT 'consent' AS name,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(v)::text,chr(10) ORDER BY to_jsonb(v)::text),''),'UTF8')),'hex') AS digest FROM bfit_training_candidate.consent v
UNION ALL
SELECT 'restore_review' AS name,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(v)::text,chr(10) ORDER BY to_jsonb(v)::text),''),'UTF8')),'hex') AS digest FROM bfit_training_candidate.restore_review v
UNION ALL
SELECT 'erasure_receipt' AS name,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(v)::text,chr(10) ORDER BY to_jsonb(v)::text),''),'UTF8')),'hex') AS digest FROM bfit_training_candidate.erasure_receipt v) (SELECT * FROM after EXCEPT SELECT * FROM bfit_privacy_train_before) UNION ALL (SELECT * FROM bfit_privacy_train_before EXCEPT SELECT * FROM after)) THEN RAISE EXCEPTION 'training digest changed'; END IF;
 IF EXISTS(WITH after AS (SELECT r.rolname::text role_name,g.rolname::text grantor,m.admin_option,m.inherit_option,m.set_option FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles g ON g.oid=m.grantor JOIN pg_roles u ON u.oid=m.member WHERE u.rolname=current_user AND (r.rolname LIKE 'bfit_training_%' OR r.rolname LIKE 'bfit_fixture_%')) (SELECT * FROM after EXCEPT SELECT * FROM bfit_privacy_members_before) UNION ALL (SELECT * FROM bfit_privacy_members_before EXCEPT SELECT * FROM after)) THEN RAISE EXCEPTION 'membership drift'; END IF;
 IF EXISTS(WITH after AS (SELECT p.oid::text key, jsonb_build_array(p.proowner,p.proacl::text,p.prosecdef,p.proconfig) val FROM pg_proc p WHERE p.oid IN ('bfit_mixed_gate_fixture.allowed(uuid,uuid,text)'::regprocedure,'bfit_account.fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean)'::regprocedure) UNION ALL SELECT 'schema:'||nspname,jsonb_build_array(nspowner,nspacl::text) FROM pg_namespace WHERE nspname IN ('bfit_account','bfit_mixed_gate_fixture') UNION ALL SELECT 'table:admission',jsonb_build_array(relowner,relacl::text,relrowsecurity,relforcerowsecurity) FROM pg_class WHERE oid='bfit_mixed_gate_fixture.admission'::regclass) (SELECT * FROM after EXCEPT SELECT * FROM bfit_privacy_acl_before) UNION ALL (SELECT * FROM bfit_privacy_acl_before EXCEPT SELECT * FROM after)) THEN RAISE EXCEPTION 'ACL drift'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated','service_role']) role_name WHERE has_table_privilege(role_name,'bfit_mixed_gate_fixture.admission','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_column_privilege(role_name,'bfit_mixed_gate_fixture.admission','restore_enabled','UPDATE') OR has_function_privilege(role_name,'bfit_mixed_gate_fixture.allowed(uuid,uuid,text)','EXECUTE')) THEN RAISE EXCEPTION 'unexpected API authority'; END IF;
 END; $post$;
ROLLBACK;
