-- Disposable real Auth integration only. Existing function bodies, owner names,
-- selected live RLS policy expressions and column ACLs captured read-only.
-- Synthetic schema/release gate. NEVER apply to a hosted database.
\set ON_ERROR_STOP on
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE ROLE bfit_customer_control_gateway NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE bfit_customer_control_login LOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD 'disposable_control_fixture_only';
GRANT bfit_customer_control_gateway TO bfit_customer_control_login WITH INHERIT FALSE;
CREATE ROLE bfit_account_enroller NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE bfit_training_controller NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE bfit_customer_lookup_owner NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE SCHEMA bfit_account;
CREATE SCHEMA bfit_training_candidate;
CREATE TABLE bfit_account.identity(account_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),auth_subject uuid NOT NULL UNIQUE REFERENCES auth.users(id),lifecycle text NOT NULL DEFAULT 'active' CHECK(lifecycle IN ('active','paused','deletion-review')),revision bigint NOT NULL DEFAULT 1 CHECK(revision>=1),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE bfit_training_candidate.consent(account_id uuid PRIMARY KEY REFERENCES bfit_account.identity(account_id),enabled boolean NOT NULL DEFAULT false,revision bigint NOT NULL,epoch bigint NOT NULL);
CREATE TABLE bfit_account.qa_native_subject(subject uuid PRIMARY KEY);
CREATE TABLE bfit_account.customer_release_gate(singleton boolean PRIMARY KEY CHECK(singleton),enabled boolean NOT NULL,owner_pilot_enabled boolean NOT NULL,owner_pilot_subject uuid,restricted_trial_enabled boolean NOT NULL,restricted_trial_subject uuid,restricted_trial_account uuid,restricted_trial_expires timestamptz,restricted_trial_approval_digest text);
INSERT INTO bfit_account.customer_release_gate(singleton,enabled,owner_pilot_enabled,restricted_trial_enabled) VALUES(true,false,false,false);
ALTER TABLE bfit_account.identity ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.identity FORCE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.consent ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.consent FORCE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.qa_native_subject ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.qa_native_subject FORCE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.customer_release_gate ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.customer_release_gate FORCE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION auth.jwt()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  select 
    coalesce(
        nullif(current_setting('request.jwt.claim', true), ''),
        nullif(current_setting('request.jwt.claims', true), '')
    )::jsonb
$function$
;
CREATE OR REPLACE FUNCTION auth.uid()
 RETURNS uuid
 LANGUAGE sql
 STABLE
AS $function$
  select 
  coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$function$
;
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

CREATE OR REPLACE FUNCTION bfit_account.customer_enroll(p_explicit boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE sub uuid; aid uuid; life text; rev bigint; consent jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_explicit IS DISTINCT FROM true OR coalesce(current_setting('bfit.enrollment_subject',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR bfit_account.customer_trial_scope_matches(sub,NULL) THEN RETURN hold;END IF;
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
$function$
;
CREATE POLICY controller_identity_read ON bfit_account.identity FOR SELECT TO bfit_training_controller USING (((auth_subject = ( SELECT (NULLIF(current_setting('bfit.training_subject'::text, true), ''::text))::uuid AS "nullif")) AND (account_id = ( SELECT (NULLIF(current_setting('bfit.training_account'::text, true), ''::text))::uuid AS "nullif"))));
CREATE POLICY controller_identity_update ON bfit_account.identity FOR UPDATE TO bfit_training_controller USING (((auth_subject = ( SELECT (NULLIF(current_setting('bfit.training_subject'::text, true), ''::text))::uuid AS "nullif")) AND (account_id = ( SELECT (NULLIF(current_setting('bfit.training_account'::text, true), ''::text))::uuid AS "nullif")))) WITH CHECK (((auth_subject = ( SELECT (NULLIF(current_setting('bfit.training_subject'::text, true), ''::text))::uuid AS "nullif")) AND (account_id = ( SELECT (NULLIF(current_setting('bfit.training_account'::text, true), ''::text))::uuid AS "nullif"))));
CREATE POLICY customer_lookup_identity_read ON bfit_account.identity FOR SELECT TO bfit_customer_lookup_owner USING ((auth_subject = (NULLIF(current_setting('bfit.enrollment_subject'::text, true), ''::text))::uuid));
CREATE POLICY enrollment_insert ON bfit_account.identity FOR INSERT TO bfit_account_enroller WITH CHECK (((auth_subject = ( SELECT (NULLIF(current_setting('bfit.enrollment_subject'::text, true), ''::text))::uuid AS "nullif")) AND (lifecycle = 'active'::text) AND (revision = 1)));
CREATE POLICY enrollment_read ON bfit_account.identity FOR SELECT TO bfit_account_enroller USING ((auth_subject = ( SELECT (NULLIF(current_setting('bfit.enrollment_subject'::text, true), ''::text))::uuid AS "nullif")));
CREATE POLICY controller_consent_initialize ON bfit_training_candidate.consent FOR INSERT TO bfit_training_controller WITH CHECK (((account_id = ( SELECT (NULLIF(current_setting('bfit.training_account'::text, true), ''::text))::uuid AS "nullif")) AND (enabled IS FALSE) AND (revision = 0) AND (epoch = 1) AND (EXISTS ( SELECT 1
   FROM bfit_account.identity i
  WHERE ((i.account_id = ( SELECT (NULLIF(current_setting('bfit.training_account'::text, true), ''::text))::uuid AS "nullif")) AND (i.auth_subject = ( SELECT (NULLIF(current_setting('bfit.training_subject'::text, true), ''::text))::uuid AS "nullif")) AND (i.lifecycle = 'active'::text) AND (i.revision = 1))))));
CREATE POLICY controller_consent_read ON bfit_training_candidate.consent FOR SELECT TO bfit_training_controller USING (((account_id = ( SELECT (NULLIF(current_setting('bfit.training_account'::text, true), ''::text))::uuid AS "nullif")) AND (EXISTS ( SELECT 1
   FROM bfit_account.identity i
  WHERE ((i.account_id = ( SELECT (NULLIF(current_setting('bfit.training_account'::text, true), ''::text))::uuid AS "nullif")) AND (i.auth_subject = ( SELECT (NULLIF(current_setting('bfit.training_subject'::text, true), ''::text))::uuid AS "nullif")))))));
CREATE POLICY controller_consent_update ON bfit_training_candidate.consent FOR UPDATE TO bfit_training_controller USING (((account_id = ( SELECT (NULLIF(current_setting('bfit.training_account'::text, true), ''::text))::uuid AS "nullif")) AND (EXISTS ( SELECT 1
   FROM bfit_account.identity i
  WHERE ((i.account_id = ( SELECT (NULLIF(current_setting('bfit.training_account'::text, true), ''::text))::uuid AS "nullif")) AND (i.auth_subject = ( SELECT (NULLIF(current_setting('bfit.training_subject'::text, true), ''::text))::uuid AS "nullif"))))))) WITH CHECK (((account_id = ( SELECT (NULLIF(current_setting('bfit.training_account'::text, true), ''::text))::uuid AS "nullif")) AND (EXISTS ( SELECT 1
   FROM bfit_account.identity i
  WHERE ((i.account_id = ( SELECT (NULLIF(current_setting('bfit.training_account'::text, true), ''::text))::uuid AS "nullif")) AND (i.auth_subject = ( SELECT (NULLIF(current_setting('bfit.training_subject'::text, true), ''::text))::uuid AS "nullif")))))));
GRANT USAGE ON SCHEMA bfit_account TO bfit_customer_control_gateway,bfit_account_enroller,bfit_training_controller,bfit_customer_lookup_owner;
GRANT USAGE ON SCHEMA bfit_training_candidate TO bfit_training_controller;
GRANT SELECT(account_id,auth_subject,lifecycle,revision),INSERT(auth_subject) ON bfit_account.identity TO bfit_account_enroller;
GRANT SELECT(account_id,auth_subject,lifecycle) ON bfit_account.identity TO bfit_customer_lookup_owner;
GRANT SELECT(account_id,auth_subject,lifecycle,revision),UPDATE(lifecycle,revision) ON bfit_account.identity TO bfit_training_controller;
GRANT SELECT(account_id,enabled,revision,epoch),INSERT(account_id,enabled,revision,epoch),UPDATE(enabled,revision,epoch) ON bfit_training_candidate.consent TO bfit_training_controller;
REVOKE ALL ON FUNCTION bfit_account.customer_enroll(boolean),bfit_account.customer_trial_scope_matches(uuid,uuid),bfit_account.customer_session_subject(),bfit_account.customer_public_release_enabled(),bfit_account.customer_own_account(),bfit_account.customer_consent_control(uuid,text,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
ALTER FUNCTION bfit_account.customer_enroll(boolean) OWNER TO bfit_account_enroller;
ALTER FUNCTION bfit_account.customer_own_account() OWNER TO bfit_customer_lookup_owner;
ALTER FUNCTION bfit_account.customer_consent_control(uuid,text,bigint,bigint,bigint,boolean) OWNER TO bfit_training_controller;
GRANT EXECUTE ON FUNCTION bfit_account.customer_session_subject() TO bfit_account_enroller,bfit_customer_lookup_owner,bfit_training_controller;
GRANT EXECUTE ON FUNCTION bfit_account.customer_trial_scope_matches(uuid,uuid) TO bfit_account_enroller,bfit_training_controller;
GRANT EXECUTE ON FUNCTION bfit_account.customer_public_release_enabled() TO bfit_training_controller,bfit_customer_control_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_consent_control(uuid,text,bigint,bigint,bigint,boolean) TO bfit_account_enroller,bfit_customer_control_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_enroll(boolean),bfit_account.customer_own_account() TO bfit_customer_control_gateway;
-- The previously qualified narrow predicate candidate is installed in THIS fixture only.
\ir control-lane-scope-grant.candidate.sql
DO $$ BEGIN
 IF has_function_privilege('authenticated','bfit_account.customer_enroll(boolean)','EXECUTE')
 OR has_function_privilege('bfit_customer_control_login','bfit_account.customer_enroll(boolean)','EXECUTE')
 OR NOT has_function_privilege('bfit_customer_control_gateway','bfit_account.customer_enroll(boolean)','EXECUTE')
 OR has_column_privilege('bfit_customer_control_gateway','bfit_account.identity','auth_subject','SELECT')
 OR has_column_privilege('bfit_account_enroller','bfit_account.identity','lifecycle','UPDATE')
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('bfit_account_enroller','bfit_training_controller','bfit_customer_lookup_owner') AND (rolsuper OR rolbypassrls OR rolcanlogin))
 THEN RAISE EXCEPTION 'unsafe enrollment role';END IF;
END $$;
SELECT 'PASS disposable enrollment schema with non-bypass function owners and forced RLS';
