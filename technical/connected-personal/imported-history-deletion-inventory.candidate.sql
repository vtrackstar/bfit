-- Disposable imported-history deletion inventory. Count-only, no erasure
-- authority. The existing durable deletion job and review gate are required.
BEGIN;
GRANT SELECT(account_id) ON bfit_training_candidate.imported_history_batch TO bfit_scoped_deletion_inventory_owner;
GRANT SELECT(account_id,subject) ON bfit_training_candidate.imported_history_fixture_grant TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY imported_deletion_inventory ON bfit_training_candidate.imported_history_batch FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=imported_history_batch.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
CREATE POLICY imported_deletion_inventory ON bfit_training_candidate.imported_history_fixture_grant FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=imported_history_fixture_grant.account_id AND i.auth_subject=imported_history_fixture_grant.subject AND i.lifecycle='deletion-review'));
CREATE FUNCTION bfit_account.inspect_imported_history_deletion(p_job uuid,p_approval text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE j record; checkpoint jsonb; batches bigint; grants bigint; hold constant jsonb:='{"status":"review-required","deletionAuthorized":false,"releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_deletion_review_worker' OR p_job IS NULL OR p_approval IS NULL OR p_approval!~'^[a-f0-9]{64}$' THEN RETURN hold;END IF;
 -- Existing review obtains the shared account lock and checks the current
 -- job, identity, revocation, approval, session and trial gate.
 checkpoint:=bfit_account.inspect_deletion_review_job(p_job,p_approval);
 IF checkpoint->>'status' IS DISTINCT FROM 'deletion-review-checkpoint' OR checkpoint->>'jobId' IS DISTINCT FROM p_job::text THEN RETURN hold;END IF;
 PERFORM set_config('bfit.deletion_worker_job',p_job::text,true);
 SELECT job_id,account_id,subject,identity_revision INTO j FROM bfit_account.deletion_review_job WHERE job_id=p_job;
 IF j.job_id IS NULL THEN PERFORM set_config('bfit.deletion_worker_job','',true);RETURN hold;END IF;
 PERFORM set_config('bfit.training_account',j.account_id::text,true);PERFORM set_config('bfit.training_subject',j.subject::text,true);
 SELECT count(account_id) INTO batches FROM bfit_training_candidate.imported_history_batch WHERE account_id=j.account_id;
 SELECT count(account_id) INTO grants FROM bfit_training_candidate.imported_history_fixture_grant WHERE account_id=j.account_id AND subject=j.subject;
 PERFORM set_config('bfit.training_account','',true);PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.deletion_worker_job','',true);
 IF bfit_account.inspect_deletion_review_job(p_job,p_approval) IS DISTINCT FROM checkpoint THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status','imported-history-deletion-inventory-reviewed','jobId',j.job_id,'identityRevision',j.identity_revision,'counts',jsonb_build_object('importedHistoryBatches',batches,'importedHistoryFixtureGrants',grants),'sessionClearAtObservation',checkpoint->'sessionClearAtObservation','providerInventoryComplete',false,'deletionAuthorized',false,'releaseAdmission',false);
END $fn$;
ALTER FUNCTION bfit_account.inspect_imported_history_deletion(uuid,text) OWNER TO bfit_scoped_deletion_inventory_owner;
REVOKE ALL ON FUNCTION bfit_account.inspect_imported_history_deletion(uuid,text) FROM PUBLIC,anon,authenticated,service_role,bfit_customer_control_gateway,bfit_customer_native_write_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.inspect_imported_history_deletion(uuid,text) TO bfit_deletion_review_worker;
COMMIT;
