-- Reviewed candidate only; do not apply from CI or to production.
-- Current hosted account client uses admitted enrollment/control RPCs,
-- not the historical direct identity projection. Rehearse current exact
-- hosted client and session-revocation routes before permanent change.
-- No change to schema USAGE, existing definer owners, or RPC grants.
DO $bfit$ DECLARE direct_count int; rpc_count int; policy_count int;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='bfit_account' AND tablename='identity' AND policyname='own_verified_identity_status' AND roles=ARRAY['authenticated']::name[] AND cmd='SELECT') THEN
  RAISE EXCEPTION 'BFIT_IDENTITY_CLOSEOUT_HOLD unexpected legacy policy';
 END IF;
 REVOKE SELECT(account_id,lifecycle,revision,created_at) ON bfit_account.identity FROM authenticated;
 DROP POLICY own_verified_identity_status ON bfit_account.identity;
 SELECT count(*) INTO direct_count FROM pg_attribute a WHERE a.attrelid='bfit_account.identity'::regclass AND a.attnum>0 AND NOT a.attisdropped AND has_column_privilege('authenticated',a.attrelid,a.attnum,'SELECT');
 SELECT count(*) INTO rpc_count FROM pg_proc f JOIN pg_namespace n ON n.oid=f.pronamespace WHERE n.nspname='public' AND f.proname LIKE 'bfit_%' AND has_function_privilege('authenticated',f.oid,'EXECUTE') AND NOT has_function_privilege('anon',f.oid,'EXECUTE');
 SELECT count(*) INTO policy_count FROM pg_policy WHERE polrelid='bfit_account.identity'::regclass;
 IF direct_count<>0 OR rpc_count<>11 OR policy_count<>8 THEN
  RAISE EXCEPTION 'BFIT_IDENTITY_CLOSEOUT_HOLD';
 END IF;
END $bfit$;
