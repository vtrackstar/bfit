-- Disposable PostgreSQL qualification only; not an approved migration.
-- One QA allowlist entry. Write shutdown must not remove privacy access.
CREATE ROLE bfit_fixture_mixed_gate_owner NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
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
