-- Private control-plane executor candidate. NOT a migration or public RPC.
-- Apply only inside rollback qualification. A future trusted provider gateway
-- must establish verified JWT claims and an isolated transaction before assuming
-- this role. No login, membership, browser grants, or native writer authority.
CREATE ROLE bfit_customer_control_gateway NOLOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOSUPERUSER;
GRANT USAGE ON SCHEMA bfit_account TO bfit_customer_control_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_enroll(boolean),
 bfit_account.customer_consent_control(uuid,text,bigint,bigint,bigint,boolean)
 TO bfit_customer_control_gateway;
-- This grant deliberately excludes session resolver, canonical codec, native
-- first-link/append/receipt, all underlying relations, and customer release gate.
-- Never grant this role to authenticated, anon, service_role or authenticator.
