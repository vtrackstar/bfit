-- Rollback-only candidate against the existing portable account identity.
-- Not a migration, not a second active storage authority. No client or writer grants.
CREATE SCHEMA bfit_training_candidate;
REVOKE ALL ON SCHEMA bfit_training_candidate FROM PUBLIC,anon,authenticated,service_role,bfit_account_enroller;
CREATE TABLE bfit_training_candidate.head (
 account_id uuid PRIMARY KEY REFERENCES bfit_account.identity(account_id),
 revision bigint NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
 generation bigint NOT NULL DEFAULT 0 CHECK(generation BETWEEN 0 AND 9007199254740991),
 digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$')
);
CREATE TABLE bfit_training_candidate.event (
 account_id uuid NOT NULL REFERENCES bfit_training_candidate.head(account_id),
 revision bigint NOT NULL CHECK(revision BETWEEN 2 AND 9007199254740991),
 intent text NOT NULL CHECK(octet_length(intent) BETWEEN 1 AND 256),
 base_digest text NOT NULL CHECK(base_digest ~ '^[a-f0-9]{64}$'),
 next_digest text NOT NULL CHECK(next_digest ~ '^[a-f0-9]{64}$'),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
 body jsonb NOT NULL CHECK(jsonb_typeof(body)='object' AND octet_length(body::text)<=8000000),
 PRIMARY KEY(account_id,revision),
 UNIQUE(account_id,intent),
 UNIQUE(account_id,revision,next_digest)
);
CREATE TABLE bfit_training_candidate.anchor (
 account_id uuid NOT NULL REFERENCES bfit_training_candidate.head(account_id),
 revision bigint NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991 AND (revision-1)%16=0),
 digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),
 body jsonb NOT NULL CHECK(jsonb_typeof(body)='object' AND octet_length(body::text)<=8000000),
 event_revision bigint GENERATED ALWAYS AS (CASE WHEN revision>1 THEN revision ELSE NULL END) STORED,
 PRIMARY KEY(account_id,revision),
 FOREIGN KEY(account_id,event_revision,digest) REFERENCES bfit_training_candidate.event(account_id,revision,next_digest)
);
ALTER TABLE bfit_training_candidate.head ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.head FORCE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.event ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.event FORCE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.anchor ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.anchor FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA bfit_training_candidate FROM PUBLIC,anon,authenticated,service_role,bfit_account_enroller;
-- No policies, RPCs, login roles, cascades or permissions. Application continuity,
-- verified server identity, control fencing, retention and transactional writer
-- must be qualified before any future narrowly scoped backend role is proposed.
