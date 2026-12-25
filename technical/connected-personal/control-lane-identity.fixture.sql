-- Disposable only, following identity-inspection.fixture.sql. Read-only captured
-- hosted function definitions with synthetic issuer; disposable definer ownership.
\set ON_ERROR_STOP on
CREATE ROLE bfit_customer_control_gateway NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE bfit_customer_control_login LOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT bfit_customer_control_gateway TO bfit_customer_control_login WITH INHERIT FALSE;
CREATE SCHEMA bfit_training_candidate;
CREATE TABLE bfit_training_candidate.consent(account_id uuid PRIMARY KEY,enabled boolean,revision bigint,epoch bigint);
ALTER TABLE bfit_account.customer_release_gate ADD COLUMN owner_pilot_subject uuid;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claims',true),'')::jsonb $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT (auth.jwt()->>'sub')::uuid $$;
UPDATE bfit_account.identity SET lifecycle='active',revision=1 WHERE auth_subject='11111111-1111-4111-8111-111111111111';
UPDATE auth.users SET email='first@example.invalid',is_anonymous=false,banned_until=null,deleted_at=null,email_confirmed_at=now()-interval '1 hour' WHERE id='11111111-1111-4111-8111-111111111111';
UPDATE bfit_account.customer_release_gate SET enabled=false,owner_pilot_enabled=false,restricted_trial_enabled=true,restricted_trial_subject='11111111-1111-4111-8111-111111111111',restricted_trial_account='44444444-4444-4444-8444-444444444444',restricted_trial_expires=now()+interval '1 hour',restricted_trial_approval_digest=repeat('a',64);
INSERT INTO bfit_training_candidate.consent VALUES('44444444-4444-4444-8444-444444444444',false,0,1);
CREATE OR REPLACE FUNCTION bfit_account.customer_consent_control(p_account uuid, p_operation text, p_identity_revision bigint, p_consent_revision bigint, p_epoch bigint, p_explicit boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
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
 IF bfit_account.customer_trial_scope_matches(sub,NULL) THEN
  IF NOT bfit_account.customer_trial_scope_matches(sub,p_account) OR p_operation NOT IN ('inspect','enable-sync','pause','resume','request-deletion') THEN RETURN hold; END IF;
 ELSIF p_operation NOT IN ('inspect','initialize') AND bfit_account.customer_public_release_enabled() IS DISTINCT FROM true THEN RETURN hold; END IF;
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
$function$
;
CREATE OR REPLACE FUNCTION bfit_account.customer_own_account()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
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
$function$
;
CREATE OR REPLACE FUNCTION bfit_account.customer_public_release_enabled()
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$ SELECT coalesce((SELECT enabled FROM bfit_account.customer_release_gate WHERE singleton),false) $function$
;
CREATE OR REPLACE FUNCTION bfit_account.customer_session_subject()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE claims jsonb; sub uuid; sid uuid; t bigint; issued bigint; expires bigint; admitted boolean; pilot_enabled boolean; pilot_subject uuid;
BEGIN
    SELECT enabled,owner_pilot_enabled,owner_pilot_subject INTO admitted,pilot_enabled,pilot_subject FROM bfit_account.customer_release_gate
      WHERE singleton FOR SHARE;
    claims:=auth.jwt(); sub:=auth.uid();
    IF admitted IS DISTINCT FROM true AND NOT (pilot_enabled IS TRUE AND pilot_subject IS NOT NULL AND sub IS NOT NULL AND sub=pilot_subject AND session_user='bfit_customer_control_login') AND NOT bfit_account.customer_trial_scope_matches(sub,NULL) THEN RETURN NULL; END IF;
    IF sub IS NULL OR jsonb_typeof(claims) IS DISTINCT FROM 'object'
       OR claims->>'sub' IS DISTINCT FROM sub::text
       OR claims->>'role' IS DISTINCT FROM 'authenticated'
       OR claims->>'aud' IS DISTINCT FROM 'authenticated'
       OR claims->>'iss' IS DISTINCT FROM 'https://fictional.supabase.co/auth/v1'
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
    IF admitted IS DISTINCT FROM true AND NOT (pilot_enabled IS TRUE AND pilot_subject IS NOT NULL AND sub IS NOT NULL AND sub=pilot_subject AND session_user='bfit_customer_control_login') AND NOT bfit_account.customer_trial_scope_matches(sub,NULL) THEN RETURN NULL; END IF;
    RETURN sub;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL;
END;
$function$
;
CREATE OR REPLACE FUNCTION bfit_account.customer_trial_scope_matches(p_subject uuid, p_account uuid)
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT coalesce((
  SELECT NOT g.enabled AND NOT g.owner_pilot_enabled AND g.restricted_trial_enabled
   AND p_subject IS NOT NULL AND g.restricted_trial_subject=p_subject
   AND (p_account IS NULL OR p_account=g.restricted_trial_account)
   AND g.restricted_trial_approval_digest=nullif(current_setting('bfit.restricted_trial_approval',true),'')
   AND g.restricted_trial_expires>clock_timestamp()
   AND g.restricted_trial_expires<=clock_timestamp()+interval '24 hours'
   AND session_user IN ('bfit_customer_control_login','bfit_customer_native_write_login','bfit_customer_history_login','bfit_customer_receipt_login')
   AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=g.restricted_trial_account AND i.auth_subject=p_subject)
  FROM bfit_account.customer_release_gate g WHERE singleton
 ),false)
$function$
;
REVOKE ALL ON FUNCTION bfit_account.customer_trial_scope_matches(uuid,uuid),bfit_account.customer_session_subject(),bfit_account.customer_public_release_enabled(),bfit_account.customer_own_account(),bfit_account.customer_consent_control(uuid,text,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_account TO bfit_customer_control_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_own_account(),bfit_account.customer_consent_control(uuid,text,bigint,bigint,bigint,boolean) TO bfit_customer_control_gateway;
DO $$ BEGIN
 IF has_function_privilege('bfit_customer_control_gateway','bfit_account.customer_trial_scope_matches(uuid,uuid)','EXECUTE') THEN RAISE EXCEPTION 'unexpected prior grant';END IF;
END $$;
\ir control-lane-scope-grant.candidate.sql
DO $$ BEGIN
 IF NOT has_function_privilege('bfit_customer_control_gateway','bfit_account.customer_trial_scope_matches(uuid,uuid)','EXECUTE')
 OR has_function_privilege('bfit_customer_control_login','bfit_account.customer_trial_scope_matches(uuid,uuid)','EXECUTE')
 OR has_function_privilege('authenticated','bfit_account.customer_trial_scope_matches(uuid,uuid)','EXECUTE')
 OR has_function_privilege('anon','bfit_account.customer_trial_scope_matches(uuid,uuid)','EXECUTE')
 OR has_function_privilege('service_role','bfit_account.customer_trial_scope_matches(uuid,uuid)','EXECUTE')
 OR has_column_privilege('bfit_customer_control_gateway','bfit_account.qa_native_subject','subject','SELECT')
 OR has_column_privilege('bfit_customer_control_gateway','auth.users','id','SELECT')
 OR has_column_privilege('bfit_customer_control_gateway','bfit_account.identity','account_id','SELECT')
 OR has_function_privilege('bfit_customer_control_gateway','bfit_account.customer_session_subject()','EXECUTE')
 THEN RAISE EXCEPTION 'unexpected privilege';END IF;
END $$;
CREATE FUNCTION public.assert_control(p_expected boolean,p_digest text DEFAULT repeat('a',64),p_session uuid DEFAULT '33333333-3333-4333-8333-333333333333')
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path TO pg_catalog AS $$
DECLARE c jsonb;a jsonb;s jsonb;admitted boolean;
BEGIN
 c:=jsonb_build_object('sub','11111111-1111-4111-8111-111111111111','session_id',p_session,'iss','https://fictional.supabase.co/auth/v1','aud','authenticated','role','authenticated','is_anonymous',false,'iat',floor(extract(epoch from clock_timestamp()))::bigint-1,'exp',floor(extract(epoch from clock_timestamp()))::bigint+240);
 PERFORM set_config('request.jwt.claims',c::text,true);
 PERFORM set_config('bfit.restricted_trial_approval',p_digest,true);
 admitted:=bfit_account.customer_trial_scope_matches((c->>'sub')::uuid,NULL);
 IF admitted THEN
  a:=bfit_account.customer_own_account();
  IF a->>'status'='own-account-verified' THEN
   admitted:=bfit_account.customer_trial_scope_matches((c->>'sub')::uuid,(a->>'accountId')::uuid);
   IF admitted THEN
    s:=bfit_account.customer_consent_control((a->>'accountId')::uuid,'inspect',NULL,NULL,NULL,false);
    admitted:=s->>'status'='account-state' AND s->>'releaseAdmission'='false' AND s->>'uploadAuthorized'='false' AND bfit_account.customer_trial_scope_matches((c->>'sub')::uuid,(a->>'accountId')::uuid);
   END IF;
  ELSE admitted:=false;END IF;
 END IF;
 IF admitted IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'unexpected control admission';END IF;
 PERFORM set_config('request.jwt.claims','',true);PERFORM set_config('bfit.restricted_trial_approval','',true);
END $$;
SET SESSION AUTHORIZATION bfit_customer_control_login;
BEGIN;
SET LOCAL ROLE bfit_customer_control_gateway;
SELECT public.assert_control(true);
SELECT public.assert_control(false,repeat('b',64));
SELECT public.assert_control(false,repeat('a',64),'55555555-5555-4555-8555-555555555555');
COMMIT;
RESET SESSION AUTHORIZATION;
INSERT INTO bfit_account.qa_native_subject VALUES('11111111-1111-4111-8111-111111111111');
SET SESSION AUTHORIZATION bfit_customer_control_login;
BEGIN;
SET LOCAL ROLE bfit_customer_control_gateway;
SELECT public.assert_control(false);
COMMIT;
RESET SESSION AUTHORIZATION;
DELETE FROM bfit_account.qa_native_subject;
UPDATE auth.users SET email='bfit-qa-test@example.com' WHERE id='11111111-1111-4111-8111-111111111111';
SET SESSION AUTHORIZATION bfit_customer_control_login;
BEGIN;
SET LOCAL ROLE bfit_customer_control_gateway;
SELECT public.assert_control(false);
COMMIT;
RESET SESSION AUTHORIZATION;
UPDATE auth.users SET email='first@example.invalid' WHERE id='11111111-1111-4111-8111-111111111111';
UPDATE bfit_account.customer_release_gate SET enabled=true;
SET SESSION AUTHORIZATION bfit_customer_control_login;
BEGIN;
SET LOCAL ROLE bfit_customer_control_gateway;
SELECT public.assert_control(false);
COMMIT;
RESET SESSION AUTHORIZATION;
UPDATE bfit_account.customer_release_gate SET enabled=false,restricted_trial_expires=now()-interval '1 second';
SET SESSION AUTHORIZATION bfit_customer_control_login;
BEGIN;
SET LOCAL ROLE bfit_customer_control_gateway;
SELECT public.assert_control(false);
COMMIT;
RESET SESSION AUTHORIZATION;
SELECT 'PASS existing control-lane SQL and restricted predicate grant; QA exclusion without direct registry privileges' AS evidence;
