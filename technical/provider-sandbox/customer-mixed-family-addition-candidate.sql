-- Private reviewed mixed family addition; same shared intent namespace as diary events.
-- Requires separately qualified semantic source review and capacity check. No gateway grant.
CREATE FUNCTION bfit_account.customer_add_reviewed_mixed_family(
 p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_base_revision bigint,p_base_digest text,p_prior_rows text,p_next_rows text,
 p_source_digest text,p_next_digest text,p_explicit_training boolean,p_explicit_nutrition boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $append$
DECLARE sub uuid;old_raw text;new_raw text;old_rows jsonb;new_rows jsonb;
 changed_key text;new_blob text;changes bigint;next_rev bigint;
 intent_value text;fp text;body_value jsonb;status_value text;affected bigint;
 hd bfit_training_candidate.head%ROWTYPE;e bfit_training_candidate.event%ROWTYPE;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_explicit_training IS DISTINCT FROM true OR p_explicit_nutrition IS DISTINCT FROM true
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 1024
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_base_digest=p_next_digest
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 old_raw:=bfit_account.customer_canonical_mixed_initial(p_prior_rows,sub);
 new_raw:=bfit_account.customer_canonical_mixed_initial(p_next_rows,sub);
 IF old_raw IS NULL OR new_raw IS NULL
 OR encode(sha256(convert_to(old_raw,'UTF8')),'hex') IS DISTINCT FROM p_base_digest
 OR encode(sha256(convert_to(new_raw,'UTF8')),'hex') IS DISTINCT FROM p_next_digest THEN RETURN hold;END IF;
 old_rows:=old_raw::jsonb;new_rows:=new_raw::jsonb;
 -- Exactly one new known family, no edits or removals of existing rows.
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(old_rows) x LEFT JOIN jsonb_array_elements(new_rows) y
   ON x->>0=y->>0 WHERE y IS NULL OR x->>1 IS DISTINCT FROM y->>1) THEN RETURN hold;END IF;
 SELECT count(*),min(y->>0),min(y->>1) INTO changes,changed_key,new_blob
 FROM jsonb_array_elements(new_rows) y LEFT JOIN jsonb_array_elements(old_rows) x ON x->>0=y->>0 WHERE x IS NULL;
 IF changes<>1 OR changed_key LIKE 'bfit-nutrition-v1:%' THEN RETURN hold;END IF;
 next_rev:=p_base_revision+1;intent_value:='customer-mixed-diary-append-v1:'||p_request::text;
 body_value:=jsonb_build_object('domain','customer-mixed-family-addition-v1','revision',next_rev,
   'key',changed_key,'newBlobDigest',encode(sha256(convert_to(new_blob,'UTF8')),'hex'),
   'newRaw',new_blob,'sourceDigest',p_source_digest);
 fp:=encode(sha256(convert_to(jsonb_build_array('customer-mixed-family-addition-v1',p_account,p_request,sub,
 (current_setting('request.jwt.claims',true)::jsonb->>'session_id'),p_identity_revision,p_consent_revision,p_epoch,
 p_base_revision,p_base_digest,p_next_digest,body_value)::text,'UTF8')),'hex');
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision
 AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO hd FROM bfit_training_candidate.head WHERE account_id=p_account;
  SELECT * INTO e FROM bfit_training_candidate.event WHERE account_id=p_account AND intent=intent_value;
  IF e.account_id IS NOT NULL THEN
   IF e.revision=next_rev AND e.base_digest=p_base_digest AND e.next_digest=p_next_digest
   AND e.fingerprint=fp AND e.body=body_value AND hd.generation=0 AND hd.revision>=next_rev THEN status_value:='replay-noop';END IF;
  ELSIF hd.revision=p_base_revision AND hd.generation=0 AND hd.digest=p_base_digest
   AND (p_base_revision=1 OR EXISTS(SELECT 1 FROM bfit_training_candidate.event
    WHERE account_id=p_account AND revision=p_base_revision AND next_digest=p_base_digest
    AND body->>'domain' IN ('customer-mixed-diary-addition-v1','customer-mixed-family-addition-v1','customer-mixed-workout-edit-v1'))) THEN
   -- Require a customer first-link anchor, never a QA history.
   IF EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1 AND body->>'domain'='customer-mixed-initial-v1')
      AND (p_base_revision<>1 OR EXISTS(SELECT 1 FROM bfit_training_candidate.anchor
      WHERE account_id=p_account AND revision=1 AND digest=p_base_digest AND body->'rows'=old_rows)) THEN
    IF NOT bfit_account.customer_mixed_history_capacity(p_account,next_rev,body_value,new_rows,p_next_digest) THEN
     status_value:=NULL;
    ELSE
    INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body)
      VALUES(p_account,next_rev,intent_value,p_base_digest,p_next_digest,fp,body_value);
    IF (next_rev-1)%16=0 THEN
     INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body,event_revision)
       VALUES(p_account,next_rev,p_next_digest,jsonb_build_object('revision',next_rev,'digest',p_next_digest,'rows',new_rows),next_rev);
    END IF;
    UPDATE bfit_training_candidate.head SET revision=next_rev,digest=p_next_digest
      WHERE account_id=p_account AND generation=0 AND revision=p_base_revision AND digest=p_base_digest;
    GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>1 THEN RAISE EXCEPTION 'head changed' USING ERRCODE='40001';END IF;
    status_value:='committed';
    END IF;
   END IF;
  END IF;
  IF status_value IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND revision=next_rev
    AND intent=intent_value AND base_digest=p_base_digest AND next_digest=p_next_digest AND fingerprint=fp AND body=body_value)
    OR NOT EXISTS(SELECT 1 FROM bfit_training_candidate.head WHERE account_id=p_account AND generation=0 AND revision>=next_rev
    AND (revision>next_rev OR digest=p_next_digest))
    OR ((next_rev-1)%16=0 AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.anchor
      WHERE account_id=p_account AND revision=next_rev AND digest=p_next_digest
      AND body=jsonb_build_object('revision',next_rev,'digest',p_next_digest,'rows',new_rows)))
    THEN RAISE EXCEPTION 'increment readback conflict' USING ERRCODE='40001';END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',next_rev,'digest',p_next_digest,'releaseAdmission',false);
END;
$append$;
ALTER FUNCTION bfit_account.customer_add_reviewed_mixed_family(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean) OWNER TO bfit_training_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_add_reviewed_mixed_family(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator;

-- Private reviewed single-session strength append; same shared intent namespace as diary events.
-- Requires separately qualified semantic source review and capacity check. No gateway grant.
CREATE FUNCTION bfit_account.customer_edit_reviewed_mixed_workout(
 p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_base_revision bigint,p_base_digest text,p_prior_rows text,p_next_rows text,
 p_source_digest text,p_next_digest text,p_explicit_training boolean,p_explicit_nutrition boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $append$
DECLARE sub uuid;old_raw text;new_raw text;old_rows jsonb;new_rows jsonb;
 changed_key text;new_blob text;old_blob text;prior_log jsonb;next_log jsonb;changes bigint;next_rev bigint;
 intent_value text;fp text;body_value jsonb;status_value text;affected bigint;
 hd bfit_training_candidate.head%ROWTYPE;e bfit_training_candidate.event%ROWTYPE;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_explicit_training IS DISTINCT FROM true OR p_explicit_nutrition IS DISTINCT FROM true
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 1024
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_base_digest=p_next_digest
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 old_raw:=bfit_account.customer_canonical_mixed_initial(p_prior_rows,sub);
 new_raw:=bfit_account.customer_canonical_mixed_initial(p_next_rows,sub);
 IF old_raw IS NULL OR new_raw IS NULL
 OR encode(sha256(convert_to(old_raw,'UTF8')),'hex') IS DISTINCT FROM p_base_digest
 OR encode(sha256(convert_to(new_raw,'UTF8')),'hex') IS DISTINCT FROM p_next_digest THEN RETURN hold;END IF;
 old_rows:=old_raw::jsonb;new_rows:=new_raw::jsonb;
 -- Identical keys and exactly one changed strength journal, preserving
 -- every older session. The service independently replays the native engine.
 IF jsonb_array_length(old_rows)<>jsonb_array_length(new_rows)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(old_rows) x LEFT JOIN jsonb_array_elements(new_rows) y
    ON x->>0=y->>0 WHERE y IS NULL) THEN RETURN hold;END IF;
 SELECT count(*),min(y->>0),min(y->>1),min(x->>1) INTO changes,changed_key,new_blob,old_blob
 FROM jsonb_array_elements(new_rows) y JOIN jsonb_array_elements(old_rows) x ON x->>0=y->>0 WHERE x->>1 IS DISTINCT FROM y->>1;
 IF changes<>1 OR changed_key NOT IN ('bfit-first-pushup-v1','bfit-first-pullup-v1') THEN RETURN hold;END IF;
 prior_log:=old_blob::jsonb->'history';next_log:=new_blob::jsonb->'history';
 IF jsonb_typeof(prior_log) IS DISTINCT FROM 'array' OR jsonb_typeof(next_log) IS DISTINCT FROM 'array' THEN RETURN hold;END IF;
 IF jsonb_array_length(next_log)<>jsonb_array_length(prior_log)+1 OR next_log - (-1) IS DISTINCT FROM prior_log
 OR jsonb_typeof(next_log->(-1)) IS DISTINCT FROM 'object' OR next_log->(-1)->>'pain' IS DISTINCT FROM 'no'
 OR next_log->(-1)->>'recovery' IS DISTINCT FROM 'ready'
 OR next_log->(-1)->'changed' IS DISTINCT FROM 'false'::jsonb THEN RETURN hold;END IF;
 next_rev:=p_base_revision+1;intent_value:='customer-mixed-diary-append-v1:'||p_request::text;
 body_value:=jsonb_build_object('domain','customer-mixed-workout-edit-v1','revision',next_rev,
   'key',changed_key,'oldBlobDigest',encode(sha256(convert_to(old_blob,'UTF8')),'hex'),'newBlobDigest',encode(sha256(convert_to(new_blob,'UTF8')),'hex'),
   'newRaw',new_blob,'sourceDigest',p_source_digest);
 fp:=encode(sha256(convert_to(jsonb_build_array('customer-mixed-workout-edit-v1',p_account,p_request,sub,
 (current_setting('request.jwt.claims',true)::jsonb->>'session_id'),p_identity_revision,p_consent_revision,p_epoch,
 p_base_revision,p_base_digest,p_next_digest,body_value)::text,'UTF8')),'hex');
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision
 AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO hd FROM bfit_training_candidate.head WHERE account_id=p_account;
  SELECT * INTO e FROM bfit_training_candidate.event WHERE account_id=p_account AND intent=intent_value;
  IF e.account_id IS NOT NULL THEN
   IF e.revision=next_rev AND e.base_digest=p_base_digest AND e.next_digest=p_next_digest
   AND e.fingerprint=fp AND e.body=body_value AND hd.generation=0 AND hd.revision>=next_rev THEN status_value:='replay-noop';END IF;
  ELSIF hd.revision=p_base_revision AND hd.generation=0 AND hd.digest=p_base_digest
   AND (p_base_revision=1 OR EXISTS(SELECT 1 FROM bfit_training_candidate.event
    WHERE account_id=p_account AND revision=p_base_revision AND next_digest=p_base_digest
    AND body->>'domain' IN ('customer-mixed-diary-addition-v1','customer-mixed-family-addition-v1','customer-mixed-workout-edit-v1'))) THEN
   -- Require a customer first-link anchor, never a QA history.
   IF EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1 AND body->>'domain'='customer-mixed-initial-v1')
      AND (p_base_revision<>1 OR EXISTS(SELECT 1 FROM bfit_training_candidate.anchor
      WHERE account_id=p_account AND revision=1 AND digest=p_base_digest AND body->'rows'=old_rows)) THEN
    IF NOT bfit_account.customer_mixed_history_capacity(p_account,next_rev,body_value,new_rows,p_next_digest) THEN
     status_value:=NULL;
    ELSE
    INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body)
      VALUES(p_account,next_rev,intent_value,p_base_digest,p_next_digest,fp,body_value);
    IF (next_rev-1)%16=0 THEN
     INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body,event_revision)
       VALUES(p_account,next_rev,p_next_digest,jsonb_build_object('revision',next_rev,'digest',p_next_digest,'rows',new_rows),next_rev);
    END IF;
    UPDATE bfit_training_candidate.head SET revision=next_rev,digest=p_next_digest
      WHERE account_id=p_account AND generation=0 AND revision=p_base_revision AND digest=p_base_digest;
    GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>1 THEN RAISE EXCEPTION 'head changed' USING ERRCODE='40001';END IF;
    status_value:='committed';
    END IF;
   END IF;
  END IF;
  IF status_value IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND revision=next_rev
    AND intent=intent_value AND base_digest=p_base_digest AND next_digest=p_next_digest AND fingerprint=fp AND body=body_value)
    OR NOT EXISTS(SELECT 1 FROM bfit_training_candidate.head WHERE account_id=p_account AND generation=0 AND revision>=next_rev
    AND (revision>next_rev OR digest=p_next_digest))
    OR ((next_rev-1)%16=0 AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.anchor
      WHERE account_id=p_account AND revision=next_rev AND digest=p_next_digest
      AND body=jsonb_build_object('revision',next_rev,'digest',p_next_digest,'rows',new_rows)))
    THEN RAISE EXCEPTION 'increment readback conflict' USING ERRCODE='40001';END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',next_rev,'digest',p_next_digest,'releaseAdmission',false);
END;
$append$;
ALTER FUNCTION bfit_account.customer_edit_reviewed_mixed_workout(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean) OWNER TO bfit_training_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_edit_reviewed_mixed_workout(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator;
