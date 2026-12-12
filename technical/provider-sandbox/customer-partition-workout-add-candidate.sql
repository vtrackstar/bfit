-- Generation-one native workout family addition, sharing the same head as
-- nutrition. Trusted native semantic review is a prerequisite. No live grant.
GRANT EXECUTE ON FUNCTION bfit_account.customer_canonical_native(text) TO bfit_partition_writer;
CREATE FUNCTION bfit_account.customer_add_partition_workout(
 p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_base_revision bigint,p_base_digest text,p_root_raw text,p_root_digest text,p_source_digest text,
 p_explicit_training boolean,p_explicit_nutrition boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $workout$
DECLARE sub uuid;h bfit_training_candidate.head%ROWTYPE;pm bfit_training_candidate.partition_manifest%ROWTYPE;
 prev_root jsonb;next_root jsonb;native_raw text;k text;new_blob text;n bigint;next_rev bigint;intent_value text;body_value jsonb;fp text;status_value text;affected bigint;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR p_explicit_training IS DISTINCT FROM true OR p_explicit_nutrition IS DISTINCT FROM true
 OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 2 AND 5000
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_root_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_root_raw IS NULL OR octet_length(p_root_raw)>300000 OR NOT(p_root_raw IS JSON OBJECT WITH UNIQUE KEYS)
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 IF encode(sha256(convert_to(p_root_raw,'UTF8')),'hex')<>p_root_digest THEN RETURN hold;END IF;
 next_root:=p_root_raw::jsonb;
 IF jsonb_typeof(next_root->'workouts') IS DISTINCT FROM 'array' THEN RETURN hold;END IF;
 SELECT '['||string_agg('['||to_json(x->>0)::text||','||to_json(x->>1)::text||']',',' ORDER BY ord)||']'
 INTO native_raw FROM jsonb_array_elements(next_root->'workouts') WITH ORDINALITY a(x,ord);
 IF native_raw IS NULL OR bfit_account.customer_canonical_native(native_raw) IS DISTINCT FROM native_raw
 OR encode(sha256(convert_to(native_raw,'UTF8')),'hex') IS DISTINCT FROM next_root->>'workoutDigest' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 next_rev:=p_base_revision+1;intent_value:='customer-partition-workout-v3:'||p_request::text;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 <<validate>>
 BEGIN
  IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN EXIT validate;END IF;
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF h.generation IS DISTINCT FROM 1 THEN EXIT validate;END IF;
  SELECT * INTO pm FROM bfit_training_candidate.partition_manifest WHERE account_id=p_account AND head_revision=p_base_revision AND head_digest=p_base_digest;
  SELECT (e.body->>'rootRaw')::jsonb INTO prev_root FROM bfit_training_candidate.event e WHERE e.account_id=p_account AND e.revision=p_base_revision AND e.next_digest=p_base_digest
   AND e.body->>'domain' IN ('customer-partition-cutover-v3','customer-partition-diary-v3','customer-partition-workout-add-v3','customer-partition-workout-update-v3','customer-partition-metadata-v3')
   AND encode(sha256(convert_to(e.body->>'rootRaw','UTF8')),'hex')=p_base_digest;
  IF pm.account_id IS NULL OR prev_root IS NULL OR prev_root->>'nutritionManifestDigest' IS DISTINCT FROM pm.digest OR encode(sha256(convert_to(pm.raw,'UTF8')),'hex')<>pm.digest THEN EXIT validate;END IF;
  IF next_root IS DISTINCT FROM (prev_root||jsonb_build_object('revision',next_rev,'workouts',next_root->'workouts','workoutDigest',next_root->>'workoutDigest')) THEN EXIT validate;END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(prev_root->'workouts') x WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(next_root->'workouts') y WHERE y=x))
   OR jsonb_array_length(next_root->'workouts')<>jsonb_array_length(prev_root->'workouts')+1 THEN EXIT validate;END IF;
  SELECT count(*),min(y->>0),min(y->>1) INTO n,k,new_blob FROM jsonb_array_elements(next_root->'workouts') y
   WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(prev_root->'workouts') x WHERE x->>0=y->>0);
  IF n<>1 THEN EXIT validate;END IF;
  body_value:=jsonb_build_object('domain','customer-partition-workout-add-v3','revision',next_rev,'rootRaw',p_root_raw,'manifestDigest',pm.digest,'key',k,'newBlobDigest',encode(sha256(convert_to(new_blob,'UTF8')),'hex'),'sourceDigest',p_source_digest);
  fp:=encode(sha256(convert_to(jsonb_build_array(p_account,p_request,sub,(current_setting('request.jwt.claims',true)::jsonb->>'session_id'),p_identity_revision,p_consent_revision,p_epoch,p_base_revision,p_base_digest,p_root_digest,body_value)::text,'UTF8')),'hex');
  IF h.revision=next_rev AND h.digest=p_root_digest AND EXISTS(SELECT 1 FROM bfit_training_candidate.event e WHERE e.account_id=p_account AND e.revision=next_rev AND e.intent=intent_value AND e.base_digest=p_base_digest AND e.next_digest=p_root_digest AND e.fingerprint=fp AND e.body=body_value)
   AND EXISTS(SELECT 1 FROM bfit_training_candidate.partition_manifest m WHERE m.account_id=p_account AND m.head_revision=next_rev AND m.head_digest=p_root_digest AND m.digest=pm.digest AND m.raw=pm.raw) THEN status_value:='replay-noop';EXIT validate;END IF;
  IF h.revision IS DISTINCT FROM p_base_revision OR h.digest IS DISTINCT FROM p_base_digest OR EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND intent IN (intent_value,'customer-partition-diary-v3:'||p_request::text,'customer-partition-cutover-v3:'||p_request::text,'customer-partition-metadata-v3:'||p_request::text)) THEN EXIT validate;END IF;
  INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body) VALUES(p_account,next_rev,intent_value,p_base_digest,p_root_digest,fp,body_value);
  INSERT INTO bfit_training_candidate.partition_manifest(account_id,head_revision,head_digest,digest,raw) VALUES(p_account,next_rev,p_root_digest,pm.digest,pm.raw);
  INSERT INTO bfit_training_candidate.partition_manifest_page(account_id,head_revision,ordinal,digest) SELECT account_id,next_rev,ordinal,digest FROM bfit_training_candidate.partition_manifest_page WHERE account_id=p_account AND head_revision=p_base_revision;
  INSERT INTO bfit_training_candidate.partition_entry_index(account_id,head_revision,entry_id,ordinal,sequence,entry_date) SELECT account_id,next_rev,entry_id,ordinal,sequence,entry_date FROM bfit_training_candidate.partition_entry_index WHERE account_id=p_account AND head_revision=p_base_revision;
  UPDATE bfit_training_candidate.head SET revision=next_rev,digest=p_root_digest WHERE account_id=p_account AND generation=1 AND revision=p_base_revision AND digest=p_base_digest;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>1 OR (SELECT count(*) FROM bfit_training_candidate.partition_manifest_page WHERE account_id=p_account AND head_revision=next_rev)<>jsonb_array_length(pm.raw::jsonb->'pages')
   OR (SELECT count(*) FROM bfit_training_candidate.partition_entry_index WHERE account_id=p_account AND head_revision=next_rev)<>(pm.raw::jsonb->>'entryCount')::integer THEN RAISE EXCEPTION 'partition workout publication conflict' USING ERRCODE='40001';END IF;
  status_value:='partition-workout-committed';
 END validate;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',next_rev,'generation',1,'digest',p_root_digest,'releaseAdmission',false);
END;
$workout$;
ALTER FUNCTION bfit_account.customer_add_partition_workout(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,boolean,boolean) OWNER TO bfit_partition_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_add_partition_workout(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_native_write_gateway,bfit_customer_history_gateway,bfit_customer_receipt_gateway,bfit_partition_migration_gateway;
