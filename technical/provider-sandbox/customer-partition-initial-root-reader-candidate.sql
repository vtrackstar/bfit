-- Read-only initial partition generation root, manifest or bounded page.
-- All reads bind exact current generation and root digest. No restore authority.
CREATE FUNCTION bfit_account.customer_initial_partition_root_read(p_account uuid,p_root_digest text,p_manifest_digest text,p_ordinal integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $read$
DECLARE sub uuid;root_raw text;manifest_raw text;result jsonb;legacy jsonb;receipt jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR coalesce(p_root_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_manifest_digest,'') !~ '^[a-f0-9]{64}$'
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
 AND h.generation=1 AND h.revision=2 AND h.digest=p_root_digest
 AND e.next_digest=h.digest AND e.body->>'domain'='customer-partition-cutover-v3'
 AND e.body->>'manifestDigest'=p_manifest_digest AND m.head_digest=h.digest AND m.digest=p_manifest_digest
 AND encode(sha256(convert_to(e.body->>'rootRaw','UTF8')),'hex')=h.digest AND encode(sha256(convert_to(m.raw,'UTF8')),'hex')=m.digest
 AND (e.body->>'rootRaw')::jsonb->>'nutritionManifestDigest'=m.digest
 AND (e.body->>'rootRaw')::jsonb->>'legacyDigest'=e.base_digest;
 IF root_raw IS NOT NULL THEN
  IF p_ordinal=-1 THEN
   SELECT jsonb_build_object('revision',a.revision,'digest',a.digest,'body',a.body),jsonb_build_object('revision',rc.revision,'intent',rc.intent,'fingerprint',rc.fingerprint,'digest',rc.digest)
    INTO legacy,receipt FROM bfit_training_candidate.anchor a JOIN bfit_training_candidate.initial_receipt rc USING(account_id,revision)
    WHERE a.account_id=p_account AND a.revision=1 AND a.digest=root_raw::jsonb->>'legacyDigest' AND rc.digest=a.digest;
   IF legacy IS NOT NULL THEN result:=jsonb_build_object('status','partition-root-ready','revision',2,'generation',1,'rootRaw',root_raw,'manifestRaw',manifest_raw,'legacyAnchor',legacy,'initialReceipt',receipt,'releaseAdmission',false);END IF;
  ELSE
   SELECT jsonb_build_object('status','partition-page-ready','ordinal',p_ordinal,'digest',pp.digest,'raw',pp.raw,'releaseAdmission',false) INTO result
   FROM bfit_training_candidate.partition_manifest_page mp JOIN bfit_training_candidate.partition_page pp USING(account_id,digest)
   WHERE mp.account_id=p_account AND mp.head_revision=2 AND mp.ordinal=p_ordinal
   AND encode(sha256(convert_to(pp.raw,'UTF8')),'hex')=pp.digest AND manifest_raw::jsonb->'pages'->p_ordinal->>'digest'=pp.digest;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$read$;
ALTER FUNCTION bfit_account.customer_initial_partition_root_read(uuid,text,text,integer) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_initial_partition_root_read(uuid,text,text,integer) FROM PUBLIC,anon,authenticated,service_role,authenticator;
