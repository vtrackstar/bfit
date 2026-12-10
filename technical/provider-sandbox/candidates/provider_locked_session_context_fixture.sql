-- Local PG17 fixture only. Models exact catalog columns of existing QA
-- provider auth/session/identity/consent/head. Never apply as a migration.
-- Keys and IDs are synthetic, and no actual provider data is read.
CREATE ROLE bfit_fixture_provider_owner NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE bfit_fixture_provider_entry NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE SCHEMA bfit_provider_context_fixture AUTHORIZATION bfit_fixture_provider_owner;
REVOKE ALL ON SCHEMA bfit_provider_context_fixture FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_provider_context_fixture TO bfit_fixture_provider_entry;
GRANT USAGE ON SCHEMA bfit_key_rotation_fixture TO bfit_fixture_provider_owner;
GRANT EXECUTE ON FUNCTION bfit_key_rotation_fixture.check_key(text,jsonb,jsonb,bigint) TO bfit_fixture_provider_owner;
-- Provider-shaped tables are fixture-owned, not actual auth schema grants.
SET LOCAL ROLE bfit_fixture_provider_owner;
CREATE TABLE bfit_provider_context_fixture.users(id uuid PRIMARY KEY,role varchar,email varchar,email_confirmed_at timestamptz,banned_until timestamptz,deleted_at timestamptz,is_anonymous boolean NOT NULL);
CREATE TABLE bfit_provider_context_fixture.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES bfit_provider_context_fixture.users,not_after timestamptz);
CREATE TABLE bfit_provider_context_fixture.qa_native_subject(subject uuid PRIMARY KEY REFERENCES bfit_provider_context_fixture.users);
CREATE TABLE bfit_provider_context_fixture.identity(account_id uuid PRIMARY KEY,auth_subject uuid NOT NULL UNIQUE REFERENCES bfit_provider_context_fixture.users,lifecycle text NOT NULL,revision bigint NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TABLE bfit_provider_context_fixture.consent(account_id uuid PRIMARY KEY REFERENCES bfit_provider_context_fixture.identity,enabled boolean NOT NULL,revision bigint NOT NULL,epoch bigint NOT NULL);
CREATE TABLE bfit_provider_context_fixture.head(account_id uuid PRIMARY KEY REFERENCES bfit_provider_context_fixture.identity,revision bigint NOT NULL,generation bigint NOT NULL,digest text NOT NULL);
CREATE TABLE bfit_provider_context_fixture.validator_state(singleton boolean PRIMARY KEY CHECK(singleton),seal text NOT NULL CHECK(seal ~ '^[0-9a-f]{64}$'));
-- Entry receives only a signed write ticket. It cannot supply raw subject,
-- session, claims, key, clock, or trusted state. This is NOT a deployed RPC.
CREATE FUNCTION bfit_provider_context_fixture.check_context(p_ticket jsonb,p_account uuid,p_intent text,p_revision bigint,p_candidate_digest text,p_scope text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE e jsonb; v text; u bfit_provider_context_fixture.users%ROWTYPE; s bfit_provider_context_fixture.sessions%ROWTYPE; i bfit_provider_context_fixture.identity%ROWTYPE; c bfit_provider_context_fixture.consent%ROWTYPE; h bfit_provider_context_fixture.head%ROWTYPE; observed jsonb; started bigint; moment bigint;
BEGIN
 IF p_account IS NULL OR p_intent IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 15 OR p_candidate_digest IS NULL OR p_candidate_digest !~ '^[0-9a-f]{64}$' OR p_scope IS NULL THEN RETURN false; END IF;
 started:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 IF NOT bfit_key_rotation_fixture.check_key('append',p_ticket,p_ticket->'ticket'->'envelope',started) THEN RETURN false; END IF;
 e:=p_ticket->'ticket'->'envelope';
 IF e->>'account' IS DISTINCT FROM p_account::text OR e->>'intent' IS DISTINCT FROM p_intent OR e->>'expectedRevision' IS DISTINCT FROM p_revision::text OR e->>'candidateDigest' IS DISTINCT FROM p_candidate_digest OR e->>'scope' IS DISTINCT FROM p_scope THEN RETURN false; END IF;
 SELECT seal INTO v FROM bfit_provider_context_fixture.validator_state WHERE singleton FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 -- Match the existing provider lock order: eligible subject and session
 -- before account advisory lock, then independently reconstruct state.
 SELECT * INTO u FROM bfit_provider_context_fixture.users WHERE id=(e->>'subject')::uuid FOR SHARE;
 IF NOT FOUND OR u.email IS DISTINCT FROM 'bfit-qa-test@example.com' OR u.role IS DISTINCT FROM 'authenticated' OR u.is_anonymous IS DISTINCT FROM false OR u.email_confirmed_at IS NULL OR u.deleted_at IS NOT NULL OR (u.banned_until IS NOT NULL AND u.banned_until>clock_timestamp()) THEN RETURN false; END IF;
 SELECT * INTO s FROM bfit_provider_context_fixture.sessions WHERE id=(e->>'session')::uuid AND user_id=u.id FOR SHARE;
 IF NOT FOUND OR (s.not_after IS NOT NULL AND s.not_after<=clock_timestamp()) THEN RETURN false; END IF;
 PERFORM 1 FROM bfit_provider_context_fixture.qa_native_subject WHERE subject=u.id FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 SELECT * INTO i FROM bfit_provider_context_fixture.identity WHERE account_id=p_account AND auth_subject=u.id FOR SHARE;
 IF NOT FOUND OR i.lifecycle<>'active' THEN RETURN false; END IF;
 SELECT * INTO c FROM bfit_provider_context_fixture.consent WHERE account_id=p_account FOR SHARE;
 IF NOT FOUND OR NOT c.enabled THEN RETURN false; END IF;
 SELECT * INTO h FROM bfit_provider_context_fixture.head WHERE account_id=p_account FOR SHARE;
 IF NOT FOUND OR h.generation<>0 OR h.revision<>p_revision THEN RETURN false; END IF;
 moment:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 IF moment<started OR (s.not_after IS NOT NULL AND s.not_after<=clock_timestamp()) THEN RETURN false; END IF;
 observed:=jsonb_build_object('subject',u.id::text,'session',s.id::text,'account',i.account_id::text,'intent',p_intent,'expectedRevision',h.revision,'baseDigest',h.digest,'candidateDigest',p_candidate_digest,'scope',p_scope,'identityRevision',i.revision,'consentRevision',c.revision,'epoch',c.epoch,'validatorSeal',v,'issuedAt',e->'issuedAt','expiresAt',e->'expiresAt');
 RETURN bfit_key_rotation_fixture.check_key('append',p_ticket,observed,moment);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN false;
END;
$$;
REVOKE ALL ON FUNCTION bfit_provider_context_fixture.check_context(jsonb,uuid,text,bigint,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_provider_context_fixture.check_context(jsonb,uuid,text,bigint,text,text) TO bfit_fixture_provider_entry;
RESET ROLE;
