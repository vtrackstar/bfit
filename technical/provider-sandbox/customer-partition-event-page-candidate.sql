-- Restricted frozen-head partition history pages, initial cutover chain only.
-- Current state retrieval is separate; a page is not a complete export.
CREATE FUNCTION bfit_account.customer_partition_event_page(p_account uuid,p_revision bigint,p_digest text,p_after bigint,p_limit integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $page$
DECLARE sub uuid; n bigint; sz bigint; bad bigint; last_rev bigint; events jsonb;result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 2 AND 5001 OR coalesce(p_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_after IS NULL OR p_after NOT BETWEEN 2 AND p_revision OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 16
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_training_candidate.head h JOIN bfit_account.identity i USING(account_id)
 WHERE h.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused') AND h.generation=1 AND h.revision=p_revision AND h.digest=p_digest)
 AND EXISTS(SELECT 1 FROM bfit_training_candidate.event e WHERE e.account_id=p_account AND e.revision=2 AND e.body->>'domain'='customer-partition-cutover-v3') THEN
  last_rev:=least(p_after+p_limit,p_revision);
  SELECT count(*),coalesce(sum(octet_length(body::text)),0),count(*) FILTER(WHERE coalesce(body->>'domain','') NOT IN ('customer-partition-diary-v3','customer-partition-workout-add-v3','customer-partition-workout-update-v3','customer-partition-metadata-v3') OR body->'revision' IS DISTINCT FROM to_jsonb(revision) OR encode(sha256(convert_to(body->>'rootRaw','UTF8')),'hex') IS DISTINCT FROM next_digest)
  INTO n,sz,bad FROM bfit_training_candidate.event WHERE account_id=p_account AND revision>p_after AND revision<=last_rev;
  IF n=last_rev-p_after AND bad=0 AND sz<=8388608 THEN
   SELECT coalesce(jsonb_agg(jsonb_build_object('revision',revision,'intent',intent,'base_digest',base_digest,'next_digest',next_digest,'fingerprint',fingerprint,'body',body) ORDER BY revision),'[]'::jsonb) INTO events
   FROM bfit_training_candidate.event WHERE account_id=p_account AND revision>p_after AND revision<=last_rev;
   result:=jsonb_build_object('status','partition-event-page-ready','revision',p_revision,'digest',p_digest,'generation',1,'after',p_after,'nextAfter',last_rev,'complete',last_rev=p_revision,'events',events,'releaseAdmission',false);
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$page$;
ALTER FUNCTION bfit_account.customer_partition_event_page(uuid,bigint,text,bigint,integer) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_partition_event_page(uuid,bigint,text,bigint,integer) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_partition_write_gateway,bfit_partition_migration_gateway,bfit_customer_native_write_gateway;
