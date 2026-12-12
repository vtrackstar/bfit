-- Dormant gateway for the durable operation only. No login or memberships.
CREATE ROLE bfit_deletion_job_gateway NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT USAGE ON SCHEMA bfit_account TO bfit_deletion_job_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_complete_reviewed_deletion_job(uuid,uuid,uuid,bigint,bigint,bigint,text,boolean) TO bfit_deletion_job_gateway;
DO $verify$
BEGIN
 IF has_function_privilege('bfit_deletion_job_gateway','bfit_account.customer_complete_reviewed_deletion(uuid,uuid,bigint,bigint,bigint,boolean)','EXECUTE')
 OR has_function_privilege('bfit_deletion_job_gateway','bfit_account.customer_purge_reviewed_training(uuid,uuid,bigint,bigint,bigint,boolean)','EXECUTE')
 OR has_function_privilege('bfit_deletion_job_gateway','bfit_account.customer_retire_reviewed_credentials(uuid,uuid,bigint,bigint,bigint,boolean)','EXECUTE')
 OR has_table_privilege('bfit_deletion_job_gateway','bfit_deletion_job.job','SELECT,INSERT,UPDATE,DELETE')
 OR has_any_column_privilege('bfit_deletion_job_gateway','bfit_deletion_job.job','SELECT,INSERT,UPDATE,REFERENCES')
 THEN RAISE EXCEPTION 'deletion job gateway privilege drift';END IF;
END;
$verify$;
