-- Exact current-head partition manifest and one indexed page at a time.
-- Old shadow versions remain retained, but cannot be mistaken for current.
CREATE FUNCTION bfit_account.customer_partition_shadow_read(p_account uuid,p_head_revision bigint,p_head_digest text,p_manifest_digest text,p_ordinal integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $read$
DECLARE sub uuid; result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_head_revision IS NULL OR p_head_revision NOT BETWEEN 1 AND 5001
 OR coalesce(p_head_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_manifest_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_ordinal IS NULL OR p_ordinal NOT BETWEEN -1 AND 4095
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.head h JOIN bfit_account.identity i USING(account_id)
 WHERE h.account_id=p_account AND h.revision=p_head_revision AND h.digest=p_head_digest AND h.generation=0 AND i.auth_subject=sub AND i.lifecycle IN ('active','paused')) THEN
  IF p_ordinal=-1 THEN
   SELECT jsonb_build_object('status','partition-manifest-ready','revision',p_head_revision,'digest',p_manifest_digest,'raw',m.raw,'releaseAdmission',false) INTO result
   FROM bfit_training_candidate.partition_manifest m WHERE m.account_id=p_account AND m.head_revision=p_head_revision AND m.head_digest=p_head_digest AND m.digest=p_manifest_digest
   AND encode(sha256(convert_to(m.raw,'UTF8')),'hex')=m.digest;
  ELSE
   SELECT jsonb_build_object('status','partition-page-ready','ordinal',p_ordinal,'digest',pp.digest,'raw',pp.raw,'releaseAdmission',false) INTO result
   FROM bfit_training_candidate.partition_manifest m JOIN bfit_training_candidate.partition_manifest_page mp USING(account_id,head_revision)
   JOIN bfit_training_candidate.partition_page pp ON pp.account_id=mp.account_id AND pp.digest=mp.digest
   WHERE m.account_id=p_account AND m.head_revision=p_head_revision AND m.head_digest=p_head_digest AND m.digest=p_manifest_digest AND mp.ordinal=p_ordinal
   AND encode(sha256(convert_to(m.raw,'UTF8')),'hex')=m.digest
   AND encode(sha256(convert_to(pp.raw,'UTF8')),'hex')=pp.digest
   AND m.raw::jsonb->'pages'->p_ordinal->>'digest'=pp.digest;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$read$;
ALTER FUNCTION bfit_account.customer_partition_shadow_read(uuid,bigint,text,text,integer) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_partition_shadow_read(uuid,bigint,text,text,integer) FROM PUBLIC,anon,authenticated,service_role,authenticator;
