-- Local fixture only. Export is separate from sync, retry and restoration.
-- No public entry, production data or permission changes.
SET LOCAL ROLE bfit_fixture_session_owner;
CREATE FUNCTION bfit_private_fence_fixture.export_fixture(p_ticket jsonb,p_account uuid,p_revision bigint,p_digest text,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE hold constant jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
 e jsonb; observed jsonb; k bfit_private_fence_fixture.validator_state%ROWTYPE; u bfit_private_fence_fixture.subject_state%ROWTYPE; s bfit_private_fence_fixture.session_state%ROWTYPE; a bfit_private_fence_fixture.account_state%ROWTYPE; started bigint; moment bigint; n bigint; raw text; d text; records jsonb:='[]'::jsonb; size_bytes bigint:=0;
BEGIN
 IF p_explicit IS DISTINCT FROM true OR p_account IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 16 OR p_digest IS NULL OR p_digest !~ '^[0-9a-f]{64}$' THEN RETURN hold; END IF;
 started:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 IF NOT bfit_key_rotation_fixture.check_key('export',p_ticket,p_ticket->'ticket'->'envelope',started) THEN RETURN hold; END IF;
 e:=p_ticket->'ticket'->'envelope';
 IF e->>'account' IS DISTINCT FROM p_account::text OR e->>'expectedRevision' IS DISTINCT FROM p_revision::text OR e->>'baseDigest' IS DISTINCT FROM p_digest OR e->>'candidateDigest' IS DISTINCT FROM p_digest OR e->>'intent' IS DISTINCT FROM 'fixture-history-export' OR e->>'scope' IS DISTINCT FROM 'fixture-history-export-v1' THEN RETURN hold; END IF;
 SELECT * INTO k FROM bfit_private_fence_fixture.validator_state WHERE singleton FOR SHARE;
 IF NOT FOUND THEN RETURN hold; END IF;
 SELECT * INTO u FROM bfit_private_fence_fixture.subject_state WHERE subject=(e->>'subject')::uuid FOR SHARE;
 IF NOT FOUND OR NOT u.confirmed OR u.anonymous OR u.deleted OR u.role_name<>'authenticated' OR (u.banned_until IS NOT NULL AND u.banned_until>started) THEN RETURN hold; END IF;
 SELECT * INTO s FROM bfit_private_fence_fixture.session_state WHERE session_id=(e->>'session')::uuid AND subject=u.subject FOR SHARE;
 IF NOT FOUND OR (s.not_after IS NOT NULL AND s.not_after<=started) THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 SELECT * INTO a FROM bfit_private_fence_fixture.account_state WHERE account_id=p_account AND subject=u.subject FOR SHARE;
 IF NOT FOUND OR a.lifecycle NOT IN ('active','paused') OR a.generation<>0 OR a.revision<>p_revision OR a.digest IS DISTINCT FROM p_digest THEN RETURN hold; END IF;
 observed:=jsonb_build_object('subject',u.subject::text,'session',s.session_id::text,'account',a.account_id::text,'intent','fixture-history-export','expectedRevision',a.revision,'baseDigest',a.digest,'candidateDigest',a.digest,'scope','fixture-history-export-v1','identityRevision',a.identity_revision,'consentRevision',a.consent_revision,'epoch',a.epoch,'validatorSeal',k.seal,'issuedAt',e->'issuedAt','expiresAt',e->'expiresAt');
 moment:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 IF moment<started OR (s.not_after IS NOT NULL AND s.not_after<=moment) OR NOT bfit_key_rotation_fixture.check_key('export',p_ticket,observed,moment) THEN RETURN hold; END IF;
 -- Reconstruct every bounded revision, not a partial or latest-only export.
 FOR n IN 1..p_revision LOOP
  raw:=bfit_private_fence_fixture.recover(p_account,n);
  IF raw IS NULL THEN RETURN hold; END IF;
  d:=encode(sha256(convert_to(raw,'UTF8')),'hex');
  IF n=p_revision AND d IS DISTINCT FROM p_digest THEN RETURN hold; END IF;
  size_bytes:=size_bytes+octet_length(raw);
  IF size_bytes>4194304 THEN RETURN hold; END IF;
  records:=records||jsonb_build_array(jsonb_build_object('revision',n,'digest',d,'payload',raw));
 END LOOP;
 IF octet_length(records::text)>8388608 THEN RETURN hold; END IF;
 started:=moment;moment:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 IF moment<started OR (s.not_after IS NOT NULL AND s.not_after<=moment) OR NOT bfit_key_rotation_fixture.check_key('export',p_ticket,observed,moment) THEN RETURN hold; END IF;
 RETURN jsonb_build_object('status','fixture-export-ready','format','bfit-fixture-training-history-v1','scope','synchronized-training-history-only','highWater',p_revision,'records',records,'completeAccountExport',false,'localRecordsChanged',false,'restoreAuthorized',false,'releaseAdmission',false);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN hold;
END;
$$;
REVOKE ALL ON FUNCTION bfit_private_fence_fixture.export_fixture(jsonb,uuid,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_private_fence_fixture.export_fixture(jsonb,uuid,bigint,text,boolean) TO bfit_fixture_service_entry;
RESET ROLE;
