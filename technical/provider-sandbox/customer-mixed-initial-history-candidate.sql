-- Revision-one mixed history only. Reuse existing protected reader role and lock.
-- No gateway grant; no deployment or restoration authority.
CREATE FUNCTION bfit_account.customer_mixed_history_head(p_account uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $head$
DECLARE sub uuid; result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('status','head-verified','revision',h.revision,'generation',h.generation,'digest',h.digest,'releaseAdmission',false) INTO result
 FROM bfit_training_candidate.head h JOIN bfit_account.identity i USING(account_id)
 WHERE h.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused') AND h.generation=0 AND h.revision=1 AND h.digest ~ '^[a-f0-9]{64}$'
 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a WHERE a.account_id=h.account_id AND a.revision=1 AND a.body->>'domain'='customer-mixed-initial-v1');
 PERFORM set_config('bfit.training_subject','',true);
 PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$head$;
ALTER FUNCTION bfit_account.customer_mixed_history_head(uuid) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_history_head(uuid) FROM PUBLIC,anon,authenticated,service_role,authenticator;

CREATE FUNCTION bfit_account.customer_mixed_history_snapshot(p_account uuid,p_revision bigint,p_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $snapshot$
DECLARE sub uuid; h jsonb; anchors jsonb; events jsonb; receipt jsonb; result jsonb; ac bigint; ec bigint; sz bigint;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_revision IS NULL OR p_revision<>1 OR coalesce(p_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('revision',revision,'generation',generation,'digest',digest) INTO h
 FROM bfit_training_candidate.head WHERE account_id=p_account AND revision=p_revision AND generation=0 AND digest=p_digest AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a WHERE a.account_id=p_account AND a.revision=1 AND a.body->>'domain'='customer-mixed-initial-v1');
 IF h IS NOT NULL THEN
  SELECT count(*),coalesce(sum(octet_length(body::text)),0) INTO ac,sz FROM bfit_training_candidate.anchor WHERE account_id=p_account;
  SELECT count(*),sz+coalesce(sum(octet_length(body::text)),0) INTO ec,sz FROM bfit_training_candidate.event WHERE account_id=p_account;
  -- No truncation. Hold before allocating the aggregate if out of bounds.
  IF ac=1+(p_revision-1)/16 AND ec=p_revision-1 AND sz<=8388608 THEN
   SELECT jsonb_agg(jsonb_build_object('revision',revision,'digest',digest,'body',body) ORDER BY revision) INTO anchors FROM bfit_training_candidate.anchor WHERE account_id=p_account;
   SELECT coalesce(jsonb_agg(jsonb_build_object('revision',revision,'intent',intent,'base_digest',base_digest,'next_digest',next_digest,'fingerprint',fingerprint,'body',body) ORDER BY revision),'[]'::jsonb) INTO events FROM bfit_training_candidate.event WHERE account_id=p_account;
   SELECT jsonb_build_object('revision',revision,'intent',intent,'fingerprint',fingerprint,'digest',digest) INTO receipt FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account AND revision=1;
   IF receipt IS NOT NULL THEN result:=jsonb_build_object('status','snapshot-ready','head',h,'anchors',anchors,'events',events,'initialReceipt',receipt,'releaseAdmission',false);END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);
 PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$snapshot$;
ALTER FUNCTION bfit_account.customer_mixed_history_snapshot(uuid,bigint,text) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_history_snapshot(uuid,bigint,text) FROM PUBLIC,anon,authenticated,service_role,authenticator;

-- Discover the immutable original mixed-link binding from the existing
-- protected receipt and revision-one anchor. No training rows or write
-- permission returned; current authenticated own-account scope only.
CREATE FUNCTION bfit_account.customer_mixed_origin(p_account uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $origin$
DECLARE sub uuid; result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR sub=p_account THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('operation','mixed-initial-receipt','account',p_account,
 'request',substring(r.intent from 1+length('customer-mixed-link-v1:')),'sourceDigest',a.body->>'sourceDigest','nextDigest',a.digest)
 INTO result FROM bfit_training_candidate.head h JOIN bfit_account.identity i USING(account_id)
 JOIN bfit_training_candidate.anchor a ON a.account_id=h.account_id AND a.revision=1
 JOIN bfit_training_candidate.initial_receipt r ON r.account_id=h.account_id AND r.revision=1
 WHERE h.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused')
 AND h.generation=0 AND h.revision BETWEEN 1 AND 1025 AND h.digest ~ '^[a-f0-9]{64}$'
 AND a.body->>'domain'='customer-mixed-initial-v1' AND a.body->'revision'='1'::jsonb
 AND a.body->>'digest'=a.digest AND a.digest ~ '^[a-f0-9]{64}$'
 AND a.body->>'sourceDigest' ~ '^[a-f0-9]{64}$'
 AND r.digest=a.digest AND r.fingerprint ~ '^[a-f0-9]{64}$'
 AND r.intent ~ '^customer-mixed-link-v1:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 AND (h.revision>1 OR h.digest=a.digest);
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$origin$;
ALTER FUNCTION bfit_account.customer_mixed_origin(uuid) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_origin(uuid) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_history_gateway,bfit_customer_native_write_gateway,bfit_customer_receipt_gateway;

-- Internal read-only destination observation. Reuse the protected history
-- reader and account lock; absence of readable history alone is not empty.
GRANT SELECT(enabled,revision) ON bfit_training_candidate.consent TO bfit_customer_history_reader;
CREATE FUNCTION bfit_account.customer_mixed_review_base(p_account uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $base$
DECLARE sub uuid; state jsonb; h jsonb; result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR sub=p_account THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('subject',sub,'account',p_account,'identityRevision',i.revision,'consentRevision',c.revision,'epoch',c.epoch)
 INTO state FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND c.enabled;
 IF state IS NOT NULL THEN
  SELECT jsonb_build_object('revision',revision,'generation',generation,'digest',digest) INTO h
  FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF h IS NULL THEN
   IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account)
    AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account)
    AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account)
   THEN result:=jsonb_build_object('status','mixed-review-empty','state',state,'releaseAdmission',false);END IF;
  ELSIF h->'generation'='0'::jsonb AND (h->>'revision')::bigint BETWEEN 1 AND 1025
   AND h->>'digest' ~ '^[a-f0-9]{64}$'
   AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a JOIN bfit_training_candidate.initial_receipt r ON r.account_id=a.account_id AND r.revision=1 AND r.digest=a.digest WHERE a.account_id=p_account AND a.revision=1 AND a.body->>'domain'='customer-mixed-initial-v1')
  THEN result:=jsonb_build_object('status','mixed-review-head','state',state,'head',h,'releaseAdmission',false);END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$base$;
ALTER FUNCTION bfit_account.customer_mixed_review_base(uuid) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_review_base(uuid) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_history_gateway,bfit_customer_native_write_gateway,bfit_customer_receipt_gateway;
