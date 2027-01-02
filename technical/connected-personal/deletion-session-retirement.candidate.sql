-- REVIEW ONLY. Disposable account-bound BFIT session retirement.
-- Provider-wide session revocation, new-publication fencing and erasure
-- remain separate gates. No live deployment or data deletion.
BEGIN;
CREATE FUNCTION bfit_customer_state.retire_deletion_review_bindings(p_account uuid,p_subject uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE browsers bigint;credentials bigint;confirmations bigint;
BEGIN
 IF session_user::text<>'bfit_customer_control_login' OR p_account IS NULL OR p_subject IS NULL OR p_account=p_subject THEN RAISE EXCEPTION 'retirement held' USING ERRCODE='40001';END IF;
 -- Caller owns account lock. Never wait on browser/credential locks while
 -- holding it: ordinary operations acquire browser/credential first.
 -- Fail immediately on contested browser locks while the caller holds the account lock; do not invert the ordinary blocking lock order.
 PERFORM b.browser_hash FROM bfit_customer_state.browser_fence b JOIN bfit_customer_state.credential c ON c.ref=b.credential_ref WHERE c.account=p_account AND c.subject=p_subject ORDER BY b.browser_hash FOR UPDATE OF b NOWAIT;
 PERFORM c.ref FROM bfit_customer_state.credential c WHERE c.account=p_account AND c.subject=p_subject ORDER BY c.ref FOR UPDATE NOWAIT;
 -- Reject exhausted browser epochs before incrementing them during retirement.
 IF EXISTS(SELECT 1 FROM bfit_customer_state.browser_fence b JOIN bfit_customer_state.credential c ON c.ref=b.credential_ref WHERE c.account=p_account AND c.subject=p_subject AND b.epoch>=9007199254740990) THEN RAISE EXCEPTION 'epoch capacity held' USING ERRCODE='40001';END IF;
 -- Invalidate the account-bound browser references and advance their epochs.
 UPDATE bfit_customer_state.browser_fence b SET phase='idle',epoch=b.epoch+1,credential_ref=NULL,flow_hash=NULL FROM bfit_customer_state.credential c WHERE b.credential_ref=c.ref AND c.account=p_account AND c.subject=p_subject;
 GET DIAGNOSTICS browsers=ROW_COUNT;
 -- Retire the retained credential generation and clear its encrypted material without claiming provider-wide logout.
 UPDATE bfit_customer_state.credential SET state='retired',nonce=NULL,ciphertext=NULL WHERE account=p_account AND subject=p_subject AND state<>'retired';
 GET DIAGNOSTICS credentials=ROW_COUNT;
 -- Remove only confirmations linked to the selected account and subject's retained credential references.
 DELETE FROM bfit_customer_state.confirmation k WHERE EXISTS(SELECT 1 FROM bfit_customer_state.credential c WHERE c.account=p_account AND c.subject=p_subject AND k.session_hash=encode(sha256(convert_to(c.ref,'UTF8')),'hex'));
 GET DIAGNOSTICS confirmations=ROW_COUNT;
 -- Verify no active account-bound credential, browser binding or associated confirmation remains before returning counts.
 IF EXISTS(SELECT 1 FROM bfit_customer_state.credential WHERE account=p_account AND subject=p_subject AND (state<>'retired' OR nonce IS NOT NULL OR ciphertext IS NOT NULL))
 OR EXISTS(SELECT 1 FROM bfit_customer_state.browser_fence b JOIN bfit_customer_state.credential c ON b.credential_ref=c.ref WHERE c.account=p_account AND c.subject=p_subject)
 OR EXISTS(SELECT 1 FROM bfit_customer_state.confirmation k JOIN bfit_customer_state.credential c ON k.session_hash=encode(sha256(convert_to(c.ref,'UTF8')),'hex') WHERE c.account=p_account AND c.subject=p_subject) THEN RAISE EXCEPTION 'retirement readback held' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('browsersRetired',browsers,'credentialsRetired',credentials,'confirmationsRetired',confirmations);
END;
$fn$;
ALTER FUNCTION bfit_customer_state.retire_deletion_review_bindings(uuid,uuid) OWNER TO bfit_customer_state_gateway;
REVOKE ALL ON FUNCTION bfit_customer_state.retire_deletion_review_bindings(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_customer_state.retire_deletion_review_bindings(uuid,uuid) TO bfit_training_controller;
CREATE FUNCTION bfit_account.customer_retire_deletion_review_sessions(p_account uuid,p_ir bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid;counts jsonb;hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_control_login' OR p_account IS NULL OR p_ir IS NULL OR p_ir<1 OR coalesce(current_setting('bfit.training_account',true),'')<>'' OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('request.jwt.claim',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.sub',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.role',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 -- Serialize retirement against other account lifecycle changes.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 -- Require the exact deletion-review revision and disabled consent before retiring the selected bindings.
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='deletion-review' AND i.revision=p_ir AND NOT c.enabled) THEN
  PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);RETURN hold;
 END IF;
 counts:=bfit_customer_state.retire_deletion_review_bindings(p_account,sub);
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 -- Local credential retirement is distinct from provider session revocation and final account erasure.
 RETURN jsonb_build_object('status','connected-sessions-retired','accountId',p_account,'identityRevision',p_ir,'counts',counts,'providerSessionsRevoked',false,'deletionAuthorized',false,'releaseAdmission',false);
END;
$fn$;
ALTER FUNCTION bfit_account.customer_retire_deletion_review_sessions(uuid,bigint) OWNER TO bfit_training_controller;
REVOKE ALL ON FUNCTION bfit_account.customer_retire_deletion_review_sessions(uuid,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_retire_deletion_review_sessions(uuid,bigint) TO bfit_customer_control_gateway;
COMMIT;
