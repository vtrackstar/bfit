-- Private workout write executor role candidate. NOT a hosted migration.
-- Only the independently authenticated and semantic-review-qualified server
-- may assume this role through a dedicated restricted login. No browser grant.
CREATE ROLE bfit_customer_native_write_gateway NOLOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOSUPERUSER;
GRANT USAGE ON SCHEMA bfit_account TO bfit_customer_native_write_gateway;
GRANT EXECUTE ON FUNCTION
 bfit_account.customer_link_reviewed_native(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean),
 bfit_account.customer_append_reviewed_native(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean)
 TO bfit_customer_native_write_gateway;
-- No direct table access, receipt, history, enrollment or consent authority.
-- No login/membership, public RPC or deployment configuration here.
