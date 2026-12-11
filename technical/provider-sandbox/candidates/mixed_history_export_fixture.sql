-- Rollback-only local qualification; NEVER apply this file to hosted data.
-- Existing session helper, reader role, account lock and RLS; no new table.
CREATE FUNCTION bfit_account.fixture_mixed_export(p_account uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; sid uuid; h bfit_training_candidate.head%ROWTYPE; a jsonb; e jsonb; initial bfit_training_candidate.initial_receipt%ROWTYPE; n bigint; sz bigint; an bigint; az bigint; result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_explicit IS DISTINCT FROM true OR p_account IS NULL OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.admitted_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 sid:=(auth.jwt()->>'session_id')::uuid;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 result:=hold;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused') AND i.revision=p_identity_revision AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF FOUND AND h.revision BETWEEN 1 AND 401 AND h.generation=0 THEN
   SELECT count(*),coalesce(sum(octet_length(body::text)),0) INTO n,sz FROM bfit_training_candidate.event WHERE account_id=p_account;
   SELECT count(*),coalesce(sum(octet_length(body::text)),0) INTO an,az FROM bfit_training_candidate.anchor WHERE account_id=p_account;
   SELECT * INTO initial FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account;
   IF n=h.revision-1 AND an BETWEEN 1 AND 26 AND sz+az<=4194304 AND initial.revision=1 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1 AND digest=initial.digest) THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('revision',revision,'digest',digest,'body',body) ORDER BY revision),'[]'::jsonb) INTO a FROM bfit_training_candidate.anchor WHERE account_id=p_account;
    SELECT coalesce(jsonb_agg(jsonb_build_object('revision',revision,'intent',intent,'baseDigest',base_digest,'nextDigest',next_digest,'fingerprint',fingerprint,'body',body) ORDER BY revision),'[]'::jsonb) INTO e FROM bfit_training_candidate.event WHERE account_id=p_account;
    result:=jsonb_build_object('status','qa-training-export','account',p_account,'subject',sub,'session',sid,'identityRevision',p_identity_revision,'consentRevision',p_consent_revision,'consentEpoch',p_epoch,'head',jsonb_build_object('revision',h.revision,'generation',h.generation,'digest',h.digest),'anchors',a,'events',e,'completeAccountExport',false,'releaseAdmission',false);
    IF octet_length(result::text)>4194304 THEN result:=hold; END IF;
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub OR (auth.jwt()->>'session_id')::uuid IS DISTINCT FROM sid THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.fixture_mixed_export(uuid,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
-- Ownership transfer and grants below are for disposable CI only.
GRANT EXECUTE ON FUNCTION bfit_account.admitted_session_subject() TO bfit_training_reader;
GRANT USAGE ON SCHEMA auth TO bfit_training_reader;
GRANT EXECUTE ON FUNCTION auth.jwt() TO bfit_training_reader;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_reader;
ALTER FUNCTION bfit_account.fixture_mixed_export(uuid,bigint,bigint,bigint,boolean) OWNER TO bfit_training_reader;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_reader;
GRANT EXECUTE ON FUNCTION bfit_account.fixture_mixed_export(uuid,bigint,bigint,bigint,boolean) TO authenticated;

-- Same owner-scoped API wrapper shape as existing QA RPC; CI ONLY.
CREATE FUNCTION public.bfit_fixture_mixed_export(p_account uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_explicit boolean) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT bfit_account.fixture_mixed_export(p_account,p_identity_revision,p_consent_revision,p_epoch,p_explicit)
$$;
REVOKE ALL ON FUNCTION public.bfit_fixture_mixed_export(uuid,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bfit_fixture_mixed_export(uuid,bigint,bigint,bigint,boolean) TO authenticated;
