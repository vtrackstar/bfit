-- Synthetic private transaction integration only. Never deploy.
GRANT USAGE ON SCHEMA bfit_account TO bfit_fixture_session_owner;
GRANT EXECUTE ON FUNCTION bfit_account.qa_canonical_nine(jsonb),bfit_account.qa_delta_fingerprint(jsonb),bfit_account.candidate_scope_delta(text,text,bigint),bfit_account.candidate_apply_scope_delta(text,jsonb,bigint),bfit_account.candidate_recover_scope_chain(jsonb,jsonb,bigint) TO bfit_fixture_session_owner;
SET LOCAL ROLE bfit_fixture_session_owner;
CREATE TABLE bfit_private_fence_fixture.anchor(account_id uuid PRIMARY KEY REFERENCES bfit_private_fence_fixture.account_state, body jsonb NOT NULL);
CREATE TABLE bfit_private_fence_fixture.event(account_id uuid NOT NULL REFERENCES bfit_private_fence_fixture.account_state, revision bigint NOT NULL CHECK(revision BETWEEN 2 AND 16), intent text NOT NULL, body jsonb NOT NULL, fingerprint text NOT NULL, PRIMARY KEY(account_id,revision), UNIQUE(account_id,intent));
CREATE FUNCTION bfit_private_fence_fixture.recover(p_account uuid,p_target bigint) RETURNS text
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE a jsonb; es jsonb;
BEGIN
 SELECT body INTO a FROM bfit_private_fence_fixture.anchor WHERE account_id=p_account;
 SELECT coalesce(jsonb_agg(jsonb_build_object('revision',revision,'baseDigest',body->'baseDigest','nextDigest',body->'nextDigest','fingerprint',fingerprint,'body',body) ORDER BY revision),'[]'::jsonb) INTO es FROM bfit_private_fence_fixture.event WHERE account_id=p_account AND revision<=p_target;
 RETURN bfit_account.candidate_recover_scope_chain(a,es,p_target);
END;
$$;
REVOKE ALL ON FUNCTION bfit_private_fence_fixture.recover(uuid,bigint) FROM PUBLIC;
CREATE FUNCTION bfit_private_fence_fixture.append_fixture(p_ticket jsonb,p_account uuid,p_intent text,p_revision bigint,p_payload text,p_now bigint,p_final_now bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE hold constant jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb; raw text; d jsonb; scope text; next_digest text; fp text; n integer;
BEGIN
 IF p_payload IS NULL OR octet_length(p_payload)>262144 OR p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 15 OR p_now IS NULL OR p_final_now IS NULL OR p_final_now<p_now THEN RETURN hold; END IF;
 scope:=p_ticket->'envelope'->>'scope';
 next_digest:=encode(sha256(convert_to(p_payload,'UTF8')),'hex');
 -- Check signature and authoritative state before reading history. No raw
 -- record, key or ticket contents leave this function.
 IF NOT bfit_private_fence_fixture.check_session(p_ticket,p_account,p_intent,p_revision,next_digest,scope,p_now) THEN RETURN hold; END IF;
 raw:=bfit_private_fence_fixture.recover(p_account,p_revision);
 IF raw IS NULL THEN RETURN hold; END IF;
 d:=bfit_account.candidate_scope_delta(raw,p_payload,p_revision+1);
 IF d IS NULL OR d->>'scope' IS DISTINCT FROM scope OR d->>'nextDigest' IS DISTINCT FROM next_digest OR d->>'baseDigest' IS DISTINCT FROM p_ticket->'envelope'->>'baseDigest' THEN RETURN hold; END IF;
 IF EXISTS(SELECT 1 FROM bfit_private_fence_fixture.event WHERE account_id=p_account AND intent=p_intent) THEN RETURN hold; END IF;
 fp:=bfit_account.qa_delta_fingerprint(d);
 INSERT INTO bfit_private_fence_fixture.event VALUES(p_account,p_revision+1,p_intent,d,fp);
 IF bfit_private_fence_fixture.recover(p_account,p_revision+1) IS DISTINCT FROM p_payload THEN RAISE EXCEPTION 'fixture rollback' USING ERRCODE='BF001'; END IF;
 -- Recheck while base head is unchanged and locks remain held. Failed
 -- expiry/authority checks roll back the event using PL/pgSQL subtransaction.
 IF NOT bfit_private_fence_fixture.check_session(p_ticket,p_account,p_intent,p_revision,next_digest,scope,p_final_now) THEN RAISE EXCEPTION 'fixture rollback' USING ERRCODE='BF001'; END IF;
 UPDATE bfit_private_fence_fixture.account_state SET revision=p_revision+1,digest=next_digest WHERE account_id=p_account AND revision=p_revision AND digest=d->>'baseDigest';
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN RAISE EXCEPTION 'fixture rollback' USING ERRCODE='BF001'; END IF;
 RETURN jsonb_build_object('status','fixture-committed','revision',p_revision+1,'digest',next_digest,'releaseAdmission',false);
EXCEPTION WHEN SQLSTATE 'BF001' OR unique_violation THEN RETURN hold;
END;
$$;
REVOKE ALL ON FUNCTION bfit_private_fence_fixture.append_fixture(jsonb,uuid,text,bigint,text,bigint,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_private_fence_fixture.append_fixture(jsonb,uuid,text,bigint,text,bigint,bigint) TO bfit_fixture_service_entry;
RESET ROLE;
