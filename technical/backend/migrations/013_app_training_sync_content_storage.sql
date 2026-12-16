-- Synthetic content-addressed record storage. Preserve legacy evidence untouched.
-- No global deduplication across accounts; all payload references are owner-scoped.
CREATE TABLE bfit_synthetic.app_training_sync_blob (
 tenant text NOT NULL, owner_id text NOT NULL, digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'), raw text NOT NULL,
 PRIMARY KEY(tenant,owner_id,digest)
);
CREATE TABLE bfit_synthetic.app_training_sync_manifest (
 tenant text NOT NULL, owner_id text NOT NULL, revision bigint NOT NULL CHECK(revision BETWEEN 1 AND 1000000),
 intent text NOT NULL, digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(tenant,owner_id,revision), UNIQUE(tenant,intent),
 FOREIGN KEY(tenant,intent) REFERENCES bfit_synthetic.app_training_sync_receipt(tenant,intent)
);
CREATE TABLE bfit_synthetic.app_training_sync_manifest_row (
 tenant text NOT NULL, owner_id text NOT NULL, revision bigint NOT NULL, key text NOT NULL, blob_digest text NOT NULL,
 PRIMARY KEY(tenant,owner_id,revision,key),
 FOREIGN KEY(tenant,owner_id,revision) REFERENCES bfit_synthetic.app_training_sync_manifest(tenant,owner_id,revision),
 FOREIGN KEY(tenant,owner_id,blob_digest) REFERENCES bfit_synthetic.app_training_sync_blob(tenant,owner_id,digest)
);
REVOKE ALL ON bfit_synthetic.app_training_sync_blob,bfit_synthetic.app_training_sync_manifest,bfit_synthetic.app_training_sync_manifest_row FROM PUBLIC,bfit_fixture_reader;
CREATE TRIGGER sync_blob_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON bfit_synthetic.app_training_sync_blob FOR EACH STATEMENT EXECUTE FUNCTION bfit_synthetic.reject_app_delivery_mutation();
CREATE TRIGGER sync_manifest_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON bfit_synthetic.app_training_sync_manifest FOR EACH STATEMENT EXECUTE FUNCTION bfit_synthetic.reject_app_delivery_mutation();
CREATE TRIGGER sync_manifest_row_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON bfit_synthetic.app_training_sync_manifest_row FOR EACH STATEMENT EXECUTE FUNCTION bfit_synthetic.reject_app_delivery_mutation();
