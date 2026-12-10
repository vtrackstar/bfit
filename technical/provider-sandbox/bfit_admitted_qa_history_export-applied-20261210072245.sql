-- Hosted sandbox migration readback; bounded QA training history export.
BEGIN;
-- Bounded atomic export of all currently supported QA history revisions.
-- Not a full account export. No writes, restore, erasure or customer admission.
CREATE FUNCTION bfit_account.export_admitted_qa_history(p_account uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; h bfit_training_candidate.head%ROWTYPE; r bfit_training_candidate.initial_receipt%ROWTYPE; raw text; d text; n bigint; records jsonb:='[]'::jsonb; result jsonb;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL OR p_explicit IS DISTINCT FROM true
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.admitted_session_subject();IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 result:=hold;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused') AND i.revision=p_identity_revision AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF h.account_id IS NULL THEN result:='{"status":"no-history","releaseAdmission":false}'::jsonb;
  ELSIF h.generation=0 AND h.revision BETWEEN 1 AND 16 THEN
   SELECT * INTO r FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account;
   IF r.account_id IS NULL OR r.revision<>1 THEN RAISE EXCEPTION 'initial export receipt missing' USING ERRCODE='40001'; END IF;
   FOR n IN 1..h.revision LOOP
    raw:=bfit_account.qa_recover_history(p_account,n);
    IF raw IS NULL THEN RAISE EXCEPTION 'export chain mismatch' USING ERRCODE='40001'; END IF;
    d:=encode(sha256(convert_to(raw,'UTF8')),'hex');
    IF (n=1 AND d IS DISTINCT FROM r.digest) OR (n=h.revision AND d IS DISTINCT FROM h.digest) THEN RAISE EXCEPTION 'export digest mismatch' USING ERRCODE='40001'; END IF;
    records:=records||jsonb_build_array(jsonb_build_object('revision',n,'digest',d,'payload',raw));
    IF octet_length(records::text)>750000 THEN records:=NULL;EXIT; END IF;
   END LOOP;
   IF records IS NOT NULL THEN
    result:=jsonb_build_object('status','export-ready','format','bfit-qa-training-history-v1','scope','synchronized-training-history-only','highWater',h.revision,'records',records,'completeAccountExport',false,'localRecordsChanged',false,'releaseAdmission',false);
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.export_admitted_qa_history(uuid,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT bfit_training_reader TO postgres WITH SET TRUE;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_reader;
ALTER FUNCTION bfit_account.export_admitted_qa_history(uuid,bigint,bigint,bigint,boolean) OWNER TO bfit_training_reader;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_reader;
GRANT bfit_training_reader TO postgres WITH SET FALSE;
GRANT EXECUTE ON FUNCTION bfit_account.export_admitted_qa_history(uuid,bigint,bigint,bigint,boolean) TO authenticated;
CREATE FUNCTION public.bfit_qa_history_export(p_account uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_explicit boolean) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT bfit_account.export_admitted_qa_history(p_account,p_identity_revision,p_consent_revision,p_epoch,p_explicit)
$$;
REVOKE ALL ON FUNCTION public.bfit_qa_history_export(uuid,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bfit_qa_history_export(uuid,bigint,bigint,bigint,boolean) TO authenticated;
COMMIT;
