-- REVIEW ONLY, not a hosted migration. Existing non-bypass history owner.
-- Two extra account_id-only ACLs/policies are proposed for blocking evidence.
BEGIN;
-- Only the owner-key column, not snapshot contents. Legacy public table has
-- forced RLS and no policies at observed hosted checkpoint.
GRANT SELECT(user_id) ON public.bfit_account_sync_training_snapshot TO bfit_customer_history_reader;
CREATE POLICY customer_legacy_inventory_read ON public.bfit_account_sync_training_snapshot
 FOR SELECT TO bfit_customer_history_reader
 USING (user_id=NULLIF(current_setting('bfit.training_subject',true),'')::uuid
 AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.auth_subject=user_id
 AND i.account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid
 AND i.lifecycle='active'));
GRANT SELECT(account_id) ON bfit_training_candidate.erasure_receipt,bfit_training_candidate.restore_review TO bfit_customer_history_reader;
CREATE POLICY inventory_scope_read ON bfit_training_candidate.erasure_receipt FOR SELECT TO bfit_customer_history_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=erasure_receipt.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE POLICY inventory_scope_read ON bfit_training_candidate.restore_review FOR SELECT TO bfit_customer_history_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=restore_review.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE FUNCTION bfit_account.customer_initial_history_inventory(p_account uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid; ir bigint; cr bigint; ep bigint; active_sync boolean; life text; occupied boolean; legacy_occupied boolean;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_history_login' OR p_account IS NULL
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>''
 OR coalesce(current_setting('request.jwt.claim',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.sub',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.role',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();
 IF sub IS NULL OR p_account=sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT i.revision,c.revision,c.epoch,c.enabled,i.lifecycle INTO ir,cr,ep,active_sync,life
 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub;
 IF NOT FOUND OR life<>'active' OR ir<1 OR cr<0 OR ep<1 OR active_sync IS DISTINCT FROM false THEN
  PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);RETURN hold;
 END IF;
 SELECT EXISTS(SELECT 1 FROM bfit_training_candidate.head WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.customer_journal WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.erasure_receipt WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.restore_review WHERE account_id=p_account) INTO occupied;
 SELECT EXISTS(SELECT 1 FROM public.bfit_account_sync_training_snapshot WHERE user_id=sub) INTO legacy_occupied;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',CASE WHEN occupied OR legacy_occupied THEN 'candidate-history-present' ELSE 'candidate-history-empty' END,'accountId',p_account,'identityRevision',ir,'consentRevision',cr,'epoch',ep,'legacyInventoryVerified',true,'legacySnapshotPresent',legacy_occupied,'uploadAuthorized',false,'releaseAdmission',false);
END;
$fn$;
ALTER FUNCTION bfit_account.customer_initial_history_inventory(uuid) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_initial_history_inventory(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_initial_history_inventory(uuid) TO bfit_customer_history_gateway;
COMMIT;
-- This is candidate schema inventory only, NOT complete cloud history.
-- Legacy snapshot presence is included; its payload/ownership transition and
-- old writer fencing, other scopes, deletion lifecycle and writer CAS remain held. No writes or initial-link authorization.
