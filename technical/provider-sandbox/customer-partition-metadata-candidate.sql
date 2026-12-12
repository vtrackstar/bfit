-- Dormant nutrition metadata publication. Private gateway must independently replay a native metadata command before invocation. No client grant.
CREATE FUNCTION bfit_account.customer_update_partition_metadata(
 p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_base_revision bigint,p_base_digest text,p_root_raw text,p_root_digest text,p_manifest_raw text,p_manifest_digest text,p_command_raw text,
 p_explicit_training boolean,p_explicit_nutrition boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $metadata$
DECLARE sub uuid;h bfit_training_candidate.head%ROWTYPE;pm bfit_training_candidate.partition_manifest%ROWTYPE;
 prev_root jsonb;next_root jsonb;old_manifest jsonb;new_manifest jsonb;old_shell jsonb;new_shell jsonb;cmd jsonb;next_rev bigint;intent_value text;body_value jsonb;fp text;status_value text;affected bigint;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR p_explicit_training IS DISTINCT FROM true OR p_explicit_nutrition IS DISTINCT FROM true
 OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 2 AND 5000
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_root_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_manifest_digest,'') !~ '^[a-f0-9]{64} OR p_manifest_raw IS NULL OR octet_length(p_manifest_raw)>2000000 OR NOT(p_manifest_raw IS JSON OBJECT WITH UNIQUE KEYS)
 OR p_command_raw IS NULL OR octet_length(p_command_raw)>2000000 OR NOT(p_command_raw IS JSON OBJECT WITH UNIQUE KEYS)
 OR p_root_raw IS NULL OR octet_length(p_root_raw)>300000 OR NOT(p_root_raw IS JSON OBJECT WITH UNIQUE KEYS)
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 IF encode(sha256(convert_to(p_root_raw,'UTF8')),'hex')<>p_root_digest THEN RETURN hold;END IF;
 next_root:=p_root_raw::jsonb;
 IF encode(sha256(convert_to(p_manifest_raw,'UTF8')),'hex')<>p_manifest_digest THEN RETURN hold;END IF;
 new_manifest:=p_manifest_raw::jsonb;cmd:=p_command_raw::jsonb;
 IF coalesce(cmd->>'type','') NOT IN ('habit','save-library','favorite') THEN RETURN hold;END IF;
 IF jsonb_typeof(new_manifest->'shellRaw') IS DISTINCT FROM 'string'
 OR NOT((new_manifest->>'shellRaw') IS JSON OBJECT WITH UNIQUE KEYS)
 OR encode(sha256(convert_to(new_manifest->>'shellRaw','UTF8')),'hex') IS DISTINCT FROM new_manifest->>'shellDigest' THEN RETURN hold;END IF;
 new_shell:=(new_manifest->>'shellRaw')::jsonb;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 next_rev:=p_base_revision+1;intent_value:='customer-partition-metadata-v3:'||p_request::text;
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
  old_manifest:=pm.raw::jsonb;old_shell:=(old_manifest->>'shellRaw')::jsonb;
  IF old_manifest->>'domain' IS DISTINCT FROM 'bfit-partitioned-diary-v2'
   OR (old_manifest->>'revision')::bigint NOT BETWEEN 0 AND 4999
   OR new_manifest IS DISTINCT FROM (old_manifest||jsonb_build_object('revision',(old_manifest->>'revision')::bigint+1,'shellRaw',new_manifest->>'shellRaw','shellDigest',new_manifest->>'shellDigest'))
   OR next_root IS DISTINCT FROM (prev_root||jsonb_build_object('revision',next_rev,'nutritionManifestDigest',p_manifest_digest))
   OR new_shell->'nutrition'->'diary' IS DISTINCT FROM old_shell->'nutrition'->'diary'
   OR new_shell IS DISTINCT FROM (old_shell||jsonb_build_object('revision',(old_manifest->>'revision')::bigint+1,'nutrition',new_shell->'nutrition','habits',new_shell->'habits'))
   OR (cmd->>'type'='habit' AND new_shell->'nutrition' IS DISTINCT FROM old_shell->'nutrition')
   OR (cmd->>'type'<>'habit' AND new_shell->'habits' IS DISTINCT FROM old_shell->'habits')
   OR new_shell->'nutrition'->>'owner' IS DISTINCT FROM sub::text
   OR jsonb_typeof(new_shell->'habits') IS DISTINCT FROM 'object'
   OR jsonb_typeof(new_shell->'nutrition') IS DISTINCT FROM 'object'
   OR (cmd->>'type'='habit' AND new_shell->'habits'->'revision' IS DISTINCT FROM to_jsonb((old_shell->'habits'->>'revision')::bigint+1)) THEN EXIT validate;END IF;
  body_value:=jsonb_build_object('domain','customer-partition-metadata-v3','revision',next_rev,'rootRaw',p_root_raw,'manifestDigest',p_manifest_digest,'commandRaw',p_command_raw);
  fp:=encode(sha256(convert_to(jsonb_build_array(p_account,p_request,sub,(current_setting('request.jwt.claims',true)::jsonb->>'session_id'),p_identity_revision,p_consent_revision,p_epoch,p_base_revision,p_base_digest,p_root_digest,body_value)::text,'UTF8')),'hex');
  IF h.revision=next_rev AND h.digest=p_root_digest AND EXISTS(SELECT 1 FROM bfit_training_candidate.event e WHERE e.account_id=p_account AND e.revision=next_rev AND e.intent=intent_value AND e.base_digest=p_base_digest AND e.next_digest=p_root_digest AND e.fingerprint=fp AND e.body=body_value)
   AND EXISTS(SELECT 1 FROM bfit_training_candidate.partition_manifest m WHERE m.account_id=p_account AND m.head_revision=next_rev AND m.head_digest=p_root_digest AND m.digest=p_manifest_digest AND m.raw=p_manifest_raw) THEN status_value:='replay-noop';EXIT validate;END IF;
  IF h.revision IS DISTINCT FROM p_base_revision OR h.digest IS DISTINCT FROM p_base_digest OR EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND intent IN (intent_value,'customer-partition-diary-v3:'||p_request::text,'customer-partition-workout-v3:'||p_request::text,'customer-partition-cutover-v3:'||p_request::text)) THEN EXIT validate;END IF;
  INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body) VALUES(p_account,next_rev,intent_value,p_base_digest,p_root_digest,fp,body_value);
  INSERT INTO bfit_training_candidate.partition_manifest(account_id,head_revision,head_digest,digest,raw) VALUES(p_account,next_rev,p_root_digest,p_manifest_digest,p_manifest_raw);
  INSERT INTO bfit_training_candidate.partition_manifest_page(account_id,head_revision,ordinal,digest) SELECT account_id,next_rev,ordinal,digest FROM bfit_training_candidate.partition_manifest_page WHERE account_id=p_account AND head_revision=p_base_revision;
  INSERT INTO bfit_training_candidate.partition_entry_index(account_id,head_revision,entry_id,ordinal,sequence,entry_date) SELECT account_id,next_rev,entry_id,ordinal,sequence,entry_date FROM bfit_training_candidate.partition_entry_index WHERE account_id=p_account AND head_revision=p_base_revision;
  UPDATE bfit_training_candidate.head SET revision=next_rev,digest=p_root_digest WHERE account_id=p_account AND generation=1 AND revision=p_base_revision AND digest=p_base_digest;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>1 OR (SELECT count(*) FROM bfit_training_candidate.partition_manifest_page WHERE account_id=p_account AND head_revision=next_rev)<>jsonb_array_length(pm.raw::jsonb->'pages')
   OR (SELECT count(*) FROM bfit_training_candidate.partition_entry_index WHERE account_id=p_account AND head_revision=next_rev)<>(pm.raw::jsonb->>'entryCount')::integer THEN RAISE EXCEPTION 'partition metadata publication conflict' USING ERRCODE='40001';END IF;
  status_value:='partition-metadata-committed';
 END validate;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',next_rev,'generation',1,'digest',p_root_digest,'releaseAdmission',false);
END;
$metadata$;
ALTER FUNCTION bfit_account.customer_update_partition_metadata(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,text,boolean,boolean) OWNER TO bfit_partition_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_update_partition_metadata(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,text,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_native_write_gateway,bfit_customer_history_gateway,bfit_customer_receipt_gateway,bfit_partition_migration_gateway;

 OR p_manifest_raw IS NULL OR octet_length(p_manifest_raw)>2000000 OR NOT(p_manifest_raw IS JSON OBJECT WITH UNIQUE KEYS)
 OR p_command_raw IS NULL OR octet_length(p_command_raw)>2000000 OR NOT(p_command_raw IS JSON OBJECT WITH UNIQUE KEYS)
 OR p_root_raw IS NULL OR octet_length(p_root_raw)>300000 OR NOT(p_root_raw IS JSON OBJECT WITH UNIQUE KEYS)
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 IF encode(sha256(convert_to(p_root_raw,'UTF8')),'hex')<>p_root_digest THEN RETURN hold;END IF;
 next_root:=p_root_raw::jsonb;
 IF encode(sha256(convert_to(p_manifest_raw,'UTF8')),'hex')<>p_manifest_digest THEN RETURN hold;END IF;
 new_manifest:=p_manifest_raw::jsonb;cmd:=p_command_raw::jsonb;
 IF coalesce(cmd->>'type','') NOT IN ('habit','save-library','favorite') THEN RETURN hold;END IF;
 IF jsonb_typeof(new_manifest->'shellRaw') IS DISTINCT FROM 'string'
 OR NOT((new_manifest->>'shellRaw') IS JSON OBJECT WITH UNIQUE KEYS)
 OR encode(sha256(convert_to(new_manifest->>'shellRaw','UTF8')),'hex') IS DISTINCT FROM new_manifest->>'shellDigest' THEN RETURN hold;END IF;
 new_shell:=(new_manifest->>'shellRaw')::jsonb;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 next_rev:=p_base_revision+1;intent_value:='customer-partition-metadata-v3:'||p_request::text;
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
  old_manifest:=pm.raw::jsonb;old_shell:=(old_manifest->>'shellRaw')::jsonb;
  IF old_manifest->>'domain' IS DISTINCT FROM 'bfit-partitioned-diary-v2'
   OR (old_manifest->>'revision')::bigint NOT BETWEEN 0 AND 4999
   OR new_manifest IS DISTINCT FROM (old_manifest||jsonb_build_object('revision',(old_manifest->>'revision')::bigint+1,'shellRaw',new_manifest->>'shellRaw','shellDigest',new_manifest->>'shellDigest'))
   OR next_root IS DISTINCT FROM (prev_root||jsonb_build_object('revision',next_rev,'nutritionManifestDigest',p_manifest_digest))
   OR new_shell->'nutrition'->'diary' IS DISTINCT FROM old_shell->'nutrition'->'diary'
   OR new_shell IS DISTINCT FROM (old_shell||jsonb_build_object('revision',(old_manifest->>'revision')::bigint+1,'nutrition',new_shell->'nutrition','habits',new_shell->'habits'))
   OR (cmd->>'type'='habit' AND new_shell->'nutrition' IS DISTINCT FROM old_shell->'nutrition')
   OR (cmd->>'type'<>'habit' AND new_shell->'habits' IS DISTINCT FROM old_shell->'habits')
   OR new_shell->'nutrition'->>'owner' IS DISTINCT FROM sub::text THEN EXIT validate;END IF;
  body_value:=jsonb_build_object('domain','customer-partition-metadata-v3','revision',next_rev,'rootRaw',p_root_raw,'manifestDigest',p_manifest_digest,'commandRaw',p_command_raw);
  fp:=encode(sha256(convert_to(jsonb_build_array(p_account,p_request,sub,(current_setting('request.jwt.claims',true)::jsonb->>'session_id'),p_identity_revision,p_consent_revision,p_epoch,p_base_revision,p_base_digest,p_root_digest,body_value)::text,'UTF8')),'hex');
  IF h.revision=next_rev AND h.digest=p_root_digest AND EXISTS(SELECT 1 FROM bfit_training_candidate.event e WHERE e.account_id=p_account AND e.revision=next_rev AND e.intent=intent_value AND e.base_digest=p_base_digest AND e.next_digest=p_root_digest AND e.fingerprint=fp AND e.body=body_value)
   AND EXISTS(SELECT 1 FROM bfit_training_candidate.partition_manifest m WHERE m.account_id=p_account AND m.head_revision=next_rev AND m.head_digest=p_root_digest AND m.digest=p_manifest_digest AND m.raw=p_manifest_raw) THEN status_value:='replay-noop';EXIT validate;END IF;
  IF h.revision IS DISTINCT FROM p_base_revision OR h.digest IS DISTINCT FROM p_base_digest OR EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND intent IN (intent_value,'customer-partition-diary-v3:'||p_request::text,'customer-partition-workout-v3:'||p_request::text,'customer-partition-cutover-v3:'||p_request::text)) THEN EXIT validate;END IF;
  INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body) VALUES(p_account,next_rev,intent_value,p_base_digest,p_root_digest,fp,body_value);
  INSERT INTO bfit_training_candidate.partition_manifest(account_id,head_revision,head_digest,digest,raw) VALUES(p_account,next_rev,p_root_digest,p_manifest_digest,p_manifest_raw);
  INSERT INTO bfit_training_candidate.partition_manifest_page(account_id,head_revision,ordinal,digest) SELECT account_id,next_rev,ordinal,digest FROM bfit_training_candidate.partition_manifest_page WHERE account_id=p_account AND head_revision=p_base_revision;
  INSERT INTO bfit_training_candidate.partition_entry_index(account_id,head_revision,entry_id,ordinal,sequence,entry_date) SELECT account_id,next_rev,entry_id,ordinal,sequence,entry_date FROM bfit_training_candidate.partition_entry_index WHERE account_id=p_account AND head_revision=p_base_revision;
  UPDATE bfit_training_candidate.head SET revision=next_rev,digest=p_root_digest WHERE account_id=p_account AND generation=1 AND revision=p_base_revision AND digest=p_base_digest;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>1 OR (SELECT count(*) FROM bfit_training_candidate.partition_manifest_page WHERE account_id=p_account AND head_revision=next_rev)<>jsonb_array_length(pm.raw::jsonb->'pages')
   OR (SELECT count(*) FROM bfit_training_candidate.partition_entry_index WHERE account_id=p_account AND head_revision=next_rev)<>(pm.raw::jsonb->>'entryCount')::integer THEN RAISE EXCEPTION 'partition metadata publication conflict' USING ERRCODE='40001';END IF;
  status_value:='partition-metadata-committed';
 END validate;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',next_rev,'generation',1,'digest',p_root_digest,'releaseAdmission',false);
END;
$metadata$;
ALTER FUNCTION bfit_account.customer_update_partition_metadata(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,text,boolean,boolean) OWNER TO bfit_partition_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_update_partition_metadata(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,text,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_native_write_gateway,bfit_customer_history_gateway,bfit_customer_receipt_gateway,bfit_partition_migration_gateway;
