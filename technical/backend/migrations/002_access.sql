-- Synthetic local roles only. Migration administrator is not an application role.
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='bfit_fixture_reader') THEN
  CREATE ROLE bfit_fixture_reader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
 END IF;
END $$;
REVOKE ALL ON SCHEMA bfit_synthetic FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA bfit_synthetic FROM PUBLIC;
GRANT USAGE ON SCHEMA bfit_synthetic TO bfit_fixture_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA bfit_synthetic TO bfit_fixture_reader;
CREATE FUNCTION bfit_synthetic.reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'immutable synthetic snapshot'; END;
$$;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['batches','offers','orders','subscriptions','invoices','credit_events','marketing','training','expenses'] LOOP
  EXECUTE format('CREATE TRIGGER immutable_snapshot BEFORE UPDATE OR DELETE OR TRUNCATE ON bfit_synthetic.%I FOR EACH STATEMENT EXECUTE FUNCTION bfit_synthetic.reject_mutation()',t);
 END LOOP;
END $$;
