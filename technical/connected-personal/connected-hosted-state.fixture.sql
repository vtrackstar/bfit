-- Disposable PostgreSQL only. Reconstructed existing state table columns,
-- constraints, RLS and ACLs from read-only hosted catalog. No migration.
\set ON_ERROR_STOP on
CREATE ROLE bfit_customer_state_gateway NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE bfit_customer_state_login LOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD 'disposable_state_fixture_only';
GRANT bfit_customer_state_gateway TO bfit_customer_state_login WITH INHERIT FALSE;
CREATE SCHEMA bfit_customer_state;
CREATE TABLE bfit_customer_state.credential(ref text NOT NULL,account uuid NOT NULL,subject uuid NOT NULL,session uuid NOT NULL,generation bigint NOT NULL,issued_at bigint NOT NULL,expires_at bigint NOT NULL,local_until bigint NOT NULL,state text NOT NULL,nonce bytea,ciphertext bytea);
CREATE TABLE bfit_customer_state.confirmation(token_hash text NOT NULL,binding_hash text NOT NULL,session_hash text NOT NULL,issued bigint NOT NULL,expires bigint NOT NULL);
CREATE TABLE bfit_customer_state.pkce_flow(state_hash text NOT NULL,browser_hash text NOT NULL,kind text NOT NULL,created bigint NOT NULL,expires bigint NOT NULL);
ALTER TABLE bfit_customer_state.confirmation ADD CONSTRAINT confirmation_binding_hash_check CHECK ((binding_hash ~ '^[a-f0-9]{64}$'::text));
ALTER TABLE bfit_customer_state.confirmation ADD CONSTRAINT confirmation_check CHECK (((expires > issued) AND ((expires - issued) <= 120)));
ALTER TABLE bfit_customer_state.confirmation ADD CONSTRAINT confirmation_issued_check CHECK ((issued >= 0));
ALTER TABLE bfit_customer_state.confirmation ADD CONSTRAINT confirmation_pkey PRIMARY KEY (token_hash);
ALTER TABLE bfit_customer_state.confirmation ADD CONSTRAINT confirmation_session_hash_check CHECK ((session_hash ~ '^[a-f0-9]{64}$'::text));
ALTER TABLE bfit_customer_state.confirmation ADD CONSTRAINT confirmation_token_hash_check CHECK ((token_hash ~ '^[a-f0-9]{64}$'::text));
ALTER TABLE bfit_customer_state.credential ADD CONSTRAINT credential_check CHECK (((account <> subject) AND (expires_at > issued_at) AND ((expires_at - issued_at) <= 3600) AND (local_until > issued_at)));
ALTER TABLE bfit_customer_state.credential ADD CONSTRAINT credential_check1 CHECK ((((state = 'retired'::text) AND (nonce IS NULL) AND (ciphertext IS NULL)) OR ((state = ANY (ARRAY['ready'::text, 'pending'::text])) AND (nonce IS NOT NULL) AND (octet_length(nonce) = 12) AND (ciphertext IS NOT NULL) AND ((octet_length(ciphertext) >= 17) AND (octet_length(ciphertext) <= 9000)))));
ALTER TABLE bfit_customer_state.credential ADD CONSTRAINT credential_generation_check CHECK (((generation >= 0) AND (generation <= '9007199254740990'::bigint)));
ALTER TABLE bfit_customer_state.credential ADD CONSTRAINT credential_issued_at_check CHECK ((issued_at >= 0));
ALTER TABLE bfit_customer_state.credential ADD CONSTRAINT credential_pkey PRIMARY KEY (ref);
ALTER TABLE bfit_customer_state.credential ADD CONSTRAINT credential_ref_check CHECK ((ref ~ '^[a-f0-9]{64}$'::text));
ALTER TABLE bfit_customer_state.credential ADD CONSTRAINT credential_state_check CHECK ((state = ANY (ARRAY['ready'::text, 'pending'::text, 'retired'::text])));
ALTER TABLE bfit_customer_state.credential ADD CONSTRAINT credential_subject_session_key UNIQUE (subject, session);
ALTER TABLE bfit_customer_state.pkce_flow ADD CONSTRAINT pkce_flow_browser_hash_check CHECK ((browser_hash ~ '^[a-f0-9]{64}$'::text));
ALTER TABLE bfit_customer_state.pkce_flow ADD CONSTRAINT pkce_flow_browser_hash_key UNIQUE (browser_hash);
ALTER TABLE bfit_customer_state.pkce_flow ADD CONSTRAINT pkce_flow_check CHECK (((expires > created) AND ((expires - created) <= 300000)));
ALTER TABLE bfit_customer_state.pkce_flow ADD CONSTRAINT pkce_flow_created_check CHECK ((created >= 0));
ALTER TABLE bfit_customer_state.pkce_flow ADD CONSTRAINT pkce_flow_kind_check CHECK ((kind = ANY (ARRAY['established-sign-in'::text, 'first-enrollment'::text])));
ALTER TABLE bfit_customer_state.pkce_flow ADD CONSTRAINT pkce_flow_pkey PRIMARY KEY (state_hash);
ALTER TABLE bfit_customer_state.pkce_flow ADD CONSTRAINT pkce_flow_state_hash_check CHECK ((state_hash ~ '^[a-f0-9]{64}$'::text));
ALTER TABLE bfit_customer_state.credential ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_customer_state.credential FORCE ROW LEVEL SECURITY;
CREATE POLICY private_state_access ON bfit_customer_state.credential FOR ALL TO bfit_customer_state_gateway USING (true) WITH CHECK (true);
ALTER TABLE bfit_customer_state.confirmation ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_customer_state.confirmation FORCE ROW LEVEL SECURITY;
CREATE POLICY private_state_access ON bfit_customer_state.confirmation FOR ALL TO bfit_customer_state_gateway USING (true) WITH CHECK (true);
ALTER TABLE bfit_customer_state.pkce_flow ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_customer_state.pkce_flow FORCE ROW LEVEL SECURITY;
CREATE POLICY private_state_access ON bfit_customer_state.pkce_flow FOR ALL TO bfit_customer_state_gateway USING (true) WITH CHECK (true);
GRANT USAGE ON SCHEMA bfit_customer_state TO bfit_customer_state_gateway;
GRANT SELECT,INSERT ON bfit_customer_state.credential TO bfit_customer_state_gateway;
GRANT UPDATE(ciphertext,expires_at,generation,issued_at,nonce,state) ON bfit_customer_state.credential TO bfit_customer_state_gateway;
GRANT SELECT,INSERT,DELETE ON bfit_customer_state.confirmation,bfit_customer_state.pkce_flow TO bfit_customer_state_gateway;
DO $$ BEGIN
 IF has_table_privilege('bfit_customer_state_login','bfit_customer_state.credential','SELECT')
 OR has_table_privilege('bfit_customer_state_gateway','bfit_customer_state.credential','DELETE')
 OR has_column_privilege('bfit_customer_state_gateway','bfit_customer_state.credential','account','UPDATE')
 OR has_table_privilege('authenticated','bfit_customer_state.credential','SELECT')
 THEN RAISE EXCEPTION 'unexpected state privilege';END IF;
END $$;
SELECT 'PASS existing state schema, constrained role ACLs and forced RLS';
