-- REVIEW ONLY: pinned disposable GoTrue and BFIT session inventory.
-- No managed provider schema changes on hosted systems. Counts are not an
-- erasure authorization; unbound flows, billing, storage and backups remain held.
BEGIN;
GRANT USAGE ON SCHEMA auth,bfit_customer_state TO bfit_scoped_deletion_inventory_owner;
GRANT SELECT(id) ON auth.users TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY bfit_deletion_inventory ON auth.users FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(id::text=NULLIF(current_setting('bfit.training_subject',true),'') AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT SELECT(user_id) ON auth.sessions TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY bfit_deletion_inventory ON auth.sessions FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(user_id::text=NULLIF(current_setting('bfit.training_subject',true),'') AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT SELECT(user_id) ON auth.identities TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY bfit_deletion_inventory ON auth.identities FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(user_id::text=NULLIF(current_setting('bfit.training_subject',true),'') AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT SELECT(user_id) ON auth.refresh_tokens TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY bfit_deletion_inventory ON auth.refresh_tokens FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(user_id::text=NULLIF(current_setting('bfit.training_subject',true),'') AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT SELECT(ref,account,subject) ON bfit_customer_state.credential TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY bfit_deletion_inventory ON bfit_customer_state.credential FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(account=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT SELECT(credential_ref) ON bfit_customer_state.browser_fence TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY bfit_deletion_inventory ON bfit_customer_state.browser_fence FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(EXISTS(SELECT 1 FROM bfit_customer_state.credential c WHERE c.ref=credential_ref AND c.account=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND c.subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid));
GRANT SELECT(session_hash) ON bfit_customer_state.confirmation TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY bfit_deletion_inventory ON bfit_customer_state.confirmation FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(EXISTS(SELECT 1 FROM bfit_customer_state.credential c WHERE session_hash=encode(sha256(convert_to(c.ref,'UTF8')),'hex') AND c.account=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND c.subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid));
CREATE OR REPLACE FUNCTION bfit_account.customer_scoped_deletion_inventory(p_account uuid,p_ir bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;legacy jsonb;scoped jsonb;provider jsonb;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_control_login' OR p_account IS NULL OR p_ir IS NULL OR p_ir<1 OR coalesce(current_setting('bfit.training_account',true),'')<>'' OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('request.jwt.claim',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.sub',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.role',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='deletion-review' AND i.revision=p_ir AND NOT c.enabled) OR EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND enabled) THEN
  PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);RETURN hold;
 END IF;
 SELECT jsonb_build_object('head',(SELECT count(account_id) FROM bfit_training_candidate.head WHERE account_id=p_account),
  'anchor',(SELECT count(account_id) FROM bfit_training_candidate.anchor WHERE account_id=p_account),
  'event',(SELECT count(account_id) FROM bfit_training_candidate.event WHERE account_id=p_account),
  'initial_receipt',(SELECT count(account_id) FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account),
  'customer_journal',(SELECT count(account_id) FROM bfit_training_candidate.customer_journal WHERE account_id=p_account),
  'erasure_receipt',(SELECT count(account_id) FROM bfit_training_candidate.erasure_receipt WHERE account_id=p_account),
  'restore_review',(SELECT count(account_id) FROM bfit_training_candidate.restore_review WHERE account_id=p_account),'publicSnapshot',(SELECT count(user_id) FROM public.bfit_account_sync_training_snapshot WHERE user_id=sub)) INTO legacy;
 SELECT jsonb_object_agg(d,jsonb_build_object('consent',(SELECT count(account_id) FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND domain=d),'initial',(SELECT count(account_id) FROM bfit_training_candidate.scoped_initial WHERE account_id=p_account AND domain=d),'events',(SELECT count(account_id) FROM bfit_training_candidate.scoped_event WHERE account_id=p_account AND domain=d))) INTO scoped FROM (VALUES('training'),('nutrition')) domains(d);
 SELECT jsonb_build_object(
 'authUsers',(SELECT count(id) FROM auth.users WHERE id=sub),
 'authSessions',(SELECT count(user_id) FROM auth.sessions WHERE user_id=sub),
 'authIdentities',(SELECT count(user_id) FROM auth.identities WHERE user_id=sub),
 'authRefreshTokens',(SELECT count(user_id) FROM auth.refresh_tokens WHERE user_id::text=sub::text),
 'credentials',(SELECT count(ref) FROM bfit_customer_state.credential WHERE account=p_account AND subject=sub),
 'browserBindings',(SELECT count(b.credential_ref) FROM bfit_customer_state.browser_fence b JOIN bfit_customer_state.credential c ON b.credential_ref=c.ref WHERE c.account=p_account AND c.subject=sub),
 'confirmations',(SELECT count(k.session_hash) FROM bfit_customer_state.confirmation k WHERE EXISTS(SELECT 1 FROM bfit_customer_state.credential c WHERE c.account=p_account AND c.subject=sub AND k.session_hash=encode(sha256(convert_to(c.ref,'UTF8')),'hex')))) INTO provider;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status','deletion-inventory-reviewed','accountId',p_account,'identityRevision',p_ir,'legacy',legacy,'scoped',scoped,'provider',provider,'providerInventoryComplete',false,'deletionAuthorized',false,'releaseAdmission',false);
END;
$fn$;

COMMIT;
