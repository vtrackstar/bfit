-- Synthetic-only reviewed snapshot and atomic receipt completion.
CREATE TABLE bfit_synthetic.app_training_sync_snapshot (
 tenant text NOT NULL,
 owner_id text NOT NULL CHECK(owner_id ~ '^fixture-[a-z0-9-]{1,62}$'),
 revision bigint NOT NULL CHECK(revision BETWEEN 1 AND 1000000),
 intent text NOT NULL,
 digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='array'),
 PRIMARY KEY(tenant,owner_id,revision), UNIQUE(tenant,intent),
 FOREIGN KEY(tenant,intent) REFERENCES bfit_synthetic.app_training_sync_receipt(tenant,intent)
);
REVOKE ALL ON bfit_synthetic.app_training_sync_snapshot FROM PUBLIC,bfit_fixture_reader;
CREATE TRIGGER app_training_sync_snapshot_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON bfit_synthetic.app_training_sync_snapshot FOR EACH STATEMENT EXECUTE FUNCTION bfit_synthetic.reject_app_delivery_mutation();
ALTER TABLE bfit_synthetic.app_training_sync_receipt DROP CONSTRAINT app_training_sync_receipt_state_check;
ALTER TABLE bfit_synthetic.app_training_sync_receipt ADD CHECK(state IN ('open','abandoned','committed'));
