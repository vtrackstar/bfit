-- Isolated source-compatible reader, not a migration or exposed RPC.
-- Only a trusted caller with existing RLS binding and account lock may invoke.
-- Storage parity is not provenance, consent, native validation or admission.
-- The private-v1 namespace here is fictional; no production intent decision.
CREATE FUNCTION bfit_account.candidate_read_stored_chain(p_account uuid,p_target bigint,p_export boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE h bfit_training_candidate.head%ROWTYPE; a bfit_training_candidate.anchor%ROWTYPE;
 e bfit_training_candidate.event%ROWTYPE; raw text; nxt text; target_raw text; d text;
 idx bigint:=1; expanded boolean:=false; records jsonb:='[]'::jsonb; byte_total bigint:=0;
BEGIN
 IF p_account IS NULL OR p_target IS NULL OR p_target NOT BETWEEN 1 AND 16 OR p_export IS NULL
 OR current_setting('bfit.training_account',true) IS DISTINCT FROM p_account::text
 OR coalesce(current_setting('bfit.training_subject',true),'')='' THEN RETURN NULL; END IF;
 SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
 IF NOT FOUND OR h.generation<>0 OR h.revision NOT BETWEEN 1 AND 16 OR p_target>h.revision
 OR (p_export AND p_target<>h.revision) THEN RETURN NULL; END IF;
 SELECT * INTO a FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1;
 IF NOT FOUND OR octet_length(a.body::text)>1048576
 OR (SELECT count(*) FROM bfit_training_candidate.anchor WHERE account_id=p_account)<>1
 OR (SELECT count(*) FROM bfit_training_candidate.event WHERE account_id=p_account)<>h.revision-1
 OR a.body->'digest' IS DISTINCT FROM to_jsonb(a.digest) THEN RETURN NULL; END IF;
 raw:=bfit_account.candidate_recover_scope_chain(a.body,'[]'::jsonb,1);
 IF raw IS NULL THEN RETURN NULL; END IF;
 IF p_target=1 THEN target_raw:=raw; END IF;
 IF p_export THEN
  records:=jsonb_build_array(jsonb_build_object('revision',1,'digest',a.digest,'payload',raw));
  IF octet_length(records::text)>750000 THEN RETURN NULL; END IF;
 END IF;
 FOR e IN SELECT * FROM bfit_training_candidate.event WHERE account_id=p_account ORDER BY revision LOOP
  idx:=idx+1;byte_total:=byte_total+octet_length(e.body::text);
  IF idx<>e.revision OR idx>h.revision OR byte_total>4194304
  OR octet_length(e.body::text)>1048576 OR e.base_digest IS DISTINCT FROM encode(sha256(convert_to(raw,'UTF8')),'hex')
  OR e.body->'baseDigest' IS DISTINCT FROM to_jsonb(e.base_digest)
  OR e.body->'nextDigest' IS DISTINCT FROM to_jsonb(e.next_digest)
  OR e.fingerprint IS DISTINCT FROM bfit_account.qa_delta_fingerprint(e.body) THEN RETURN NULL; END IF;
  nxt:=bfit_account.candidate_apply_scope_delta(raw,e.body,idx);
  IF nxt IS NULL THEN RETURN NULL; END IF;
  IF e.intent ~ '^fixture-hosted-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
   IF expanded OR bfit_account.qa_weekend_delta(raw,nxt,idx) IS DISTINCT FROM e.body THEN RETURN NULL; END IF;
  ELSIF e.intent ~ '^fixture-private-v1-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
   expanded:=true; -- storage replay only; not proof of original signed authority
  ELSE RETURN NULL; END IF;
  raw:=nxt;
  IF idx=p_target THEN target_raw:=raw; END IF;
  IF p_export THEN
   records:=records||jsonb_build_array(jsonb_build_object('revision',idx,'digest',e.next_digest,'payload',raw));
   IF octet_length(records::text)>750000 THEN RETURN NULL; END IF;
  END IF;
 END LOOP;
 IF idx<>h.revision OR encode(sha256(convert_to(raw,'UTF8')),'hex') IS DISTINCT FROM h.digest OR target_raw IS NULL THEN RETURN NULL; END IF;
 IF p_export THEN
  RETURN jsonb_build_object('format','bfit-fixture-mixed-history-v1','scope','synchronized-training-history-only','highWater',h.revision,'records',records,'completeAccountExport',false,'localRecordsChanged',false,'releaseAdmission',false);
 END IF;
 d:=encode(sha256(convert_to(target_raw,'UTF8')),'hex');
 RETURN jsonb_build_object('revision',p_target,'digest',d,'payload',target_raw,'localRecordsChanged',false,'restoreAuthorized',false,'releaseAdmission',false);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR untranslatable_character THEN RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.candidate_read_stored_chain(uuid,bigint,boolean) FROM PUBLIC;
