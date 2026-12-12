-- Separate dormant gateway for the reviewed deletion operation only.
-- No LOGIN, membership or provider credentials; never apply automatically.
CREATE ROLE bfit_reviewed_deletion_gateway NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT USAGE ON SCHEMA bfit_account TO bfit_reviewed_deletion_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_complete_reviewed_deletion(uuid,uuid,bigint,bigint,bigint,boolean) TO bfit_reviewed_deletion_gateway;
DO $verify$
BEGIN
 IF has_function_privilege('bfit_reviewed_deletion_gateway','bfit_account.customer_retire_reviewed_credentials(uuid,uuid,bigint,bigint,bigint,boolean)','EXECUTE')
 OR has_function_privilege('bfit_reviewed_deletion_gateway','bfit_account.customer_purge_reviewed_training(uuid,uuid,bigint,bigint,bigint,boolean)','EXECUTE')
 OR has_table_privilege('bfit_reviewed_deletion_gateway','bfit_account.identity','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('bfit_reviewed_deletion_gateway','bfit_training_candidate.head','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('bfit_reviewed_deletion_gateway','bfit_customer_state.credential','SELECT,INSERT,UPDATE,DELETE')
 THEN RAISE EXCEPTION 'reviewed deletion gateway privilege drift';END IF;
END;
$verify$;
