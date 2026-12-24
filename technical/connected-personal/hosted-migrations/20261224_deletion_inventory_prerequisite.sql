-- Hosted BFIT-side counts-only deletion inventory. No provider schema changes or erasure.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';
LOCK TABLE bfit_account.customer_release_gate IN SHARE MODE;
DO $guard$
BEGIN
 IF current_user<>'postgres' OR NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled) OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='bfit_scoped_deletion_inventory_owner') OR to_regprocedure('bfit_account.customer_scoped_deletion_inventory(uuid,bigint)') IS NOT NULL THEN RAISE EXCEPTION 'deletion inventory prerequisite changed'; END IF;
END $guard$;
CREATE ROLE bfit_scoped_deletion_inventory_owner NOLOGIN NOINHERIT NOBYPASSRLS;
GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate,public TO bfit_scoped_deletion_inventory_owner;
GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY scoped_deletion_inventory ON bfit_account.identity FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND lifecycle='deletion-review');
GRANT SELECT(account_id,enabled,revision,epoch) ON bfit_training_candidate.consent TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY scoped_deletion_inventory ON bfit_training_candidate.consent FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT SELECT(account_id) ON bfit_training_candidate.head TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY scoped_deletion_inventory ON bfit_training_candidate.head FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=head.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT SELECT(account_id) ON bfit_training_candidate.anchor TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY scoped_deletion_inventory ON bfit_training_candidate.anchor FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=anchor.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT SELECT(account_id) ON bfit_training_candidate.event TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY scoped_deletion_inventory ON bfit_training_candidate.event FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=event.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT SELECT(account_id) ON bfit_training_candidate.initial_receipt TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY scoped_deletion_inventory ON bfit_training_candidate.initial_receipt FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=initial_receipt.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT SELECT(account_id) ON bfit_training_candidate.customer_journal TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY scoped_deletion_inventory ON bfit_training_candidate.customer_journal FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=customer_journal.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT SELECT(account_id) ON bfit_training_candidate.erasure_receipt TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY scoped_deletion_inventory ON bfit_training_candidate.erasure_receipt FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=erasure_receipt.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT SELECT(account_id) ON bfit_training_candidate.restore_review TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY scoped_deletion_inventory ON bfit_training_candidate.restore_review FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=restore_review.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT SELECT(account_id,domain,enabled) ON bfit_training_candidate.scoped_consent TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY scoped_deletion_inventory ON bfit_training_candidate.scoped_consent FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT SELECT(account_id,domain) ON bfit_training_candidate.scoped_initial TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY scoped_deletion_inventory ON bfit_training_candidate.scoped_initial FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_initial.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT SELECT(account_id,domain) ON bfit_training_candidate.scoped_event TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY scoped_deletion_inventory ON bfit_training_candidate.scoped_event FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_event.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT SELECT(user_id) ON public.bfit_account_sync_training_snapshot TO bfit_scoped_deletion_inventory_owner;
CREATE POLICY scoped_deletion_inventory ON public.bfit_account_sync_training_snapshot FOR SELECT TO bfit_scoped_deletion_inventory_owner USING(user_id=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.auth_subject=user_id AND i.account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND i.lifecycle='deletion-review'));
GRANT EXECUTE ON FUNCTION bfit_account.customer_session_subject(),bfit_account.customer_trial_scope_matches(uuid,uuid) TO bfit_scoped_deletion_inventory_owner;

DO $membership$
BEGIN
 IF (SELECT count(*) FROM pg_auth_members WHERE roleid='bfit_scoped_deletion_inventory_owner'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option)<>1 THEN RAISE EXCEPTION 'managed role membership held'; END IF;
END $membership$;
GRANT bfit_scoped_deletion_inventory_owner TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_scoped_deletion_inventory_owner;
SET LOCAL ROLE bfit_scoped_deletion_inventory_owner;
CREATE FUNCTION bfit_account.customer_scoped_deletion_inventory(p_account uuid,p_ir bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;legacy jsonb;scoped jsonb;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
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
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status','deletion-inventory-reviewed','accountId',p_account,'identityRevision',p_ir,'legacy',legacy,'scoped',scoped,'providerInventoryComplete',false,'deletionAuthorized',false,'releaseAdmission',false);
END;
$fn$;

REVOKE ALL ON FUNCTION bfit_account.customer_scoped_deletion_inventory(uuid,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_deletion_inventory(uuid,bigint) TO bfit_customer_control_gateway;
RESET ROLE;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_scoped_deletion_inventory_owner;
REVOKE bfit_scoped_deletion_inventory_owner FROM postgres GRANTED BY postgres RESTRICT;
DO $verify$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid='bfit_account.customer_scoped_deletion_inventory(uuid,bigint)'::regprocedure AND proowner='bfit_scoped_deletion_inventory_owner'::regrole AND prosecdef)
 OR has_function_privilege('anon','bfit_account.customer_scoped_deletion_inventory(uuid,bigint)','EXECUTE') OR has_function_privilege('authenticated','bfit_account.customer_scoped_deletion_inventory(uuid,bigint)','EXECUTE') OR has_function_privilege('service_role','bfit_account.customer_scoped_deletion_inventory(uuid,bigint)','EXECUTE') OR NOT has_function_privilege('bfit_customer_control_gateway','bfit_account.customer_scoped_deletion_inventory(uuid,bigint)','EXECUTE')
 OR pg_has_role(current_user,'bfit_scoped_deletion_inventory_owner','SET') OR has_schema_privilege('bfit_scoped_deletion_inventory_owner','bfit_account','CREATE') OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='bfit_scoped_deletion_inventory_owner' AND (rolcanlogin OR rolinherit OR rolbypassrls OR rolsuper OR rolcreaterole)) THEN RAISE EXCEPTION 'deletion inventory ACL held';END IF;
END $verify$;
COMMIT;
