-- Local CI only. No hosted migration, live key or direct table grants.
-- Requires existing provider-shaped roles, RLS, admitted-session helper,
-- pgcrypto in extensions schema. A distinct verification-only key owner.
CREATE ROLE bfit_fixture_mixed_key_owner NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE SCHEMA bfit_mixed_key_fixture AUTHORIZATION bfit_fixture_mixed_key_owner;
REVOKE ALL ON SCHEMA bfit_mixed_key_fixture FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_mixed_key_fixture TO bfit_training_writer;
GRANT USAGE ON SCHEMA extensions TO bfit_fixture_mixed_key_owner;
GRANT EXECUTE ON FUNCTION extensions.hmac(bytea,bytea,text) TO bfit_fixture_mixed_key_owner;
SET LOCAL ROLE bfit_fixture_mixed_key_owner;
CREATE TABLE bfit_mixed_key_fixture.keyring(kid text PRIMARY KEY CHECK(kid ~ '^fixture-[a-z0-9-]{1,48}$'), material bytea NOT NULL UNIQUE CHECK(octet_length(material)=32), issue_from bigint NOT NULL, issue_until bigint NOT NULL, verify_until bigint NOT NULL, revoked boolean NOT NULL DEFAULT false, purpose text NOT NULL DEFAULT 'advanced-append' CHECK(purpose IN ('advanced-append','mixed-transition')), CHECK(issue_from<issue_until AND issue_until<=verify_until));
REVOKE ALL ON bfit_mixed_key_fixture.keyring FROM PUBLIC,anon,authenticated,service_role,bfit_training_writer;
ALTER TABLE bfit_mixed_key_fixture.keyring ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_mixed_key_fixture.keyring FORCE ROW LEVEL SECURITY;
CREATE POLICY fixture_key_owner ON bfit_mixed_key_fixture.keyring TO bfit_fixture_mixed_key_owner USING(true) WITH CHECK(true);
CREATE FUNCTION bfit_mixed_key_fixture.verify_append(p_raw text,p_tag text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE e jsonb; k bfit_mixed_key_fixture.keyring%ROWTYPE; t bigint; issued bigint; expires bigint; expected bytea; supplied bytea; diff integer:=0; i integer;
BEGIN
 IF p_raw IS NULL OR octet_length(p_raw)>8192 OR p_tag IS NULL OR p_tag !~ '^[a-f0-9]{64}$' THEN RETURN false;END IF;
 e:=p_raw::jsonb;
 IF jsonb_typeof(e) IS DISTINCT FROM 'object' OR coalesce(e->>'purpose','') NOT IN ('advanced-append','mixed-transition') OR e->>'build' IS DISTINCT FROM '35793e5feb085106e4875ae6acee93d96a650d5e' OR coalesce(e->>'issuedAt','') !~ '^[0-9]{1,16}$' OR coalesce(e->>'expiresAt','') !~ '^[0-9]{1,16}$' THEN RETURN false;END IF;
 SELECT * INTO k FROM bfit_mixed_key_fixture.keyring WHERE kid=e->>'kid' AND purpose=e->>'purpose' FOR SHARE;
 IF NOT FOUND OR k.revoked THEN RETURN false;END IF;
 t:=floor(extract(epoch from clock_timestamp())*1000)::bigint;issued:=(e->>'issuedAt')::bigint;expires:=(e->>'expiresAt')::bigint;
 IF NOT(issued>=k.issue_from AND issued<k.issue_until AND issued<=t AND t<expires AND expires<=k.verify_until AND expires-issued BETWEEN 1 AND 30000) THEN RETURN false;END IF;
 expected:=extensions.hmac(convert_to((CASE k.purpose WHEN 'mixed-transition' THEN 'bfit-qa-portable-mixed-transition-v1' ELSE 'bfit-qa-portable-advanced-append-v1' END)||chr(10)||p_raw,'UTF8'),k.material,'sha256');supplied:=decode(p_tag,'hex');
 FOR i IN 0..31 LOOP diff:=diff | (get_byte(expected,i) # get_byte(supplied,i));END LOOP;
 RETURN diff=0;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN false;
END;
$$;
REVOKE ALL ON FUNCTION bfit_mixed_key_fixture.verify_append(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_mixed_key_fixture.verify_append(text,text) TO bfit_training_writer;
RESET ROLE;
CREATE FUNCTION bfit_account.fixture_portable_append(p_envelope text,p_tag text,p_bundle text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE e jsonb; b jsonb; item jsonb; payload jsonb; ev jsonb; receipt jsonb; h bfit_training_candidate.head%ROWTYPE; sub uuid; aid uuid; sid uuid; rev bigint; bd text; nd text; n integer; idx integer:=0; changed bigint; a bigint; z bigint; raw text; migrating boolean; legacy_raw text; transition_state text; expected_raw text; receipt_base text; first_advanced bigint; advanced_n integer;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' OR p_bundle IS NULL OR octet_length(p_bundle)>4194304 OR NOT bfit_mixed_key_fixture.verify_append(p_envelope,p_tag) THEN RETURN hold;END IF;
 e:=p_envelope::jsonb;
 IF (SELECT count(*) FROM jsonb_object_keys(e))<>18 OR NOT(e ?& ARRAY['purpose','build','kid','account','subject','session','identityRevision','consentRevision','consentEpoch','generation','baseRevision','baseDigest','finalRevision','finalDigest','batchId','bundleDigest','issuedAt','expiresAt']) THEN RETURN hold;END IF;
 IF e->>'bundleDigest' IS DISTINCT FROM encode(sha256(convert_to(p_bundle,'UTF8')),'hex') OR coalesce(e->>'batchId','') !~ '^fixture-provider-[a-z0-9-]{1,63}$' OR coalesce(e->>'baseDigest','') !~ '^[a-f0-9]{64}$' OR coalesce(e->>'finalDigest','') !~ '^[a-f0-9]{64}$' THEN RETURN hold;END IF;
 aid:=(e->>'account')::uuid;sid:=(e->>'session')::uuid;sub:=bfit_account.admitted_session_subject();
 IF sub IS NULL OR sub::text IS DISTINCT FROM e->>'subject' OR sid IS DISTINCT FROM (auth.jwt()->>'session_id')::uuid THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(aid::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub OR NOT bfit_mixed_key_fixture.verify_append(p_envelope,p_tag) THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',aid::text,true);
 -- Raise to roll back any partial append. Exception block restores bindings.
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=aid AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=(e->>'identityRevision')::bigint AND c.enabled AND c.revision=(e->>'consentRevision')::bigint AND c.epoch=(e->>'consentEpoch')::bigint) THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
 SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=aid;
 IF NOT FOUND OR h.generation<>0 OR h.generation IS DISTINCT FROM (e->>'generation')::bigint OR h.revision IS DISTINCT FROM (e->>'baseRevision')::bigint OR h.digest IS DISTINCT FROM e->>'baseDigest' OR h.revision NOT BETWEEN 1 AND 400 THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
 migrating:=e->>'purpose'='mixed-transition';
 -- An independently signed first transition is permitted only on the
 -- untouched generation-zero legacy chain. Reuse exact existing SQL recovery.
 IF migrating THEN
  IF h.revision NOT BETWEEN 1 AND 16 OR EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=aid AND body->>'format'='mixed-history-v1') THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
  legacy_raw:=bfit_account.qa_recover_history(aid,h.revision);
  IF legacy_raw IS NULL OR encode(sha256(convert_to(legacy_raw,'UTF8')),'hex') IS DISTINCT FROM h.digest THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=aid AND revision=h.revision AND body->>'format'='mixed-history-v1') THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
 END IF;
 b:=p_bundle::jsonb;IF jsonb_typeof(b) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
 n:=jsonb_array_length(b);advanced_n:=n-CASE WHEN migrating THEN 1 ELSE 0 END;IF advanced_n NOT BETWEEN 1 AND 100 OR h.revision+n>401 OR h.revision+n IS DISTINCT FROM (e->>'finalRevision')::bigint THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=aid AND body->>'format'='mixed-history-v1' AND ((body->>'raw')::jsonb->'receipt'->>'batchId')=e->>'batchId') THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
 rev:=h.revision;bd:=h.digest;receipt_base:=bd;first_advanced:=rev+1;
 FOR item IN SELECT value FROM jsonb_array_elements(b) LOOP
  idx:=idx+1;rev:=rev+1;nd:=item->>'nextDigest';raw:=item->'body'->>'raw';
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_object_keys(item))<>6 OR NOT(item ?& ARRAY['revision','intent','baseDigest','nextDigest','fingerprint','body']) OR item->>'revision' IS DISTINCT FROM rev::text OR item->>'baseDigest' IS DISTINCT FROM bd OR coalesce(nd,'') !~ '^[a-f0-9]{64}$' OR item->'body'->>'format' IS DISTINCT FROM 'mixed-history-v1' OR raw IS NULL OR item->>'fingerprint' IS DISTINCT FROM encode(sha256(convert_to(raw,'UTF8')),'hex') THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
  IF migrating AND idx=1 THEN
   -- Exact known order and raw native strings, not JSONB reserialization.
   transition_state:='{"format":1,"scope":{"tenant":"fixture-bfit-personal","subject":"fixture-'||left(encode(sha256(convert_to('["bfit-workspace-scope-v1","'||aid::text||'",0]','UTF8')),'hex'),48)||'","epoch":1},"generation":0,"revision":'||rev::text||',"native":'||legacy_raw||',"advanced":[]}';
   IF nd IS DISTINCT FROM encode(sha256(convert_to(transition_state,'UTF8')),'hex') THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
   expected_raw:='{"domain":"mixed-format-transition","revision":'||rev::text||',"baseDigest":"'||bd||'","nextDigest":"'||nd||'","state":'||transition_state||'}';
   IF item->>'intent' IS DISTINCT FROM 'fixture-format-transition' OR raw IS DISTINCT FROM expected_raw THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
   INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body) VALUES(aid,rev,item->>'intent',bd,nd,item->>'fingerprint',item->'body');
   bd:=nd;receipt_base:=nd;first_advanced:=rev+1;CONTINUE;
  END IF;
  payload:=raw::jsonb;ev:=payload->'event';receipt:=payload->'receipt';
  IF ev->>'domain' IS DISTINCT FROM 'advanced-command' OR ev->>'format' IS DISTINCT FROM '1' OR ev->>'build' IS DISTINCT FROM e->>'build' OR ev->>'revision' IS DISTINCT FROM rev::text OR ev->>'generation' IS DISTINCT FROM h.generation::text OR ev->>'baseDigest' IS DISTINCT FROM bd OR ev->>'nextDigest' IS DISTINCT FROM nd OR ev->'scope'->>'tenant' IS DISTINCT FROM 'fixture-bfit-personal' OR ev->'scope'->>'epoch' IS DISTINCT FROM '1' OR ev->'scope'->>'subject' IS DISTINCT FROM 'fixture-'||left(encode(sha256(convert_to('["bfit-workspace-scope-v1","'||aid::text||'",'||h.generation::text||']','UTF8')),'hex'),48) OR coalesce(ev->'command'->>'id','') !~ '^fixture-[a-z0-9-]{1,80}$' OR item->>'intent' IS DISTINCT FROM 'fixture-mixed-advanced-command:'||(ev->'command'->>'id') THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
  IF idx<n AND receipt IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
  IF idx=n AND (receipt->>'batchId' IS DISTINCT FROM e->>'batchId' OR receipt->>'firstRevision' IS DISTINCT FROM first_advanced::text OR receipt->>'finalRevision' IS DISTINCT FROM rev::text OR receipt->>'baseDigest' IS DISTINCT FROM receipt_base OR jsonb_typeof(receipt->'eventDigests') IS DISTINCT FROM 'array' OR jsonb_array_length(receipt->'eventDigests')<>advanced_n) THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
  INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body) VALUES(aid,rev,item->>'intent',bd,nd,item->>'fingerprint',item->'body');bd:=nd;
 END LOOP;
 IF bd IS DISTINCT FROM e->>'finalDigest' THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
 UPDATE bfit_training_candidate.head SET revision=rev,digest=bd WHERE account_id=aid AND revision=h.revision AND generation=h.generation AND digest=h.digest;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed<>1 OR NOT bfit_mixed_key_fixture.verify_append(p_envelope,p_tag) OR bfit_account.admitted_session_subject() IS DISTINCT FROM sub OR NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=aid AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=(e->>'identityRevision')::bigint AND c.enabled AND c.revision=(e->>'consentRevision')::bigint AND c.epoch=(e->>'consentEpoch')::bigint) THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
 SELECT count(*),coalesce(sum(octet_length(body::text)),0) INTO a,z FROM bfit_training_candidate.event WHERE account_id=aid;
 IF a<>rev-1 OR z>4194304 THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 RETURN jsonb_build_object('status','fixture-committed','revision',rev,'digest',bd,'releaseAdmission',false);
EXCEPTION WHEN raise_exception OR unique_violation OR check_violation OR invalid_text_representation OR numeric_value_out_of_range THEN RETURN hold;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.fixture_portable_append(text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA auth TO bfit_training_writer;
GRANT EXECUTE ON FUNCTION auth.jwt() TO bfit_training_writer;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_writer;
ALTER FUNCTION bfit_account.fixture_portable_append(text,text,text) OWNER TO bfit_training_writer;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_writer;
GRANT EXECUTE ON FUNCTION bfit_account.fixture_portable_append(text,text,text) TO authenticated;
CREATE FUNCTION public.bfit_fixture_portable_append(p_envelope text,p_tag text,p_bundle text) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT bfit_account.fixture_portable_append(p_envelope,p_tag,p_bundle) $$;
REVOKE ALL ON FUNCTION public.bfit_fixture_portable_append(text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bfit_fixture_portable_append(text,text,text) TO authenticated;
