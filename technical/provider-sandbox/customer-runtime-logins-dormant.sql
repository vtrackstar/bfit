-- Create only dormant runtime principals. NOLOGIN, no passwords.
-- Owner local provisioning will set secrets and enable LOGIN after verification.
BEGIN;
DO $guard$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled) THEN RAISE EXCEPTION 'customer gate must be dormant'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('bfit_customer_control_login','bfit_customer_receipt_login','bfit_customer_history_login','bfit_customer_native_write_login','bfit_customer_state_login')) THEN RAISE EXCEPTION 'runtime role drift'; END IF;
END;
$guard$;
CREATE ROLE bfit_customer_control_login NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT bfit_customer_control_gateway TO bfit_customer_control_login WITH ADMIN FALSE, INHERIT FALSE, SET TRUE;
CREATE ROLE bfit_customer_receipt_login NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT bfit_customer_receipt_gateway TO bfit_customer_receipt_login WITH ADMIN FALSE, INHERIT FALSE, SET TRUE;
CREATE ROLE bfit_customer_history_login NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT bfit_customer_history_gateway TO bfit_customer_history_login WITH ADMIN FALSE, INHERIT FALSE, SET TRUE;
CREATE ROLE bfit_customer_native_write_login NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT bfit_customer_native_write_gateway TO bfit_customer_native_write_login WITH ADMIN FALSE, INHERIT FALSE, SET TRUE;
CREATE ROLE bfit_customer_state_login NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT bfit_customer_state_gateway TO bfit_customer_state_login WITH ADMIN FALSE, INHERIT FALSE, SET TRUE;
DO $verify$
DECLARE pair text[]; login_oid oid; gateway_oid oid;
BEGIN
 FOREACH pair SLICE 1 IN ARRAY ARRAY[ARRAY['bfit_customer_control_login','bfit_customer_control_gateway'],ARRAY['bfit_customer_receipt_login','bfit_customer_receipt_gateway'],ARRAY['bfit_customer_history_login','bfit_customer_history_gateway'],ARRAY['bfit_customer_native_write_login','bfit_customer_native_write_gateway'],ARRAY['bfit_customer_state_login','bfit_customer_state_gateway']] LOOP
  SELECT oid INTO login_oid FROM pg_roles WHERE rolname=pair[1] AND NOT (rolcanlogin OR rolinherit OR rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication);
  SELECT oid INTO gateway_oid FROM pg_roles WHERE rolname=pair[2];
  IF login_oid IS NULL OR gateway_oid IS NULL OR (SELECT count(*) FROM pg_auth_members WHERE member=login_oid)<>1 OR NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=login_oid AND roleid=gateway_oid AND NOT admin_option AND NOT inherit_option AND set_option) THEN RAISE EXCEPTION 'runtime role privilege drift'; END IF;
 END LOOP;
END;
$verify$;
COMMIT;
