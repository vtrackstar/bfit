-- Private receipt-only recovery boundary, NOT an applied migration.
-- Requires the customer session, first-link and increment candidates.
-- No browser/public API grant, writer membership, or connection credentials.
CREATE ROLE bfit_customer_receipt_reader NOLOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOSUPERUSER;
CREATE ROLE bfit_customer_receipt_gateway NOLOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOSUPERUSER;
GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_customer_receipt_reader;
GRANT EXECUTE ON FUNCTION bfit_account.customer_session_subject() TO bfit_customer_receipt_reader;
GRANT SELECT(account_id,auth_subject,lifecycle) ON bfit_account.identity TO bfit_customer_receipt_reader;
CREATE POLICY customer_receipt_identity_read ON bfit_account.identity FOR SELECT TO bfit_customer_receipt_reader
 USING (auth_subject=nullif(current_setting('bfit.training_subject',true),'')::uuid
 AND account_id=nullif(current_setting('bfit.training_account',true),'')::uuid);
GRANT SELECT(account_id,revision,generation,digest) ON bfit_training_candidate.head TO bfit_customer_receipt_reader;
GRANT SELECT(account_id,revision,digest,body) ON bfit_training_candidate.anchor TO bfit_customer_receipt_reader;
GRANT SELECT(account_id,revision,intent,fingerprint,digest) ON bfit_training_candidate.initial_receipt TO bfit_customer_receipt_reader;
GRANT SELECT(account_id,revision,intent,base_digest,next_digest,body) ON bfit_training_candidate.event TO bfit_customer_receipt_reader;
DO $policy$
DECLARE tab text;
BEGIN
 FOREACH tab IN ARRAY ARRAY['head','anchor','initial_receipt','event'] LOOP
  EXECUTE format('CREATE POLICY customer_receipt_read ON bfit_training_candidate.%I FOR SELECT TO bfit_customer_receipt_reader USING (account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.auth_subject=nullif(current_setting(''bfit.training_subject'',true),'''')::uuid AND i.lifecycle IN (''active'',''paused'')))',tab,tab);
 END LOOP;
END
$policy$;
-- Same SQL receipt behavior, now with a SELECT-only owner.
ALTER FUNCTION bfit_account.customer_native_receipt(uuid,uuid,bigint,text,text,text) OWNER TO bfit_customer_receipt_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_native_receipt(uuid,uuid,bigint,text,text,text) FROM PUBLIC,anon,authenticated,service_role,bfit_training_writer;

-- Initial upload recovery verifies exact account/request/digest and anchor
-- metadata. Existing initial receipts do not separately retain sourceDigest:
-- this is a commit-receipt lookup, NOT proof of source or semantic validity.
-- An absent or conflicting receipt always HOLDs; no automatic replay.
CREATE FUNCTION bfit_account.customer_initial_native_receipt(p_account uuid,p_request uuid,p_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $receipt$
DECLARE sub uuid; result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR coalesce(p_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('status','receipt-verified','revision',1,'digest',r.digest,'releaseAdmission',false) INTO result
 FROM bfit_training_candidate.initial_receipt r JOIN bfit_training_candidate.anchor a
 ON a.account_id=r.account_id AND a.revision=r.revision
 JOIN bfit_training_candidate.head h ON h.account_id=r.account_id
 JOIN bfit_account.identity i ON i.account_id=r.account_id
 WHERE r.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused')
 AND r.intent='customer-native-link-v1:'||p_request::text AND r.revision=1 AND r.digest=p_digest
 AND r.fingerprint ~ '^[a-f0-9]{64}$' AND a.revision=1 AND a.digest=r.digest
 AND a.body->>'domain'='customer-native-initial-v1' AND a.body->'revision'='1'::jsonb
 AND a.body->>'digest'=r.digest AND jsonb_typeof(a.body->'rows')='array'
 AND h.generation=0 AND h.revision>=1 AND (h.revision>1 OR h.digest=r.digest);
 PERFORM set_config('bfit.training_subject','',true);
 PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$receipt$;
ALTER FUNCTION bfit_account.customer_initial_native_receipt(uuid,uuid,text) OWNER TO bfit_customer_receipt_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_initial_native_receipt(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_account TO bfit_customer_receipt_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_initial_native_receipt(uuid,uuid,text),bfit_account.customer_native_receipt(uuid,uuid,bigint,text,text,text) TO bfit_customer_receipt_gateway;
-- Neither login nor membership is granted here. Never grant these roles to
-- browser, PostgREST authenticator or general API roles. The gateway cannot
-- read raw rows directly, write history, enroll, or change consent.
