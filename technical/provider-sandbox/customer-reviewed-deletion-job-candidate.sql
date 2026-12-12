-- Dormant durable completion record. No provider calls or public grants.
-- A private reviewed operation must atomically purge and create this record.
CREATE SCHEMA bfit_deletion_job;
REVOKE ALL ON SCHEMA bfit_deletion_job FROM PUBLIC,anon,authenticated,service_role,authenticator;
CREATE TABLE bfit_deletion_job.job(
 job_id uuid PRIMARY KEY, account_id uuid NOT NULL UNIQUE, subject uuid NOT NULL,
 identity_revision bigint NOT NULL CHECK(identity_revision>=1),
 consent_revision bigint NOT NULL CHECK(consent_revision>=0),
 epoch bigint NOT NULL CHECK(epoch>=1),
 review_digest text NOT NULL CHECK(review_digest ~ '^[a-f0-9]{64}$'),
 state text NOT NULL DEFAULT 'database-complete' CHECK(state IN ('database-complete','revocation-verified')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 verified_at timestamptz,
 CHECK(account_id<>subject),
 CHECK((state='database-complete' AND verified_at IS NULL) OR (state='revocation-verified' AND verified_at IS NOT NULL))
);
ALTER TABLE bfit_deletion_job.job ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_deletion_job.job FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_deletion_job.job FROM PUBLIC,anon,authenticated,service_role,authenticator;
GRANT USAGE ON SCHEMA bfit_deletion_job TO bfit_reviewed_deletion_executor;
GRANT SELECT,INSERT ON bfit_deletion_job.job TO bfit_reviewed_deletion_executor;
CREATE POLICY reviewed_job_read ON bfit_deletion_job.job FOR SELECT TO bfit_reviewed_deletion_executor USING (
 account_id=nullif(current_setting('bfit.deletion_job_account',true),'')::uuid AND subject=nullif(current_setting('bfit.deletion_job_subject',true),'')::uuid);
CREATE POLICY reviewed_job_insert ON bfit_deletion_job.job FOR INSERT TO bfit_reviewed_deletion_executor WITH CHECK (
 account_id=nullif(current_setting('bfit.deletion_job_account',true),'')::uuid AND subject=nullif(current_setting('bfit.deletion_job_subject',true),'')::uuid AND state='database-complete' AND verified_at IS NULL);
CREATE FUNCTION bfit_account.customer_complete_reviewed_deletion_job(p_job uuid,p_account uuid,p_subject uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_review_digest text,p_reviewed boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $job$
DECLARE prior bfit_deletion_job.job%ROWTYPE; result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_job IS NULL OR p_account IS NULL OR p_subject IS NULL OR p_account=p_subject OR p_reviewed IS DISTINCT FROM true
 OR p_identity_revision IS NULL OR p_identity_revision<1 OR p_consent_revision IS NULL OR p_consent_revision<0 OR p_epoch IS NULL OR p_epoch<1
 OR coalesce(p_review_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.deletion_job_account',true),'')<>'' OR coalesce(current_setting('bfit.deletion_job_subject',true),'')<>'' THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 -- The subordinate operation independently checks authenticated subject,
 -- current lifecycle, consent epoch and exact revisions, even on retries.
 BEGIN
  result:=bfit_account.customer_complete_reviewed_deletion(p_account,p_subject,p_identity_revision,p_consent_revision,p_epoch,p_reviewed);
  IF result IS DISTINCT FROM '{"status":"reviewed-database-deletion-complete","trainingDataPurged":true,"credentialsRetired":true,"identityRetained":true,"providerRevoked":false,"providerErasureComplete":false,"releaseAdmission":false}'::jsonb THEN RAISE EXCEPTION 'deletion held' USING ERRCODE='PBF01';END IF;
  PERFORM set_config('bfit.deletion_job_account',p_account::text,true);
  PERFORM set_config('bfit.deletion_job_subject',p_subject::text,true);
  SELECT * INTO prior FROM bfit_deletion_job.job WHERE account_id=p_account;
  IF FOUND THEN
   IF prior.job_id<>p_job OR prior.subject<>p_subject OR prior.identity_revision<>p_identity_revision OR prior.consent_revision<>p_consent_revision OR prior.epoch<>p_epoch OR prior.review_digest<>p_review_digest THEN RAISE EXCEPTION 'deletion binding changed' USING ERRCODE='PBF01';END IF;
  ELSE
   INSERT INTO bfit_deletion_job.job(job_id,account_id,subject,identity_revision,consent_revision,epoch,review_digest) VALUES(p_job,p_account,p_subject,p_identity_revision,p_consent_revision,p_epoch,p_review_digest);
  END IF;
  PERFORM set_config('bfit.deletion_job_account','',true);
  PERFORM set_config('bfit.deletion_job_subject','',true);
 EXCEPTION WHEN SQLSTATE 'PBF01' OR unique_violation THEN RETURN hold;
 END;
 RETURN jsonb_build_object('status','reviewed-deletion-job-committed','jobId',p_job,'databaseComplete',true,'providerErasureComplete',false,'releaseAdmission',false);
END;
$job$;
ALTER FUNCTION bfit_account.customer_complete_reviewed_deletion_job(uuid,uuid,uuid,bigint,bigint,bigint,text,boolean) OWNER TO bfit_reviewed_deletion_executor;
REVOKE ALL ON FUNCTION bfit_account.customer_complete_reviewed_deletion_job(uuid,uuid,uuid,bigint,bigint,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_reviewed_deletion_gateway,bfit_customer_control_gateway,bfit_customer_state_gateway,bfit_customer_history_gateway,bfit_partition_write_gateway;
-- No provider worker access yet; separate proof reader and verified transition
-- must be qualified. No retention deadline assumed for identity tombstones.
