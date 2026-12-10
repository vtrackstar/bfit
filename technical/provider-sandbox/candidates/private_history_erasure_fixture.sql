-- Local isolated fixture only. Operator evidence provisioned by test admin.
-- No provider user deletion, backup erasure, production grant or live data.
CREATE ROLE bfit_fixture_erasure_entry NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE bfit_fixture_erasure_review NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA bfit_private_fence_fixture TO bfit_fixture_erasure_entry,bfit_fixture_erasure_review;
SET LOCAL ROLE bfit_fixture_session_owner;
CREATE TABLE bfit_private_fence_fixture.erasure_review(account_id uuid PRIMARY KEY,review_digest text NOT NULL CHECK(review_digest ~ '^[0-9a-f]{64}$'),identity_revision bigint NOT NULL,consent_revision bigint NOT NULL,epoch bigint NOT NULL,approved boolean NOT NULL,retention_hold boolean NOT NULL,expires_at bigint NOT NULL);
CREATE TABLE bfit_private_fence_fixture.erasure_receipt(account_id uuid PRIMARY KEY,review_digest text NOT NULL,identity_revision bigint NOT NULL,consent_revision bigint NOT NULL,epoch bigint NOT NULL,counts jsonb NOT NULL);
REVOKE ALL ON bfit_private_fence_fixture.erasure_review,bfit_private_fence_fixture.erasure_receipt FROM PUBLIC,anon,authenticated,service_role,bfit_fixture_service_entry;
-- Review authority is separate from execution and never receives history.
GRANT SELECT,INSERT,UPDATE ON bfit_private_fence_fixture.erasure_review TO bfit_fixture_erasure_review;
CREATE FUNCTION bfit_private_fence_fixture.erase_fixture(p_account uuid,p_review_digest text,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE hold constant jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
 a bfit_private_fence_fixture.account_state%ROWTYPE; r bfit_private_fence_fixture.erasure_review%ROWTYPE; prior bfit_private_fence_fixture.erasure_receipt%ROWTYPE; started bigint; moment bigint; n_restore bigint; n_event bigint; n_anchor bigint; counts jsonb;
BEGIN
 IF p_account IS NULL OR p_review_digest IS NULL OR p_review_digest !~ '^[0-9a-f]{64}$' OR p_explicit IS DISTINCT FROM true THEN RETURN hold; END IF;
 started:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 SELECT * INTO a FROM bfit_private_fence_fixture.account_state WHERE account_id=p_account FOR UPDATE;
 IF NOT FOUND OR a.lifecycle<>'deletion-review' OR a.consent_enabled THEN RETURN hold; END IF;
 SELECT * INTO r FROM bfit_private_fence_fixture.erasure_review WHERE account_id=p_account FOR SHARE;
 IF NOT FOUND OR NOT r.approved OR r.retention_hold OR r.review_digest IS DISTINCT FROM p_review_digest OR r.identity_revision<>a.identity_revision OR r.consent_revision<>a.consent_revision OR r.epoch<>a.epoch THEN RETURN hold; END IF;
 moment:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 IF moment<started OR moment>=r.expires_at THEN RETURN hold; END IF;
 SELECT * INTO prior FROM bfit_private_fence_fixture.erasure_receipt WHERE account_id=p_account;
 IF FOUND THEN
  IF prior.review_digest IS DISTINCT FROM p_review_digest OR prior.identity_revision<>a.identity_revision OR prior.consent_revision<>a.consent_revision OR prior.epoch<>a.epoch OR a.generation<>1 OR a.revision<>0 OR a.digest<>repeat('0',64) OR EXISTS(SELECT 1 FROM bfit_private_fence_fixture.anchor WHERE account_id=p_account) OR EXISTS(SELECT 1 FROM bfit_private_fence_fixture.event WHERE account_id=p_account) OR EXISTS(SELECT 1 FROM bfit_private_fence_fixture.restore_review WHERE account_id=p_account) THEN RETURN hold; END IF;
  RETURN jsonb_build_object('status','fixture-erasure-replay-noop','counts',prior.counts,'completeAccountDeletion',false,'backupErasureVerified',false,'localRecordsChanged',false,'releaseAdmission',false);
 END IF;
 IF a.generation<>0 OR a.revision NOT BETWEEN 1 AND 16 THEN RETURN hold; END IF;
 DELETE FROM bfit_private_fence_fixture.restore_review WHERE account_id=p_account; GET DIAGNOSTICS n_restore=ROW_COUNT;
 DELETE FROM bfit_private_fence_fixture.event WHERE account_id=p_account; GET DIAGNOSTICS n_event=ROW_COUNT;
 DELETE FROM bfit_private_fence_fixture.anchor WHERE account_id=p_account; GET DIAGNOSTICS n_anchor=ROW_COUNT;
 IF EXISTS(SELECT 1 FROM bfit_private_fence_fixture.anchor WHERE account_id=p_account) OR EXISTS(SELECT 1 FROM bfit_private_fence_fixture.event WHERE account_id=p_account) OR EXISTS(SELECT 1 FROM bfit_private_fence_fixture.restore_review WHERE account_id=p_account) THEN RAISE EXCEPTION 'fixture rollback' USING ERRCODE='BF001'; END IF;
 counts:=jsonb_build_object('restore_review',n_restore,'event',n_event,'anchor',n_anchor);
 -- Keep the deletion-review fence, but remove training head digest/revision.
 UPDATE bfit_private_fence_fixture.account_state SET generation=1,revision=0,digest=repeat('0',64) WHERE account_id=p_account;
 INSERT INTO bfit_private_fence_fixture.erasure_receipt VALUES(p_account,p_review_digest,a.identity_revision,a.consent_revision,a.epoch,counts);
 started:=moment;moment:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 IF moment<started OR moment>=r.expires_at THEN RAISE EXCEPTION 'fixture rollback' USING ERRCODE='BF001'; END IF;
 RETURN jsonb_build_object('status','fixture-training-erased','counts',counts,'completeAccountDeletion',false,'backupErasureVerified',false,'localRecordsChanged',false,'releaseAdmission',false);
EXCEPTION WHEN SQLSTATE 'BF001' OR unique_violation THEN RETURN hold;
END;
$$;
REVOKE ALL ON FUNCTION bfit_private_fence_fixture.erase_fixture(uuid,text,boolean) FROM PUBLIC,anon,authenticated,service_role,bfit_fixture_service_entry,bfit_fixture_erasure_review;
GRANT EXECUTE ON FUNCTION bfit_private_fence_fixture.erase_fixture(uuid,text,boolean) TO bfit_fixture_erasure_entry;
RESET ROLE;
