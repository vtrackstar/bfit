-- Isolated restore-copy review only. A destination observation is not proof
-- that a device is empty. No local apply, write or training authorization.
SET LOCAL ROLE bfit_fixture_session_owner;
CREATE TABLE bfit_private_fence_fixture.restore_review(account_id uuid PRIMARY KEY,handle text NOT NULL,body jsonb NOT NULL,expires_at bigint NOT NULL,consumed boolean NOT NULL DEFAULT false);
CREATE FUNCTION bfit_private_fence_fixture.restore_fixture(p_ticket jsonb,p_account uuid,p_revision bigint,p_digest text,p_device uuid,p_observation text,p_operation text,p_handle text,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE hold constant jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
 e jsonb; observed jsonb; k bfit_private_fence_fixture.validator_state%ROWTYPE; u bfit_private_fence_fixture.subject_state%ROWTYPE; s bfit_private_fence_fixture.session_state%ROWTYPE; a bfit_private_fence_fixture.account_state%ROWTYPE; prior bfit_private_fence_fixture.restore_review%ROWTYPE; started bigint; moment bigint; raw text; intent text; binding jsonb; metadata jsonb; h text; result jsonb; n bigint;
BEGIN
 IF p_account IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 16 OR p_digest IS NULL OR p_digest !~ '^[0-9a-f]{64}$' OR p_device IS NULL OR p_observation IS NULL OR p_observation !~ '^[0-9a-f]{64}$' OR p_operation IS NULL OR p_operation NOT IN ('preview','confirm','cancel') THEN RETURN hold; END IF;
 IF p_operation='preview' THEN
  IF p_handle IS NOT NULL OR p_explicit IS DISTINCT FROM false THEN RETURN hold; END IF;
 ELSIF p_handle IS NULL OR p_handle !~ '^[0-9a-f]{64}$' OR p_explicit IS DISTINCT FROM true THEN RETURN hold; END IF;
 intent:='fixture-restore-'||encode(sha256(convert_to(p_operation||':'||p_device::text||':'||p_observation||':'||coalesce(p_handle,'-'),'UTF8')),'hex');
 started:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 IF NOT bfit_key_rotation_fixture.check_key('restore',p_ticket,p_ticket->'ticket'->'envelope',started) THEN RETURN hold; END IF;
 e:=p_ticket->'ticket'->'envelope';
 IF e->>'account' IS DISTINCT FROM p_account::text OR e->>'expectedRevision' IS DISTINCT FROM p_revision::text OR e->>'baseDigest' IS DISTINCT FROM p_digest OR e->>'candidateDigest' IS DISTINCT FROM p_digest OR e->>'intent' IS DISTINCT FROM intent OR e->>'scope' IS DISTINCT FROM 'fixture-history-restore-v1' THEN RETURN hold; END IF;
 SELECT * INTO k FROM bfit_private_fence_fixture.validator_state WHERE singleton FOR SHARE;
 IF NOT FOUND THEN RETURN hold; END IF;
 SELECT * INTO u FROM bfit_private_fence_fixture.subject_state WHERE subject=(e->>'subject')::uuid FOR SHARE;
 IF NOT FOUND OR NOT u.confirmed OR u.anonymous OR u.deleted OR u.role_name<>'authenticated' OR (u.banned_until IS NOT NULL AND u.banned_until>started) THEN RETURN hold; END IF;
 SELECT * INTO s FROM bfit_private_fence_fixture.session_state WHERE session_id=(e->>'session')::uuid AND subject=u.subject FOR SHARE;
 IF NOT FOUND OR (s.not_after IS NOT NULL AND s.not_after<=started) THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 SELECT * INTO a FROM bfit_private_fence_fixture.account_state WHERE account_id=p_account AND subject=u.subject FOR SHARE;
 IF NOT FOUND OR a.lifecycle<>'active' OR NOT a.consent_enabled OR a.generation<>0 OR a.revision<>p_revision OR a.digest IS DISTINCT FROM p_digest THEN RETURN hold; END IF;
 observed:=jsonb_build_object('subject',u.subject::text,'session',s.session_id::text,'account',a.account_id::text,'intent',intent,'expectedRevision',a.revision,'baseDigest',a.digest,'candidateDigest',a.digest,'scope','fixture-history-restore-v1','identityRevision',a.identity_revision,'consentRevision',a.consent_revision,'epoch',a.epoch,'validatorSeal',k.seal,'issuedAt',e->'issuedAt','expiresAt',e->'expiresAt');
 raw:=bfit_private_fence_fixture.recover(p_account,p_revision);
 IF raw IS NULL OR encode(sha256(convert_to(raw,'UTF8')),'hex') IS DISTINCT FROM p_digest THEN RETURN hold; END IF;
 moment:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 IF moment<started OR (s.not_after IS NOT NULL AND s.not_after<=moment) OR NOT bfit_key_rotation_fixture.check_key('restore',p_ticket,observed,moment) THEN RETURN hold; END IF;
 binding:=jsonb_build_object('account',p_account,'subject',u.subject,'session',s.session_id,'device',p_device,'observation',p_observation,'revision',a.revision,'digest',a.digest,'identityRevision',a.identity_revision,'consentRevision',a.consent_revision,'epoch',a.epoch,'generation',a.generation,'validatorSeal',k.seal);
 IF p_operation='preview' THEN
  metadata:=jsonb_build_object('binding',binding,'issuedAt',moment,'nonce',gen_random_uuid());
  h:=encode(sha256(convert_to(metadata::text,'UTF8')),'hex');
  INSERT INTO bfit_private_fence_fixture.restore_review VALUES(p_account,h,metadata,moment+120000,false)
  ON CONFLICT(account_id) DO UPDATE SET handle=excluded.handle,body=excluded.body,expires_at=excluded.expires_at,consumed=false;
  result:=jsonb_build_object('status','fixture-restore-preview','reviewDigest',h,'revision',p_revision,'digest',p_digest,'recordCount',9,'destinationVerified',false,'restoreAuthorized',false,'releaseAdmission',false);
 ELSE
  SELECT * INTO prior FROM bfit_private_fence_fixture.restore_review WHERE account_id=p_account FOR UPDATE;
  IF NOT FOUND OR prior.consumed OR prior.handle<>p_handle OR prior.body->'binding' IS DISTINCT FROM binding OR encode(sha256(convert_to(prior.body::text,'UTF8')),'hex') IS DISTINCT FROM p_handle OR prior.expires_at<>((prior.body->>'issuedAt')::bigint+120000) OR moment>=prior.expires_at OR moment<(prior.body->>'issuedAt')::bigint THEN RETURN hold; END IF;
  UPDATE bfit_private_fence_fixture.restore_review SET consumed=true WHERE account_id=p_account AND handle=p_handle AND NOT consumed;
  GET DIAGNOSTICS n=ROW_COUNT;
  IF n<>1 THEN RAISE EXCEPTION 'fixture rollback' USING ERRCODE='BF001'; END IF;
  IF p_operation='cancel' THEN result:='{"status":"fixture-restore-cancelled","releaseAdmission":false}'::jsonb;
  ELSE result:=jsonb_build_object('status','fixture-restore-copy-reviewed','record',jsonb_build_object('revision',p_revision,'digest',p_digest,'payload',raw),'destinationVerified',false,'localRecordsChanged',false,'restoreAuthorized',false,'applyAuthorized',false,'trainingAuthorized',false,'releaseAdmission',false); END IF;
 END IF;
 started:=moment;moment:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 IF moment<started OR (s.not_after IS NOT NULL AND s.not_after<=moment) OR (p_operation<>'preview' AND moment>=prior.expires_at) OR NOT bfit_key_rotation_fixture.check_key('restore',p_ticket,observed,moment) THEN RAISE EXCEPTION 'fixture rollback' USING ERRCODE='BF001'; END IF;
 RETURN result;
EXCEPTION WHEN SQLSTATE 'BF001' OR invalid_text_representation OR numeric_value_out_of_range THEN RETURN hold;
END;
$$;
REVOKE ALL ON FUNCTION bfit_private_fence_fixture.restore_fixture(jsonb,uuid,bigint,text,uuid,text,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_private_fence_fixture.restore_fixture(jsonb,uuid,bigint,text,uuid,text,text,text,boolean) TO bfit_fixture_service_entry;
RESET ROLE;
