-- Synthetic backend: no recreation of synchronized training after an access fence.
CREATE FUNCTION bfit_synthetic.reject_fenced_training_write() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.tenant,58241009));
 IF EXISTS (SELECT 1 FROM bfit_synthetic.app_account_access_fence f
 WHERE f.tenant=NEW.tenant AND f.owner_id=NEW.owner_id)
 THEN RAISE EXCEPTION 'fenced training write denied'; END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER fenced_training_write BEFORE INSERT OR UPDATE ON bfit_synthetic.app_training_sync_receipt FOR EACH ROW EXECUTE FUNCTION bfit_synthetic.reject_fenced_training_write();
CREATE TRIGGER fenced_training_write BEFORE INSERT OR UPDATE ON bfit_synthetic.app_training_sync_snapshot FOR EACH ROW EXECUTE FUNCTION bfit_synthetic.reject_fenced_training_write();
CREATE TRIGGER fenced_training_write BEFORE INSERT OR UPDATE ON bfit_synthetic.app_training_sync_blob FOR EACH ROW EXECUTE FUNCTION bfit_synthetic.reject_fenced_training_write();
CREATE TRIGGER fenced_training_write BEFORE INSERT OR UPDATE ON bfit_synthetic.app_training_sync_manifest FOR EACH ROW EXECUTE FUNCTION bfit_synthetic.reject_fenced_training_write();
CREATE TRIGGER fenced_training_write BEFORE INSERT OR UPDATE ON bfit_synthetic.app_training_sync_manifest_row FOR EACH ROW EXECUTE FUNCTION bfit_synthetic.reject_fenced_training_write();
CREATE TRIGGER scoped_erase BEFORE DELETE ON bfit_synthetic.app_training_sync_receipt FOR EACH ROW EXECUTE FUNCTION bfit_synthetic.check_training_erasure_row();
