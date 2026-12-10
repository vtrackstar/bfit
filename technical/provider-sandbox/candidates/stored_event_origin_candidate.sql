-- Rollback-only additive origin metadata for expanded events. Not a migration.
-- No backfill, no raw payload, no key material, no public API or role grants.
-- Writer must insert within the SAME signed, locked event/head transaction.
-- Erasure must explicitly delete this metadata before its referenced event.
CREATE TABLE bfit_training_candidate.event_origin (
 account_id uuid NOT NULL,
 revision bigint NOT NULL CHECK(revision BETWEEN 2 AND 16),
 next_digest text NOT NULL CHECK(next_digest ~ '^[0-9a-f]{64}$'),
 base_digest text NOT NULL CHECK(base_digest ~ '^[0-9a-f]{64}$'),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
 intent text NOT NULL CHECK(intent ~ '^fixture-private-v1-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
 origin_version text NOT NULL CHECK(origin_version='fixture-signed-origin-v1'),
 subject uuid NOT NULL,
 identity_revision bigint NOT NULL CHECK(identity_revision BETWEEN 1 AND 9007199254740991),
 consent_revision bigint NOT NULL CHECK(consent_revision BETWEEN 0 AND 9007199254740991),
 epoch bigint NOT NULL CHECK(epoch BETWEEN 1 AND 9007199254740991),
 validator_seal text NOT NULL CHECK(validator_seal ~ '^[0-9a-f]{64}$'),
 write_kid text NOT NULL CHECK(write_kid ~ '^[a-z0-9-]{1,64}$'),
 PRIMARY KEY(account_id,revision),
 FOREIGN KEY(account_id,revision,next_digest)
  REFERENCES bfit_training_candidate.event(account_id,revision,next_digest) ON DELETE RESTRICT
);
ALTER TABLE bfit_training_candidate.event_origin ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.event_origin FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_training_candidate.event_origin FROM PUBLIC;

-- This comparison is an additional storage fence, NOT receipt authorization.
-- Caller must independently verify a fresh separate receipt signature and
-- reconstruct current subject/session/identity/consent/epoch under locks.
-- Historical export intentionally does not require origin backfill.
CREATE FUNCTION bfit_account.candidate_match_receipt_origin(
 p_account uuid,p_revision bigint,p_intent text,p_subject uuid,
 p_identity bigint,p_consent bigint,p_epoch bigint,p_digest text
) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT COALESCE(
 current_setting('bfit.training_account',true)=p_account::text
 AND current_setting('bfit.training_subject',true)=p_subject::text
 AND EXISTS(
  SELECT 1 FROM bfit_training_candidate.event e
  JOIN bfit_training_candidate.event_origin o USING(account_id,revision,next_digest)
  WHERE e.account_id=p_account AND e.revision=p_revision
    AND e.intent=p_intent AND e.intent=o.intent
    AND e.base_digest=o.base_digest AND e.fingerprint=o.fingerprint
    AND e.fingerprint=bfit_account.qa_delta_fingerprint(e.body)
    AND e.body->>'baseDigest'=e.base_digest AND e.body->>'nextDigest'=e.next_digest
    AND e.next_digest=p_digest AND o.origin_version='fixture-signed-origin-v1'
    AND o.subject=p_subject AND o.identity_revision=p_identity
    AND o.consent_revision=p_consent AND o.epoch=p_epoch
 ),false)
$$;
REVOKE ALL ON FUNCTION bfit_account.candidate_match_receipt_origin(uuid,bigint,text,uuid,bigint,bigint,bigint,text) FROM PUBLIC;
