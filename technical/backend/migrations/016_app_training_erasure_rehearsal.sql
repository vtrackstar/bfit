-- Synthetic cloud training scope only; no production deployment.
CREATE TABLE bfit_synthetic.app_training_erasure_receipt (
 tenant text NOT NULL, owner_id text NOT NULL,
 evidence_digest text NOT NULL CHECK(evidence_digest ~ '^[a-f0-9]{64}$'),
 counts jsonb NOT NULL CHECK(jsonb_typeof(counts)='object'),
 PRIMARY KEY(tenant,owner_id),
 FOREIGN KEY(tenant,owner_id) REFERENCES bfit_synthetic.app_account_access_fence(tenant,owner_id)
);
REVOKE ALL ON bfit_synthetic.app_training_erasure_receipt FROM PUBLIC,bfit_fixture_reader;
CREATE TRIGGER training_erasure_receipt_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON bfit_synthetic.app_training_erasure_receipt FOR EACH STATEMENT EXECUTE FUNCTION bfit_synthetic.reject_app_delivery_mutation();
-- Keep UPDATE and TRUNCATE forbidden; permit DELETE only for the exact fenced owner
-- inside an explicit transaction-local rehearsal scope. Not a production privilege model.
CREATE FUNCTION bfit_synthetic.check_training_erasure_row() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF current_database() <> 'bfit_synthetic' OR
    current_setting('bfit.erasure_tenant',true) IS DISTINCT FROM OLD.tenant OR
    current_setting('bfit.erasure_owner',true) IS DISTINCT FROM OLD.owner_id OR
    NOT EXISTS (SELECT 1 FROM bfit_synthetic.app_account_access_fence f
      JOIN bfit_synthetic.app_account_deletion_review r USING(tenant,owner_id)
      WHERE f.tenant=OLD.tenant AND f.owner_id=OLD.owner_id
        AND r.state='eligible-for-rehearsal' AND r.review_revision=f.review_revision
        AND r.evidence_digest=f.evidence_digest
        AND f.evidence_digest=current_setting('bfit.erasure_evidence',true))
 THEN RAISE EXCEPTION 'scoped synthetic erasure denied'; END IF;
 RETURN OLD;
END;
$$;
DROP TRIGGER app_training_sync_snapshot_immutable ON bfit_synthetic.app_training_sync_snapshot;
CREATE TRIGGER app_training_sync_snapshot_immutable BEFORE UPDATE OR TRUNCATE ON bfit_synthetic.app_training_sync_snapshot FOR EACH STATEMENT EXECUTE FUNCTION bfit_synthetic.reject_app_delivery_mutation();
CREATE TRIGGER scoped_erase BEFORE DELETE ON bfit_synthetic.app_training_sync_snapshot FOR EACH ROW EXECUTE FUNCTION bfit_synthetic.check_training_erasure_row();
DROP TRIGGER sync_blob_immutable ON bfit_synthetic.app_training_sync_blob;
CREATE TRIGGER sync_blob_immutable BEFORE UPDATE OR TRUNCATE ON bfit_synthetic.app_training_sync_blob FOR EACH STATEMENT EXECUTE FUNCTION bfit_synthetic.reject_app_delivery_mutation();
CREATE TRIGGER scoped_erase BEFORE DELETE ON bfit_synthetic.app_training_sync_blob FOR EACH ROW EXECUTE FUNCTION bfit_synthetic.check_training_erasure_row();
DROP TRIGGER sync_manifest_immutable ON bfit_synthetic.app_training_sync_manifest;
CREATE TRIGGER sync_manifest_immutable BEFORE UPDATE OR TRUNCATE ON bfit_synthetic.app_training_sync_manifest FOR EACH STATEMENT EXECUTE FUNCTION bfit_synthetic.reject_app_delivery_mutation();
CREATE TRIGGER scoped_erase BEFORE DELETE ON bfit_synthetic.app_training_sync_manifest FOR EACH ROW EXECUTE FUNCTION bfit_synthetic.check_training_erasure_row();
DROP TRIGGER sync_manifest_row_immutable ON bfit_synthetic.app_training_sync_manifest_row;
CREATE TRIGGER sync_manifest_row_immutable BEFORE UPDATE OR TRUNCATE ON bfit_synthetic.app_training_sync_manifest_row FOR EACH STATEMENT EXECUTE FUNCTION bfit_synthetic.reject_app_delivery_mutation();
CREATE TRIGGER scoped_erase BEFORE DELETE ON bfit_synthetic.app_training_sync_manifest_row FOR EACH ROW EXECUTE FUNCTION bfit_synthetic.check_training_erasure_row();
