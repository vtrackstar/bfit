-- REVIEW ONLY. Durable request evidence and read-only post-logout checkpoint.
-- No erasure privileges or worker credential provisioning.
BEGIN;
CREATE ROLE bfit_deletion_review_worker NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE TABLE bfit_account.deletion_review_job(
 job_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id),
 subject uuid NOT NULL,
 identity_revision bigint NOT NULL CHECK(identity_revision>=2),
 consent_revision bigint NOT NULL CHECK(consent_revision>=1),
 epoch bigint NOT NULL CHECK(epoch>=2),
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(account_id,identity_revision)
);
ALTER TABLE bfit_account.deletion_review_job ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.deletion_review_job FORCE ROW LEVEL SECURITY;
GRANT INSERT(account_id,subject,identity_revision,consent_revision,epoch),SELECT(job_id) ON bfit_account.deletion_review_job TO bfit_training_controller;
CREATE POLICY deletion_request_insert ON bfit_account.deletion_review_job FOR INSERT TO bfit_training_controller WITH CHECK(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=deletion_review_job.account_id AND i.auth_subject=subject AND i.lifecycle='deletion-review' AND i.revision=identity_revision AND c.revision=consent_revision AND c.epoch=deletion_review_job.epoch AND NOT c.enabled));
CREATE POLICY deletion_request_return ON bfit_account.deletion_review_job FOR SELECT TO bfit_training_controller USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid);
GRANT SELECT(job_id,account_id,subject,identity_revision,consent_revision,epoch) ON bfit_account.deletion_review_job TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY deletion_review_lookup ON bfit_account.deletion_review_job FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(job_id=NULLIF(current_setting('bfit.deletion_worker_job',true),'')::uuid);
GRANT SELECT(singleton,enabled,owner_pilot_enabled,restricted_trial_enabled,restricted_trial_subject,restricted_trial_account,restricted_trial_expires,restricted_trial_approval_digest) ON bfit_account.customer_release_gate TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY deletion_review_trial ON bfit_account.customer_release_gate FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(singleton AND restricted_trial_enabled AND NOT enabled AND NOT owner_pilot_enabled);
GRANT SELECT(state) ON bfit_customer_state.credential TO bfit_scoped_deletion_inventory_owner;
GRANT SELECT(revoked) ON auth.refresh_tokens TO bfit_scoped_deletion_inventory_owner;
CREATE OR REPLACE FUNCTION bfit_account.customer_confirmed_deletion_review(p_browser text,p_ref text,p_browser_epoch bigint,p_generation bigint,p_account uuid,p_ir bigint,p_cr bigint,p_ep bigint,p_token text,p_explicit boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;sess uuid;changed bigint;job uuid;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_control_login' OR p_explicit IS DISTINCT FROM true OR p_account IS NULL OR p_ir IS NULL OR p_ir<1 OR p_cr IS NULL OR p_cr<0 OR p_ep IS NULL OR p_ep<1 OR greatest(p_ir,p_cr,p_ep)>=9007199254740991 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 sess:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF NOT bfit_customer_state.consume_deletion_review_confirmation(p_browser,p_ref,p_browser_epoch,p_generation,p_account,sub,sess,'request-deletion',p_ir,p_cr,p_ep,p_token) THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused') AND i.revision=p_ir AND c.revision=p_cr AND c.epoch=p_ep) THEN RAISE EXCEPTION 'review changed' USING ERRCODE='40001';END IF;
 UPDATE bfit_training_candidate.scoped_consent SET enabled=false,revision=2,epoch=2 WHERE account_id=p_account AND enabled AND revision=1 AND epoch=1;
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND enabled) THEN RAISE EXCEPTION 'scope held' USING ERRCODE='40001';END IF;
 UPDATE bfit_training_candidate.consent SET enabled=false,revision=p_cr+1,epoch=p_ep+1 WHERE account_id=p_account AND revision=p_cr AND epoch=p_ep;
 GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'consent held' USING ERRCODE='40001';END IF;
 UPDATE bfit_account.identity SET lifecycle='deletion-review',revision=p_ir+1 WHERE account_id=p_account AND auth_subject=sub AND revision=p_ir;
 GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'identity held' USING ERRCODE='40001';END IF;
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='deletion-review' AND i.revision=p_ir+1) THEN RAISE EXCEPTION 'readback held' USING ERRCODE='40001';END IF;
 INSERT INTO bfit_account.deletion_review_job(account_id,subject,identity_revision,consent_revision,epoch) VALUES(p_account,sub,p_ir+1,p_cr+1,p_ep+1) RETURNING job_id INTO job;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('status','deletion-review-requested','jobId',job,'accountId',p_account,'identityRevision',p_ir+1,'consentRevision',p_cr+1,'epoch',p_ep+1,'deletionAuthorized',false,'releaseAdmission',false);
END;
$fn$;

CREATE FUNCTION bfit_account.inspect_deletion_review_job(p_job uuid,p_approval text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE j record;pending bigint;provider_sessions bigint;refreshable bigint;bindings bigint;grants bigint;outcome jsonb;hold constant jsonb:='{"status":"review-required","deletionAuthorized":false,"releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_deletion_review_worker' OR p_job IS NULL OR p_approval IS NULL OR p_approval!~'^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.deletion_worker_job',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('request.jwt.claims',true),'')<>'' OR coalesce(current_setting('request.jwt.claim',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.sub',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.role',true),'')<>'' THEN RETURN hold;END IF;
 PERFORM set_config('bfit.deletion_worker_job',p_job::text,true);
 SELECT job_id,account_id,subject,identity_revision,consent_revision,epoch INTO j FROM bfit_account.deletion_review_job WHERE job_id=p_job;
 IF NOT FOUND THEN PERFORM set_config('bfit.deletion_worker_job','',true);RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(j.account_id::text,58241029));
 PERFORM set_config('bfit.training_subject',j.subject::text,true);PERFORM set_config('bfit.training_account',j.account_id::text,true);
 outcome:=hold;
 IF EXISTS(SELECT 1 FROM bfit_account.customer_release_gate g WHERE g.singleton AND NOT g.enabled AND NOT g.owner_pilot_enabled AND g.restricted_trial_enabled AND g.restricted_trial_subject=j.subject AND g.restricted_trial_account=j.account_id AND g.restricted_trial_approval_digest=p_approval AND g.restricted_trial_expires>clock_timestamp() AND g.restricted_trial_expires<=clock_timestamp()+interval '24 hours')
 AND EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=j.account_id AND i.auth_subject=j.subject AND i.lifecycle='deletion-review' AND i.revision=j.identity_revision AND c.revision=j.consent_revision AND c.epoch=j.epoch AND NOT c.enabled)
 AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=j.account_id AND enabled) THEN
  SELECT count(ref) INTO pending FROM bfit_customer_state.credential WHERE account=j.account_id AND subject=j.subject AND state<>'retired';
  SELECT count(user_id) INTO provider_sessions FROM auth.sessions WHERE user_id=j.subject;
  SELECT count(user_id) INTO refreshable FROM auth.refresh_tokens WHERE user_id::text=j.subject::text AND revoked IS DISTINCT FROM true;
  SELECT count(b.credential_ref) INTO bindings FROM bfit_customer_state.browser_fence b JOIN bfit_customer_state.credential c ON b.credential_ref=c.ref WHERE c.account=j.account_id AND c.subject=j.subject;
  SELECT count(k.session_hash) INTO grants FROM bfit_customer_state.confirmation k JOIN bfit_customer_state.credential c ON k.session_hash=encode(sha256(convert_to(c.ref,'UTF8')),'hex') WHERE c.account=j.account_id AND c.subject=j.subject;
  IF EXISTS(SELECT 1 FROM bfit_account.customer_release_gate g WHERE g.singleton AND NOT g.enabled AND NOT g.owner_pilot_enabled AND g.restricted_trial_enabled AND g.restricted_trial_subject=j.subject AND g.restricted_trial_account=j.account_id AND g.restricted_trial_approval_digest=p_approval AND g.restricted_trial_expires>clock_timestamp()) THEN
   outcome:=jsonb_build_object('status','deletion-review-checkpoint','jobId',j.job_id,'identityRevision',j.identity_revision,'sessionClearAtObservation',pending=0 AND provider_sessions=0 AND refreshable=0 AND bindings=0 AND grants=0,'counts',jsonb_build_object('activeCredentials',pending,'authSessions',provider_sessions,'refreshableTokens',refreshable,'browserBindings',bindings,'confirmations',grants),'providerInventoryComplete',false,'deletionAuthorized',false,'releaseAdmission',false);
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);PERFORM set_config('bfit.deletion_worker_job','',true);
 RETURN outcome;
END;
$fn$;
ALTER FUNCTION bfit_account.inspect_deletion_review_job(uuid,text) OWNER TO bfit_scoped_deletion_inventory_owner;
REVOKE ALL ON FUNCTION bfit_account.inspect_deletion_review_job(uuid,text) FROM PUBLIC,anon,authenticated,service_role,bfit_customer_control_gateway;
GRANT USAGE ON SCHEMA bfit_account TO bfit_deletion_review_worker;
GRANT EXECUTE ON FUNCTION bfit_account.inspect_deletion_review_job(uuid,text) TO bfit_deletion_review_worker;
COMMIT;
-- Observation is not a permanent revocation proof: provider can issue a new
-- session. Recheck before each eventual authorized erasure operation.
