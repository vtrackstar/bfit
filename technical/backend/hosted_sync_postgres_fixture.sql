-- Disposable PostgreSQL qualification only. Never apply to hosted Supabase.
BEGIN;
CREATE SCHEMA bfit_sync_fixture;
CREATE TABLE bfit_sync_fixture.account (
 subject uuid PRIMARY KEY, epoch bigint NOT NULL CHECK(epoch>=0),
 revision bigint NOT NULL CHECK(revision>=0), enabled boolean NOT NULL,
 lifecycle text NOT NULL CHECK(lifecycle IN ('active','paused','deleted')),
 safety_hold boolean NOT NULL
);
CREATE TABLE bfit_sync_fixture.session (
 sid uuid PRIMARY KEY, subject uuid NOT NULL REFERENCES bfit_sync_fixture.account,
 active boolean NOT NULL, expires bigint NOT NULL
);
CREATE TABLE bfit_sync_fixture.receipt (
 subject uuid NOT NULL REFERENCES bfit_sync_fixture.account,
 epoch bigint NOT NULL, request_id uuid NOT NULL,
 digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),
 parent bigint NOT NULL CHECK(parent>=0), revision bigint NOT NULL CHECK(revision=parent+1),
 PRIMARY KEY(subject,epoch,request_id)
);
-- This accepts only trusted fictional inputs. It is not an authentication
-- endpoint; a future server must independently verify proof and consent.
CREATE FUNCTION bfit_sync_fixture.attempt(
 p_subject uuid,p_sid uuid,p_epoch bigint,p_request uuid,p_digest text,
 p_parent bigint,p_now bigint,p_intent_expires bigint,p_consent boolean
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE a bfit_sync_fixture.account%ROWTYPE;
 s bfit_sync_fixture.session%ROWTYPE;
 r bfit_sync_fixture.receipt%ROWTYPE;
BEGIN
 IF p_subject IS NULL OR p_sid IS NULL OR p_epoch IS NULL OR p_request IS NULL
 OR p_digest IS NULL OR p_digest !~ '^[a-f0-9]{64}$' OR p_parent IS NULL
 OR p_now IS NULL OR p_now<0 OR p_intent_expires IS NULL
 OR p_intent_expires<=p_now OR p_intent_expires-p_now>120
 OR p_consent IS DISTINCT FROM true THEN RETURN 'review-required'; END IF;
 -- Same lock order must be used by any future lifecycle/session mutation.
 SELECT * INTO a FROM bfit_sync_fixture.account WHERE subject=p_subject FOR UPDATE;
 IF NOT FOUND OR NOT a.enabled OR a.lifecycle<>'active' OR a.safety_hold OR a.epoch<>p_epoch THEN
 RETURN 'review-required'; END IF;
 SELECT * INTO s FROM bfit_sync_fixture.session WHERE sid=p_sid FOR UPDATE;
 IF NOT FOUND OR s.subject<>p_subject OR NOT s.active OR s.expires<=p_now THEN
 RETURN 'review-required'; END IF;
 SELECT * INTO r FROM bfit_sync_fixture.receipt WHERE subject=p_subject AND epoch=p_epoch AND request_id=p_request;
 IF FOUND THEN
 IF r.digest=p_digest AND r.parent=p_parent THEN RETURN 'fixture-replay-noop'; END IF;
 RETURN 'review-required';
 END IF;
 IF a.revision<>p_parent THEN RETURN 'review-required'; END IF;
 UPDATE bfit_sync_fixture.account SET revision=revision+1 WHERE subject=p_subject;
 INSERT INTO bfit_sync_fixture.receipt VALUES(p_subject,p_epoch,p_request,p_digest,p_parent,p_parent+1);
 RETURN 'fixture-committed';
END;
$$;
REVOKE ALL ON SCHEMA bfit_sync_fixture FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA bfit_sync_fixture FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA bfit_sync_fixture FROM PUBLIC;
COMMIT;
