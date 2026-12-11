-- Private history read/review candidate, NOT applied. Never a browser RPC.
-- Separate from receipt and write gateways. Does not authorize restoration.
CREATE ROLE bfit_customer_history_reader NOLOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOSUPERUSER;
CREATE ROLE bfit_customer_history_gateway NOLOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOSUPERUSER;
GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_customer_history_reader;
GRANT EXECUTE ON FUNCTION bfit_account.customer_session_subject() TO bfit_customer_history_reader;
GRANT SELECT(account_id,auth_subject,lifecycle) ON bfit_account.identity TO bfit_customer_history_reader;
CREATE POLICY customer_history_identity_read ON bfit_account.identity FOR SELECT TO bfit_customer_history_reader
 USING (auth_subject=nullif(current_setting('bfit.training_subject',true),'')::uuid
 AND account_id=nullif(current_setting('bfit.training_account',true),'')::uuid);
GRANT SELECT(account_id,revision,generation,digest) ON bfit_training_candidate.head TO bfit_customer_history_reader;
GRANT SELECT(account_id,revision,digest,body) ON bfit_training_candidate.anchor TO bfit_customer_history_reader;
GRANT SELECT(account_id,revision,intent,fingerprint,digest) ON bfit_training_candidate.initial_receipt TO bfit_customer_history_reader;
GRANT SELECT(account_id,revision,intent,base_digest,next_digest,fingerprint,body) ON bfit_training_candidate.event TO bfit_customer_history_reader;
DO $policy$
DECLARE tab text;
BEGIN
 FOREACH tab IN ARRAY ARRAY['head','anchor','initial_receipt','event'] LOOP
  EXECUTE format('CREATE POLICY customer_history_read ON bfit_training_candidate.%I FOR SELECT TO bfit_customer_history_reader USING (account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.auth_subject=nullif(current_setting(''bfit.training_subject'',true),'''')::uuid AND i.lifecycle IN (''active'',''paused'')))',tab,tab);
 END LOOP;
END
$policy$;
-- Head-only lookup first, then exact locked snapshot. Return no account identity
-- or session material. Missing/foreign/unsupported history is generic HOLD.
CREATE FUNCTION bfit_account.customer_history_head(p_account uuid)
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
 WHERE h.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused') AND h.generation=0 AND h.revision BETWEEN 1 AND 1025 AND h.digest ~ '^[a-f0-9]{64}
 PERFORM set_config('bfit.training_subject','',true);
 PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$head$;
ALTER FUNCTION bfit_account.customer_history_head(uuid) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_history_head(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION bfit_account.customer_history_snapshot(p_account uuid,p_revision bigint,p_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $snapshot$
DECLARE sub uuid; h jsonb; anchors jsonb; events jsonb; receipt jsonb; result jsonb; ac bigint; ec bigint; sz bigint;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 1025 OR coalesce(p_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('revision',revision,'generation',generation,'digest',digest) INTO h
 FROM bfit_training_candidate.head WHERE account_id=p_account AND revision=p_revision AND generation=0 AND digest=p_digest;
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
ALTER FUNCTION bfit_account.customer_history_snapshot(uuid,bigint,text) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_history_snapshot(uuid,bigint,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_account TO bfit_customer_history_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_history_head(uuid),bfit_account.customer_history_snapshot(uuid,bigint,text) TO bfit_customer_history_gateway;
-- No login/membership or direct underlying table grants to the gateway.

 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a WHERE a.account_id=h.account_id AND a.revision=1 AND a.body->>'domain'='customer-native-initial-v1');
 PERFORM set_config('bfit.training_subject','',true);
 PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$head$;
ALTER FUNCTION bfit_account.customer_history_head(uuid) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_history_head(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION bfit_account.customer_history_snapshot(p_account uuid,p_revision bigint,p_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $snapshot$
DECLARE sub uuid; h jsonb; anchors jsonb; events jsonb; receipt jsonb; result jsonb; ac bigint; ec bigint; sz bigint;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 1025 OR coalesce(p_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('revision',revision,'generation',generation,'digest',digest) INTO h
 FROM bfit_training_candidate.head WHERE account_id=p_account AND revision=p_revision AND generation=0 AND digest=p_digest;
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
ALTER FUNCTION bfit_account.customer_history_snapshot(uuid,bigint,text) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_history_snapshot(uuid,bigint,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA bfit_account TO bfit_customer_history_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_history_head(uuid),bfit_account.customer_history_snapshot(uuid,bigint,text) TO bfit_customer_history_gateway;
-- No login/membership or direct underlying table grants to the gateway.
