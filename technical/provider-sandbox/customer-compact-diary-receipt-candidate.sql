-- Latest committed compact diary event receipt only; independent tail replay is still required; no write or restore authority.
CREATE FUNCTION bfit_account.customer_compact_diary_receipt(
 p_account uuid,p_request uuid,p_base_revision bigint,p_base_digest text,p_next_digest text,p_source_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $receipt$
DECLARE sub uuid;result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 5000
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
 AND e.body->>'domain' ='customer-mixed-diary-delta-v2' AND e.body->>'sourceDigest'=p_source_digest
 AND h.generation=0 AND h.revision=e.revision AND h.digest=e.next_digest
 AND e.body->>'key'='bfit-nutrition-v1:'||sub::text AND e.body->'revision'=to_jsonb(e.revision)
 AND e.body->>'baseDigest'=e.base_digest AND e.body->>'nextDigest'=e.next_digest
 AND e.body->>'oldBlobDigest' ~ '^[a-f0-9]{64}$' AND e.body->>'newBlobDigest' ~ '^[a-f0-9]{64}$'
 AND e.fingerprint ~ '^[a-f0-9]{64}$' AND (e.body->>'entryRaw') IS JSON OBJECT WITH UNIQUE KEYS
 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a WHERE a.account_id=p_account AND a.revision=1 AND a.body->>'domain'='customer-mixed-initial-v1');
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$receipt$;
-- Existing SELECT-only history reader already has scoped event access. Receipt
-- gateway may execute this metadata-only function, not access history tables.
-- No broadened table grants or gateway membership.
ALTER FUNCTION bfit_account.customer_compact_diary_receipt(uuid,uuid,bigint,text,text,text) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_compact_diary_receipt(uuid,uuid,bigint,text,text,text) FROM PUBLIC,anon,authenticated,service_role,authenticator;
