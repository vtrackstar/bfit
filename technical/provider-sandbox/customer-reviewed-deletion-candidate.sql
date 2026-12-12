-- Dormant atomic orchestration; no runtime grants, no provider erasure claim.
-- Install after partition purge, credential retirement, and issuance fence.
CREATE ROLE bfit_reviewed_deletion_executor NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT USAGE ON SCHEMA bfit_account TO bfit_reviewed_deletion_executor;
GRANT EXECUTE ON FUNCTION bfit_account.customer_retire_reviewed_credentials(uuid,uuid,bigint,bigint,bigint,boolean),
 bfit_account.customer_purge_reviewed_training(uuid,uuid,bigint,bigint,bigint,boolean) TO bfit_reviewed_deletion_executor;
CREATE FUNCTION bfit_account.customer_complete_reviewed_deletion(p_account uuid,p_subject uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_reviewed boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $complete$
DECLARE retired jsonb;purged jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 -- The existing restricted functions independently verify session, identity,
 -- exact control revisions, lifecycle and explicit review under the same lock.
 -- A nested block makes a denial after retirement undo all prior changes.
 BEGIN
  retired:=bfit_account.customer_retire_reviewed_credentials(p_account,p_subject,p_identity_revision,p_consent_revision,p_epoch,p_reviewed);
  IF retired IS DISTINCT FROM '{"status":"credentials-retired","providerRevoked":false,"releaseAdmission":false}'::jsonb THEN
   RAISE EXCEPTION 'reviewed deletion held' USING ERRCODE='PBF01';
  END IF;
  purged:=bfit_account.customer_purge_reviewed_training(p_account,p_subject,p_identity_revision,p_consent_revision,p_epoch,p_reviewed);
  IF purged IS DISTINCT FROM '{"status":"training-data-purged","identityRetained":true,"providerErasureComplete":false,"releaseAdmission":false}'::jsonb THEN
   RAISE EXCEPTION 'reviewed deletion held' USING ERRCODE='PBF01';
  END IF;
 EXCEPTION WHEN SQLSTATE 'PBF01' THEN RETURN hold;
 END;
 RETURN '{"status":"reviewed-database-deletion-complete","trainingDataPurged":true,"credentialsRetired":true,"identityRetained":true,"providerRevoked":false,"providerErasureComplete":false,"releaseAdmission":false}'::jsonb;
END;
$complete$;
ALTER FUNCTION bfit_account.customer_complete_reviewed_deletion(uuid,uuid,bigint,bigint,bigint,boolean) OWNER TO bfit_reviewed_deletion_executor;
REVOKE ALL ON FUNCTION bfit_account.customer_complete_reviewed_deletion(uuid,uuid,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_state_gateway,bfit_customer_native_write_gateway,bfit_customer_history_gateway,bfit_customer_receipt_gateway,bfit_partition_write_gateway,bfit_partition_migration_gateway,bfit_customer_control_gateway;
