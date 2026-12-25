\set ON_ERROR_STOP on
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE ROLE bfit_identity_fixture_reader NOLOGIN;
CREATE ROLE bfit_identity_fixture_owner NOLOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEROLE NOCREATEDB;
CREATE SCHEMA auth;
CREATE SCHEMA bfit_account;
CREATE TABLE auth.users(id uuid PRIMARY KEY,role text,is_anonymous boolean,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,email text);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users,not_after timestamptz);
CREATE TABLE bfit_account.qa_native_subject(subject uuid PRIMARY KEY);
ALTER TABLE bfit_account.qa_native_subject ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.qa_native_subject FORCE ROW LEVEL SECURITY;
CREATE TABLE bfit_account.identity(account_id uuid PRIMARY KEY,auth_subject uuid UNIQUE REFERENCES auth.users,lifecycle text,revision bigint);
CREATE TABLE bfit_account.customer_release_gate(singleton boolean PRIMARY KEY,enabled boolean,owner_pilot_enabled boolean,restricted_trial_enabled boolean,restricted_trial_subject uuid,restricted_trial_account uuid,restricted_trial_expires timestamptz,restricted_trial_approval_digest text);
ALTER TABLE bfit_account.identity ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.identity FORCE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.customer_release_gate ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.customer_release_gate FORCE ROW LEVEL SECURITY;
INSERT INTO auth.users VALUES
 ('11111111-1111-4111-8111-111111111111','authenticated',false,now()-interval '1 day',null,null,'first@example.invalid'),
 ('22222222-2222-4222-8222-222222222222','authenticated',false,now()-interval '1 day',null,null,'second@example.invalid');
INSERT INTO auth.sessions VALUES
 ('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111',null),
 ('55555555-5555-4555-8555-555555555555','22222222-2222-4222-8222-222222222222',null);
INSERT INTO bfit_account.identity VALUES
 ('44444444-4444-4444-8444-444444444444','11111111-1111-4111-8111-111111111111','active',1),
 ('66666666-6666-4666-8666-666666666666','22222222-2222-4222-8222-222222222222','active',2);
INSERT INTO bfit_account.customer_release_gate VALUES(true,false,false,false,null,null,null,null);
\ir identity-inspection-candidate.sql
-- Rehearse the function with a constrained, non-superuser definer, not postgres.
GRANT USAGE ON SCHEMA auth,bfit_account TO bfit_identity_fixture_owner;
GRANT SELECT(id,role,is_anonymous,email_confirmed_at,deleted_at,banned_until,email) ON auth.users TO bfit_identity_fixture_owner;
GRANT SELECT(id,user_id,not_after) ON auth.sessions TO bfit_identity_fixture_owner;
GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_identity_fixture_owner;
GRANT SELECT(singleton,enabled,owner_pilot_enabled,restricted_trial_enabled,restricted_trial_subject,restricted_trial_account,restricted_trial_expires,restricted_trial_approval_digest) ON bfit_account.customer_release_gate TO bfit_identity_fixture_owner;
GRANT SELECT(subject) ON bfit_account.qa_native_subject TO bfit_identity_fixture_owner;
CREATE POLICY fixture_owner_qa_read ON bfit_account.qa_native_subject FOR SELECT TO bfit_identity_fixture_owner USING (true);
CREATE POLICY fixture_owner_identity_read ON bfit_account.identity FOR SELECT TO bfit_identity_fixture_owner USING (true);
CREATE POLICY fixture_owner_gate_read ON bfit_account.customer_release_gate FOR SELECT TO bfit_identity_fixture_owner USING (true);
ALTER FUNCTION bfit_account.connected_identity_inspection(uuid,uuid) OWNER TO bfit_identity_fixture_owner;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='bfit_identity_fixture_owner' AND (rolsuper OR rolbypassrls OR rolcanlogin)) OR has_table_privilege('bfit_identity_fixture_owner','bfit_account.identity','UPDATE') OR has_table_privilege('bfit_identity_fixture_owner','auth.sessions','DELETE') THEN RAISE EXCEPTION 'unsafe owner'; END IF;
END $$;
-- Privilege checks for actual database roles, not simulated authorization.
DO $$
BEGIN
 IF has_function_privilege('anon','bfit_account.connected_identity_inspection(uuid,uuid)','EXECUTE')
 OR has_function_privilege('authenticated','bfit_account.connected_identity_inspection(uuid,uuid)','EXECUTE')
 OR has_function_privilege('service_role','bfit_account.connected_identity_inspection(uuid,uuid)','EXECUTE')
 OR has_function_privilege('bfit_identity_fixture_reader','bfit_account.connected_identity_inspection(uuid,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'unexpected execute'; END IF;
END $$;
GRANT USAGE ON SCHEMA bfit_account TO bfit_identity_fixture_reader;
GRANT EXECUTE ON FUNCTION bfit_account.connected_identity_inspection(uuid,uuid) TO bfit_identity_fixture_reader;
-- Assertion helper is invoker-only; the reader has no table privileges.
CREATE FUNCTION public.assert_identity(p_expected boolean,p_subject uuid DEFAULT '11111111-1111-4111-8111-111111111111',p_session uuid DEFAULT '33333333-3333-4333-8333-333333333333')
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path TO pg_catalog AS $$
DECLARE result jsonb;
BEGIN
 SELECT bfit_account.connected_identity_inspection(p_subject,p_session) INTO result;
 IF (result IS NOT NULL) IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'unexpected result'; END IF;
 IF p_expected AND (result->>'subject' IS DISTINCT FROM p_subject::text OR result->>'sessionId' IS DISTINCT FROM p_session::text OR result->>'restrictedTrial' IS DISTINCT FROM 'true') THEN RAISE EXCEPTION 'incorrect binding'; END IF;
END $$;
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(false);
RESET ROLE;
UPDATE bfit_account.customer_release_gate SET restricted_trial_enabled=true,restricted_trial_subject='11111111-1111-4111-8111-111111111111',restricted_trial_account='44444444-4444-4444-8444-444444444444',restricted_trial_expires=now()+interval '1 hour',restricted_trial_approval_digest=repeat('a',64);
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(true);
SELECT public.assert_identity(false,'22222222-2222-4222-8222-222222222222','55555555-5555-4555-8555-555555555555');
SELECT public.assert_identity(false,'11111111-1111-4111-8111-111111111111','55555555-5555-4555-8555-555555555555');
SELECT public.assert_identity(false,null,null);
DO $$ BEGIN
 BEGIN PERFORM account_id FROM bfit_account.identity; RAISE EXCEPTION 'reader can read table'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE bfit_account.identity SET revision=999; RAISE EXCEPTION 'reader can write table'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
INSERT INTO bfit_account.qa_native_subject VALUES('11111111-1111-4111-8111-111111111111');
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(false);
RESET ROLE;
DELETE FROM bfit_account.qa_native_subject;
UPDATE auth.users SET email='bfit-qa-test@example.com' WHERE id='11111111-1111-4111-8111-111111111111';
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(false);
RESET ROLE;
UPDATE auth.users SET email=null WHERE id='11111111-1111-4111-8111-111111111111';
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(false);
RESET ROLE;
UPDATE auth.users SET email='first@example.invalid' WHERE id='11111111-1111-4111-8111-111111111111';
UPDATE bfit_account.identity SET revision=0 WHERE revision=1;
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(false);
RESET ROLE;
UPDATE bfit_account.identity SET revision=1 WHERE revision=0;
UPDATE bfit_account.identity SET lifecycle='deletion-review' WHERE revision=1;
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(false);
RESET ROLE;
UPDATE bfit_account.identity SET lifecycle='paused' WHERE revision=1;
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(true);
RESET ROLE;
UPDATE auth.users SET email_confirmed_at=null WHERE id='11111111-1111-4111-8111-111111111111';
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(false);
RESET ROLE;
UPDATE auth.users SET email_confirmed_at=now()-interval '1 hour',is_anonymous=true WHERE id='11111111-1111-4111-8111-111111111111';
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(false);
RESET ROLE;
UPDATE auth.users SET is_anonymous=false,banned_until=now()+interval '1 hour' WHERE id='11111111-1111-4111-8111-111111111111';
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(false);
RESET ROLE;
UPDATE auth.users SET banned_until=null WHERE id='11111111-1111-4111-8111-111111111111';
UPDATE auth.sessions SET not_after=now()-interval '1 hour' WHERE id='33333333-3333-4333-8333-333333333333';
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(false);
RESET ROLE;
UPDATE auth.sessions SET not_after=null WHERE id='33333333-3333-4333-8333-333333333333';
UPDATE bfit_account.customer_release_gate SET restricted_trial_expires=now()-interval '1 hour';
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(false);
RESET ROLE;
UPDATE bfit_account.customer_release_gate SET restricted_trial_expires=now()+interval '1 hour', enabled=true;
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(false);
RESET ROLE;
UPDATE bfit_account.customer_release_gate SET enabled=false,owner_pilot_enabled=true;
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(false);
RESET ROLE;
UPDATE bfit_account.customer_release_gate SET owner_pilot_enabled=false,restricted_trial_account='66666666-6666-4666-8666-666666666666';
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(false);
RESET ROLE;
UPDATE bfit_account.customer_release_gate SET restricted_trial_account='44444444-4444-4444-8444-444444444444',restricted_trial_approval_digest='invalid';
SET ROLE bfit_identity_fixture_reader;
SELECT public.assert_identity(false);
RESET ROLE;
SELECT 'PASS restricted identity SQL role isolation, mismatched identities, gate, lifecycle and session checks (disposable PostgreSQL fixture only)' AS evidence;
