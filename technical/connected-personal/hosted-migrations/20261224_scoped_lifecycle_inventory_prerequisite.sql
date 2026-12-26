-- Hosted restricted lifecycle and inventory prerequisite. No public release or write admission.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='15s';
LOCK TABLE bfit_account.customer_release_gate IN SHARE MODE;
DO $guard$
BEGIN
 IF current_user<>'postgres' OR NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_initial)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_event)
 OR to_regprocedure('bfit_account.customer_initial_history_inventory(uuid)') IS NOT NULL
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid='bfit_account.customer_consent_control(uuid,text,bigint,bigint,bigint,boolean)'::regprocedure AND proowner='bfit_training_controller'::regrole AND prosecdef)
 THEN RAISE EXCEPTION 'host prerequisite changed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_training_controller'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_training_controller','SET') OR has_schema_privilege('bfit_training_controller','bfit_account','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_customer_history_reader'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_customer_history_reader','SET') OR has_schema_privilege('bfit_customer_history_reader','bfit_account','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
END $guard$;
ALTER POLICY scoped_read ON bfit_training_candidate.scoped_consent USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
ALTER POLICY scoped_read ON bfit_training_candidate.scoped_initial USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_initial.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
ALTER POLICY scoped_event_read ON bfit_training_candidate.scoped_event USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_event.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
ALTER POLICY scoped_control_revoke ON bfit_training_candidate.scoped_consent USING(enabled AND revision=epoch AND (revision BETWEEN 1 AND 9007199254740990 AND revision%2=1) AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused'))) WITH CHECK(NOT enabled AND revision=epoch AND (revision BETWEEN 2 AND 9007199254740990 AND revision%2=0) AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
ALTER POLICY scoped_control_reconsent ON bfit_training_candidate.scoped_consent USING(NOT enabled AND revision=epoch AND (revision BETWEEN 2 AND 9007199254740988 AND revision%2=0) AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active')) WITH CHECK(enabled AND revision=epoch AND (revision BETWEEN 3 AND 9007199254740990 AND revision%2=1) AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
GRANT SELECT(user_id) ON public.bfit_account_sync_training_snapshot TO bfit_customer_history_reader;
CREATE POLICY customer_legacy_inventory_read ON public.bfit_account_sync_training_snapshot
 FOR SELECT TO bfit_customer_history_reader
 USING (user_id=NULLIF(current_setting('bfit.training_subject',true),'')::uuid
 AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.auth_subject=user_id
 AND i.account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid
 AND i.lifecycle='active'));
GRANT SELECT(account_id) ON bfit_training_candidate.erasure_receipt,bfit_training_candidate.restore_review TO bfit_customer_history_reader;
CREATE POLICY inventory_scope_read ON bfit_training_candidate.erasure_receipt FOR SELECT TO bfit_customer_history_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=erasure_receipt.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE POLICY inventory_scope_read ON bfit_training_candidate.restore_review FOR SELECT TO bfit_customer_history_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=restore_review.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));

GRANT EXECUTE ON FUNCTION bfit_account.customer_trial_scope_matches(uuid,uuid) TO bfit_customer_history_reader,bfit_training_linker;
GRANT bfit_training_controller TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_controller;
GRANT bfit_customer_history_reader TO postgres WITH ADMIN FALSE, INHERIT FALSE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_customer_history_reader;
SET LOCAL ROLE bfit_training_controller;
CREATE OR REPLACE FUNCTION bfit_account.customer_consent_control(p_account uuid, p_operation text, p_identity_revision bigint, p_consent_revision bigint, p_epoch bigint, p_explicit boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE sub uuid; life text; ir bigint; cr bigint; ep bigint; enabled_now boolean;
 next_life text; next_enabled boolean; changed bigint;
 result jsonb; hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_operation IS NULL OR p_operation NOT IN ('inspect','initialize','enable-sync','pause','resume')
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 IF p_operation IN ('inspect','initialize') THEN
  IF p_explicit IS DISTINCT FROM (p_operation='initialize') OR p_identity_revision IS NOT NULL OR p_consent_revision IS NOT NULL OR p_epoch IS NOT NULL THEN RETURN hold; END IF;
 ELSIF p_explicit IS DISTINCT FROM true OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL THEN RETURN hold; END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 IF bfit_account.customer_trial_scope_matches(sub,NULL) THEN
  IF NOT bfit_account.customer_trial_scope_matches(sub,p_account) OR p_operation NOT IN ('inspect','enable-sync','pause','resume','request-deletion') THEN RETURN hold; END IF;
 ELSIF p_operation NOT IN ('inspect','initialize') AND bfit_account.customer_public_release_enabled() IS DISTINCT FROM true THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 IF p_operation='initialize' THEN
  INSERT INTO bfit_training_candidate.consent(account_id,enabled,revision,epoch)
   SELECT i.account_id,false,0,1 FROM bfit_account.identity i
   WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=1
   ON CONFLICT(account_id) DO NOTHING;
 END IF;
 SELECT i.lifecycle,i.revision,c.revision,c.epoch,c.enabled INTO life,ir,cr,ep,enabled_now
 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub;
 result:=hold;
 IF FOUND THEN
  IF p_operation IN ('inspect','initialize') AND life IN ('active','paused') THEN
   result:=jsonb_build_object('status','account-state','lifecycle',life,'identityRevision',ir,'consentRevision',cr,'epoch',ep,'enabled',enabled_now,'uploadAuthorized',false,'releaseAdmission',false);
  ELSIF ir=p_identity_revision AND cr=p_consent_revision AND ep=p_epoch
    AND greatest(ir,cr,ep)<9007199254740991 THEN
   IF p_operation='enable-sync' AND life='active' AND NOT enabled_now AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account) THEN next_life:='active';next_enabled:=true;
   ELSIF p_operation='pause' AND life='active' THEN next_life:='paused';next_enabled:=false;
   ELSIF p_operation='resume' AND life='paused' THEN next_life:='active';next_enabled:=false;
   END IF;
   IF next_life IS NOT NULL THEN
    -- Global suspension or deletion review closes existing scoped grants.
    -- Resume never silently re-enables them.
    IF p_operation='pause' THEN
     UPDATE bfit_training_candidate.scoped_consent SET enabled=false,revision=revision+1,epoch=epoch+1 WHERE account_id=p_account AND enabled AND revision=epoch AND (revision BETWEEN 1 AND 9007199254740990 AND revision%2=1);
     IF EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND enabled) THEN RAISE EXCEPTION 'scope held' USING ERRCODE='40001';END IF;
    END IF;
    UPDATE bfit_account.identity SET lifecycle=next_life,revision=ir+1 WHERE account_id=p_account AND auth_subject=sub AND revision=ir;
    GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'identity conflict' USING ERRCODE='40001';END IF;
    UPDATE bfit_training_candidate.consent SET enabled=next_enabled,revision=cr+1,epoch=ep+1 WHERE account_id=p_account AND revision=cr AND epoch=ep;
    GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'consent conflict' USING ERRCODE='40001';END IF;
    IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
      WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle=next_life AND i.revision=ir+1 AND c.enabled=next_enabled AND c.revision=cr+1 AND c.epoch=ep+1)
      THEN RAISE EXCEPTION 'control readback conflict' USING ERRCODE='40001';END IF;
    result:=jsonb_build_object('status','control-applied','lifecycle',next_life,'identityRevision',ir+1,'consentRevision',cr+1,'epoch',ep+1,'enabled',next_enabled,'uploadAuthorized',false,'releaseAdmission',false);
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN result;
END;
$function$
;
RESET ROLE;
SET LOCAL ROLE bfit_customer_history_reader;
CREATE FUNCTION bfit_account.customer_initial_history_inventory(p_account uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid; ir bigint; cr bigint; ep bigint; active_sync boolean; life text; occupied boolean; legacy_occupied boolean;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_history_login' OR p_account IS NULL
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>''
 OR coalesce(current_setting('request.jwt.claim',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.sub',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.role',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();
 IF sub IS NULL OR p_account=sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT i.revision,c.revision,c.epoch,c.enabled,i.lifecycle INTO ir,cr,ep,active_sync,life
 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub;
 IF NOT FOUND OR life<>'active' OR ir<1 OR cr<0 OR ep<1 OR active_sync IS DISTINCT FROM false THEN
  PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);RETURN hold;
 END IF;
 SELECT EXISTS(SELECT 1 FROM bfit_training_candidate.head WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.customer_journal WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.erasure_receipt WHERE account_id=p_account)
 OR EXISTS(SELECT 1 FROM bfit_training_candidate.restore_review WHERE account_id=p_account) INTO occupied;
 SELECT EXISTS(SELECT 1 FROM public.bfit_account_sync_training_snapshot WHERE user_id=sub) INTO legacy_occupied;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',CASE WHEN occupied OR legacy_occupied THEN 'candidate-history-present' ELSE 'candidate-history-empty' END,'accountId',p_account,'identityRevision',ir,'consentRevision',cr,'epoch',ep,'legacyInventoryVerified',true,'legacySnapshotPresent',legacy_occupied,'uploadAuthorized',false,'releaseAdmission',false);
END;
$fn$;

REVOKE ALL ON FUNCTION bfit_account.customer_initial_history_inventory(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_initial_history_inventory(uuid) TO bfit_customer_history_gateway;
RESET ROLE;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_controller;
REVOKE bfit_training_controller FROM postgres GRANTED BY postgres RESTRICT;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_customer_history_reader;
REVOKE bfit_customer_history_reader FROM postgres GRANTED BY postgres RESTRICT;
DO $verify$
DECLARE f regprocedure;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_training_controller'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_training_controller','SET') OR has_schema_privilege('bfit_training_controller','bfit_account','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
IF NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid='bfit_customer_history_reader'::regrole AND member='postgres'::regrole AND grantor='supabase_admin'::regrole AND admin_option AND NOT inherit_option AND NOT set_option) OR pg_has_role(current_user,'bfit_customer_history_reader','SET') OR has_schema_privilege('bfit_customer_history_reader','bfit_account','CREATE') THEN RAISE EXCEPTION 'managed role prerequisite held';END IF;
 FOREACH f IN ARRAY ARRAY['bfit_account.customer_initial_history_inventory(uuid)'::regprocedure,'bfit_account.customer_consent_control(uuid,text,bigint,bigint,bigint,boolean)'::regprocedure] LOOP
 IF has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') THEN RAISE EXCEPTION 'public execute held'; END IF;
 END LOOP;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid='bfit_account.customer_initial_history_inventory(uuid)'::regprocedure AND proowner='bfit_customer_history_reader'::regrole AND prosecdef)
 OR NOT has_function_privilege('bfit_customer_history_gateway','bfit_account.customer_initial_history_inventory(uuid)','EXECUTE')
 OR NOT has_function_privilege('bfit_customer_control_gateway','bfit_account.customer_consent_control(uuid,text,bigint,bigint,bigint,boolean)','EXECUTE')
 THEN RAISE EXCEPTION 'restricted owner verification held';END IF;
END $verify$;
COMMIT;
