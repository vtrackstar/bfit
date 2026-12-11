-- Disposable CI only. No client erasure RPC or live operator membership.
CREATE ROLE bfit_fixture_erasure_operator NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE bfit_fixture_erasure_review_owner NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE SCHEMA bfit_mixed_erasure_fixture AUTHORIZATION bfit_fixture_erasure_review_owner;
REVOKE ALL ON SCHEMA bfit_mixed_erasure_fixture FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_mixed_erasure_fixture TO bfit_training_eraser,bfit_fixture_erasure_operator;
SET LOCAL ROLE bfit_fixture_erasure_review_owner;
CREATE TABLE bfit_mixed_erasure_fixture.review(
 account_id uuid PRIMARY KEY, evidence_digest text NOT NULL CHECK(evidence_digest ~ '^[a-f0-9]{64}$'),
 identity_revision bigint NOT NULL, consent_revision bigint NOT NULL, epoch bigint NOT NULL,
 retention_reviewed boolean NOT NULL, retention_hold boolean NOT NULL,
 request_verified boolean NOT NULL, expires_at timestamptz NOT NULL
);
ALTER TABLE bfit_mixed_erasure_fixture.review ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_mixed_erasure_fixture.review FORCE ROW LEVEL SECURITY;
CREATE POLICY review_owner ON bfit_mixed_erasure_fixture.review TO bfit_fixture_erasure_review_owner USING(true) WITH CHECK(true);
REVOKE ALL ON bfit_mixed_erasure_fixture.review FROM PUBLIC,anon,authenticated,service_role,bfit_training_eraser,bfit_fixture_erasure_operator;
CREATE FUNCTION bfit_mixed_erasure_fixture.reviewed(a uuid,d text,ir bigint,cr bigint,ep bigint) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE r bfit_mixed_erasure_fixture.review%ROWTYPE;
BEGIN
 SELECT * INTO r FROM bfit_mixed_erasure_fixture.review WHERE account_id=a FOR SHARE;
 RETURN FOUND AND r.evidence_digest=d AND r.identity_revision=ir AND r.consent_revision=cr AND r.epoch=ep AND r.retention_reviewed AND NOT r.retention_hold AND r.request_verified AND clock_timestamp()<r.expires_at;
END;
$$;
REVOKE ALL ON FUNCTION bfit_mixed_erasure_fixture.reviewed(uuid,text,bigint,bigint,bigint) FROM PUBLIC,anon,authenticated,service_role,bfit_fixture_erasure_operator;
GRANT EXECUTE ON FUNCTION bfit_mixed_erasure_fixture.reviewed(uuid,text,bigint,bigint,bigint) TO bfit_training_eraser;
RESET ROLE;
CREATE FUNCTION bfit_mixed_erasure_fixture.erase(a uuid,d text,ir bigint,cr bigint,ep bigint,explicit boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p bfit_training_candidate.erasure_receipt%ROWTYPE; t text; n bigint; counts jsonb:='{}'; status text;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF a IS NULL OR d IS NULL OR d !~ '^[a-f0-9]{64}$' OR ir IS NULL OR cr IS NULL OR ep IS NULL OR explicit IS DISTINCT FROM true OR coalesce(current_setting('bfit.erasure_account',true),'')<>'' OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text,58241029));
 IF bfit_mixed_erasure_fixture.reviewed(a,d,ir,cr,ep) IS DISTINCT FROM true THEN RETURN hold;END IF;
 PERFORM set_config('bfit.erasure_account',a::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=a AND i.lifecycle='deletion-review' AND i.revision=ir AND NOT c.enabled AND c.revision=cr AND c.epoch=ep) THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
 SELECT * INTO p FROM bfit_training_candidate.erasure_receipt WHERE account_id=a;
 IF FOUND THEN
  IF p.evidence_digest IS DISTINCT FROM d OR p.identity_revision IS DISTINCT FROM ir OR p.consent_revision IS DISTINCT FROM cr OR p.epoch IS DISTINCT FROM ep THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
  counts:=p.counts;status:='replay-noop';
 ELSE
  FOREACH t IN ARRAY ARRAY['restore_review','initial_receipt','anchor','event','head'] LOOP
   EXECUTE format('DELETE FROM bfit_training_candidate.%I WHERE account_id=$1',t) USING a;
   GET DIAGNOSTICS n=ROW_COUNT;counts:=counts||jsonb_build_object(t,n);
  END LOOP;
  INSERT INTO bfit_training_candidate.erasure_receipt VALUES(a,d,ir,cr,ep,counts);
  status:='fictional-training-erased';
 END IF;
 FOREACH t IN ARRAY ARRAY['restore_review','initial_receipt','anchor','event','head'] LOOP
  EXECUTE format('SELECT count(account_id) FROM bfit_training_candidate.%I WHERE account_id=$1',t) INTO n USING a;
  IF n<>0 THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
 END LOOP;
 IF bfit_mixed_erasure_fixture.reviewed(a,d,ir,cr,ep) IS DISTINCT FROM true OR NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=a AND i.lifecycle='deletion-review' AND i.revision=ir AND NOT c.enabled AND c.revision=cr AND c.epoch=ep) THEN RAISE EXCEPTION 'held' USING ERRCODE='P0001';END IF;
 PERFORM set_config('bfit.erasure_account','',true);
 RETURN jsonb_build_object('status',status,'counts',counts,'completeAccountDeletion',false,'localRecordsChanged',false,'releaseAdmission',false);
EXCEPTION WHEN raise_exception OR check_violation OR unique_violation THEN RETURN hold;
END;
$$;
REVOKE ALL ON FUNCTION bfit_mixed_erasure_fixture.erase(uuid,text,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT CREATE ON SCHEMA bfit_mixed_erasure_fixture TO bfit_training_eraser;
ALTER FUNCTION bfit_mixed_erasure_fixture.erase(uuid,text,bigint,bigint,bigint,boolean) OWNER TO bfit_training_eraser;
REVOKE CREATE ON SCHEMA bfit_mixed_erasure_fixture FROM bfit_training_eraser;
GRANT EXECUTE ON FUNCTION bfit_mixed_erasure_fixture.erase(uuid,text,bigint,bigint,bigint,boolean) TO bfit_fixture_erasure_operator;
