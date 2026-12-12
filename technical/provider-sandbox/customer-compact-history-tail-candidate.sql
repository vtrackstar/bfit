-- Read-only checkpoint/tail packet, existing history-reader role and lock.
-- Fresh compact diary-only chain; no v1 migration, gateway grant, or restore.
CREATE FUNCTION bfit_account.customer_compact_history_tail(p_account uuid,p_revision bigint,p_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $tail$
DECLARE sub uuid;cp bigint;cpbody jsonb;cpdigest text;raw text;events jsonb;sz bigint;n bigint;bad bigint;result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 5001 OR coalesce(p_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.head h JOIN bfit_account.identity i USING(account_id)
 WHERE h.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused') AND h.generation=0 AND h.revision=p_revision AND h.digest=p_digest)
 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a WHERE a.account_id=p_account AND a.revision=1 AND a.body->>'domain'='customer-mixed-initial-v1') THEN
  cp:=1+((p_revision-1)/128)*128;
  SELECT digest,body INTO cpdigest,cpbody FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=cp;
  IF cpbody IS NOT NULL AND cpbody->>'digest'=cpdigest AND cpbody->'revision'=to_jsonb(cp) AND jsonb_typeof(cpbody->'rows')='array' THEN
   SELECT '['||string_agg('['||to_json(x->>0)::text||','||to_json(x->>1)::text||']',',' ORDER BY ord)||']' INTO raw
   FROM jsonb_array_elements(cpbody->'rows') WITH ORDINALITY AS a(x,ord);
   SELECT count(*),coalesce(sum(octet_length(body::text)),0),count(*) FILTER(WHERE body->>'domain' IS DISTINCT FROM 'customer-mixed-diary-delta-v2' OR body->>'baseDigest' IS DISTINCT FROM base_digest OR body->>'nextDigest' IS DISTINCT FROM next_digest OR body->'revision' IS DISTINCT FROM to_jsonb(revision))
   INTO n,sz,bad FROM bfit_training_candidate.event WHERE account_id=p_account AND revision>cp AND revision<=p_revision;
   IF raw IS NOT NULL AND octet_length(raw)<=2400000 AND encode(sha256(convert_to(raw,'UTF8')),'hex')=cpdigest AND n=p_revision-cp AND bad=0 AND sz+octet_length(cpbody::text)<=8388608 THEN
    SELECT coalesce(jsonb_agg(body ORDER BY revision),'[]'::jsonb) INTO events FROM bfit_training_candidate.event WHERE account_id=p_account AND revision>cp AND revision<=p_revision;
    result:=jsonb_build_object('status','compact-tail-ready','checkpoint',jsonb_build_object('subject',sub,'revision',cp,'digest',cpdigest,'raw',raw),'tail',events,'releaseAdmission',false);
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$tail$;
ALTER FUNCTION bfit_account.customer_compact_history_tail(uuid,bigint,text) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_compact_history_tail(uuid,bigint,text) FROM PUBLIC,anon,authenticated,service_role,authenticator;
