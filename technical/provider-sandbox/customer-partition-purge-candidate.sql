-- Dormant, separately reviewed training-data purge; not account/provider erasure.
-- Keep the existing deletion-review identity and disabled consent as a fence.
-- No gateway grant here. Only a disposable fixture may grant execution.
CREATE ROLE bfit_partition_purger NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_partition_purger;
GRANT EXECUTE ON FUNCTION bfit_account.customer_session_subject() TO bfit_partition_purger;
GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_partition_purger;
GRANT SELECT ON bfit_training_candidate.consent TO bfit_partition_purger;
CREATE POLICY purge_identity_read ON bfit_account.identity FOR SELECT TO bfit_partition_purger USING (
 account_id=nullif(current_setting('bfit.training_account',true),'')::uuid AND auth_subject=nullif(current_setting('bfit.training_subject',true),'')::uuid AND lifecycle='deletion-review');
CREATE POLICY purge_consent_read ON bfit_training_candidate.consent FOR SELECT TO bfit_partition_purger USING (
 account_id=nullif(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=consent.account_id AND i.lifecycle='deletion-review'));
DO $policies$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['partition_entry_index','partition_manifest_page','partition_manifest','partition_page','initial_receipt','anchor','event','head'] LOOP
  EXECUTE format('GRANT SELECT,DELETE ON bfit_training_candidate.%I TO bfit_partition_purger',t);
  EXECUTE format('CREATE POLICY purge_read ON bfit_training_candidate.%I FOR SELECT TO bfit_partition_purger USING (account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.lifecycle=''deletion-review''))',t,t);
  EXECUTE format('CREATE POLICY purge_delete ON bfit_training_candidate.%I FOR DELETE TO bfit_partition_purger USING (account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.lifecycle=''deletion-review''))',t,t);
 END LOOP;
END;
$policies$;
CREATE FUNCTION bfit_account.customer_purge_reviewed_training(p_account uuid,p_subject uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_reviewed boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $purge$
DECLARE t text;remaining boolean;sub uuid;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_subject IS NULL OR p_account=p_subject OR p_reviewed IS DISTINCT FROM true
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 -- Require the current authenticated subject, in addition to private review.
 sub:=bfit_account.customer_session_subject();
 IF sub IS DISTINCT FROM p_subject THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='deletion-review'
 AND i.revision=p_identity_revision AND c.enabled IS FALSE AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);RETURN hold;
 END IF;
 -- Foreign-key order is deliberate. All current and historical copies are
 -- removed in the same transaction; no backup or device erasure is implied.
 FOREACH t IN ARRAY ARRAY['partition_entry_index','partition_manifest_page','partition_manifest','partition_page','initial_receipt','anchor','event','head'] LOOP
  EXECUTE format('DELETE FROM bfit_training_candidate.%I WHERE account_id=$1',t) USING p_account;
 END LOOP;
 FOREACH t IN ARRAY ARRAY['partition_entry_index','partition_manifest_page','partition_manifest','partition_page','initial_receipt','anchor','event','head'] LOOP
  EXECUTE format('SELECT EXISTS(SELECT 1 FROM bfit_training_candidate.%I WHERE account_id=$1)',t) INTO remaining USING p_account;
  IF remaining THEN RAISE EXCEPTION 'training purge incomplete' USING ERRCODE='40001';END IF;
 END LOOP;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN '{"status":"training-data-purged","identityRetained":true,"providerErasureComplete":false,"releaseAdmission":false}'::jsonb;
END;
$purge$;
ALTER FUNCTION bfit_account.customer_purge_reviewed_training(uuid,uuid,bigint,bigint,bigint,boolean) OWNER TO bfit_partition_purger;
REVOKE ALL ON FUNCTION bfit_account.customer_purge_reviewed_training(uuid,uuid,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_native_write_gateway,bfit_customer_history_gateway,bfit_customer_receipt_gateway,bfit_partition_write_gateway,bfit_partition_migration_gateway;
