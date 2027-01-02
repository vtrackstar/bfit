-- REVIEW ONLY. Freeze legacy public snapshot mutation in disposable schema.
-- No destructive migration. Existing historical records remain readable by
-- their existing narrow inventory roles. A future independently authorized
-- erasure/migration lane must explicitly replace this blanket fence.
BEGIN;
CREATE FUNCTION bfit_account.reject_legacy_snapshot_mutation() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path TO pg_catalog AS $fn$
BEGIN
 RAISE EXCEPTION 'legacy snapshot frozen' USING ERRCODE='55000';
END;
$fn$;
REVOKE ALL ON FUNCTION bfit_account.reject_legacy_snapshot_mutation() FROM PUBLIC,anon,authenticated,service_role;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE ON public.bfit_account_sync_training_snapshot FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER bfit_legacy_snapshot_frozen
 BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE ON public.bfit_account_sync_training_snapshot
 FOR EACH STATEMENT EXECUTE FUNCTION bfit_account.reject_legacy_snapshot_mutation();
ALTER TABLE public.bfit_account_sync_training_snapshot ENABLE ALWAYS TRIGGER bfit_legacy_snapshot_frozen;
COMMIT;
-- No application role may disable the trigger. Hosted owner/DDL privileges,
-- actual legacy caller compatibility and full deletion strategy remain held.
