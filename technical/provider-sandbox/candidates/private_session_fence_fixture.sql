-- CI-only private server session fence; no hosted auth schema, migration,
-- user data or write authority. The fixture owner owns only these tables.
CREATE ROLE bfit_fixture_session_owner NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE bfit_fixture_service_entry NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE SCHEMA bfit_private_fence_fixture AUTHORIZATION bfit_fixture_session_owner;
REVOKE ALL ON SCHEMA bfit_private_fence_fixture FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_private_fence_fixture TO bfit_fixture_service_entry;
GRANT USAGE ON SCHEMA bfit_admission_fixture,extensions TO bfit_fixture_session_owner;
GRANT EXECUTE ON FUNCTION bfit_admission_fixture.verify_ticket(bytea,jsonb,jsonb,bigint) TO bfit_fixture_session_owner;
SET LOCAL ROLE bfit_fixture_session_owner;
CREATE TABLE bfit_private_fence_fixture.key_slot(singleton boolean PRIMARY KEY CHECK(singleton), material bytea NOT NULL CHECK(octet_length(material)=32), seal text NOT NULL CHECK(seal ~ '^[0-9a-f]{64}$'));
CREATE TABLE bfit_private_fence_fixture.subject_state(subject uuid PRIMARY KEY, confirmed boolean NOT NULL, anonymous boolean NOT NULL, deleted boolean NOT NULL, banned_until bigint, role_name text NOT NULL);
CREATE TABLE bfit_private_fence_fixture.session_state(session_id uuid PRIMARY KEY, subject uuid NOT NULL REFERENCES bfit_private_fence_fixture.subject_state, not_after bigint);
CREATE TABLE bfit_private_fence_fixture.account_state(account_id uuid PRIMARY KEY, subject uuid NOT NULL UNIQUE REFERENCES bfit_private_fence_fixture.subject_state, lifecycle text NOT NULL, identity_revision bigint NOT NULL, consent_enabled boolean NOT NULL, consent_revision bigint NOT NULL, epoch bigint NOT NULL, generation bigint NOT NULL, revision bigint NOT NULL, digest text NOT NULL);
-- No caller-provided key, subject or session parameters. The immutable signed
-- envelope is verified before its subject/session identifiers are dereferenced.
-- Fixture time is injected solely to exercise expiry; live implementation
-- must use server clock and a freshly verified bearer, not this fixture.
CREATE FUNCTION bfit_private_fence_fixture.check_session(p_ticket jsonb,p_account uuid,p_intent text,p_revision bigint,p_candidate_digest text,p_scope text,p_now bigint) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE e jsonb; k bfit_private_fence_fixture.key_slot%ROWTYPE; u bfit_private_fence_fixture.subject_state%ROWTYPE; s bfit_private_fence_fixture.session_state%ROWTYPE; a bfit_private_fence_fixture.account_state%ROWTYPE; observed jsonb;
BEGIN
 IF session_user IS NULL OR p_now IS NULL OR p_account IS NULL OR p_intent IS NULL OR p_revision NOT BETWEEN 1 AND 15 OR p_candidate_digest !~ '^[0-9a-f]{64}$' OR p_scope IS NULL THEN RETURN false; END IF;
 SELECT * INTO k FROM bfit_private_fence_fixture.key_slot WHERE singleton FOR SHARE;
 IF NOT FOUND OR NOT bfit_admission_fixture.verify_ticket(k.material,p_ticket,p_ticket->'envelope',p_now) THEN RETURN false; END IF;
 e:=p_ticket->'envelope';
 IF e->>'account' IS DISTINCT FROM p_account::text OR e->>'intent' IS DISTINCT FROM p_intent OR e->>'expectedRevision' IS DISTINCT FROM p_revision::text OR e->>'candidateDigest' IS DISTINCT FROM p_candidate_digest OR e->>'scope' IS DISTINCT FROM p_scope THEN RETURN false; END IF;
 -- Mirror the existing hosted session-before-account ordering. Lock all
 -- relevant session/user rows through the caller's transaction.
 SELECT * INTO u FROM bfit_private_fence_fixture.subject_state WHERE subject=(e->>'subject')::uuid FOR SHARE;
 IF NOT FOUND OR NOT u.confirmed OR u.anonymous OR u.deleted OR u.role_name<>'authenticated' OR (u.banned_until IS NOT NULL AND u.banned_until>p_now) THEN RETURN false; END IF;
 SELECT * INTO s FROM bfit_private_fence_fixture.session_state WHERE session_id=(e->>'session')::uuid AND subject=u.subject FOR SHARE;
 IF NOT FOUND OR (s.not_after IS NOT NULL AND s.not_after<=p_now) THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 SELECT * INTO a FROM bfit_private_fence_fixture.account_state WHERE account_id=p_account AND subject=u.subject FOR SHARE;
 IF NOT FOUND OR a.lifecycle<>'active' OR NOT a.consent_enabled OR a.generation<>0 OR a.revision<>p_revision THEN RETURN false; END IF;
 observed:=jsonb_build_object('subject',u.subject::text,'session',s.session_id::text,'account',a.account_id::text,'intent',p_intent,'expectedRevision',a.revision,'baseDigest',a.digest,'candidateDigest',p_candidate_digest,'scope',p_scope,'identityRevision',a.identity_revision,'consentRevision',a.consent_revision,'epoch',a.epoch,'validatorSeal',k.seal,'issuedAt',e->'issuedAt','expiresAt',e->'expiresAt');
 RETURN bfit_admission_fixture.verify_ticket(k.material,p_ticket,observed,p_now);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN false;
END;
$$;
REVOKE ALL ON FUNCTION bfit_private_fence_fixture.check_session(jsonb,uuid,text,bigint,text,text,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_private_fence_fixture.check_session(jsonb,uuid,text,bigint,text,text,bigint) TO bfit_fixture_service_entry;
RESET ROLE;
