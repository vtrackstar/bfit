-- Rollback-only receipt route. A separately signed READ domain is mandatory.
-- The fixture installation derives verify_receipt_ticket from the already
-- qualified verifier by exact name/domain substitution. Never deploy.
GRANT EXECUTE ON FUNCTION bfit_admission_fixture.verify_receipt_ticket(bytea,jsonb,jsonb,bigint) TO bfit_fixture_session_owner;
SET LOCAL ROLE bfit_fixture_session_owner;
CREATE FUNCTION bfit_private_fence_fixture.receipt_fixture(p_ticket jsonb,p_account uuid,p_intent text,p_revision bigint,p_candidate_digest text,p_now bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE hold constant jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
 e jsonb; k bfit_private_fence_fixture.key_slot%ROWTYPE; u bfit_private_fence_fixture.subject_state%ROWTYPE; s bfit_private_fence_fixture.session_state%ROWTYPE; a bfit_private_fence_fixture.account_state%ROWTYPE; ev bfit_private_fence_fixture.event%ROWTYPE; observed jsonb; base_raw text; next_raw text; head_raw text;
BEGIN
 IF p_account IS NULL OR p_intent IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 2 AND 16 OR p_now IS NULL OR p_candidate_digest IS NULL OR p_candidate_digest !~ '^[0-9a-f]{64}$' THEN RETURN hold; END IF;
 SELECT * INTO k FROM bfit_private_fence_fixture.key_slot WHERE singleton FOR SHARE;
 IF NOT FOUND OR NOT bfit_admission_fixture.verify_receipt_ticket(k.material,p_ticket,p_ticket->'envelope',p_now) THEN RETURN hold; END IF;
 e:=p_ticket->'envelope';
 IF e->>'account' IS DISTINCT FROM p_account::text OR e->>'intent' IS DISTINCT FROM p_intent OR e->>'expectedRevision' IS DISTINCT FROM (p_revision-1)::text OR e->>'candidateDigest' IS DISTINCT FROM p_candidate_digest THEN RETURN hold; END IF;
 SELECT * INTO u FROM bfit_private_fence_fixture.subject_state WHERE subject=(e->>'subject')::uuid FOR SHARE;
 IF NOT FOUND OR NOT u.confirmed OR u.anonymous OR u.deleted OR u.role_name<>'authenticated' OR (u.banned_until IS NOT NULL AND u.banned_until>p_now) THEN RETURN hold; END IF;
 SELECT * INTO s FROM bfit_private_fence_fixture.session_state WHERE session_id=(e->>'session')::uuid AND subject=u.subject FOR SHARE;
 IF NOT FOUND OR (s.not_after IS NOT NULL AND s.not_after<=p_now) THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 SELECT * INTO a FROM bfit_private_fence_fixture.account_state WHERE account_id=p_account AND subject=u.subject FOR SHARE;
 IF NOT FOUND OR a.lifecycle<>'active' OR NOT a.consent_enabled OR a.generation<>0 OR a.revision<p_revision OR a.revision>16 THEN RETURN hold; END IF;
 SELECT * INTO ev FROM bfit_private_fence_fixture.event WHERE account_id=p_account AND intent=p_intent AND revision=p_revision;
 IF NOT FOUND OR ev.body->>'nextDigest' IS DISTINCT FROM p_candidate_digest OR ev.fingerprint IS DISTINCT FROM bfit_account.qa_delta_fingerprint(ev.body) THEN RETURN hold; END IF;
 base_raw:=bfit_private_fence_fixture.recover(p_account,p_revision-1);
 next_raw:=bfit_private_fence_fixture.recover(p_account,p_revision);
 head_raw:=bfit_private_fence_fixture.recover(p_account,a.revision);
 IF base_raw IS NULL OR next_raw IS NULL OR head_raw IS NULL OR encode(sha256(convert_to(head_raw,'UTF8')),'hex') IS DISTINCT FROM a.digest OR bfit_account.candidate_scope_delta(base_raw,next_raw,p_revision) IS DISTINCT FROM ev.body THEN RETURN hold; END IF;
 observed:=jsonb_build_object('subject',u.subject::text,'session',s.session_id::text,'account',a.account_id::text,'intent',ev.intent,'expectedRevision',ev.revision-1,'baseDigest',ev.body->>'baseDigest','candidateDigest',ev.body->>'nextDigest','scope',ev.body->>'scope','identityRevision',a.identity_revision,'consentRevision',a.consent_revision,'epoch',a.epoch,'validatorSeal',k.seal,'issuedAt',e->'issuedAt','expiresAt',e->'expiresAt');
 IF NOT bfit_admission_fixture.verify_receipt_ticket(k.material,p_ticket,observed,p_now) THEN RETURN hold; END IF;
 RETURN jsonb_build_object('status','fixture-replay-noop','revision',ev.revision,'digest',ev.body->>'nextDigest','releaseAdmission',false);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN hold;
END;
$$;
REVOKE ALL ON FUNCTION bfit_private_fence_fixture.receipt_fixture(jsonb,uuid,text,bigint,text,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_private_fence_fixture.receipt_fixture(jsonb,uuid,text,bigint,text,bigint) TO bfit_fixture_service_entry;
RESET ROLE;
