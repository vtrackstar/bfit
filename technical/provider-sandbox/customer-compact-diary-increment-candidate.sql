-- Bound recovery from most recent checkpoint, not all lifetime history.
CREATE FUNCTION bfit_account.customer_compact_history_capacity(p_account uuid,p_revision bigint,p_body jsonb,p_rows jsonb,p_digest text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $capacity$
DECLARE cp bigint; cp_body jsonb; used_bytes bigint; ec bigint; bad bigint;
BEGIN
 IF p_account IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 2 AND 5001 OR p_body IS NULL OR p_rows IS NULL
 OR current_setting('bfit.training_account',true) IS DISTINCT FROM p_account::text
 OR coalesce(current_setting('bfit.training_subject',true),'')='' THEN RETURN false;END IF;
 cp:=1+((p_revision-2)/128)*128;
 SELECT body INTO cp_body FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=cp;
 IF cp_body IS NULL THEN RETURN false;END IF;
 SELECT count(*),coalesce(sum(octet_length(body::text)),0),count(*) FILTER(WHERE body->>'domain' IS DISTINCT FROM 'customer-mixed-diary-delta-v2')
 INTO ec,used_bytes,bad FROM bfit_training_candidate.event WHERE account_id=p_account AND revision>cp AND revision<p_revision;
 IF ec<>p_revision-cp-1 OR bad<>0 THEN RETURN false;END IF;
 IF used_bytes+octet_length(cp_body::text)+octet_length(p_body::text)>8388608 THEN RETURN false;END IF;
 IF (p_revision-1)%128=0 AND octet_length(jsonb_build_object('revision',p_revision,'digest',p_digest,'rows',p_rows)::text)>8388608 THEN RETURN false;END IF;
 RETURN true;
END;
$capacity$;
REVOKE ALL ON FUNCTION bfit_account.customer_compact_history_capacity(uuid,bigint,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated,service_role,authenticator;
GRANT EXECUTE ON FUNCTION bfit_account.customer_compact_history_capacity(uuid,bigint,jsonb,jsonb,text) TO bfit_training_writer;

-- Private compact v2 diary chain, initial mixed anchor only, no v1 conversion or gateway grant.
GRANT EXECUTE ON FUNCTION bfit_account.customer_canonical_mixed_initial(text,uuid) TO bfit_training_writer;
CREATE FUNCTION bfit_account.customer_append_reviewed_compact_diary(
 p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_base_revision bigint,p_base_digest text,p_prior_rows text,p_next_rows text,
 p_source_digest text,p_next_digest text,p_entry_raw text,p_explicit_training boolean,p_explicit_nutrition boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $append$
DECLARE sub uuid;old_raw text;new_raw text;old_rows jsonb;new_rows jsonb;
 changed_key text;old_blob text;new_blob text;changes bigint;next_rev bigint;
 intent_value text;fp text;body_value jsonb;status_value text;affected bigint;
 hd bfit_training_candidate.head%ROWTYPE;e bfit_training_candidate.event%ROWTYPE;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_explicit_training IS DISTINCT FROM true OR p_explicit_nutrition IS DISTINCT FROM true
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 5000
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
 -- Existing family inventory is preserved. Adding/removing a family needs a
 -- separate review path; changing more than one family cannot enter this lane.
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(old_rows) x FULL JOIN jsonb_array_elements(new_rows) y
   ON x->>0=y->>0 WHERE x IS NULL OR y IS NULL) THEN RETURN hold;END IF;
 SELECT count(*),min(x->>0),min(x->>1),min(y->>1)
 INTO changes,changed_key,old_blob,new_blob
 FROM jsonb_array_elements(old_rows) x JOIN jsonb_array_elements(new_rows) y ON x->>0=y->>0
 WHERE x->>1 IS DISTINCT FROM y->>1;
 IF p_entry_raw IS NULL OR octet_length(p_entry_raw)>2000000 OR NOT (p_entry_raw IS JSON OBJECT WITH UNIQUE KEYS) THEN RETURN hold;END IF;
 IF changes<>1 OR changed_key IS DISTINCT FROM 'bfit-nutrition-v1:'||sub::text THEN RETURN hold;END IF;
 -- Independent sealed semantic replay is required before this structural check.
 IF (new_blob::jsonb->>'revision')::numeric IS DISTINCT FROM (old_blob::jsonb->>'revision')::numeric+1
 OR jsonb_typeof(new_blob::jsonb#>'{nutrition,diary,entries}') IS DISTINCT FROM 'array'
 OR jsonb_typeof(old_blob::jsonb#>'{nutrition,diary,entries}') IS DISTINCT FROM 'array' THEN RETURN hold;END IF;
 IF jsonb_array_length(new_blob::jsonb#>'{nutrition,diary,entries}')<>jsonb_array_length(old_blob::jsonb#>'{nutrition,diary,entries}')+1
 OR ((new_blob::jsonb#>'{nutrition,diary,entries}') - (jsonb_array_length(new_blob::jsonb#>'{nutrition,diary,entries}')-1)) IS DISTINCT FROM (old_blob::jsonb#>'{nutrition,diary,entries}') THEN RETURN hold;END IF;
 IF (((new_blob::jsonb #- ARRAY['nutrition','diary','entries']::text[]) #- ARRAY['nutrition','diary','revision']::text[]) - 'revision'::text) IS DISTINCT FROM (((old_blob::jsonb #- ARRAY['nutrition','diary','entries']::text[]) #- ARRAY['nutrition','diary','revision']::text[]) - 'revision'::text)
 OR coalesce(new_blob::jsonb#>>'{nutrition,diary,revision}','') !~ '^[0-9]{1,16}$'
 OR coalesce(old_blob::jsonb#>>'{nutrition,diary,revision}','') !~ '^[0-9]{1,16}$'
 OR (new_blob::jsonb#>>'{nutrition,diary,revision}')::numeric IS DISTINCT FROM (old_blob::jsonb#>>'{nutrition,diary,revision}')::numeric+1 THEN RETURN hold;END IF;
 IF (p_entry_raw::jsonb) IS DISTINCT FROM ((new_blob::jsonb#>'{nutrition,diary,entries}') -> -1)
 OR jsonb_array_length(new_blob::jsonb#>'{nutrition,diary,entries}')>5000
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(old_blob::jsonb#>'{nutrition,diary,entries}') x WHERE (x->>'id')=(p_entry_raw::jsonb->>'id'))
 OR coalesce(p_entry_raw::jsonb->>'id','') !~ '^[A-Za-z0-9_-]{1,96}$' THEN RETURN hold;END IF;
 next_rev:=p_base_revision+1;intent_value:='customer-mixed-diary-append-v1:'||p_request::text;
 body_value:=jsonb_build_object('domain','customer-mixed-diary-delta-v2','revision',next_rev,
   'key',changed_key,'oldBlobDigest',encode(sha256(convert_to(old_blob,'UTF8')),'hex'),
   'newBlobDigest',encode(sha256(convert_to(new_blob,'UTF8')),'hex'),
   'entryRaw',p_entry_raw,'sourceDigest',p_source_digest,'baseDigest',p_base_digest,'nextDigest',p_next_digest);
 fp:=encode(sha256(convert_to(jsonb_build_array('customer-mixed-diary-append-v1',p_account,p_request,sub,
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
    AND body->>'domain' ='customer-mixed-diary-delta-v2')) THEN
   -- Require a customer first-link anchor, never a QA history.
   IF EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1 AND body->>'domain'='customer-mixed-initial-v1')
      AND (p_base_revision<>1 OR EXISTS(SELECT 1 FROM bfit_training_candidate.anchor
      WHERE account_id=p_account AND revision=1 AND digest=p_base_digest AND body->'rows'=old_rows)) THEN
    IF NOT bfit_account.customer_compact_history_capacity(p_account,next_rev,body_value,new_rows,p_next_digest) THEN
     status_value:=NULL;
    ELSE
    INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body)
      VALUES(p_account,next_rev,intent_value,p_base_digest,p_next_digest,fp,body_value);
    IF (next_rev-1)%128=0 THEN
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
    OR ((next_rev-1)%128=0 AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.anchor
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
ALTER FUNCTION bfit_account.customer_append_reviewed_compact_diary(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,text,boolean,boolean) OWNER TO bfit_training_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_append_reviewed_compact_diary(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,text,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator;

