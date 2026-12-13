-- Latest committed diary event receipt only; no write or restore authority.
CREATE FUNCTION bfit_account.customer_mixed_diary_receipt(
 p_account uuid,p_request uuid,p_base_revision bigint,p_base_digest text,p_next_digest text,p_source_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $receipt$
DECLARE sub uuid;result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 1024
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('status','receipt-verified','revision',e.revision,'digest',e.next_digest,'releaseAdmission',false) INTO result
 FROM bfit_training_candidate.event e JOIN bfit_training_candidate.head h USING(account_id)
 JOIN bfit_account.identity i USING(account_id)
 WHERE e.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused')
 AND e.intent='customer-mixed-diary-append-v1:'||p_request::text AND e.revision=p_base_revision+1
 AND e.base_digest=p_base_digest AND e.next_digest=p_next_digest
 AND e.body->>'domain' ='customer-mixed-diary-addition-v1' AND e.body->>'sourceDigest'=p_source_digest
 AND h.generation=0 AND h.revision=e.revision AND h.digest=e.next_digest
 AND e.body->>'key'='bfit-nutrition-v1:'||sub::text AND e.body->'revision'=to_jsonb(e.revision)
 AND e.body->>'newBlobDigest'=encode(sha256(convert_to(e.body->>'newRaw','UTF8')),'hex')
 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a WHERE a.account_id=p_account AND a.revision=1 AND a.body->>'domain'='customer-mixed-initial-v1');
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$receipt$;
-- Existing SELECT-only receipt reader; no new gateway grant.
ALTER FUNCTION bfit_account.customer_mixed_diary_receipt(uuid,uuid,bigint,text,text,text) OWNER TO bfit_customer_receipt_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_diary_receipt(uuid,uuid,bigint,text,text,text) FROM PUBLIC,anon,authenticated,service_role,authenticator;

-- Latest committed new workout family receipt only; no write or restore authority.
CREATE FUNCTION bfit_account.customer_mixed_family_receipt(
 p_account uuid,p_request uuid,p_base_revision bigint,p_base_digest text,p_next_digest text,p_source_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $receipt$
DECLARE sub uuid;result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 1024
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('status','receipt-verified','revision',e.revision,'digest',e.next_digest,'releaseAdmission',false) INTO result
 FROM bfit_training_candidate.event e JOIN bfit_training_candidate.head h USING(account_id)
 JOIN bfit_account.identity i USING(account_id)
 WHERE e.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused')
 AND e.intent='customer-mixed-diary-append-v1:'||p_request::text AND e.revision=p_base_revision+1
 AND e.base_digest=p_base_digest AND e.next_digest=p_next_digest
 AND e.body->>'domain' ='customer-mixed-family-addition-v1' AND e.body->>'sourceDigest'=p_source_digest
 AND h.generation=0 AND h.revision=e.revision AND h.digest=e.next_digest
 AND e.body->>'key' IN ('bfit-first-pushup-v1','bfit-first-pullup-v1','bfit-first-pistol-squat-v1','bfit-first-5k-dev-v1','bfit-glutes-v1','bfit-mobility-draft-v1','bfit.conditioning.public.v1','bfit-50plus-v1','bfit-weekend-warrior-v1') AND e.body->'revision'=to_jsonb(e.revision)
 AND e.body->>'newBlobDigest'=encode(sha256(convert_to(e.body->>'newRaw','UTF8')),'hex')
 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a WHERE a.account_id=p_account AND a.revision=1 AND a.body->>'domain'='customer-mixed-initial-v1');
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$receipt$;
-- Existing SELECT-only receipt reader; no new gateway grant.
ALTER FUNCTION bfit_account.customer_mixed_family_receipt(uuid,uuid,bigint,text,text,text) OWNER TO bfit_customer_receipt_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_family_receipt(uuid,uuid,bigint,text,text,text) FROM PUBLIC,anon,authenticated,service_role,authenticator;

-- Latest committed workout edit receipt only; no write or restore authority.
CREATE FUNCTION bfit_account.customer_mixed_workout_receipt(
 p_account uuid,p_request uuid,p_base_revision bigint,p_base_digest text,p_next_digest text,p_source_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $receipt$
DECLARE sub uuid;result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 1024
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('status','receipt-verified','revision',e.revision,'digest',e.next_digest,'releaseAdmission',false) INTO result
 FROM bfit_training_candidate.event e JOIN bfit_training_candidate.head h USING(account_id)
 JOIN bfit_account.identity i USING(account_id)
 WHERE e.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused')
 AND e.intent='customer-mixed-diary-append-v1:'||p_request::text AND e.revision=p_base_revision+1
 AND e.base_digest=p_base_digest AND e.next_digest=p_next_digest
 AND e.body->>'domain' ='customer-mixed-workout-edit-v1' AND e.body->>'sourceDigest'=p_source_digest
 AND h.generation=0 AND h.revision=e.revision AND h.digest=e.next_digest
 AND e.body->>'key' IN ('bfit-first-pushup-v1','bfit-first-pullup-v1') AND e.body->'revision'=to_jsonb(e.revision)
 AND e.body->>'newBlobDigest'=encode(sha256(convert_to(e.body->>'newRaw','UTF8')),'hex')
 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a WHERE a.account_id=p_account AND a.revision=1 AND a.body->>'domain'='customer-mixed-initial-v1');
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$receipt$;
-- Existing SELECT-only receipt reader; no new gateway grant.
ALTER FUNCTION bfit_account.customer_mixed_workout_receipt(uuid,uuid,bigint,text,text,text) OWNER TO bfit_customer_receipt_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_workout_receipt(uuid,uuid,bigint,text,text,text) FROM PUBLIC,anon,authenticated,service_role,authenticator;
