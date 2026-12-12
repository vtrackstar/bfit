-- Synthetic deletion review state: durable operator work item, not authorization to erase.
CREATE TABLE bfit_synthetic.app_account_deletion_review (
 tenant text NOT NULL, owner_id text NOT NULL, control_revision bigint NOT NULL CHECK(control_revision>0),
 state text NOT NULL CHECK(state IN ('requested','review-blocked','eligible-for-rehearsal')),
 evidence_digest text CHECK(evidence_digest IS NULL OR evidence_digest ~ '^[a-f0-9]{64}$'),
 review_revision bigint NOT NULL DEFAULT 0 CHECK(review_revision>=0),
 PRIMARY KEY(tenant,owner_id),
 FOREIGN KEY(tenant,owner_id) REFERENCES bfit_synthetic.app_training_sync_control(tenant,owner_id),
 CHECK((state='requested' AND evidence_digest IS NULL AND review_revision=0) OR (state<>'requested' AND evidence_digest IS NOT NULL AND review_revision>0))
);
REVOKE ALL ON bfit_synthetic.app_account_deletion_review FROM PUBLIC,bfit_fixture_reader;
