-- Dormant companion to reviewed training purge. Install only with the
-- private hosted-state schema. No provider token revocation or erasure claim.
-- Existing session verifier and account advisory lock are shared with writers.
GRANT USAGE ON SCHEMA bfit_customer_state TO bfit_partition_purger;
GRANT SELECT(ref,account,subject,state,nonce,ciphertext),UPDATE(state,nonce,ciphertext) ON bfit_customer_state.credential TO bfit_partition_purger;
CREATE POLICY deletion_credential_read ON bfit_customer_state.credential FOR SELECT TO bfit_partition_purger USING (
 account=nullif(current_setting('bfit.training_account',true),'')::uuid AND subject=nullif(current_setting('bfit.training_subject',true),'')::uuid
 AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=credential.account AND i.auth_subject=credential.subject AND i.lifecycle='deletion-review'));
-- Limit ticket cleanup to references already visible through the reviewed
-- account/subject credential policy. Never grant access to binding/token hashes.
GRANT SELECT(session_hash),DELETE ON bfit_customer_state.confirmation TO bfit_partition_purger;
CREATE POLICY deletion_ticket_read ON bfit_customer_state.confirmation FOR SELECT TO bfit_partition_purger USING (
 EXISTS (SELECT 1 FROM bfit_customer_state.credential c WHERE encode(sha256(convert_to(c.ref,'UTF8')),'hex')=confirmation.session_hash AND c.state='retired'));
CREATE POLICY deletion_ticket_remove ON bfit_customer_state.confirmation FOR DELETE TO bfit_partition_purger USING (
 EXISTS (SELECT 1 FROM bfit_customer_state.credential c WHERE encode(sha256(convert_to(c.ref,'UTF8')),'hex')=confirmation.session_hash AND c.state='retired'));
CREATE POLICY deletion_credential_retire ON bfit_customer_state.credential FOR UPDATE TO bfit_partition_purger USING (
 account=nullif(current_setting('bfit.training_account',true),'')::uuid AND subject=nullif(current_setting('bfit.training_subject',true),'')::uuid
 AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=credential.account AND i.auth_subject=credential.subject AND i.lifecycle='deletion-review'))
 WITH CHECK(account=nullif(current_setting('bfit.training_account',true),'')::uuid AND subject=nullif(current_setting('bfit.training_subject',true),'')::uuid AND state='retired' AND nonce IS NULL AND ciphertext IS NULL);
-- Restrictive policy also binds the ordinary state gateway: a retired row
-- cannot become usable again. Account-wide issuance fencing requires an
-- independently checked identity lookup before any new credential creation.
CREATE POLICY prevent_credential_resurrection ON bfit_customer_state.credential AS RESTRICTIVE FOR UPDATE TO bfit_customer_state_gateway
 USING(state<>'retired') WITH CHECK(true);
CREATE FUNCTION bfit_account.customer_retire_reviewed_credentials(p_account uuid,p_subject uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_reviewed boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $retire$
DECLARE sub uuid;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_subject IS NULL OR p_account=p_subject OR p_reviewed IS DISTINCT FROM true OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS DISTINCT FROM p_subject THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='deletion-review' AND i.revision=p_identity_revision AND c.enabled IS FALSE AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);RETURN hold;
 END IF;
 UPDATE bfit_customer_state.credential SET state='retired',nonce=NULL,ciphertext=NULL WHERE account=p_account AND subject=sub AND state<>'retired';
 DELETE FROM bfit_customer_state.confirmation t USING bfit_customer_state.credential c
 WHERE c.account=p_account AND c.subject=sub AND c.state='retired'
 AND t.session_hash=encode(sha256(convert_to(c.ref,'UTF8')),'hex');
 IF EXISTS(SELECT 1 FROM bfit_customer_state.credential WHERE account=p_account AND subject=sub AND (state<>'retired' OR nonce IS NOT NULL OR ciphertext IS NOT NULL)) THEN RAISE EXCEPTION 'credential retirement incomplete' USING ERRCODE='40001';END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN '{"status":"credentials-retired","providerRevoked":false,"releaseAdmission":false}'::jsonb;
END;
$retire$;
ALTER FUNCTION bfit_account.customer_retire_reviewed_credentials(uuid,uuid,bigint,bigint,bigint,boolean) OWNER TO bfit_partition_purger;
REVOKE ALL ON FUNCTION bfit_account.customer_retire_reviewed_credentials(uuid,uuid,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_state_gateway,bfit_customer_native_write_gateway,bfit_customer_history_gateway,bfit_customer_receipt_gateway,bfit_partition_write_gateway,bfit_partition_migration_gateway;
