-- Private durable server state in the existing hosted database. No browser
-- access, no login passwords, no customer activation. Encrypted credential
-- envelopes only; opaque flow/confirmation values stored as hashes.
BEGIN;
DO $guard$
BEGIN
 IF to_regnamespace('bfit_customer_state') IS NOT NULL OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='bfit_customer_state_gateway') THEN RAISE EXCEPTION 'state schema already exists'; END IF;
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled) THEN RAISE EXCEPTION 'customer gate must be dormant'; END IF;
END;
$guard$;
CREATE ROLE bfit_customer_state_gateway NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE SCHEMA bfit_customer_state;
REVOKE ALL ON SCHEMA bfit_customer_state FROM PUBLIC,anon,authenticated,service_role,authenticator;
CREATE TABLE bfit_customer_state.confirmation(
 token_hash text PRIMARY KEY CHECK(token_hash ~ '^[a-f0-9]{64}$'),
 binding_hash text NOT NULL CHECK(binding_hash ~ '^[a-f0-9]{64}$'),
 session_hash text NOT NULL CHECK(session_hash ~ '^[a-f0-9]{64}$'),
 issued bigint NOT NULL CHECK(issued>=0),
 expires bigint NOT NULL CHECK(expires>issued AND expires-issued<=120)
);
CREATE INDEX ON bfit_customer_state.confirmation(expires);
CREATE INDEX ON bfit_customer_state.confirmation(session_hash);
CREATE TABLE bfit_customer_state.pkce_flow(
 state_hash text PRIMARY KEY CHECK(state_hash ~ '^[a-f0-9]{64}$'),
 browser_hash text UNIQUE NOT NULL CHECK(browser_hash ~ '^[a-f0-9]{64}$'),
 kind text NOT NULL CHECK(kind IN ('established-sign-in','first-enrollment')),
 created bigint NOT NULL CHECK(created>=0),
 expires bigint NOT NULL CHECK(expires>created AND expires-created<=300000)
);
CREATE INDEX ON bfit_customer_state.pkce_flow(expires);
CREATE TABLE bfit_customer_state.credential(
 ref text PRIMARY KEY CHECK(ref ~ '^[a-f0-9]{64}$'),
 account uuid NOT NULL, subject uuid NOT NULL, session uuid NOT NULL,
 generation bigint NOT NULL CHECK(generation BETWEEN 0 AND 9007199254740990),
 issued_at bigint NOT NULL CHECK(issued_at>=0), expires_at bigint NOT NULL,
 local_until bigint NOT NULL,
 state text NOT NULL CHECK(state IN ('ready','pending','retired')),
 nonce bytea, ciphertext bytea,
 UNIQUE(subject,session),
 CHECK(account<>subject AND expires_at>issued_at AND expires_at-issued_at<=3600 AND local_until>issued_at),
 CHECK((state='retired' AND nonce IS NULL AND ciphertext IS NULL) OR
 (state IN ('ready','pending') AND nonce IS NOT NULL AND octet_length(nonce)=12 AND ciphertext IS NOT NULL AND octet_length(ciphertext) BETWEEN 17 AND 9000))
);
CREATE INDEX ON bfit_customer_state.credential(local_until);
DO $policies$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['confirmation','pkce_flow','credential'] LOOP
  EXECUTE format('ALTER TABLE bfit_customer_state.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE bfit_customer_state.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON bfit_customer_state.%I FROM PUBLIC,anon,authenticated,service_role,authenticator',t);
  EXECUTE format('CREATE POLICY private_state_access ON bfit_customer_state.%I FOR ALL TO bfit_customer_state_gateway USING (true) WITH CHECK (true)',t);
 END LOOP;
END;
$policies$;
GRANT USAGE ON SCHEMA bfit_customer_state TO bfit_customer_state_gateway;
GRANT SELECT,INSERT,DELETE ON bfit_customer_state.confirmation,bfit_customer_state.pkce_flow TO bfit_customer_state_gateway;
GRANT SELECT,INSERT,UPDATE(generation,issued_at,expires_at,state,nonce,ciphertext) ON bfit_customer_state.credential TO bfit_customer_state_gateway;
-- No DELETE on credentials: retired reference tombstones must survive.
DO $verify$
DECLARE r record; role_name text;
BEGIN
 FOR r IN SELECT oid FROM pg_class WHERE relnamespace='bfit_customer_state'::regnamespace AND relkind='r' LOOP
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role','authenticator'] LOOP
   IF has_table_privilege(role_name,r.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(role_name,r.oid,'SELECT,INSERT,UPDATE,REFERENCES') THEN RAISE EXCEPTION 'unexpected public state grant'; END IF;
  END LOOP;
 END LOOP;
 IF has_table_privilege('bfit_customer_state_gateway','bfit_customer_state.credential','DELETE,TRUNCATE') THEN RAISE EXCEPTION 'credential tombstone privilege drift'; END IF;
END;
$verify$;
COMMIT;
