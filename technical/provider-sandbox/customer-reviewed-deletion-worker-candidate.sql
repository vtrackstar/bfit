-- Dormant worker access, separated from customer sessions and ordinary gateways.
-- A committed job is the durable database proof; the worker must independently
-- verify provider revocation before calling the transition. No provider calls here.
CREATE ROLE bfit_deletion_worker_executor NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE bfit_deletion_worker_gateway NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT USAGE ON SCHEMA bfit_account,bfit_deletion_job TO bfit_deletion_worker_executor;
GRANT SELECT ON bfit_deletion_job.job TO bfit_deletion_worker_executor;
GRANT UPDATE(state,verified_at) ON bfit_deletion_job.job TO bfit_deletion_worker_executor;
CREATE POLICY worker_job_read ON bfit_deletion_job.job FOR SELECT TO bfit_deletion_worker_executor USING (
 job_id=nullif(current_setting('bfit.deletion_worker_job',true),'')::uuid);
CREATE POLICY worker_job_verify ON bfit_deletion_job.job FOR UPDATE TO bfit_deletion_worker_executor USING (
 job_id=nullif(current_setting('bfit.deletion_worker_job',true),'')::uuid AND state='database-complete')
 WITH CHECK(job_id=nullif(current_setting('bfit.deletion_worker_job',true),'')::uuid AND state='revocation-verified' AND verified_at IS NOT NULL);
CREATE FUNCTION bfit_account.customer_read_reviewed_deletion_job(p_job uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $read$
DECLARE j bfit_deletion_job.job%ROWTYPE;
BEGIN
 IF p_job IS NULL OR coalesce(current_setting('bfit.deletion_worker_job',true),'')<>'' THEN RETURN NULL;END IF;
 PERFORM set_config('bfit.deletion_worker_job',p_job::text,true);
 SELECT * INTO j FROM bfit_deletion_job.job WHERE job_id=p_job;
 PERFORM set_config('bfit.deletion_worker_job','',true);
 IF j.job_id IS NULL THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('jobId',j.job_id,'account',j.account_id,'subject',j.subject,'identityRevision',j.identity_revision,'consentRevision',j.consent_revision,'epoch',j.epoch,'reviewDigest',j.review_digest,'state',j.state);
END;
$read$;
CREATE FUNCTION bfit_account.customer_record_verified_revocation(p_job uuid,p_account uuid,p_subject uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_review_digest text,p_verified boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $verify$
DECLARE j bfit_deletion_job.job%ROWTYPE;
BEGIN
 IF p_job IS NULL OR p_account IS NULL OR p_subject IS NULL OR p_verified IS DISTINCT FROM true
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR coalesce(p_review_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.deletion_worker_job',true),'')<>'' THEN RETURN false;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 PERFORM set_config('bfit.deletion_worker_job',p_job::text,true);
 SELECT * INTO j FROM bfit_deletion_job.job WHERE job_id=p_job;
 IF j.job_id IS NULL OR j.account_id<>p_account OR j.subject<>p_subject OR j.identity_revision<>p_identity_revision OR j.consent_revision<>p_consent_revision OR j.epoch<>p_epoch OR j.review_digest<>p_review_digest THEN
  PERFORM set_config('bfit.deletion_worker_job','',true);RETURN false;
 END IF;
 IF j.state='database-complete' THEN
  UPDATE bfit_deletion_job.job SET state='revocation-verified',verified_at=clock_timestamp() WHERE job_id=p_job AND state='database-complete';
  IF NOT FOUND THEN RAISE EXCEPTION 'revocation transition held' USING ERRCODE='40001';END IF;
 END IF;
 PERFORM set_config('bfit.deletion_worker_job','',true);
 RETURN true;
END;
$verify$;
ALTER FUNCTION bfit_account.customer_read_reviewed_deletion_job(uuid) OWNER TO bfit_deletion_worker_executor;
ALTER FUNCTION bfit_account.customer_record_verified_revocation(uuid,uuid,uuid,bigint,bigint,bigint,text,boolean) OWNER TO bfit_deletion_worker_executor;
REVOKE ALL ON FUNCTION bfit_account.customer_read_reviewed_deletion_job(uuid),bfit_account.customer_record_verified_revocation(uuid,uuid,uuid,bigint,bigint,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_reviewed_deletion_gateway,bfit_customer_control_gateway,bfit_customer_state_gateway,bfit_customer_history_gateway,bfit_partition_write_gateway;
GRANT USAGE ON SCHEMA bfit_account TO bfit_deletion_worker_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_read_reviewed_deletion_job(uuid),bfit_account.customer_record_verified_revocation(uuid,uuid,uuid,bigint,bigint,bigint,text,boolean) TO bfit_deletion_worker_gateway;
-- No LOGIN or memberships. Independent provider proof must be verified by
-- trusted worker, not supplied as a boolean by an HTTP caller. No erasure claim.
