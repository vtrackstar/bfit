-- Read-only current generation-one root and bounded page recovery.
-- No history completeness or restore authorization is inferred.
CREATE FUNCTION bfit_account.customer_partition_current_read(p_account uuid,p_revision bigint,p_root_digest text,p_manifest_digest text,p_ordinal integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $read$
DECLARE sub uuid;root_raw text;manifest_raw text;result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 2 AND 5001
 OR coalesce(p_root_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_manifest_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_ordinal IS NULL OR p_ordinal NOT BETWEEN -1 AND 4095
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT e.body->>'rootRaw',m.raw INTO root_raw,manifest_raw
 FROM bfit_training_candidate.head h JOIN bfit_account.identity i USING(account_id)
 JOIN bfit_training_candidate.event e ON e.account_id=h.account_id AND e.revision=h.revision
 JOIN bfit_training_candidate.partition_manifest m ON m.account_id=h.account_id AND m.head_revision=h.revision
 WHERE h.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused')
 AND h.generation=1 AND h.revision=p_revision AND h.digest=p_root_digest
 AND e.next_digest=h.digest AND ((p_revision=2 AND e.body->>'domain'='customer-partition-cutover-v3') OR (p_revision>2 AND e.body->>'domain' IN ('customer-partition-diary-v3','customer-partition-workout-add-v3','customer-partition-workout-update-v3','customer-partition-metadata-v3')))
 AND e.body->>'manifestDigest'=p_manifest_digest AND m.head_digest=h.digest AND m.digest=p_manifest_digest
 AND encode(sha256(convert_to(e.body->>'rootRaw','UTF8')),'hex')=h.digest AND encode(sha256(convert_to(m.raw,'UTF8')),'hex')=m.digest
 AND (e.body->>'rootRaw')::jsonb->>'nutritionManifestDigest'=m.digest
 AND (e.body->>'rootRaw')::jsonb->>'subject'=sub::text
 AND (e.body->>'rootRaw')::jsonb->>'account'=p_account::text
 AND (e.body->>'rootRaw')::jsonb->'generation'='1'::jsonb
 AND (e.body->>'rootRaw')::jsonb->'revision'=to_jsonb(p_revision);
 IF root_raw IS NOT NULL THEN
  IF p_ordinal=-1 THEN
   result:=jsonb_build_object('status','partition-current-root-ready','revision',p_revision,'generation',1,'rootRaw',root_raw,'manifestRaw',manifest_raw,'releaseAdmission',false);
  ELSE
   SELECT jsonb_build_object('status','partition-page-ready','ordinal',p_ordinal,'digest',pp.digest,'raw',pp.raw,'releaseAdmission',false) INTO result
   FROM bfit_training_candidate.partition_manifest_page mp JOIN bfit_training_candidate.partition_page pp USING(account_id,digest)
   WHERE mp.account_id=p_account AND mp.head_revision=p_revision AND mp.ordinal=p_ordinal
   AND encode(sha256(convert_to(pp.raw,'UTF8')),'hex')=pp.digest AND manifest_raw::jsonb->'pages'->p_ordinal->>'digest'=pp.digest;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$read$;
ALTER FUNCTION bfit_account.customer_partition_current_read(uuid,bigint,text,text,integer) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_partition_current_read(uuid,bigint,text,text,integer) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_partition_write_gateway,bfit_partition_migration_gateway,bfit_customer_native_write_gateway;
