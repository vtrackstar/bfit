-- REVIEW ONLY. Reuse existing counts-only ACL and worker scope after logout.
BEGIN;
CREATE FUNCTION bfit_account.inspect_deletion_review_inventory(p_job uuid,p_approval text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE j record;legacy jsonb;scoped jsonb;provider jsonb;pending bigint;provider_sessions bigint;refreshable bigint;bindings bigint;grants bigint;outcome jsonb;hold constant jsonb:='{"status":"review-required","deletionAuthorized":false,"releaseAdmission":false}';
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
   IF pending=0 AND provider_sessions=0 AND refreshable=0 AND bindings=0 AND grants=0 THEN
 SELECT jsonb_build_object('head',(SELECT count(account_id) FROM bfit_training_candidate.head WHERE account_id=j.account_id),
  'anchor',(SELECT count(account_id) FROM bfit_training_candidate.anchor WHERE account_id=j.account_id),
  'event',(SELECT count(account_id) FROM bfit_training_candidate.event WHERE account_id=j.account_id),
  'initial_receipt',(SELECT count(account_id) FROM bfit_training_candidate.initial_receipt WHERE account_id=j.account_id),
  'customer_journal',(SELECT count(account_id) FROM bfit_training_candidate.customer_journal WHERE account_id=j.account_id),
  'erasure_receipt',(SELECT count(account_id) FROM bfit_training_candidate.erasure_receipt WHERE account_id=j.account_id),
  'restore_review',(SELECT count(account_id) FROM bfit_training_candidate.restore_review WHERE account_id=j.account_id),'publicSnapshot',(SELECT count(user_id) FROM public.bfit_account_sync_training_snapshot WHERE user_id=j.subject)) INTO legacy;
 SELECT jsonb_object_agg(d,jsonb_build_object('consent',(SELECT count(account_id) FROM bfit_training_candidate.scoped_consent WHERE account_id=j.account_id AND domain=d),'initial',(SELECT count(account_id) FROM bfit_training_candidate.scoped_initial WHERE account_id=j.account_id AND domain=d),'events',(SELECT count(account_id) FROM bfit_training_candidate.scoped_event WHERE account_id=j.account_id AND domain=d))) INTO scoped FROM (VALUES('training'),('nutrition')) domains(d);
 SELECT jsonb_build_object(
 'authUsers',(SELECT count(id) FROM auth.users WHERE id=j.subject),
 'authSessions',(SELECT count(user_id) FROM auth.sessions WHERE user_id=j.subject),
 'authIdentities',(SELECT count(user_id) FROM auth.identities WHERE user_id=j.subject),
 'authRefreshTokens',(SELECT count(user_id) FROM auth.refresh_tokens WHERE user_id::text=j.subject::text),
 'credentials',(SELECT count(ref) FROM bfit_customer_state.credential WHERE account=j.account_id AND subject=j.subject),
 'browserBindings',(SELECT count(b.credential_ref) FROM bfit_customer_state.browser_fence b JOIN bfit_customer_state.credential c ON b.credential_ref=c.ref WHERE c.account=j.account_id AND c.subject=j.subject),
 'confirmations',(SELECT count(k.session_hash) FROM bfit_customer_state.confirmation k WHERE EXISTS(SELECT 1 FROM bfit_customer_state.credential c WHERE c.account=j.account_id AND c.subject=j.subject AND k.session_hash=encode(sha256(convert_to(c.ref,'UTF8')),'hex')))) INTO provider;

    -- Counts only. No provider retention disposition, external evidence or
    -- deletion authorization is fabricated from a zero count.
    outcome:=jsonb_build_object('status','post-logout-inventory-reviewed','jobId',j.job_id,'identityRevision',j.identity_revision,'legacy',legacy,'scoped',scoped,'provider',provider,'providerInventoryComplete',false,'deletionAuthorized',false,'releaseAdmission',false);
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);PERFORM set_config('bfit.deletion_worker_job','',true);
 RETURN outcome;
END;
$fn$;
ALTER FUNCTION bfit_account.inspect_deletion_review_inventory(uuid,text) OWNER TO bfit_scoped_deletion_inventory_owner;
REVOKE ALL ON FUNCTION bfit_account.inspect_deletion_review_inventory(uuid,text) FROM PUBLIC,anon,authenticated,service_role,bfit_customer_control_gateway;
GRANT USAGE ON SCHEMA bfit_account TO bfit_deletion_review_worker;
GRANT EXECUTE ON FUNCTION bfit_account.inspect_deletion_review_inventory(uuid,text) TO bfit_deletion_review_worker;

COMMIT;
