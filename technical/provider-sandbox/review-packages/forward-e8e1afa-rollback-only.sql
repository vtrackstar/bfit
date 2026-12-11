-- REVIEW ONLY; rollback even on successful execution.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
DO $guard$ BEGIN
 IF current_user<>session_user OR current_user<>'postgres' OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=current_user AND NOT rolsuper AND rolcreaterole AND rolbypassrls) THEN RAISE EXCEPTION 'administrator baseline mismatch';END IF;
 IF EXISTS(WITH expected(role_name,grantor,admin_option,inherit_option,set_option) AS (VALUES ('bfit_training_reader','supabase_admin',true,false,false),('bfit_training_reader','postgres',false,true,false),('bfit_training_writer','supabase_admin',true,false,false),('bfit_training_writer','postgres',false,true,false),('bfit_training_controller','supabase_admin',true,false,false),('bfit_training_controller','postgres',false,true,false),('bfit_training_eraser','supabase_admin',true,false,false)),
 actual AS (SELECT r.rolname::text,g.rolname::text,m.admin_option,m.inherit_option,m.set_option FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles g ON g.oid=m.grantor JOIN pg_roles u ON u.oid=m.member WHERE u.rolname=current_user AND r.rolname IN ('bfit_training_reader','bfit_training_writer','bfit_training_controller','bfit_training_eraser'))
 (SELECT * FROM actual EXCEPT SELECT * FROM expected) UNION ALL (SELECT * FROM expected EXCEPT SELECT * FROM actual)) THEN RAISE EXCEPTION 'administrator membership drift';END IF;
 END; $guard$;
DO $guard$ BEGIN
 IF (SELECT count(*) FROM bfit_account.qa_native_subject q JOIN bfit_account.identity i ON i.auth_subject=q.subject JOIN bfit_training_candidate.consent c USING(account_id) JOIN bfit_training_candidate.head h USING(account_id) WHERE i.lifecycle='active' AND NOT c.enabled AND h.revision BETWEEN 1 AND 16 AND h.generation=0)<>1
 OR (SELECT count(*) FROM bfit_account.qa_native_subject)<>1
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE body->>'format'='mixed-history-v1')
 THEN RAISE EXCEPTION 'QA baseline changed';END IF;
 END; $guard$;
GRANT bfit_training_reader TO CURRENT_USER WITH SET TRUE, INHERIT TRUE GRANTED BY CURRENT_USER;
GRANT bfit_training_writer TO CURRENT_USER WITH SET TRUE, INHERIT TRUE GRANTED BY CURRENT_USER;
GRANT bfit_training_controller TO CURRENT_USER WITH SET TRUE, INHERIT TRUE GRANTED BY CURRENT_USER;
GRANT bfit_training_eraser TO CURRENT_USER WITH SET TRUE, INHERIT TRUE GRANTED BY CURRENT_USER;
-- Disposable PostgreSQL qualification only; not an approved migration.
-- One QA allowlist entry. Write shutdown must not remove privacy access.
CREATE ROLE bfit_fixture_mixed_gate_owner NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT bfit_fixture_mixed_gate_owner TO CURRENT_USER WITH SET TRUE, INHERIT TRUE GRANTED BY CURRENT_USER;
CREATE SCHEMA bfit_mixed_gate_fixture AUTHORIZATION bfit_fixture_mixed_gate_owner;
REVOKE ALL ON SCHEMA bfit_mixed_gate_fixture FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_mixed_gate_fixture TO bfit_training_reader,bfit_training_writer,bfit_training_eraser;
SET LOCAL ROLE bfit_fixture_mixed_gate_owner;
CREATE TABLE bfit_mixed_gate_fixture.admission(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 account_id uuid NOT NULL, subject uuid NOT NULL,
 read_enabled boolean NOT NULL DEFAULT false,
 write_enabled boolean NOT NULL DEFAULT false,
 CHECK(NOT write_enabled OR read_enabled)
);
ALTER TABLE bfit_mixed_gate_fixture.admission ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_mixed_gate_fixture.admission FORCE ROW LEVEL SECURITY;
CREATE POLICY gate_owner ON bfit_mixed_gate_fixture.admission TO bfit_fixture_mixed_gate_owner USING(true) WITH CHECK(true);
REVOKE ALL ON bfit_mixed_gate_fixture.admission FROM PUBLIC,anon,authenticated,service_role,bfit_training_reader,bfit_training_writer,bfit_training_eraser;
CREATE FUNCTION bfit_mixed_gate_fixture.allowed(a uuid,s uuid,mode text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE g bfit_mixed_gate_fixture.admission%ROWTYPE;
BEGIN
 IF a IS NULL OR s IS NULL OR mode IS NULL OR mode NOT IN ('read','write') THEN RETURN false;END IF;
 SELECT * INTO g FROM bfit_mixed_gate_fixture.admission WHERE singleton AND account_id=a AND subject=s FOR SHARE;
 IF NOT FOUND THEN RETURN false;END IF;
 RETURN g.read_enabled AND (mode='read' OR g.write_enabled);
END;
$$;
REVOKE ALL ON FUNCTION bfit_mixed_gate_fixture.allowed(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_mixed_gate_fixture.allowed(uuid,uuid,text) TO bfit_training_reader,bfit_training_writer;
RESET ROLE;

-- Local CI only. No hosted migration, live key or direct table grants.
-- Requires existing provider-shaped roles, RLS, admitted-session helper,
-- pgcrypto in extensions schema. A distinct verification-only key owner.
CREATE ROLE bfit_fixture_mixed_key_owner NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT bfit_fixture_mixed_key_owner TO CURRENT_USER WITH SET TRUE, INHERIT TRUE GRANTED BY CURRENT_USER;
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
 IF sub IS NULL OR sub::text IS DISTINCT FROM e->>'subject' OR sid IS DISTINCT FROM (current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(aid::text,58241029));
 IF NOT bfit_mixed_gate_fixture.allowed(aid,sub,'write') THEN RETURN hold;END IF;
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
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_writer;
ALTER FUNCTION bfit_account.fixture_portable_append(text,text,text) OWNER TO bfit_training_writer;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_writer;
GRANT EXECUTE ON FUNCTION bfit_account.fixture_portable_append(text,text,text) TO authenticated;
CREATE FUNCTION public.bfit_fixture_portable_append(p_envelope text,p_tag text,p_bundle text) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT bfit_account.fixture_portable_append(p_envelope,p_tag,p_bundle) $$;
REVOKE ALL ON FUNCTION public.bfit_fixture_portable_append(text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bfit_fixture_portable_append(text,text,text) TO authenticated;

-- Rollback-only local qualification; NEVER apply this file to hosted data.
-- Existing session helper, reader role, account lock and RLS; no new table.
CREATE FUNCTION bfit_account.fixture_mixed_inventory(p_account uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; sid uuid; h bfit_training_candidate.head%ROWTYPE; a jsonb; e jsonb; initial bfit_training_candidate.initial_receipt%ROWTYPE; n bigint; sz bigint; an bigint; az bigint; result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.admitted_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 sid:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF NOT bfit_mixed_gate_fixture.allowed(p_account,sub,'read') THEN RETURN hold;END IF;
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 result:=hold;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF FOUND AND h.revision BETWEEN 1 AND 401 AND h.generation=0 THEN
   SELECT count(*),coalesce(sum(octet_length(body::text)),0) INTO n,sz FROM bfit_training_candidate.event WHERE account_id=p_account;
   SELECT count(*),coalesce(sum(octet_length(body::text)),0) INTO an,az FROM bfit_training_candidate.anchor WHERE account_id=p_account;
   SELECT * INTO initial FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account;
   IF n=h.revision-1 AND an BETWEEN 1 AND 26 AND sz+az<=4194304 AND initial.revision=1 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1 AND digest=initial.digest) THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('revision',revision,'digest',digest,'body',body) ORDER BY revision),'[]'::jsonb) INTO a FROM bfit_training_candidate.anchor WHERE account_id=p_account;
    SELECT coalesce(jsonb_agg(jsonb_build_object('revision',revision,'intent',intent,'baseDigest',base_digest,'nextDigest',next_digest,'fingerprint',fingerprint,'body',body) ORDER BY revision),'[]'::jsonb) INTO e FROM bfit_training_candidate.event WHERE account_id=p_account;
    result:=jsonb_build_object('status','qa-inventory','account',p_account,'subject',sub,'session',sid,'identityRevision',p_identity_revision,'consentRevision',p_consent_revision,'consentEpoch',p_epoch,'head',jsonb_build_object('revision',h.revision,'generation',h.generation,'digest',h.digest),'anchors',a,'events',e,'releaseAdmission',false);
    IF octet_length(result::text)>4194304 THEN result:=hold; END IF;
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub OR (current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid IS DISTINCT FROM sid THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.fixture_mixed_inventory(uuid,bigint,bigint,bigint) FROM PUBLIC,anon,authenticated,service_role;
-- Ownership transfer and grants below are for disposable CI only.
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_reader;
ALTER FUNCTION bfit_account.fixture_mixed_inventory(uuid,bigint,bigint,bigint) OWNER TO bfit_training_reader;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_reader;
GRANT EXECUTE ON FUNCTION bfit_account.fixture_mixed_inventory(uuid,bigint,bigint,bigint) TO authenticated;

-- Same owner-scoped API wrapper shape as existing QA RPC; CI ONLY.
CREATE FUNCTION public.bfit_fixture_mixed_inventory(p_account uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT bfit_account.fixture_mixed_inventory(p_account,p_identity_revision,p_consent_revision,p_epoch)
$$;
REVOKE ALL ON FUNCTION public.bfit_fixture_mixed_inventory(uuid,bigint,bigint,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bfit_fixture_mixed_inventory(uuid,bigint,bigint,bigint) TO authenticated;

-- Rollback-only local qualification; NEVER apply this file to hosted data.
-- Existing session helper, reader role, account lock and RLS; no new table.
CREATE FUNCTION bfit_account.fixture_mixed_export(p_account uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; sid uuid; h bfit_training_candidate.head%ROWTYPE; a jsonb; e jsonb; initial bfit_training_candidate.initial_receipt%ROWTYPE; n bigint; sz bigint; an bigint; az bigint; result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_explicit IS DISTINCT FROM true OR p_account IS NULL OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.admitted_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 sid:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF NOT bfit_mixed_gate_fixture.allowed(p_account,sub,'read') THEN RETURN hold;END IF;
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 result:=hold;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused') AND i.revision=p_identity_revision AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF FOUND AND h.revision BETWEEN 1 AND 401 AND h.generation=0 THEN
   SELECT count(*),coalesce(sum(octet_length(body::text)),0) INTO n,sz FROM bfit_training_candidate.event WHERE account_id=p_account;
   SELECT count(*),coalesce(sum(octet_length(body::text)),0) INTO an,az FROM bfit_training_candidate.anchor WHERE account_id=p_account;
   SELECT * INTO initial FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account;
   IF n=h.revision-1 AND an BETWEEN 1 AND 26 AND sz+az<=4194304 AND initial.revision=1 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1 AND digest=initial.digest) THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('revision',revision,'digest',digest,'body',body) ORDER BY revision),'[]'::jsonb) INTO a FROM bfit_training_candidate.anchor WHERE account_id=p_account;
    SELECT coalesce(jsonb_agg(jsonb_build_object('revision',revision,'intent',intent,'baseDigest',base_digest,'nextDigest',next_digest,'fingerprint',fingerprint,'body',body) ORDER BY revision),'[]'::jsonb) INTO e FROM bfit_training_candidate.event WHERE account_id=p_account;
    result:=jsonb_build_object('status','qa-training-export','account',p_account,'subject',sub,'session',sid,'identityRevision',p_identity_revision,'consentRevision',p_consent_revision,'consentEpoch',p_epoch,'head',jsonb_build_object('revision',h.revision,'generation',h.generation,'digest',h.digest),'anchors',a,'events',e,'completeAccountExport',false,'releaseAdmission',false);
    IF octet_length(result::text)>4194304 THEN result:=hold; END IF;
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub OR (current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid IS DISTINCT FROM sid THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.fixture_mixed_export(uuid,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
-- Ownership transfer and grants below are for disposable CI only.
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_reader;
ALTER FUNCTION bfit_account.fixture_mixed_export(uuid,bigint,bigint,bigint,boolean) OWNER TO bfit_training_reader;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_reader;
GRANT EXECUTE ON FUNCTION bfit_account.fixture_mixed_export(uuid,bigint,bigint,bigint,boolean) TO authenticated;

-- Same owner-scoped API wrapper shape as existing QA RPC; CI ONLY.
CREATE FUNCTION public.bfit_fixture_mixed_export(p_account uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_explicit boolean) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT bfit_account.fixture_mixed_export(p_account,p_identity_revision,p_consent_revision,p_epoch,p_explicit)
$$;
REVOKE ALL ON FUNCTION public.bfit_fixture_mixed_export(uuid,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bfit_fixture_mixed_export(uuid,bigint,bigint,bigint,boolean) TO authenticated;

-- Hosted sandbox migration readback; QA recovery review only.
-- Local rollback-only candidate; not an approved hosted migration.
-- Restore review only. Current history integrity and one-time consent are
-- verified on the server; caller observation is NOT trusted device admission.
-- No local apply, customer authorization, training permission or deletion.
CREATE FUNCTION bfit_account.fixture_mixed_restore(p_account uuid,p_operation text,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_revision bigint,p_digest text,p_device uuid,p_observation_digest text,p_handle text,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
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
 IF NOT bfit_mixed_gate_fixture.allowed(p_account,sub,'write') THEN RETURN hold;END IF;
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
$$;
REVOKE ALL ON FUNCTION bfit_account.fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_reader;
ALTER FUNCTION bfit_account.fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean) OWNER TO bfit_training_reader;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_reader;
GRANT EXECUTE ON FUNCTION bfit_account.fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean) TO authenticated;
CREATE FUNCTION public.bfit_fixture_mixed_restore(p_account uuid,p_operation text,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_revision bigint,p_digest text,p_device uuid,p_observation_digest text,p_handle text,p_explicit boolean) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT bfit_account.fixture_mixed_restore(p_account,p_operation,p_identity_revision,p_consent_revision,p_epoch,p_revision,p_digest,p_device,p_observation_digest,p_handle,p_explicit)
$$;
REVOKE ALL ON FUNCTION public.bfit_fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bfit_fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean) TO authenticated;

DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('bfit_account.append_admitted_qa_history(uuid,uuid,bigint,text,bigint,bigint,bigint,text,boolean)') AND prosrc=$bfit_expected$
DECLARE sub uuid; h bfit_training_candidate.head%ROWTYPE; e bfit_training_candidate.event%ROWTYPE; raw text; d jsonb; fp text; rev bigint; intent_value text; changed bigint; status_value text;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR p_intent IS NULL OR p_expected_revision IS NULL OR p_expected_revision NOT BETWEEN 1 AND 15 OR p_expected_digest IS NULL OR p_expected_digest !~ '^[a-f0-9]{64}$'
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL OR p_payload IS NULL OR octet_length(p_payload)>262144 OR p_explicit IS DISTINCT FROM true
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.admitted_session_subject(); IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 rev:=p_expected_revision+1;intent_value:='fixture-hosted-'||p_intent::text;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF h.account_id IS NOT NULL AND h.generation=0 AND h.revision>=p_expected_revision AND h.revision<=16 THEN
   raw:=bfit_account.qa_recover_history(p_account,p_expected_revision);
   IF raw IS NOT NULL AND encode(sha256(convert_to(raw,'UTF8')),'hex')=p_expected_digest THEN
    d:=bfit_account.qa_weekend_delta(raw,p_payload,rev);
    IF d IS NOT NULL THEN
     fp:=bfit_account.qa_delta_fingerprint(d);
     SELECT * INTO e FROM bfit_training_candidate.event WHERE account_id=p_account AND intent=intent_value;
     IF e.account_id IS NOT NULL THEN
      IF e.revision=rev AND e.body=d AND e.fingerprint=fp AND h.revision>=rev AND bfit_account.qa_recover_history(p_account,rev)=p_payload THEN status_value:='replay-noop'; END IF;
     ELSIF h.revision=p_expected_revision AND h.digest=p_expected_digest THEN
      INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body) VALUES(p_account,rev,intent_value,d->>'baseDigest',d->>'nextDigest',fp,d);
      UPDATE bfit_training_candidate.head SET revision=rev,digest=d->>'nextDigest' WHERE account_id=p_account AND revision=p_expected_revision AND generation=0 AND digest=p_expected_digest;
      GET DIAGNOSTICS changed=ROW_COUNT;
      IF changed<>1 OR bfit_account.qa_recover_history(p_account,rev) IS DISTINCT FROM p_payload THEN RAISE EXCEPTION 'append readback mismatch' USING ERRCODE='40001'; END IF;
      status_value:='committed';
     END IF;
    END IF;
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 IF status_value IS NULL THEN RETURN hold; END IF;
 RETURN jsonb_build_object('status',status_value,'revision',rev,'digest',d->>'nextDigest','releaseAdmission',false);
END;
$bfit_expected$ AND pg_get_userbyid(proowner)='bfit_training_writer' AND prosecdef AND proconfig=ARRAY['search_path=pg_catalog']) THEN RAISE EXCEPTION 'reviewed native baseline mismatch'; END IF; END; $$;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('bfit_account.read_admitted_qa_history(uuid)') AND prosrc=$bfit_expected$
DECLARE sub uuid; hd bfit_training_candidate.head%ROWTYPE; raw text; result jsonb;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.admitted_session_subject();IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 result:=hold;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND c.enabled) THEN
  SELECT * INTO hd FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF hd.account_id IS NULL THEN result:='{"status":"no-history","releaseAdmission":false}'::jsonb;
  ELSIF hd.generation=0 AND hd.revision BETWEEN 1 AND 16 THEN
   raw:=bfit_account.qa_recover_history(p_account,hd.revision);
   IF raw IS NULL OR encode(sha256(convert_to(raw,'UTF8')),'hex') IS DISTINCT FROM hd.digest THEN RAISE EXCEPTION 'history digest mismatch' USING ERRCODE='40001'; END IF;
   result:=jsonb_build_object('status','readback','revision',hd.revision,'digest',hd.digest,'payload',raw,'releaseAdmission',false);
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN result;
END;
$bfit_expected$ AND pg_get_userbyid(proowner)='bfit_training_reader' AND prosecdef AND proconfig=ARRAY['search_path=pg_catalog']) THEN RAISE EXCEPTION 'reviewed native baseline mismatch'; END IF; END; $$;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('bfit_account.export_admitted_qa_history(uuid,bigint,bigint,bigint,boolean)') AND prosrc=$bfit_expected$
DECLARE sub uuid; h bfit_training_candidate.head%ROWTYPE; r bfit_training_candidate.initial_receipt%ROWTYPE; raw text; d text; n bigint; records jsonb:='[]'::jsonb; result jsonb;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL OR p_explicit IS DISTINCT FROM true
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.admitted_session_subject();IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 result:=hold;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused') AND i.revision=p_identity_revision AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF h.account_id IS NULL THEN result:='{"status":"no-history","releaseAdmission":false}'::jsonb;
  ELSIF h.generation=0 AND h.revision BETWEEN 1 AND 16 THEN
   SELECT * INTO r FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account;
   IF r.account_id IS NULL OR r.revision<>1 THEN RAISE EXCEPTION 'initial export receipt missing' USING ERRCODE='40001'; END IF;
   FOR n IN 1..h.revision LOOP
    raw:=bfit_account.qa_recover_history(p_account,n);
    IF raw IS NULL THEN RAISE EXCEPTION 'export chain mismatch' USING ERRCODE='40001'; END IF;
    d:=encode(sha256(convert_to(raw,'UTF8')),'hex');
    IF (n=1 AND d IS DISTINCT FROM r.digest) OR (n=h.revision AND d IS DISTINCT FROM h.digest) THEN RAISE EXCEPTION 'export digest mismatch' USING ERRCODE='40001'; END IF;
    records:=records||jsonb_build_array(jsonb_build_object('revision',n,'digest',d,'payload',raw));
    IF octet_length(records::text)>750000 THEN records:=NULL;EXIT; END IF;
   END LOOP;
   IF records IS NOT NULL THEN
    result:=jsonb_build_object('status','export-ready','format','bfit-qa-training-history-v1','scope','synchronized-training-history-only','highWater',h.revision,'records',records,'completeAccountExport',false,'localRecordsChanged',false,'releaseAdmission',false);
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN result;
END;
$bfit_expected$ AND pg_get_userbyid(proowner)='bfit_training_reader' AND prosecdef AND proconfig=ARRAY['search_path=pg_catalog']) THEN RAISE EXCEPTION 'reviewed native baseline mismatch'; END IF; END; $$;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('bfit_account.review_admitted_qa_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean)') AND prosrc=$bfit_expected$
DECLARE sub uuid; sid uuid; h bfit_training_candidate.head%ROWTYPE; a bfit_training_candidate.initial_receipt%ROWTYPE; prior bfit_training_candidate.restore_review%ROWTYPE; raw text; initial_raw text; binding jsonb; metadata jsonb; review_handle text; issued bigint; changed bigint; result jsonb;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR p_device IS NULL OR p_operation IS NULL OR p_operation NOT IN ('preview','confirm','cancel')
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 16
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
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 result:=hold;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF h.revision=p_revision AND h.digest=p_digest AND h.generation=0 THEN
   SELECT * INTO a FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account;
   initial_raw:=bfit_account.qa_recover_history(p_account,1);raw:=bfit_account.qa_recover_history(p_account,p_revision);
   IF a.account_id IS NULL OR a.revision<>1 OR initial_raw IS NULL OR raw IS NULL OR a.digest IS DISTINCT FROM encode(sha256(convert_to(initial_raw,'UTF8')),'hex') OR h.digest IS DISTINCT FROM encode(sha256(convert_to(raw,'UTF8')),'hex') THEN
    RAISE EXCEPTION 'restore review history mismatch' USING ERRCODE='40001';
   END IF;
   binding:=jsonb_build_object('scope','qa-restore-review-v1','account',p_account,'subject',sub,'sessionId',sid,'identityRevision',p_identity_revision,'consentRevision',p_consent_revision,'epoch',p_epoch,'generation',h.generation,'revision',p_revision,'digest',p_digest,'device',p_device,'observationDigest',p_observation_digest);
   IF p_operation='preview' THEN
    issued:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
    metadata:=jsonb_build_object('binding',binding,'issuedAt',issued,'nonce',gen_random_uuid());
    review_handle:=encode(sha256(convert_to(metadata::text,'UTF8')),'hex');
    INSERT INTO bfit_training_candidate.restore_review(account_id,review_digest,body,consumed) VALUES(p_account,review_handle,metadata,false)
    ON CONFLICT(account_id) DO UPDATE SET review_digest=excluded.review_digest,body=excluded.body,consumed=false;
    result:=jsonb_build_object('status','restore-preview','reviewDigest',review_handle,'revision',p_revision,'digest',p_digest,'recordCount',9,'expiresInSeconds',120,'destinationVerified',false,'restoreAuthorized',false,'releaseAdmission',false);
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
      result:=jsonb_build_object('status','restore-copy-reviewed','record',jsonb_build_object('revision',p_revision,'digest',p_digest,'payload',raw),'destinationVerified',false,'localRecordsChanged',false,'restoreAuthorized',false,'applyAuthorized',false,'trainingAuthorized',false,'releaseAdmission',false);
     END IF;
    END IF;
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN result;
END;
$bfit_expected$ AND pg_get_userbyid(proowner)='bfit_training_reader' AND prosecdef AND proconfig=ARRAY['search_path=pg_catalog']) THEN RAISE EXCEPTION 'reviewed native baseline mismatch'; END IF; END; $$;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('bfit_account.control_admitted(uuid,text,bigint,bigint,bigint,boolean)') AND prosrc=$bfit_expected$
DECLARE sub uuid; life text; ir bigint; cr bigint; ep bigint; enabled_now boolean;
 next_life text; next_enabled boolean; changed bigint; result jsonb;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR p_operation IS NULL OR p_operation NOT IN ('inspect','enable-sync','pause','resume','request-deletion','cancel-qa-deletion')
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 IF p_operation='inspect' THEN
  IF p_explicit IS DISTINCT FROM false OR p_identity_revision IS NOT NULL OR p_consent_revision IS NOT NULL OR p_epoch IS NOT NULL THEN RETURN hold; END IF;
 ELSIF p_explicit IS DISTINCT FROM true OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL THEN RETURN hold;
 END IF;
 sub:=bfit_account.admitted_session_subject(); IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT i.lifecycle,i.revision,c.revision,c.epoch,c.enabled INTO life,ir,cr,ep,enabled_now
 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub;
 result:=hold;
 IF FOUND THEN
  IF p_operation='inspect' THEN
   result:=jsonb_build_object('status','account-state','lifecycle',life,'identityRevision',ir,'consentRevision',cr,'epoch',ep,'enabled',enabled_now,'uploadAuthorized',false,'releaseAdmission',false);
  ELSIF ir=p_identity_revision AND cr=p_consent_revision AND ep=p_epoch
   AND greatest(ir,cr,ep)<9007199254740991 THEN
   IF p_operation='enable-sync' AND life='active' AND NOT enabled_now THEN next_life:='active';next_enabled:=true;
   ELSIF p_operation='pause' AND life='active' THEN next_life:='paused';next_enabled:=false;
   ELSIF p_operation='resume' AND life='paused' THEN next_life:='active';next_enabled:=false;
   ELSIF p_operation='request-deletion' AND life IN ('active','paused') THEN next_life:='deletion-review';next_enabled:=false;
   -- QA-only reset of the request fence; no cancellation of an actual erasure.
   ELSIF p_operation='cancel-qa-deletion' AND life='deletion-review' AND NOT enabled_now THEN next_life:='paused';next_enabled:=false;
   END IF;
   IF next_life IS NOT NULL THEN
    UPDATE bfit_account.identity SET lifecycle=next_life,revision=ir+1 WHERE account_id=p_account AND revision=ir;
    GET DIAGNOSTICS changed=ROW_COUNT;
    IF changed<>1 THEN RAISE EXCEPTION 'identity control conflict' USING ERRCODE='40001'; END IF;
    UPDATE bfit_training_candidate.consent SET enabled=next_enabled,revision=cr+1,epoch=ep+1
      WHERE account_id=p_account AND revision=cr AND epoch=ep;
    GET DIAGNOSTICS changed=ROW_COUNT;
    IF changed<>1 THEN RAISE EXCEPTION 'consent control conflict' USING ERRCODE='40001'; END IF;
    IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
     WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle=next_life AND i.revision=ir+1
     AND c.enabled=next_enabled AND c.revision=cr+1 AND c.epoch=ep+1) THEN RAISE EXCEPTION 'control readback conflict' USING ERRCODE='40001'; END IF;
    result:=jsonb_build_object('status','control-applied','lifecycle',next_life,'identityRevision',ir+1,'consentRevision',cr+1,'epoch',ep+1,'enabled',next_enabled,'uploadAuthorized',false,'releaseAdmission',false);
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true); PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN result;
END;
$bfit_expected$ AND pg_get_userbyid(proowner)='bfit_training_controller' AND prosecdef AND proconfig=ARRAY['search_path=pg_catalog']) THEN RAISE EXCEPTION 'reviewed native baseline mismatch'; END IF; END; $$;
-- Disposable CI only. No client erasure RPC or live operator membership.
CREATE ROLE bfit_fixture_erasure_operator NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT bfit_fixture_erasure_operator TO CURRENT_USER WITH SET TRUE, INHERIT TRUE GRANTED BY CURRENT_USER;
CREATE ROLE bfit_fixture_erasure_review_owner NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT bfit_fixture_erasure_review_owner TO CURRENT_USER WITH SET TRUE, INHERIT TRUE GRANTED BY CURRENT_USER;
CREATE SCHEMA bfit_mixed_erasure_fixture AUTHORIZATION bfit_fixture_erasure_review_owner;
REVOKE ALL ON SCHEMA bfit_mixed_erasure_fixture FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_mixed_erasure_fixture TO bfit_training_eraser,bfit_fixture_erasure_operator;
SET LOCAL ROLE bfit_fixture_erasure_review_owner;
CREATE TABLE bfit_mixed_erasure_fixture.review(
 account_id uuid PRIMARY KEY, evidence_digest text NOT NULL CHECK(evidence_digest ~ '^[a-f0-9]{64}$'),
 identity_revision bigint NOT NULL, consent_revision bigint NOT NULL, epoch bigint NOT NULL,
 retention_reviewed boolean NOT NULL, retention_hold boolean NOT NULL,
 request_verified boolean NOT NULL, expires_at timestamptz NOT NULL
);
ALTER TABLE bfit_mixed_erasure_fixture.review ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_mixed_erasure_fixture.review FORCE ROW LEVEL SECURITY;
CREATE POLICY review_owner ON bfit_mixed_erasure_fixture.review TO bfit_fixture_erasure_review_owner USING(true) WITH CHECK(true);
REVOKE ALL ON bfit_mixed_erasure_fixture.review FROM PUBLIC,anon,authenticated,service_role,bfit_training_eraser,bfit_fixture_erasure_operator;
CREATE FUNCTION bfit_mixed_erasure_fixture.reviewed(a uuid,d text,ir bigint,cr bigint,ep bigint) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE r bfit_mixed_erasure_fixture.review%ROWTYPE;
BEGIN
 SELECT * INTO r FROM bfit_mixed_erasure_fixture.review WHERE account_id=a FOR SHARE;
 RETURN FOUND AND r.evidence_digest=d AND r.identity_revision=ir AND r.consent_revision=cr AND r.epoch=ep AND r.retention_reviewed AND NOT r.retention_hold AND r.request_verified AND clock_timestamp()<r.expires_at;
END;
$$;
REVOKE ALL ON FUNCTION bfit_mixed_erasure_fixture.reviewed(uuid,text,bigint,bigint,bigint) FROM PUBLIC,anon,authenticated,service_role,bfit_fixture_erasure_operator;
GRANT EXECUTE ON FUNCTION bfit_mixed_erasure_fixture.reviewed(uuid,text,bigint,bigint,bigint) TO bfit_training_eraser;
RESET ROLE;
CREATE FUNCTION bfit_mixed_erasure_fixture.erase(a uuid,d text,ir bigint,cr bigint,ep bigint,explicit boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p bfit_training_candidate.erasure_receipt%ROWTYPE; t text; n bigint; counts jsonb:='{}'; status text;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF a IS NULL OR d IS NULL OR d !~ '^[a-f0-9]{64}$' OR ir IS NULL OR cr IS NULL OR ep IS NULL OR explicit IS DISTINCT FROM true OR coalesce(current_setting('bfit.erasure_account',true),'')<>'' OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text,58241029));
 IF bfit_mixed_erasure_fixture.reviewed(a,d,ir,cr,ep) IS DISTINCT FROM true THEN RETURN hold;END IF;
 PERFORM set_config('bfit.erasure_account',a::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=a AND i.lifecycle='deletion-review' AND i.revision=ir AND NOT c.enabled AND c.revision=cr AND c.epoch=ep) THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
 SELECT * INTO p FROM bfit_training_candidate.erasure_receipt WHERE account_id=a;
 IF FOUND THEN
  IF p.evidence_digest IS DISTINCT FROM d OR p.identity_revision IS DISTINCT FROM ir OR p.consent_revision IS DISTINCT FROM cr OR p.epoch IS DISTINCT FROM ep THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
  counts:=p.counts;status:='replay-noop';
 ELSE
  FOREACH t IN ARRAY ARRAY['restore_review','initial_receipt','anchor','event','head'] LOOP
   EXECUTE format('DELETE FROM bfit_training_candidate.%I WHERE account_id=$1',t) USING a;
   GET DIAGNOSTICS n=ROW_COUNT;counts:=counts||jsonb_build_object(t,n);
  END LOOP;
  INSERT INTO bfit_training_candidate.erasure_receipt VALUES(a,d,ir,cr,ep,counts);
  status:='fictional-training-erased';
 END IF;
 FOREACH t IN ARRAY ARRAY['restore_review','initial_receipt','anchor','event','head'] LOOP
  EXECUTE format('SELECT count(account_id) FROM bfit_training_candidate.%I WHERE account_id=$1',t) INTO n USING a;
  IF n<>0 THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
 END LOOP;
 IF bfit_mixed_erasure_fixture.reviewed(a,d,ir,cr,ep) IS DISTINCT FROM true OR NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=a AND i.lifecycle='deletion-review' AND i.revision=ir AND NOT c.enabled AND c.revision=cr AND c.epoch=ep) THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
 PERFORM set_config('bfit.erasure_account','',true);
 RETURN jsonb_build_object('status',status,'counts',counts,'completeAccountDeletion',false,'localRecordsChanged',false,'releaseAdmission',false);
EXCEPTION WHEN raise_exception OR check_violation OR unique_violation THEN RETURN hold;
END;
$$;
REVOKE ALL ON FUNCTION bfit_mixed_erasure_fixture.erase(uuid,text,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT CREATE ON SCHEMA bfit_mixed_erasure_fixture TO bfit_training_eraser;
ALTER FUNCTION bfit_mixed_erasure_fixture.erase(uuid,text,bigint,bigint,bigint,boolean) OWNER TO bfit_training_eraser;
REVOKE CREATE ON SCHEMA bfit_mixed_erasure_fixture FROM bfit_training_eraser;
GRANT EXECUTE ON FUNCTION bfit_mixed_erasure_fixture.erase(uuid,text,bigint,bigint,bigint,boolean) TO bfit_fixture_erasure_operator;

CREATE FUNCTION bfit_account.fixture_erasure_done(a uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE found_receipt boolean;
BEGIN
 IF a::text IS DISTINCT FROM current_setting('bfit.training_account',true) OR coalesce(current_setting('bfit.erasure_account',true),'')<>'' THEN RETURN true;END IF;
 PERFORM set_config('bfit.erasure_account',a::text,true);
 SELECT EXISTS(SELECT 1 FROM bfit_training_candidate.erasure_receipt WHERE account_id=a) INTO found_receipt;
 PERFORM set_config('bfit.erasure_account','',true);
 RETURN found_receipt;
END;$$;
REVOKE ALL ON FUNCTION bfit_account.fixture_erasure_done(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_eraser;
ALTER FUNCTION bfit_account.fixture_erasure_done(uuid) OWNER TO bfit_training_eraser;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_eraser;
GRANT EXECUTE ON FUNCTION bfit_account.fixture_erasure_done(uuid) TO bfit_training_controller;

CREATE OR REPLACE FUNCTION bfit_account.append_admitted_qa_history(p_account uuid,p_intent uuid,p_expected_revision bigint,p_expected_digest text,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_payload text,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; h bfit_training_candidate.head%ROWTYPE; e bfit_training_candidate.event%ROWTYPE; raw text; d jsonb; fp text; rev bigint; intent_value text; changed bigint; status_value text;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR p_intent IS NULL OR p_expected_revision IS NULL OR p_expected_revision NOT BETWEEN 1 AND 15 OR p_expected_digest IS NULL OR p_expected_digest !~ '^[a-f0-9]{64}$'
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL OR p_payload IS NULL OR octet_length(p_payload)>262144 OR p_explicit IS DISTINCT FROM true
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.admitted_session_subject(); IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND body->>'format'='mixed-history-v1') THEN
  PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
  RETURN hold;
 END IF;
 rev:=p_expected_revision+1;intent_value:='fixture-hosted-'||p_intent::text;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF h.account_id IS NOT NULL AND h.generation=0 AND h.revision>=p_expected_revision AND h.revision<=16 THEN
   raw:=bfit_account.qa_recover_history(p_account,p_expected_revision);
   IF raw IS NOT NULL AND encode(sha256(convert_to(raw,'UTF8')),'hex')=p_expected_digest THEN
    d:=bfit_account.qa_weekend_delta(raw,p_payload,rev);
    IF d IS NOT NULL THEN
     fp:=bfit_account.qa_delta_fingerprint(d);
     SELECT * INTO e FROM bfit_training_candidate.event WHERE account_id=p_account AND intent=intent_value;
     IF e.account_id IS NOT NULL THEN
      IF e.revision=rev AND e.body=d AND e.fingerprint=fp AND h.revision>=rev AND bfit_account.qa_recover_history(p_account,rev)=p_payload THEN status_value:='replay-noop'; END IF;
     ELSIF h.revision=p_expected_revision AND h.digest=p_expected_digest THEN
      INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body) VALUES(p_account,rev,intent_value,d->>'baseDigest',d->>'nextDigest',fp,d);
      UPDATE bfit_training_candidate.head SET revision=rev,digest=d->>'nextDigest' WHERE account_id=p_account AND revision=p_expected_revision AND generation=0 AND digest=p_expected_digest;
      GET DIAGNOSTICS changed=ROW_COUNT;
      IF changed<>1 OR bfit_account.qa_recover_history(p_account,rev) IS DISTINCT FROM p_payload THEN RAISE EXCEPTION 'append readback mismatch' USING ERRCODE='40001'; END IF;
      status_value:='committed';
     END IF;
    END IF;
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 IF status_value IS NULL THEN RETURN hold; END IF;
 RETURN jsonb_build_object('status',status_value,'revision',rev,'digest',d->>'nextDigest','releaseAdmission',false);
END;
$$;
CREATE OR REPLACE FUNCTION bfit_account.read_admitted_qa_history(p_account uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; hd bfit_training_candidate.head%ROWTYPE; raw text; result jsonb;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.admitted_session_subject();IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND body->>'format'='mixed-history-v1') THEN
  PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
  RETURN hold;
 END IF;
 result:=hold;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND c.enabled) THEN
  SELECT * INTO hd FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF hd.account_id IS NULL THEN result:='{"status":"no-history","releaseAdmission":false}'::jsonb;
  ELSIF hd.generation=0 AND hd.revision BETWEEN 1 AND 16 THEN
   raw:=bfit_account.qa_recover_history(p_account,hd.revision);
   IF raw IS NULL OR encode(sha256(convert_to(raw,'UTF8')),'hex') IS DISTINCT FROM hd.digest THEN RAISE EXCEPTION 'history digest mismatch' USING ERRCODE='40001'; END IF;
   result:=jsonb_build_object('status','readback','revision',hd.revision,'digest',hd.digest,'payload',raw,'releaseAdmission',false);
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN result;
END;
$$;
CREATE OR REPLACE FUNCTION bfit_account.export_admitted_qa_history(p_account uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; h bfit_training_candidate.head%ROWTYPE; r bfit_training_candidate.initial_receipt%ROWTYPE; raw text; d text; n bigint; records jsonb:='[]'::jsonb; result jsonb;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL OR p_explicit IS DISTINCT FROM true
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.admitted_session_subject();IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND body->>'format'='mixed-history-v1') THEN
  PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
  RETURN hold;
 END IF;
 result:=hold;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused') AND i.revision=p_identity_revision AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF h.account_id IS NULL THEN result:='{"status":"no-history","releaseAdmission":false}'::jsonb;
  ELSIF h.generation=0 AND h.revision BETWEEN 1 AND 16 THEN
   SELECT * INTO r FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account;
   IF r.account_id IS NULL OR r.revision<>1 THEN RAISE EXCEPTION 'initial export receipt missing' USING ERRCODE='40001'; END IF;
   FOR n IN 1..h.revision LOOP
    raw:=bfit_account.qa_recover_history(p_account,n);
    IF raw IS NULL THEN RAISE EXCEPTION 'export chain mismatch' USING ERRCODE='40001'; END IF;
    d:=encode(sha256(convert_to(raw,'UTF8')),'hex');
    IF (n=1 AND d IS DISTINCT FROM r.digest) OR (n=h.revision AND d IS DISTINCT FROM h.digest) THEN RAISE EXCEPTION 'export digest mismatch' USING ERRCODE='40001'; END IF;
    records:=records||jsonb_build_array(jsonb_build_object('revision',n,'digest',d,'payload',raw));
    IF octet_length(records::text)>750000 THEN records:=NULL;EXIT; END IF;
   END LOOP;
   IF records IS NOT NULL THEN
    result:=jsonb_build_object('status','export-ready','format','bfit-qa-training-history-v1','scope','synchronized-training-history-only','highWater',h.revision,'records',records,'completeAccountExport',false,'localRecordsChanged',false,'releaseAdmission',false);
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN result;
END;
$$;
CREATE OR REPLACE FUNCTION bfit_account.review_admitted_qa_restore(p_account uuid,p_operation text,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_revision bigint,p_digest text,p_device uuid,p_observation_digest text,p_handle text,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; sid uuid; h bfit_training_candidate.head%ROWTYPE; a bfit_training_candidate.initial_receipt%ROWTYPE; prior bfit_training_candidate.restore_review%ROWTYPE; raw text; initial_raw text; binding jsonb; metadata jsonb; review_handle text; issued bigint; changed bigint; result jsonb;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR p_device IS NULL OR p_operation IS NULL OR p_operation NOT IN ('preview','confirm','cancel')
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 16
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
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND body->>'format'='mixed-history-v1') THEN
  PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
  RETURN hold;
 END IF;
 result:=hold;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF h.revision=p_revision AND h.digest=p_digest AND h.generation=0 THEN
   SELECT * INTO a FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account;
   initial_raw:=bfit_account.qa_recover_history(p_account,1);raw:=bfit_account.qa_recover_history(p_account,p_revision);
   IF a.account_id IS NULL OR a.revision<>1 OR initial_raw IS NULL OR raw IS NULL OR a.digest IS DISTINCT FROM encode(sha256(convert_to(initial_raw,'UTF8')),'hex') OR h.digest IS DISTINCT FROM encode(sha256(convert_to(raw,'UTF8')),'hex') THEN
    RAISE EXCEPTION 'restore review history mismatch' USING ERRCODE='40001';
   END IF;
   binding:=jsonb_build_object('scope','qa-restore-review-v1','account',p_account,'subject',sub,'sessionId',sid,'identityRevision',p_identity_revision,'consentRevision',p_consent_revision,'epoch',p_epoch,'generation',h.generation,'revision',p_revision,'digest',p_digest,'device',p_device,'observationDigest',p_observation_digest);
   IF p_operation='preview' THEN
    issued:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
    metadata:=jsonb_build_object('binding',binding,'issuedAt',issued,'nonce',gen_random_uuid());
    review_handle:=encode(sha256(convert_to(metadata::text,'UTF8')),'hex');
    INSERT INTO bfit_training_candidate.restore_review(account_id,review_digest,body,consumed) VALUES(p_account,review_handle,metadata,false)
    ON CONFLICT(account_id) DO UPDATE SET review_digest=excluded.review_digest,body=excluded.body,consumed=false;
    result:=jsonb_build_object('status','restore-preview','reviewDigest',review_handle,'revision',p_revision,'digest',p_digest,'recordCount',9,'expiresInSeconds',120,'destinationVerified',false,'restoreAuthorized',false,'releaseAdmission',false);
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
      result:=jsonb_build_object('status','restore-copy-reviewed','record',jsonb_build_object('revision',p_revision,'digest',p_digest,'payload',raw),'destinationVerified',false,'localRecordsChanged',false,'restoreAuthorized',false,'applyAuthorized',false,'trainingAuthorized',false,'releaseAdmission',false);
     END IF;
    END IF;
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN result;
END;
$$;
CREATE OR REPLACE FUNCTION bfit_account.control_admitted(p_account uuid, p_operation text, p_identity_revision bigint, p_consent_revision bigint, p_epoch bigint, p_explicit boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE sub uuid; life text; ir bigint; cr bigint; ep bigint; enabled_now boolean;
 next_life text; next_enabled boolean; changed bigint; result jsonb;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR p_operation IS NULL OR p_operation NOT IN ('inspect','enable-sync','pause','resume','request-deletion','cancel-qa-deletion')
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 IF p_operation='inspect' THEN
  IF p_explicit IS DISTINCT FROM false OR p_identity_revision IS NOT NULL OR p_consent_revision IS NOT NULL OR p_epoch IS NOT NULL THEN RETURN hold; END IF;
 ELSIF p_explicit IS DISTINCT FROM true OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL THEN RETURN hold;
 END IF;
 sub:=bfit_account.admitted_session_subject(); IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT i.lifecycle,i.revision,c.revision,c.epoch,c.enabled INTO life,ir,cr,ep,enabled_now
 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub;
 result:=hold;
 IF FOUND THEN
  IF p_operation='inspect' THEN
   result:=jsonb_build_object('status','account-state','lifecycle',life,'identityRevision',ir,'consentRevision',cr,'epoch',ep,'enabled',enabled_now,'uploadAuthorized',false,'releaseAdmission',false);
  ELSIF ir=p_identity_revision AND cr=p_consent_revision AND ep=p_epoch
   AND greatest(ir,cr,ep)<9007199254740991 THEN
   IF p_operation='enable-sync' AND life='active' AND NOT enabled_now THEN next_life:='active';next_enabled:=true;
   ELSIF p_operation='pause' AND life='active' THEN next_life:='paused';next_enabled:=false;
   ELSIF p_operation='resume' AND life='paused' THEN next_life:='active';next_enabled:=false;
   ELSIF p_operation='request-deletion' AND life IN ('active','paused') THEN next_life:='deletion-review';next_enabled:=false;
   -- QA-only reset of the request fence; no cancellation of an actual erasure.
   ELSIF p_operation='cancel-qa-deletion' AND life='deletion-review' AND NOT enabled_now AND NOT bfit_account.fixture_erasure_done(p_account) THEN next_life:='paused';next_enabled:=false;
   END IF;
   IF next_life IS NOT NULL THEN
    UPDATE bfit_account.identity SET lifecycle=next_life,revision=ir+1 WHERE account_id=p_account AND revision=ir;
    GET DIAGNOSTICS changed=ROW_COUNT;
    IF changed<>1 THEN RAISE EXCEPTION 'identity control conflict' USING ERRCODE='40001'; END IF;
    UPDATE bfit_training_candidate.consent SET enabled=next_enabled,revision=cr+1,epoch=ep+1
      WHERE account_id=p_account AND revision=cr AND epoch=ep;
    GET DIAGNOSTICS changed=ROW_COUNT;
    IF changed<>1 THEN RAISE EXCEPTION 'consent control conflict' USING ERRCODE='40001'; END IF;
    IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
     WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle=next_life AND i.revision=ir+1
     AND c.enabled=next_enabled AND c.revision=cr+1 AND c.epoch=ep+1) THEN RAISE EXCEPTION 'control readback conflict' USING ERRCODE='40001'; END IF;
    result:=jsonb_build_object('status','control-applied','lifecycle',next_life,'identityRevision',ir+1,'consentRevision',cr+1,'epoch',ep+1,'enabled',next_enabled,'uploadAuthorized',false,'releaseAdmission',false);
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true); PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN result;
END;
$function$;
GRANT bfit_training_reader TO CURRENT_USER WITH SET FALSE GRANTED BY CURRENT_USER;
GRANT bfit_training_writer TO CURRENT_USER WITH SET FALSE GRANTED BY CURRENT_USER;
GRANT bfit_training_controller TO CURRENT_USER WITH SET FALSE GRANTED BY CURRENT_USER;
REVOKE bfit_training_eraser FROM CURRENT_USER GRANTED BY CURRENT_USER RESTRICT;
DO $guard$ BEGIN
 IF current_user<>session_user OR current_user<>'postgres' OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=current_user AND NOT rolsuper AND rolcreaterole AND rolbypassrls) THEN RAISE EXCEPTION 'administrator baseline mismatch';END IF;
 IF EXISTS(WITH expected(role_name,grantor,admin_option,inherit_option,set_option) AS (VALUES ('bfit_training_reader','supabase_admin',true,false,false),('bfit_training_reader','postgres',false,true,false),('bfit_training_writer','supabase_admin',true,false,false),('bfit_training_writer','postgres',false,true,false),('bfit_training_controller','supabase_admin',true,false,false),('bfit_training_controller','postgres',false,true,false),('bfit_training_eraser','supabase_admin',true,false,false)),
 actual AS (SELECT r.rolname::text,g.rolname::text,m.admin_option,m.inherit_option,m.set_option FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles g ON g.oid=m.grantor JOIN pg_roles u ON u.oid=m.member WHERE u.rolname=current_user AND r.rolname IN ('bfit_training_reader','bfit_training_writer','bfit_training_controller','bfit_training_eraser'))
 (SELECT * FROM actual EXCEPT SELECT * FROM expected) UNION ALL (SELECT * FROM expected EXCEPT SELECT * FROM actual)) THEN RAISE EXCEPTION 'administrator membership drift';END IF;
 END; $guard$;

ROLLBACK;
