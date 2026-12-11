-- Hosted sandbox migration readback; QA recovery review only.
-- Local rollback-only candidate; not an approved hosted migration.
-- Restore review only. Current history integrity and one-time consent are
-- verified on the server; caller observation is NOT trusted device admission.
-- No local apply, customer authorization, training permission or deletion.
CREATE FUNCTION bfit_account.fixture_mixed_restore(p_account uuid,p_operation text,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_revision bigint,p_digest text,p_device uuid,p_observation_digest text,p_handle text,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; sid uuid; h bfit_training_candidate.head%ROWTYPE; a bfit_training_candidate.initial_receipt%ROWTYPE; prior bfit_training_candidate.restore_review%ROWTYPE; raw text; initial_raw text; binding jsonb; metadata jsonb; review_handle text; issued bigint; changed bigint; result jsonb;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR p_device IS NULL OR p_operation IS NULL OR p_operation NOT IN ('preview','confirm','cancel')
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 2 AND 401
 OR p_digest IS NULL OR p_digest !~ '^[a-f0-9]{64}$' OR p_observation_digest IS NULL OR p_observation_digest !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 IF p_operation='preview' THEN
  IF p_handle IS NOT NULL OR p_explicit IS DISTINCT FROM false THEN RETURN hold; END IF;
 ELSIF p_handle IS NULL OR p_handle !~ '^[a-f0-9]{64}$' OR p_explicit IS DISTINCT FROM true THEN RETURN hold;
 END IF;
 sub:=bfit_account.admitted_session_subject();IF sub IS NULL THEN RETURN hold; END IF;
 sid:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF sid IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 result:=hold;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF h.revision=p_revision AND h.digest=p_digest AND h.generation=0 THEN
   SELECT * INTO a FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account;
   -- Metadata fence only. The portable server independently verifies the
   -- actual chain before preview and after confirm. Never claim that a
   -- metadata handle proves the training bytes or destination.
   IF a.account_id IS NULL OR a.revision<>1 OR NOT EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1 AND digest=a.digest)
    OR NOT EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND revision=p_revision AND next_digest=p_digest AND body->>'format'='mixed-history-v1')
    OR (SELECT count(*) FROM bfit_training_candidate.event WHERE account_id=p_account)<>p_revision-1 THEN
    RAISE EXCEPTION 'restore review history mismatch' USING ERRCODE='40001';
   END IF;
   binding:=jsonb_build_object('scope','qa-mixed-restore-review-v1','account',p_account,'subject',sub,'sessionId',sid,'identityRevision',p_identity_revision,'consentRevision',p_consent_revision,'epoch',p_epoch,'generation',h.generation,'revision',p_revision,'digest',p_digest,'device',p_device,'observationDigest',p_observation_digest);
   IF p_operation='preview' THEN
    issued:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
    metadata:=jsonb_build_object('binding',binding,'issuedAt',issued,'nonce',gen_random_uuid());
    review_handle:=encode(sha256(convert_to(metadata::text,'UTF8')),'hex');
    INSERT INTO bfit_training_candidate.restore_review(account_id,review_digest,body,consumed) VALUES(p_account,review_handle,metadata,false)
    ON CONFLICT(account_id) DO UPDATE SET review_digest=excluded.review_digest,body=excluded.body,consumed=false;
    result:=jsonb_build_object('status','restore-preview','reviewDigest',review_handle,'revision',p_revision,'digest',p_digest,'historyVerified',false,'expiresInSeconds',120,'destinationVerified',false,'restoreAuthorized',false,'releaseAdmission',false);
   ELSE
    SELECT * INTO prior FROM bfit_training_candidate.restore_review WHERE account_id=p_account FOR UPDATE;
    IF prior.account_id IS NOT NULL AND prior.consumed IS FALSE AND prior.review_digest=p_handle
    AND prior.body->'binding'=binding AND encode(sha256(convert_to(prior.body::text,'UTF8')),'hex')=p_handle
    AND floor(extract(epoch from clock_timestamp())*1000)::bigint-(prior.body->>'issuedAt')::bigint BETWEEN 0 AND 120000 THEN
     UPDATE bfit_training_candidate.restore_review SET consumed=true WHERE account_id=p_account AND review_digest=p_handle AND NOT consumed;
     GET DIAGNOSTICS changed=ROW_COUNT;
     IF changed<>1 THEN RAISE EXCEPTION 'restore review conflict' USING ERRCODE='40001'; END IF;
     IF p_operation='cancel' THEN
      result:='{"status":"restore-review-cancelled","releaseAdmission":false}'::jsonb;
     ELSE
      result:=jsonb_build_object('status','restore-copy-reviewed','revision',p_revision,'digest',p_digest,'historyVerified',false,'destinationVerified',false,'localRecordsChanged',false,'restoreAuthorized',false,'applyAuthorized',false,'trainingAuthorized',false,'releaseAdmission',false);
     END IF;
    END IF;
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_reader;
ALTER FUNCTION bfit_account.fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean) OWNER TO bfit_training_reader;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_reader;
GRANT EXECUTE ON FUNCTION bfit_account.fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean) TO authenticated;
CREATE FUNCTION public.bfit_fixture_mixed_restore(p_account uuid,p_operation text,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_revision bigint,p_digest text,p_device uuid,p_observation_digest text,p_handle text,p_explicit boolean) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT bfit_account.fixture_mixed_restore(p_account,p_operation,p_identity_revision,p_consent_revision,p_epoch,p_revision,p_digest,p_device,p_observation_digest,p_handle,p_explicit)
$$;
REVOKE ALL ON FUNCTION public.bfit_fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bfit_fixture_mixed_restore(uuid,text,bigint,bigint,bigint,bigint,text,uuid,text,text,boolean) TO authenticated;
