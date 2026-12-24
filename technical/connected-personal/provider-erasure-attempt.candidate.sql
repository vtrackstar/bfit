-- Disposable qualification candidate only. Do not apply to a hosted project.
-- The trusted permit issuer and independent provider verification are not
-- implemented by this schema; fixture postgres seeds approved test permits.
BEGIN;
CREATE SCHEMA bfit_provider_erasure_candidate;
REVOKE ALL ON SCHEMA bfit_provider_erasure_candidate FROM PUBLIC;
CREATE ROLE bfit_provider_attempt_owner NOLOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE ROLE bfit_provider_attempt_worker NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE bfit_provider_attempt_verifier NOLOGIN NOINHERIT NOBYPASSRLS;
GRANT USAGE ON SCHEMA bfit_provider_erasure_candidate TO bfit_provider_attempt_owner,bfit_provider_attempt_worker,bfit_provider_attempt_verifier;
CREATE TABLE bfit_provider_erasure_candidate.permit(
 job_id uuid PRIMARY KEY, subject uuid NOT NULL, attempt_id uuid NOT NULL UNIQUE,
 retention_digest text NOT NULL CHECK(retention_digest ~ '^[a-f0-9]{64}$'),
 dependency_digest text NOT NULL CHECK(dependency_digest ~ '^[a-f0-9]{64}$'),
 sign_in_fence_digest text NOT NULL CHECK(sign_in_fence_digest ~ '^[a-f0-9]{64}$'),
 valid_until bigint NOT NULL CHECK(valid_until>0),
 claimed boolean NOT NULL DEFAULT false
);
-- Separate, minimized proof receipt; no subject, raw provider response,
-- credentials or account deletion completion claim. Job ID remains linkable.
CREATE TABLE bfit_provider_erasure_candidate.receipt(
 job_id uuid PRIMARY KEY, attempt_id uuid NOT NULL UNIQUE,
 verification_digest text NOT NULL CHECK(verification_digest ~ '^[a-f0-9]{64}$'),
 observed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE bfit_provider_erasure_candidate.permit ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_provider_erasure_candidate.permit FORCE ROW LEVEL SECURITY;
ALTER TABLE bfit_provider_erasure_candidate.receipt ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_provider_erasure_candidate.receipt FORCE ROW LEVEL SECURITY;
GRANT SELECT,DELETE ON bfit_provider_erasure_candidate.permit TO bfit_provider_attempt_owner;
GRANT UPDATE(claimed) ON bfit_provider_erasure_candidate.permit TO bfit_provider_attempt_owner;
GRANT INSERT,SELECT ON bfit_provider_erasure_candidate.receipt TO bfit_provider_attempt_owner;
CREATE POLICY permit_owner_read ON bfit_provider_erasure_candidate.permit FOR SELECT TO bfit_provider_attempt_owner USING(job_id=NULLIF(current_setting('bfit.provider_attempt_job',true),'')::uuid);
CREATE POLICY permit_owner_claim ON bfit_provider_erasure_candidate.permit FOR UPDATE TO bfit_provider_attempt_owner USING(NOT claimed AND job_id=NULLIF(current_setting('bfit.provider_attempt_job',true),'')::uuid) WITH CHECK(claimed AND job_id=NULLIF(current_setting('bfit.provider_attempt_job',true),'')::uuid);
CREATE POLICY permit_owner_finish ON bfit_provider_erasure_candidate.permit FOR DELETE TO bfit_provider_attempt_owner USING(claimed AND job_id=NULLIF(current_setting('bfit.provider_attempt_job',true),'')::uuid);
CREATE POLICY receipt_owner_read ON bfit_provider_erasure_candidate.receipt FOR SELECT TO bfit_provider_attempt_owner USING(job_id=NULLIF(current_setting('bfit.provider_attempt_job',true),'')::uuid);
CREATE POLICY receipt_owner_insert ON bfit_provider_erasure_candidate.receipt FOR INSERT TO bfit_provider_attempt_owner WITH CHECK(job_id=NULLIF(current_setting('bfit.provider_attempt_job',true),'')::uuid);
CREATE FUNCTION bfit_provider_erasure_candidate.claim_attempt(p_job uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE v record;
BEGIN
 IF session_user::text<>'bfit_provider_attempt_worker' OR p_job IS NULL OR coalesce(current_setting('bfit.provider_attempt_job',true),'')<>'' THEN RETURN NULL;END IF;
 PERFORM set_config('bfit.provider_attempt_job',p_job::text,true);
 UPDATE bfit_provider_erasure_candidate.permit SET claimed=true WHERE job_id=p_job AND NOT claimed AND valid_until>floor(extract(epoch FROM clock_timestamp()))::bigint AND NOT EXISTS(SELECT 1 FROM bfit_provider_erasure_candidate.receipt WHERE job_id=p_job) RETURNING * INTO v;
 PERFORM set_config('bfit.provider_attempt_job','',true);
 IF v.job_id IS NULL THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('status','provider-erasure-attempt-claimed','jobId',v.job_id,'subject',v.subject,'attemptId',v.attempt_id,'retentionDigest',v.retention_digest,'dependencyDigest',v.dependency_digest,'signInFenceDigest',v.sign_in_fence_digest,'validUntil',v.valid_until,'releaseAdmission',false);
END $fn$;
CREATE FUNCTION bfit_provider_erasure_candidate.read_claim(p_job uuid,p_attempt uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE v record;
BEGIN
 IF session_user::text<>'bfit_provider_attempt_worker' OR p_job IS NULL OR p_attempt IS NULL OR coalesce(current_setting('bfit.provider_attempt_job',true),'')<>'' THEN RETURN NULL;END IF;
 PERFORM set_config('bfit.provider_attempt_job',p_job::text,true);
 SELECT * INTO v FROM bfit_provider_erasure_candidate.permit WHERE job_id=p_job AND attempt_id=p_attempt AND claimed AND valid_until>floor(extract(epoch FROM clock_timestamp()))::bigint;
 PERFORM set_config('bfit.provider_attempt_job','',true);
 IF v.job_id IS NULL THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('status','provider-erasure-attempt-claimed','jobId',v.job_id,'subject',v.subject,'attemptId',v.attempt_id,'retentionDigest',v.retention_digest,'dependencyDigest',v.dependency_digest,'signInFenceDigest',v.sign_in_fence_digest,'validUntil',v.valid_until,'releaseAdmission',false);
END $fn$;
-- Independent verifier role only. Its proof digest is supplied by a trusted
-- verifier, not proof by itself; no policy or provider inventory is inferred.
CREATE FUNCTION bfit_provider_erasure_candidate.record_observation(p_job uuid,p_attempt uuid,p_proof text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE n bigint;
BEGIN
 IF session_user::text<>'bfit_provider_attempt_verifier' OR p_job IS NULL OR p_attempt IS NULL OR p_proof IS NULL OR p_proof!~'^[a-f0-9]{64}$' OR coalesce(current_setting('bfit.provider_attempt_job',true),'')<>'' THEN RETURN false;END IF;
 PERFORM set_config('bfit.provider_attempt_job',p_job::text,true);
 DELETE FROM bfit_provider_erasure_candidate.permit WHERE job_id=p_job AND attempt_id=p_attempt AND claimed;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN PERFORM set_config('bfit.provider_attempt_job','',true);RETURN false;END IF;
 INSERT INTO bfit_provider_erasure_candidate.receipt(job_id,attempt_id,verification_digest) VALUES(p_job,p_attempt,p_proof);
 PERFORM set_config('bfit.provider_attempt_job','',true);
 RETURN true;
END $fn$;
ALTER FUNCTION bfit_provider_erasure_candidate.claim_attempt(uuid) OWNER TO bfit_provider_attempt_owner;
ALTER FUNCTION bfit_provider_erasure_candidate.read_claim(uuid,uuid) OWNER TO bfit_provider_attempt_owner;
ALTER FUNCTION bfit_provider_erasure_candidate.record_observation(uuid,uuid,text) OWNER TO bfit_provider_attempt_owner;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA bfit_provider_erasure_candidate FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_provider_erasure_candidate.claim_attempt(uuid),bfit_provider_erasure_candidate.read_claim(uuid,uuid) TO bfit_provider_attempt_worker;
GRANT EXECUTE ON FUNCTION bfit_provider_erasure_candidate.record_observation(uuid,uuid,text) TO bfit_provider_attempt_verifier;

-- Independent reconciliation can read a claimed (even expired) permit but
-- cannot use it to execute deletion. Receipt readback never returns subject.
CREATE FUNCTION bfit_provider_erasure_candidate.read_pending(p_job uuid,p_attempt uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE v record;
BEGIN
 IF session_user::text<>'bfit_provider_attempt_verifier' OR p_job IS NULL OR p_attempt IS NULL OR coalesce(current_setting('bfit.provider_attempt_job',true),'')<>'' THEN RETURN NULL;END IF;
 PERFORM set_config('bfit.provider_attempt_job',p_job::text,true);
 SELECT * INTO v FROM bfit_provider_erasure_candidate.permit WHERE job_id=p_job AND attempt_id=p_attempt AND claimed;
 PERFORM set_config('bfit.provider_attempt_job','',true);
 IF v.job_id IS NULL THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('status','provider-erasure-attempt-claimed','jobId',v.job_id,'subject',v.subject,'attemptId',v.attempt_id,'retentionDigest',v.retention_digest,'dependencyDigest',v.dependency_digest,'signInFenceDigest',v.sign_in_fence_digest,'validUntil',v.valid_until,'releaseAdmission',false);
END $fn$;
CREATE FUNCTION bfit_provider_erasure_candidate.read_receipt(p_job uuid,p_attempt uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE v record;
BEGIN
 IF session_user::text<>'bfit_provider_attempt_verifier' OR p_job IS NULL OR p_attempt IS NULL OR coalesce(current_setting('bfit.provider_attempt_job',true),'')<>'' THEN RETURN NULL;END IF;
 PERFORM set_config('bfit.provider_attempt_job',p_job::text,true);
 SELECT job_id,attempt_id,verification_digest INTO v FROM bfit_provider_erasure_candidate.receipt WHERE job_id=p_job AND attempt_id=p_attempt;
 PERFORM set_config('bfit.provider_attempt_job','',true);
 IF v.job_id IS NULL THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('jobId',v.job_id,'attemptId',v.attempt_id,'verificationDigest',v.verification_digest);
END $fn$;
CREATE FUNCTION bfit_provider_erasure_candidate.record_verified_observation(p_permit jsonb,p_proof text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE j uuid; a uuid; n bigint;
BEGIN
 IF session_user::text<>'bfit_provider_attempt_verifier' OR p_permit IS NULL OR p_proof IS NULL OR p_proof!~'^[a-f0-9]{64}$' OR coalesce(current_setting('bfit.provider_attempt_job',true),'')<>'' THEN RETURN false;END IF;
 j:=(p_permit->>'jobId')::uuid;a:=(p_permit->>'attemptId')::uuid;
 IF j IS NULL OR a IS NULL THEN RETURN false;END IF;
 PERFORM set_config('bfit.provider_attempt_job',j::text,true);
 DELETE FROM bfit_provider_erasure_candidate.permit v WHERE v.job_id=j AND v.attempt_id=a AND v.claimed
 AND p_permit=jsonb_build_object('status','provider-erasure-attempt-claimed','jobId',v.job_id,'subject',v.subject,'attemptId',v.attempt_id,'retentionDigest',v.retention_digest,'dependencyDigest',v.dependency_digest,'signInFenceDigest',v.sign_in_fence_digest,'validUntil',v.valid_until,'releaseAdmission',false);
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN PERFORM set_config('bfit.provider_attempt_job','',true);RETURN false;END IF;
 INSERT INTO bfit_provider_erasure_candidate.receipt(job_id,attempt_id,verification_digest) VALUES(j,a,p_proof);
 PERFORM set_config('bfit.provider_attempt_job','',true);
 RETURN true;
END $fn$;
ALTER FUNCTION bfit_provider_erasure_candidate.read_pending(uuid,uuid) OWNER TO bfit_provider_attempt_owner;
ALTER FUNCTION bfit_provider_erasure_candidate.read_receipt(uuid,uuid) OWNER TO bfit_provider_attempt_owner;
ALTER FUNCTION bfit_provider_erasure_candidate.record_verified_observation(jsonb,text) OWNER TO bfit_provider_attempt_owner;
REVOKE ALL ON FUNCTION bfit_provider_erasure_candidate.read_pending(uuid,uuid),bfit_provider_erasure_candidate.read_receipt(uuid,uuid),bfit_provider_erasure_candidate.record_verified_observation(jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_provider_erasure_candidate.read_pending(uuid,uuid),bfit_provider_erasure_candidate.read_receipt(uuid,uuid),bfit_provider_erasure_candidate.record_verified_observation(jsonb,text) TO bfit_provider_attempt_verifier;
-- Retire weaker fixture-only observation endpoint; no alternate write path.
REVOKE EXECUTE ON FUNCTION bfit_provider_erasure_candidate.record_observation(uuid,uuid,text) FROM bfit_provider_attempt_verifier;
DROP FUNCTION bfit_provider_erasure_candidate.record_observation(uuid,uuid,text);

COMMIT;
