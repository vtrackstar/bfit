-- Candidate only. Apply after 002 in a rollback-only provider rehearsal.
-- No raw payload is accessible through public or authenticated database roles.
ALTER TABLE bfit_account_candidate.account_state ADD COLUMN lifecycle text NOT NULL DEFAULT 'active' CHECK(lifecycle IN ('active','paused','deletion-review'));
ALTER TABLE bfit_account_candidate.account_state ADD COLUMN consent_revision bigint NOT NULL DEFAULT 0 CHECK(consent_revision>=0);
ALTER TABLE bfit_account_candidate.account_state ADD CHECK(lifecycle='active' OR NOT sync_enabled);
ALTER TABLE bfit_account_candidate.sync_receipt DROP CONSTRAINT sync_receipt_state_check;
ALTER TABLE bfit_account_candidate.sync_receipt ADD CHECK(state IN ('open','abandoned','committed'));
CREATE TABLE bfit_account_candidate.record_blob (
 subject uuid NOT NULL REFERENCES bfit_account_candidate.account_state(subject),
 digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'), raw text NOT NULL,
 PRIMARY KEY(subject,digest)
);
CREATE TABLE bfit_account_candidate.sync_manifest (
 subject uuid NOT NULL REFERENCES bfit_account_candidate.account_state(subject),
 revision bigint NOT NULL CHECK(revision>0),intent uuid NOT NULL,digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(subject,revision),UNIQUE(subject,intent),
 FOREIGN KEY(subject,intent) REFERENCES bfit_account_candidate.sync_receipt(subject,intent)
);
CREATE TABLE bfit_account_candidate.sync_manifest_row (
 subject uuid NOT NULL,revision bigint NOT NULL,key text NOT NULL,blob_digest text NOT NULL,
 PRIMARY KEY(subject,revision,key),
 FOREIGN KEY(subject,revision) REFERENCES bfit_account_candidate.sync_manifest(subject,revision),
 FOREIGN KEY(subject,blob_digest) REFERENCES bfit_account_candidate.record_blob(subject,digest)
);
ALTER TABLE bfit_account_candidate.record_blob ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account_candidate.record_blob FORCE ROW LEVEL SECURITY;
ALTER TABLE bfit_account_candidate.sync_manifest ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account_candidate.sync_manifest FORCE ROW LEVEL SECURITY;
ALTER TABLE bfit_account_candidate.sync_manifest_row ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account_candidate.sync_manifest_row FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_account_candidate.record_blob,bfit_account_candidate.sync_manifest,bfit_account_candidate.sync_manifest_row FROM PUBLIC,anon,authenticated;
-- No client policies. All raw record access must go through reviewed trusted service.
