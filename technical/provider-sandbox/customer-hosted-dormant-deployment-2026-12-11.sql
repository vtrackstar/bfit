BEGIN;
-- BFit customer deployment: dormant by construction.
-- Preserve existing QA data, roles and endpoints. No credentials or login roles.
DO $preflight$
DECLARE relation text; r record;
BEGIN
 IF to_regclass('bfit_account.customer_release_gate') IS NOT NULL
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'bfit_customer_%')
 OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='bfit_account' AND p.proname LIKE 'customer_%')
 THEN RAISE EXCEPTION 'customer deployment already present or drifted'; END IF;
 FOREACH relation IN ARRAY ARRAY['bfit_account.identity','bfit_training_candidate.consent','bfit_training_candidate.head','bfit_training_candidate.anchor','bfit_training_candidate.event','bfit_training_candidate.initial_receipt'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=to_regclass(relation) AND relrowsecurity AND relforcerowsecurity) THEN RAISE EXCEPTION 'expected protected relation missing'; END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('bfit_account_enroller','bfit_training_controller','bfit_training_linker','bfit_training_writer') AND NOT (rolcanlogin OR rolsuper OR rolbypassrls OR rolinherit OR rolcreaterole OR rolcreatedb OR rolreplication))<>4 THEN RAISE EXCEPTION 'restricted owner drift'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='bfit_training_candidate.anchor'::regclass AND contype='f' AND pg_get_constraintdef(oid)='FOREIGN KEY (account_id, event_revision, digest) REFERENCES bfit_training_candidate.event(account_id, revision, next_digest)') THEN RAISE EXCEPTION 'hosted checkpoint foreign key missing'; END IF;
END;
$preflight$;

-- Hosted owner transfer wrapper; all temporary privileges restored inside transaction.
DO $owner_preflight$
DECLARE r text;
BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres' THEN RAISE EXCEPTION 'unexpected migration role'; END IF;
 FOREACH r IN ARRAY ARRAY['bfit_account_enroller','bfit_training_controller','bfit_training_linker','bfit_training_writer'] LOOP
  IF pg_has_role('postgres',r,'SET') OR NOT pg_has_role('postgres',r,'USAGE') OR has_schema_privilege(r,'bfit_account','CREATE') OR NOT EXISTS(SELECT 1 FROM pg_auth_members m WHERE m.roleid=(SELECT oid FROM pg_roles WHERE rolname=r) AND m.member='postgres'::regrole AND m.grantor='postgres'::regrole AND m.inherit_option AND NOT m.set_option AND NOT m.admin_option)
  THEN RAISE EXCEPTION 'owner membership drift'; END IF;
 END LOOP;
END;
$owner_preflight$;
GRANT bfit_account_enroller TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_account_enroller;
GRANT bfit_training_controller TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_controller;
GRANT bfit_training_linker TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_linker;
GRANT bfit_training_writer TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_writer;
-- qualified source: customer-account-session-candidate.sql git blob c5cb56e9cce4e9382704afe009e766f049fd39a7
-- Customer session eligibility candidate, NOT an applied migration.
-- Separate from QA admission. Do not replace the hosted QA functions.
-- Run only in rollback qualification until production environment, auth,
-- provider session refresh and customer write permissions are reviewed.
-- No public RPC or grant to anon/authenticated/service_role.
CREATE TABLE bfit_account.customer_release_gate (
    singleton boolean PRIMARY KEY CHECK (singleton),
    enabled boolean NOT NULL DEFAULT false,
    revision bigint NOT NULL DEFAULT 1 CHECK (revision BETWEEN 1 AND 9007199254740991)
);
ALTER TABLE bfit_account.customer_release_gate ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.customer_release_gate FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_account.customer_release_gate FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO bfit_account.customer_release_gate(singleton,enabled) VALUES(true,false);

-- Caller must use claims established by the trusted provider gateway, never
-- caller-controlled SQL/GUCs. This private helper receives no subject or
-- account parameter. Its owner must be the separately qualified auth-row
-- reader; no direct API execution or role membership is granted here.
CREATE FUNCTION bfit_account.customer_session_subject()
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog
AS $customer$
DECLARE claims jsonb; sub uuid; sid uuid; t bigint; issued bigint; expires bigint; admitted boolean;
BEGIN
    SELECT enabled INTO admitted FROM bfit_account.customer_release_gate
      WHERE singleton FOR SHARE;
    IF admitted IS DISTINCT FROM true THEN RETURN NULL; END IF;
    claims:=auth.jwt(); sub:=auth.uid();
    IF sub IS NULL OR jsonb_typeof(claims) IS DISTINCT FROM 'object'
       OR claims->>'sub' IS DISTINCT FROM sub::text
       OR claims->>'role' IS DISTINCT FROM 'authenticated'
       OR claims->>'aud' IS DISTINCT FROM 'authenticated'
       OR claims->>'iss' IS DISTINCT FROM 'https://plymigufepnnlzgybpuh.supabase.co/auth/v1'
       OR claims->'is_anonymous' IS DISTINCT FROM 'false'::jsonb
       OR coalesce(claims->>'session_id','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR jsonb_typeof(claims->'iat') IS DISTINCT FROM 'number'
       OR jsonb_typeof(claims->'exp') IS DISTINCT FROM 'number'
       OR coalesce(claims->>'iat','') !~ '^[0-9]{1,12}$'
       OR coalesce(claims->>'exp','') !~ '^[0-9]{1,12}$'
       THEN RETURN NULL; END IF;
    sid:=(claims->>'session_id')::uuid;
    issued:=(claims->>'iat')::bigint;expires:=(claims->>'exp')::bigint;
    t:=floor(extract(epoch FROM clock_timestamp()))::bigint;
    IF issued>t OR t-issued>300 OR expires<=t OR expires-issued>3600 THEN RETURN NULL; END IF;
    PERFORM 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id
      WHERE s.id=sid AND s.user_id=sub
      AND u.role='authenticated' AND u.is_anonymous IS FALSE
      AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
      AND (s.not_after IS NULL OR s.not_after>clock_timestamp())
      AND u.email IS DISTINCT FROM 'bfit-qa-test@example.com'
      AND NOT EXISTS(SELECT 1 FROM bfit_account.qa_native_subject q WHERE q.subject=sub)
      FOR SHARE OF s,u;
    IF NOT FOUND THEN RETURN NULL; END IF;
    t:=floor(extract(epoch FROM clock_timestamp()))::bigint;
    IF issued>t OR t-issued>300 OR expires<=t THEN RETURN NULL; END IF;
    RETURN sub;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL;
END;
$customer$;
REVOKE ALL ON FUNCTION bfit_account.customer_session_subject() FROM PUBLIC,anon,authenticated,service_role;
-- No caller grants until exact owner/privilege and hosted gateway tests.

-- qualified source: customer-account-control-candidate.sql git blob 6166900e488790a525ce9dd58aa256e79ad2cbba
-- Private customer enrollment and consent candidate. Not a migration.
-- Requires customer-account-session-candidate.sql and existing hosted
-- restricted enroller/controller roles and policies. No browser/API grants.
-- The session resolver alone never grants training write authority.
GRANT EXECUTE ON FUNCTION bfit_account.customer_session_subject() TO bfit_account_enroller,bfit_training_controller;

CREATE FUNCTION bfit_account.customer_consent_control(
 p_account uuid,p_operation text,p_identity_revision bigint,
 p_consent_revision bigint,p_epoch bigint,p_explicit boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog
AS $control$
DECLARE sub uuid; life text; ir bigint; cr bigint; ep bigint; enabled_now boolean;
 next_life text; next_enabled boolean; changed bigint;
 result jsonb; hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_operation IS NULL OR p_operation NOT IN ('inspect','initialize','enable-sync','pause','resume','request-deletion')
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 IF p_operation IN ('inspect','initialize') THEN
  IF p_explicit IS DISTINCT FROM (p_operation='initialize') OR p_identity_revision IS NOT NULL OR p_consent_revision IS NOT NULL OR p_epoch IS NOT NULL THEN RETURN hold; END IF;
 ELSIF p_explicit IS DISTINCT FROM true OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL THEN RETURN hold; END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 IF p_operation='initialize' THEN
  INSERT INTO bfit_training_candidate.consent(account_id,enabled,revision,epoch)
   SELECT i.account_id,false,0,1 FROM bfit_account.identity i
   WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=1
   ON CONFLICT(account_id) DO NOTHING;
 END IF;
 SELECT i.lifecycle,i.revision,c.revision,c.epoch,c.enabled INTO life,ir,cr,ep,enabled_now
 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub;
 result:=hold;
 IF FOUND THEN
  IF p_operation IN ('inspect','initialize') AND life IN ('active','paused') THEN
   result:=jsonb_build_object('status','account-state','lifecycle',life,'identityRevision',ir,'consentRevision',cr,'epoch',ep,'enabled',enabled_now,'uploadAuthorized',false,'releaseAdmission',false);
  ELSIF ir=p_identity_revision AND cr=p_consent_revision AND ep=p_epoch
    AND greatest(ir,cr,ep)<9007199254740991 THEN
   IF p_operation='enable-sync' AND life='active' AND NOT enabled_now THEN next_life:='active';next_enabled:=true;
   ELSIF p_operation='pause' AND life='active' THEN next_life:='paused';next_enabled:=false;
   ELSIF p_operation='resume' AND life='paused' THEN next_life:='active';next_enabled:=false;
   ELSIF p_operation='request-deletion' AND life IN ('active','paused') THEN next_life:='deletion-review';next_enabled:=false;
   END IF;
   IF next_life IS NOT NULL THEN
    UPDATE bfit_account.identity SET lifecycle=next_life,revision=ir+1 WHERE account_id=p_account AND auth_subject=sub AND revision=ir;
    GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'identity conflict' USING ERRCODE='40001';END IF;
    UPDATE bfit_training_candidate.consent SET enabled=next_enabled,revision=cr+1,epoch=ep+1 WHERE account_id=p_account AND revision=cr AND epoch=ep;
    GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'consent conflict' USING ERRCODE='40001';END IF;
    IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
      WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle=next_life AND i.revision=ir+1 AND c.enabled=next_enabled AND c.revision=cr+1 AND c.epoch=ep+1)
      THEN RAISE EXCEPTION 'control readback conflict' USING ERRCODE='40001';END IF;
    result:=jsonb_build_object('status','control-applied','lifecycle',next_life,'identityRevision',ir+1,'consentRevision',cr+1,'epoch',ep+1,'enabled',next_enabled,'uploadAuthorized',false,'releaseAdmission',false);
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN result;
END;
$control$;
ALTER FUNCTION bfit_account.customer_consent_control(uuid,text,bigint,bigint,bigint,boolean) OWNER TO bfit_training_controller;
REVOKE ALL ON FUNCTION bfit_account.customer_consent_control(uuid,text,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_consent_control(uuid,text,bigint,bigint,bigint,boolean) TO bfit_account_enroller;

CREATE FUNCTION bfit_account.customer_enroll(p_explicit boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog
AS $enroll$
DECLARE sub uuid; aid uuid; life text; rev bigint; consent jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_explicit IS DISTINCT FROM true OR coalesce(current_setting('bfit.enrollment_subject',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('bfit-enrollment:'||sub::text,0));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.enrollment_subject',sub::text,true);
 INSERT INTO bfit_account.identity(auth_subject) VALUES(sub) ON CONFLICT(auth_subject) DO NOTHING;
 SELECT i.account_id,i.lifecycle,i.revision INTO aid,life,rev FROM bfit_account.identity i WHERE i.auth_subject=sub;
 PERFORM set_config('bfit.enrollment_subject','',true);
 IF aid IS NULL OR life NOT IN ('active','paused') THEN RETURN hold;END IF;
 consent:=bfit_account.customer_consent_control(aid,'initialize',NULL,NULL,NULL,true);
 IF consent->>'status' IS DISTINCT FROM 'account-state' OR consent->>'lifecycle' IS DISTINCT FROM life OR consent->>'identityRevision' IS DISTINCT FROM rev::text
 THEN RAISE EXCEPTION 'enrollment consent conflict' USING ERRCODE='40001';END IF;
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('status','account-ready','accountId',aid,'revision',rev,'consent',consent,'uploadAuthorized',false,'releaseAdmission',false);
END;
$enroll$;
ALTER FUNCTION bfit_account.customer_enroll(boolean) OWNER TO bfit_account_enroller;
REVOKE ALL ON FUNCTION bfit_account.customer_enroll(boolean) FROM PUBLIC,anon,authenticated,service_role;
-- No public wrappers, writer grant, erasure execution or deployment.

-- qualified source: customer-account-gateway-role-candidate.sql git blob 81e9f55e148164e88dcd9b395774016778ec6257
-- Private control-plane executor candidate. NOT a migration or public RPC.
-- Apply only inside rollback qualification. A future trusted provider gateway
-- must establish verified JWT claims and an isolated transaction before assuming
-- this role. No login, membership, browser grants, or native writer authority.
CREATE ROLE bfit_customer_control_gateway NOLOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOSUPERUSER;
GRANT USAGE ON SCHEMA bfit_account TO bfit_customer_control_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_enroll(boolean),
 bfit_account.customer_consent_control(uuid,text,bigint,bigint,bigint,boolean)
 TO bfit_customer_control_gateway;
-- This grant deliberately excludes session resolver, canonical codec, native
-- first-link/append/receipt, all underlying relations, and customer release gate.
-- Never grant this role to authenticated, anon, service_role or authenticator.

-- qualified source: customer-own-account-lookup-candidate.sql git blob 8d08d5fce1013eef22cbd79f76e5e41e2a07f4e3
-- Private candidate only. Read-only existing-account lookup, never enrollment.
-- Separate restricted owner and RLS policy; no direct API or public grants.
CREATE ROLE bfit_customer_lookup_owner NOLOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOSUPERUSER;
GRANT bfit_customer_lookup_owner TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_customer_lookup_owner;
GRANT USAGE ON SCHEMA bfit_account TO bfit_customer_lookup_owner;
GRANT SELECT(account_id,auth_subject,lifecycle) ON bfit_account.identity TO bfit_customer_lookup_owner;
GRANT EXECUTE ON FUNCTION bfit_account.customer_session_subject() TO bfit_customer_lookup_owner;
CREATE POLICY customer_lookup_identity_read ON bfit_account.identity FOR SELECT TO bfit_customer_lookup_owner
 USING (auth_subject=nullif(current_setting('bfit.enrollment_subject',true),'')::uuid);
CREATE FUNCTION bfit_account.customer_own_account()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $lookup$
DECLARE sub uuid; aid uuid;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF coalesce(current_setting('bfit.enrollment_subject',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.customer_session_subject();
 IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM set_config('bfit.enrollment_subject',sub::text,true);
 SELECT i.account_id INTO aid FROM bfit_account.identity i WHERE i.auth_subject=sub AND i.lifecycle IN ('active','paused');
 PERFORM set_config('bfit.enrollment_subject','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF aid IS NULL OR aid=sub THEN RETURN hold; END IF;
 RETURN jsonb_build_object('status','own-account-verified','accountId',aid,'releaseAdmission',false);
END;
$lookup$;
ALTER FUNCTION bfit_account.customer_own_account() OWNER TO bfit_customer_lookup_owner;
REVOKE ALL ON FUNCTION bfit_account.customer_own_account() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_own_account() TO bfit_customer_control_gateway;
-- No grant for direct reads, insert/update/delete, or session helper to gateway.

-- qualified source: customer-native-first-link-candidate.sql git blob 065538e8fdfff8582f0a529903dc41c88c5ec0c9
-- Private first-link transaction candidate, NOT an applied migration.
-- Server-owned native review and explicit local import consent must occur
-- BEFORE invocation. Digests alone are NOT evidence of native validity.
-- No public grant or route. No existing QA RPC is modified.
-- Uses current hosted head/anchor/initial_receipt tables and linker role.
CREATE FUNCTION bfit_account.customer_canonical_native(p_raw text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $native$
DECLARE item jsonb;k text;val jsonb;seen text[]:=ARRAY[]::text[];raw text;rows jsonb;
 keys constant text[]:=ARRAY['bfit-first-pushup-v1','bfit-first-pullup-v1','bfit-first-pistol-squat-v1','bfit-first-5k-dev-v1','bfit-glutes-v1','bfit-mobility-draft-v1','bfit.conditioning.public.v1','bfit-50plus-v1','bfit-weekend-warrior-v1'];
BEGIN
 IF p_raw IS NULL OR octet_length(p_raw)>262144 OR NOT (p_raw IS JSON ARRAY WITH UNIQUE KEYS) THEN RETURN NULL;END IF;
 rows:=p_raw::jsonb;
 IF jsonb_array_length(rows) NOT BETWEEN 1 AND 9 THEN RETURN NULL;END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(rows) LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'array' THEN RETURN NULL;END IF;
  IF jsonb_array_length(item)<>2 OR jsonb_typeof(item->0) IS DISTINCT FROM 'string' OR jsonb_typeof(item->1) IS DISTINCT FROM 'string' THEN RETURN NULL;END IF;
  k:=item->>0;
  IF NOT(k=ANY(keys)) OR k=ANY(seen) OR NOT ((item->>1) IS JSON WITH UNIQUE KEYS) THEN RETURN NULL;END IF;
  seen:=array_append(seen,k);val:=(item->>1)::jsonb;
  IF jsonb_typeof(val)<>'object' AND NOT(k='bfit-mobility-draft-v1' AND jsonb_typeof(val)='array') THEN RETURN NULL;END IF;
 END LOOP;
 SELECT '['||string_agg('['||to_json(v->>0)::text||','||to_json(v->>1)::text||']',',' ORDER BY (v->>0) COLLATE "C")||']' INTO raw FROM jsonb_array_elements(rows) v;
 IF raw IS DISTINCT FROM p_raw THEN RETURN NULL;END IF;
 RETURN raw;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL;
END;
$native$;
REVOKE ALL ON FUNCTION bfit_account.customer_canonical_native(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_canonical_native(text),bfit_account.customer_session_subject() TO bfit_training_linker;

CREATE FUNCTION bfit_account.customer_link_reviewed_native(
 p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_source_digest text,p_reviewed_rows text,p_expected_digest text,p_explicit boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $link$
DECLARE sub uuid;raw text;h text;fp text;intent_value text;body_value jsonb;
 hd bfit_training_candidate.head%ROWTYPE;rc bfit_training_candidate.initial_receipt%ROWTYPE;
 a bfit_training_candidate.anchor%ROWTYPE;status_value text;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_explicit IS DISTINCT FROM true
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_expected_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 raw:=bfit_account.customer_canonical_native(p_reviewed_rows);IF raw IS NULL THEN RETURN hold;END IF;
 h:=encode(sha256(convert_to(raw,'UTF8')),'hex');IF h IS DISTINCT FROM p_expected_digest THEN RETURN hold;END IF;
 intent_value:='customer-native-link-v1:'||p_request::text;
 fp:=encode(sha256(convert_to(jsonb_build_array('customer-native-link-v1',p_account,p_request,sub,
 (current_setting('request.jwt.claims',true)::jsonb->>'session_id'),p_identity_revision,p_consent_revision,p_epoch,p_source_digest,h)::text,'UTF8')),'hex');
 body_value:=jsonb_build_object('domain','customer-native-initial-v1','revision',1,'digest',h,'rows',raw::jsonb);
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
  WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision
  AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO hd FROM bfit_training_candidate.head WHERE account_id=p_account;
  SELECT * INTO rc FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account;
  IF rc.account_id IS NOT NULL THEN
   IF rc.intent=intent_value AND rc.fingerprint=fp AND rc.digest=h AND hd.revision=1 AND hd.generation=0 AND hd.digest=h THEN status_value:='replay-noop';END IF;
  ELSIF hd.account_id IS NULL THEN
   INSERT INTO bfit_training_candidate.head(account_id,revision,digest) VALUES(p_account,1,h);
   INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body) VALUES(p_account,1,h,body_value);
   INSERT INTO bfit_training_candidate.initial_receipt(account_id,intent,fingerprint,digest) VALUES(p_account,intent_value,fp,h);
   status_value:='committed';
  END IF;
  IF status_value IS NOT NULL THEN
   SELECT * INTO a FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1;
   IF a.body IS DISTINCT FROM body_value OR a.digest IS DISTINCT FROM h OR NOT EXISTS(
    SELECT 1 FROM bfit_training_candidate.head x JOIN bfit_training_candidate.initial_receipt r USING(account_id)
    WHERE x.account_id=p_account AND x.revision=1 AND x.generation=0 AND x.digest=h AND r.intent=intent_value AND r.fingerprint=fp AND r.digest=h
   ) THEN RAISE EXCEPTION 'initial readback mismatch' USING ERRCODE='40001';END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',1,'digest',h,'releaseAdmission',false);
END;
$link$;
ALTER FUNCTION bfit_account.customer_link_reviewed_native(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean) OWNER TO bfit_training_linker;
REVOKE ALL ON FUNCTION bfit_account.customer_link_reviewed_native(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
-- No execution grant to any API or new application role.

-- qualified source: customer-native-increment-candidate.sql git blob 90693dace3ed70df4e231a550114fd9d00e116f5
-- Preserve hosted anchor-to-event foreign key on every recurring checkpoint.
GRANT INSERT(event_revision) ON bfit_training_candidate.anchor TO bfit_training_writer;
-- Private reviewed native increment and receipt lookup candidate; NOT deployed.
-- Requires the separately qualified customer session resolver, native review,
-- canonical codec and first-link transaction. No new storage authority.
-- This new event domain requires independent replay/export qualification.
-- Only a trusted server may submit previously reviewed prior/next bytes.
-- No browser, API or application caller execution grants.
GRANT EXECUTE ON FUNCTION bfit_account.customer_canonical_native(text),bfit_account.customer_session_subject() TO bfit_training_writer;

CREATE FUNCTION bfit_account.customer_append_reviewed_native(
 p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_base_revision bigint,p_base_digest text,p_prior_rows text,p_next_rows text,
 p_source_digest text,p_next_digest text,p_explicit boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $append$
DECLARE sub uuid;old_raw text;new_raw text;old_rows jsonb;new_rows jsonb;
 changed_key text;old_blob text;new_blob text;changes bigint;next_rev bigint;
 intent_value text;fp text;body_value jsonb;status_value text;affected bigint;
 hd bfit_training_candidate.head%ROWTYPE;e bfit_training_candidate.event%ROWTYPE;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_explicit IS DISTINCT FROM true
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 9007199254740990
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_base_digest=p_next_digest
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 old_raw:=bfit_account.customer_canonical_native(p_prior_rows);
 new_raw:=bfit_account.customer_canonical_native(p_next_rows);
 IF old_raw IS NULL OR new_raw IS NULL
 OR encode(sha256(convert_to(old_raw,'UTF8')),'hex') IS DISTINCT FROM p_base_digest
 OR encode(sha256(convert_to(new_raw,'UTF8')),'hex') IS DISTINCT FROM p_next_digest THEN RETURN hold;END IF;
 old_rows:=old_raw::jsonb;new_rows:=new_raw::jsonb;
 -- Existing family inventory is preserved. Adding/removing a family needs a
 -- separate review path; changing more than one family cannot enter this lane.
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(old_rows) x FULL JOIN jsonb_array_elements(new_rows) y
   ON x->>0=y->>0 WHERE x IS NULL OR y IS NULL) THEN RETURN hold;END IF;
 SELECT count(*),min(x->>0),min(x->>1),min(y->>1)
 INTO changes,changed_key,old_blob,new_blob
 FROM jsonb_array_elements(old_rows) x JOIN jsonb_array_elements(new_rows) y ON x->>0=y->>0
 WHERE x->>1 IS DISTINCT FROM y->>1;
 IF changes<>1 THEN RETURN hold;END IF;
 next_rev:=p_base_revision+1;intent_value:='customer-native-append-v1:'||p_request::text;
 body_value:=jsonb_build_object('domain','customer-native-row-replacement-v1','revision',next_rev,
   'key',changed_key,'oldBlobDigest',encode(sha256(convert_to(old_blob,'UTF8')),'hex'),
   'newBlobDigest',encode(sha256(convert_to(new_blob,'UTF8')),'hex'),
   'newRaw',new_blob,'sourceDigest',p_source_digest);
 fp:=encode(sha256(convert_to(jsonb_build_array('customer-native-append-v1',p_account,p_request,sub,
 (current_setting('request.jwt.claims',true)::jsonb->>'session_id'),p_identity_revision,p_consent_revision,p_epoch,
 p_base_revision,p_base_digest,p_next_digest,body_value)::text,'UTF8')),'hex');
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision
 AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO hd FROM bfit_training_candidate.head WHERE account_id=p_account;
  SELECT * INTO e FROM bfit_training_candidate.event WHERE account_id=p_account AND intent=intent_value;
  IF e.account_id IS NOT NULL THEN
   IF e.revision=next_rev AND e.base_digest=p_base_digest AND e.next_digest=p_next_digest
   AND e.fingerprint=fp AND e.body=body_value AND hd.generation=0 AND hd.revision>=next_rev THEN status_value:='replay-noop';END IF;
  ELSIF hd.revision=p_base_revision AND hd.generation=0 AND hd.digest=p_base_digest
   AND (p_base_revision=1 OR EXISTS(SELECT 1 FROM bfit_training_candidate.event
    WHERE account_id=p_account AND revision=p_base_revision AND next_digest=p_base_digest
    AND body->>'domain' IN ('customer-native-row-replacement-v1','customer-native-family-addition-v1'))) THEN
   -- Require a customer first-link anchor, never a QA history.
   IF EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1 AND body->>'domain'='customer-native-initial-v1')
      AND (p_base_revision<>1 OR EXISTS(SELECT 1 FROM bfit_training_candidate.anchor
      WHERE account_id=p_account AND revision=1 AND digest=p_base_digest AND body->'rows'=old_rows)) THEN
    INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body)
      VALUES(p_account,next_rev,intent_value,p_base_digest,p_next_digest,fp,body_value);
    IF (next_rev-1)%16=0 THEN
     INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body,event_revision)
       VALUES(p_account,next_rev,p_next_digest,jsonb_build_object('revision',next_rev,'digest',p_next_digest,'rows',new_rows),next_rev);
    END IF;
    UPDATE bfit_training_candidate.head SET revision=next_rev,digest=p_next_digest
      WHERE account_id=p_account AND generation=0 AND revision=p_base_revision AND digest=p_base_digest;
    GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>1 THEN RAISE EXCEPTION 'head changed' USING ERRCODE='40001';END IF;
    status_value:='committed';
   END IF;
  END IF;
  IF status_value IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND revision=next_rev
    AND intent=intent_value AND base_digest=p_base_digest AND next_digest=p_next_digest AND fingerprint=fp AND body=body_value)
    OR NOT EXISTS(SELECT 1 FROM bfit_training_candidate.head WHERE account_id=p_account AND generation=0 AND revision>=next_rev
    AND (revision>next_rev OR digest=p_next_digest))
    OR ((next_rev-1)%16=0 AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.anchor
      WHERE account_id=p_account AND revision=next_rev AND digest=p_next_digest
      AND body=jsonb_build_object('revision',next_rev,'digest',p_next_digest,'rows',new_rows)))
    THEN RAISE EXCEPTION 'increment readback conflict' USING ERRCODE='40001';END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',next_rev,'digest',p_next_digest,'releaseAdmission',false);
END;
$append$;
ALTER FUNCTION bfit_account.customer_append_reviewed_native(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean) OWNER TO bfit_training_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_append_reviewed_native(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;

-- Read-only same-account receipt resolution, including after pause/reconnect.
-- A missing receipt is never permission to submit a different intent.
-- No raw workout bytes or full history are returned.
CREATE FUNCTION bfit_account.customer_native_receipt(
 p_account uuid,p_request uuid,p_base_revision bigint,p_base_digest text,p_next_digest text,p_source_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $receipt$
DECLARE sub uuid;result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 9007199254740990
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('status','receipt-verified','revision',e.revision,'digest',e.next_digest,'releaseAdmission',false) INTO result
 FROM bfit_training_candidate.event e JOIN bfit_training_candidate.head h USING(account_id)
 JOIN bfit_account.identity i USING(account_id)
 WHERE e.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused')
 AND e.intent='customer-native-append-v1:'||p_request::text AND e.revision=p_base_revision+1
 AND e.base_digest=p_base_digest AND e.next_digest=p_next_digest
 AND e.body->>'domain' IN ('customer-native-row-replacement-v1','customer-native-family-addition-v1') AND e.body->>'sourceDigest'=p_source_digest
 AND h.generation=0 AND h.revision>=e.revision AND (h.revision>e.revision OR h.digest=e.next_digest);
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$receipt$;
-- Writer already has narrow reads, but a separately qualified read-only
-- role should own this function before a real gateway is granted execution.
ALTER FUNCTION bfit_account.customer_native_receipt(uuid,uuid,bigint,text,text,text) OWNER TO bfit_training_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_native_receipt(uuid,uuid,bigint,text,text,text) FROM PUBLIC,anon,authenticated,service_role;

-- qualified source: customer-native-write-gateway-candidate.sql git blob f64d1017d7c2d4472dc6ae99ece44e9c7aeb9667
-- Private workout write executor role candidate. NOT a hosted migration.
-- Only the independently authenticated and semantic-review-qualified server
-- may assume this role through a dedicated restricted login. No browser grant.
CREATE ROLE bfit_customer_native_write_gateway NOLOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOSUPERUSER;
GRANT USAGE ON SCHEMA bfit_account TO bfit_customer_native_write_gateway;
GRANT EXECUTE ON FUNCTION
 bfit_account.customer_link_reviewed_native(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean),
 bfit_account.customer_append_reviewed_native(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean)
 TO bfit_customer_native_write_gateway;
-- No direct table access, receipt, history, enrollment or consent authority.
-- No login/membership, public RPC or deployment configuration here.

-- qualified source: customer-native-receipt-reader-candidate.sql git blob 2d5e753e5029e39016d0292fc4840a8f1fe537e2
-- Private receipt-only recovery boundary, NOT an applied migration.
-- Requires the customer session, first-link and increment candidates.
-- No browser/public API grant, writer membership, or connection credentials.
CREATE ROLE bfit_customer_receipt_reader NOLOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOSUPERUSER;
GRANT bfit_customer_receipt_reader TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_customer_receipt_reader;
CREATE ROLE bfit_customer_receipt_gateway NOLOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOSUPERUSER;
GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_customer_receipt_reader;
GRANT EXECUTE ON FUNCTION bfit_account.customer_session_subject() TO bfit_customer_receipt_reader;
GRANT SELECT(account_id,auth_subject,lifecycle) ON bfit_account.identity TO bfit_customer_receipt_reader;
CREATE POLICY customer_receipt_identity_read ON bfit_account.identity FOR SELECT TO bfit_customer_receipt_reader
 USING (auth_subject=nullif(current_setting('bfit.training_subject',true),'')::uuid
 AND account_id=nullif(current_setting('bfit.training_account',true),'')::uuid);
GRANT SELECT(account_id,revision,generation,digest) ON bfit_training_candidate.head TO bfit_customer_receipt_reader;
GRANT SELECT(account_id,revision,digest,body) ON bfit_training_candidate.anchor TO bfit_customer_receipt_reader;
GRANT SELECT(account_id,revision,intent,fingerprint,digest) ON bfit_training_candidate.initial_receipt TO bfit_customer_receipt_reader;
GRANT SELECT(account_id,revision,intent,base_digest,next_digest,body) ON bfit_training_candidate.event TO bfit_customer_receipt_reader;
DO $policy$
DECLARE tab text;
BEGIN
 FOREACH tab IN ARRAY ARRAY['head','anchor','initial_receipt','event'] LOOP
  EXECUTE format('CREATE POLICY customer_receipt_read ON bfit_training_candidate.%I FOR SELECT TO bfit_customer_receipt_reader USING (account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.auth_subject=nullif(current_setting(''bfit.training_subject'',true),'''')::uuid AND i.lifecycle IN (''active'',''paused'')))',tab,tab);
 END LOOP;
END
$policy$;
-- Same SQL receipt behavior, now with a SELECT-only owner.
ALTER FUNCTION bfit_account.customer_native_receipt(uuid,uuid,bigint,text,text,text) OWNER TO bfit_customer_receipt_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_native_receipt(uuid,uuid,bigint,text,text,text) FROM PUBLIC,anon,authenticated,service_role,bfit_training_writer;

-- Initial upload recovery verifies exact account/request/digest and anchor
-- metadata. Existing initial receipts do not separately retain sourceDigest:
-- this is a commit-receipt lookup, NOT proof of source or semantic validity.
-- An absent or conflicting receipt always HOLDs; no automatic replay.
CREATE FUNCTION bfit_account.customer_initial_native_receipt(p_account uuid,p_request uuid,p_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $receipt$
DECLARE sub uuid; result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR coalesce(p_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('status','receipt-verified','revision',1,'digest',r.digest,'releaseAdmission',false) INTO result
 FROM bfit_training_candidate.initial_receipt r JOIN bfit_training_candidate.anchor a
 ON a.account_id=r.account_id AND a.revision=r.revision
 JOIN bfit_training_candidate.head h ON h.account_id=r.account_id
 JOIN bfit_account.identity i ON i.account_id=r.account_id
 WHERE r.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused')
 AND r.intent='customer-native-link-v1:'||p_request::text AND r.revision=1 AND r.digest=p_digest
 AND r.fingerprint ~ '^[a-f0-9]{64}$' AND a.revision=1 AND a.digest=r.digest
 AND a.body->>'domain'='customer-native-initial-v1' AND a.body->'revision'='1'::jsonb
 AND a.body->>'digest'=r.digest AND jsonb_typeof(a.body->'rows')='array'
 AND h.generation=0 AND h.revision>=1 AND (h.revision>1 OR h.digest=r.digest);
 PERFORM set_config('bfit.training_subject','',true);
 PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$receipt$;
ALTER FUNCTION bfit_account.customer_initial_native_receipt(uuid,uuid,text) OWNER TO bfit_customer_receipt_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_initial_native_receipt(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_account TO bfit_customer_receipt_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_initial_native_receipt(uuid,uuid,text),bfit_account.customer_native_receipt(uuid,uuid,bigint,text,text,text) TO bfit_customer_receipt_gateway;
-- Neither login nor membership is granted here. Never grant these roles to
-- browser, PostgREST authenticator or general API roles. The gateway cannot
-- read raw rows directly, write history, enroll, or change consent.

-- qualified source: customer-native-history-reader-candidate.sql git blob 68caf8f848c38224b818bdebf33204479ef3d2fd
-- Private history read/review candidate, NOT applied. Never a browser RPC.
-- Separate from receipt and write gateways. Does not authorize restoration.
CREATE ROLE bfit_customer_history_reader NOLOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOSUPERUSER;
GRANT bfit_customer_history_reader TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_customer_history_reader;
CREATE ROLE bfit_customer_history_gateway NOLOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOSUPERUSER;
GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_customer_history_reader;
GRANT EXECUTE ON FUNCTION bfit_account.customer_session_subject() TO bfit_customer_history_reader;
GRANT SELECT(account_id,auth_subject,lifecycle) ON bfit_account.identity TO bfit_customer_history_reader;
CREATE POLICY customer_history_identity_read ON bfit_account.identity FOR SELECT TO bfit_customer_history_reader
 USING (auth_subject=nullif(current_setting('bfit.training_subject',true),'')::uuid
 AND account_id=nullif(current_setting('bfit.training_account',true),'')::uuid);
GRANT SELECT(account_id,revision,generation,digest) ON bfit_training_candidate.head TO bfit_customer_history_reader;
GRANT SELECT(account_id,revision,digest,body) ON bfit_training_candidate.anchor TO bfit_customer_history_reader;
GRANT SELECT(account_id,revision,intent,fingerprint,digest) ON bfit_training_candidate.initial_receipt TO bfit_customer_history_reader;
GRANT SELECT(account_id,revision,intent,base_digest,next_digest,fingerprint,body) ON bfit_training_candidate.event TO bfit_customer_history_reader;
DO $policy$
DECLARE tab text;
BEGIN
 FOREACH tab IN ARRAY ARRAY['head','anchor','initial_receipt','event'] LOOP
  EXECUTE format('CREATE POLICY customer_history_read ON bfit_training_candidate.%I FOR SELECT TO bfit_customer_history_reader USING (account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.auth_subject=nullif(current_setting(''bfit.training_subject'',true),'''')::uuid AND i.lifecycle IN (''active'',''paused'')))',tab,tab);
 END LOOP;
END
$policy$;
-- Head-only lookup first, then exact locked snapshot. Return no account identity
-- or session material. Missing/foreign/unsupported history is generic HOLD.
CREATE FUNCTION bfit_account.customer_history_head(p_account uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $head$
DECLARE sub uuid; result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('status','head-verified','revision',h.revision,'generation',h.generation,'digest',h.digest,'releaseAdmission',false) INTO result
 FROM bfit_training_candidate.head h JOIN bfit_account.identity i USING(account_id)
 WHERE h.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused') AND h.generation=0 AND h.revision BETWEEN 1 AND 1025 AND h.digest ~ '^[a-f0-9]{64}$'
 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a WHERE a.account_id=h.account_id AND a.revision=1 AND a.body->>'domain'='customer-native-initial-v1');
 PERFORM set_config('bfit.training_subject','',true);
 PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$head$;
ALTER FUNCTION bfit_account.customer_history_head(uuid) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_history_head(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION bfit_account.customer_history_snapshot(p_account uuid,p_revision bigint,p_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $snapshot$
DECLARE sub uuid; h jsonb; anchors jsonb; events jsonb; receipt jsonb; result jsonb; ac bigint; ec bigint; sz bigint;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 1025 OR coalesce(p_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('revision',revision,'generation',generation,'digest',digest) INTO h
 FROM bfit_training_candidate.head WHERE account_id=p_account AND revision=p_revision AND generation=0 AND digest=p_digest;
 IF h IS NOT NULL THEN
  SELECT count(*),coalesce(sum(octet_length(body::text)),0) INTO ac,sz FROM bfit_training_candidate.anchor WHERE account_id=p_account;
  SELECT count(*),sz+coalesce(sum(octet_length(body::text)),0) INTO ec,sz FROM bfit_training_candidate.event WHERE account_id=p_account;
  -- No truncation. Hold before allocating the aggregate if out of bounds.
  IF ac=1+(p_revision-1)/16 AND ec=p_revision-1 AND sz<=8388608 THEN
   SELECT jsonb_agg(jsonb_build_object('revision',revision,'digest',digest,'body',body) ORDER BY revision) INTO anchors FROM bfit_training_candidate.anchor WHERE account_id=p_account;
   SELECT coalesce(jsonb_agg(jsonb_build_object('revision',revision,'intent',intent,'base_digest',base_digest,'next_digest',next_digest,'fingerprint',fingerprint,'body',body) ORDER BY revision),'[]'::jsonb) INTO events FROM bfit_training_candidate.event WHERE account_id=p_account;
   SELECT jsonb_build_object('revision',revision,'intent',intent,'fingerprint',fingerprint,'digest',digest) INTO receipt FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account AND revision=1;
   IF receipt IS NOT NULL THEN result:=jsonb_build_object('status','snapshot-ready','head',h,'anchors',anchors,'events',events,'initialReceipt',receipt,'releaseAdmission',false);END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);
 PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$snapshot$;
ALTER FUNCTION bfit_account.customer_history_snapshot(uuid,bigint,text) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_history_snapshot(uuid,bigint,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_account TO bfit_customer_history_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_history_head(uuid),bfit_account.customer_history_snapshot(uuid,bigint,text) TO bfit_customer_history_gateway;
-- No login/membership or direct underlying table grants to the gateway.

-- qualified source: customer-native-family-addition-candidate.sql git blob 6b774904261a84bae9b0ed72bcc22a44b7a1992e
-- Private separately reviewed new-program initialization candidate; NOT deployed.
-- Requires existing native write gateway and canonical codec. Shares intent
-- namespace with recurring writes to prevent cross-operation intent reuse.
CREATE FUNCTION bfit_account.customer_add_reviewed_native_family(
 p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_base_revision bigint,p_base_digest text,p_prior_rows text,p_next_rows text,
 p_source_digest text,p_next_digest text,p_explicit boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $append$
DECLARE sub uuid;old_raw text;new_raw text;old_rows jsonb;new_rows jsonb;
 changed_key text;new_blob text;changes bigint;next_rev bigint;
 intent_value text;fp text;body_value jsonb;status_value text;affected bigint;
 hd bfit_training_candidate.head%ROWTYPE;e bfit_training_candidate.event%ROWTYPE;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_explicit IS DISTINCT FROM true
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 9007199254740990
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_base_digest=p_next_digest
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 old_raw:=bfit_account.customer_canonical_native(p_prior_rows);
 new_raw:=bfit_account.customer_canonical_native(p_next_rows);
 IF old_raw IS NULL OR new_raw IS NULL
 OR encode(sha256(convert_to(old_raw,'UTF8')),'hex') IS DISTINCT FROM p_base_digest
 OR encode(sha256(convert_to(new_raw,'UTF8')),'hex') IS DISTINCT FROM p_next_digest THEN RETURN hold;END IF;
 old_rows:=old_raw::jsonb;new_rows:=new_raw::jsonb;
 -- Exactly one new known family, no edits or removals of existing rows.
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(old_rows) x LEFT JOIN jsonb_array_elements(new_rows) y
   ON x->>0=y->>0 WHERE y IS NULL OR x->>1 IS DISTINCT FROM y->>1) THEN RETURN hold;END IF;
 SELECT count(*),min(y->>0),min(y->>1) INTO changes,changed_key,new_blob
 FROM jsonb_array_elements(new_rows) y LEFT JOIN jsonb_array_elements(old_rows) x ON x->>0=y->>0 WHERE x IS NULL;
 IF changes<>1 THEN RETURN hold;END IF;
 next_rev:=p_base_revision+1;intent_value:='customer-native-append-v1:'||p_request::text;
 body_value:=jsonb_build_object('domain','customer-native-family-addition-v1','revision',next_rev,
   'key',changed_key,'newBlobDigest',encode(sha256(convert_to(new_blob,'UTF8')),'hex'),
   'newRaw',new_blob,'sourceDigest',p_source_digest);
 fp:=encode(sha256(convert_to(jsonb_build_array('customer-native-family-addition-v1',p_account,p_request,sub,
 (current_setting('request.jwt.claims',true)::jsonb->>'session_id'),p_identity_revision,p_consent_revision,p_epoch,
 p_base_revision,p_base_digest,p_next_digest,body_value)::text,'UTF8')),'hex');
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision
 AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO hd FROM bfit_training_candidate.head WHERE account_id=p_account;
  SELECT * INTO e FROM bfit_training_candidate.event WHERE account_id=p_account AND intent=intent_value;
  IF e.account_id IS NOT NULL THEN
   IF e.revision=next_rev AND e.base_digest=p_base_digest AND e.next_digest=p_next_digest
   AND e.fingerprint=fp AND e.body=body_value AND hd.generation=0 AND hd.revision>=next_rev THEN status_value:='replay-noop';END IF;
  ELSIF hd.revision=p_base_revision AND hd.generation=0 AND hd.digest=p_base_digest
   AND (p_base_revision=1 OR EXISTS(SELECT 1 FROM bfit_training_candidate.event
    WHERE account_id=p_account AND revision=p_base_revision AND next_digest=p_base_digest
    AND body->>'domain' IN ('customer-native-row-replacement-v1','customer-native-family-addition-v1'))) THEN
   -- Require a customer first-link anchor, never a QA history.
   IF EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1 AND body->>'domain'='customer-native-initial-v1')
      AND (p_base_revision<>1 OR EXISTS(SELECT 1 FROM bfit_training_candidate.anchor
      WHERE account_id=p_account AND revision=1 AND digest=p_base_digest AND body->'rows'=old_rows)) THEN
    INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body)
      VALUES(p_account,next_rev,intent_value,p_base_digest,p_next_digest,fp,body_value);
    IF (next_rev-1)%16=0 THEN
     INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body,event_revision)
       VALUES(p_account,next_rev,p_next_digest,jsonb_build_object('revision',next_rev,'digest',p_next_digest,'rows',new_rows),next_rev);
    END IF;
    UPDATE bfit_training_candidate.head SET revision=next_rev,digest=p_next_digest
      WHERE account_id=p_account AND generation=0 AND revision=p_base_revision AND digest=p_base_digest;
    GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>1 THEN RAISE EXCEPTION 'head changed' USING ERRCODE='40001';END IF;
    status_value:='committed';
   END IF;
  END IF;
  IF status_value IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND revision=next_rev
    AND intent=intent_value AND base_digest=p_base_digest AND next_digest=p_next_digest AND fingerprint=fp AND body=body_value)
    OR NOT EXISTS(SELECT 1 FROM bfit_training_candidate.head WHERE account_id=p_account AND generation=0 AND revision>=next_rev
    AND (revision>next_rev OR digest=p_next_digest))
    OR ((next_rev-1)%16=0 AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.anchor
      WHERE account_id=p_account AND revision=next_rev AND digest=p_next_digest
      AND body=jsonb_build_object('revision',next_rev,'digest',p_next_digest,'rows',new_rows)))
    THEN RAISE EXCEPTION 'increment readback conflict' USING ERRCODE='40001';END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',next_rev,'digest',p_next_digest,'releaseAdmission',false);
END;
$append$;
ALTER FUNCTION bfit_account.customer_add_reviewed_native_family(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean) OWNER TO bfit_training_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_add_reviewed_native_family(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;


GRANT EXECUTE ON FUNCTION bfit_account.customer_add_reviewed_native_family(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean) TO bfit_customer_native_write_gateway;

REVOKE CREATE ON SCHEMA bfit_account FROM bfit_account_enroller;
GRANT bfit_account_enroller TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET FALSE GRANTED BY postgres;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_controller;
GRANT bfit_training_controller TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET FALSE GRANTED BY postgres;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_linker;
GRANT bfit_training_linker TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET FALSE GRANTED BY postgres;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_writer;
GRANT bfit_training_writer TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET FALSE GRANTED BY postgres;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_customer_lookup_owner;
REVOKE bfit_customer_lookup_owner FROM postgres GRANTED BY postgres;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_customer_receipt_reader;
REVOKE bfit_customer_receipt_reader FROM postgres GRANTED BY postgres;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_customer_history_reader;
REVOKE bfit_customer_history_reader FROM postgres GRANTED BY postgres;
DO $owner_postflight$
DECLARE r text;
BEGIN
 FOREACH r IN ARRAY ARRAY['bfit_account_enroller','bfit_training_controller','bfit_training_linker','bfit_training_writer','bfit_customer_lookup_owner','bfit_customer_receipt_reader','bfit_customer_history_reader'] LOOP
 IF pg_has_role('postgres',r,'SET') OR has_schema_privilege(r,'bfit_account','CREATE') THEN RAISE EXCEPTION 'temporary owner privilege remained'; END IF;
 END LOOP;
 FOREACH r IN ARRAY ARRAY['bfit_customer_lookup_owner','bfit_customer_receipt_reader','bfit_customer_history_reader'] LOOP
 IF pg_has_role('postgres',r,'USAGE') OR EXISTS(SELECT 1 FROM pg_auth_members m WHERE m.roleid=(SELECT oid FROM pg_roles WHERE rolname=r) AND m.member='postgres'::regrole AND m.grantor='postgres'::regrole) THEN RAISE EXCEPTION 'temporary new membership remained'; END IF;
 END LOOP;
 FOREACH r IN ARRAY ARRAY['bfit_account_enroller','bfit_training_controller','bfit_training_linker','bfit_training_writer'] LOOP
 IF NOT EXISTS(SELECT 1 FROM pg_auth_members m WHERE m.roleid=(SELECT oid FROM pg_roles WHERE rolname=r) AND m.member='postgres'::regrole AND m.grantor='postgres'::regrole AND m.inherit_option AND NOT m.set_option AND NOT m.admin_option) THEN RAISE EXCEPTION 'original owner membership not restored'; END IF;
 END LOOP;
END;
$owner_postflight$;

DO $postflight$
DECLARE f record; role_name text;
BEGIN
 IF (SELECT count(*) FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled)<>1 THEN RAISE EXCEPTION 'customer gate not dormant'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'bfit_customer_%' AND (rolcanlogin OR rolsuper OR rolbypassrls OR rolinherit OR rolcreaterole OR rolcreatedb OR rolreplication)) THEN RAISE EXCEPTION 'customer role unsafe'; END IF;
 FOR f IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='bfit_account' AND p.proname LIKE 'customer_%' LOOP
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role','authenticator'] LOOP
   IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=role_name) AND has_function_privilege(role_name,f.oid,'EXECUTE') THEN RAISE EXCEPTION 'unexpected API execution grant'; END IF;
  END LOOP;
 END LOOP;
END;
$postflight$;

COMMIT;