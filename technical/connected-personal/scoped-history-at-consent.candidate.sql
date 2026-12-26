-- Disposable candidate, separate exact consent-version history endpoint.
-- Old history endpoint stays at epoch 1; only explicit version 1 or 3 admitted.
-- No writer or hosted route change. Global lifecycle transitions at 3 are not yet admitted.
BEGIN;
CREATE FUNCTION bfit_account.customer_scoped_history_at_consent(p_account uuid,p_domain text,p_mode text,p_ir bigint,p_cr bigint,p_ep bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid; inv jsonb; v record; rev bigint:=0; last_hash text; total bigint:=0; chain jsonb:='[]'::jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_history_login' OR p_account IS NULL OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_ir IS NULL OR p_ir<1 OR p_cr IS NULL OR p_ep IS NULL OR p_cr<>p_ep OR p_cr NOT IN (1,3) OR p_mode IS NULL OR p_mode NOT IN ('head','chain')
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' OR coalesce(current_setting('request.jwt.claim',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.sub',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.role',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 -- Existing inventory obtains the same account lock as writers; validates
 -- active identity, old consent disabled and no legacy destination evidence.
 inv:=bfit_account.customer_initial_history_inventory(p_account);
 IF inv->>'status' IS DISTINCT FROM 'candidate-history-empty' OR inv->>'identityRevision' IS DISTINCT FROM p_ir::text THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND domain=p_domain AND enabled AND revision=p_cr AND epoch=p_ep) THEN RAISE EXCEPTION 'history held' USING ERRCODE='40001';END IF;
 FOR v IN SELECT x.* FROM (
 SELECT 1::bigint AS revision,i.digest,i.raw,NULL::text AS base_digest FROM bfit_training_candidate.scoped_initial i WHERE i.account_id=p_account AND i.domain=p_domain
 UNION ALL SELECT e.revision,e.digest,e.raw,e.base_digest FROM bfit_training_candidate.scoped_event e WHERE e.account_id=p_account AND e.domain=p_domain) x ORDER BY x.revision LOOP
  total:=total+octet_length(v.raw);
  IF v.revision<>rev+1 OR v.revision>64 OR total>16777216 OR v.base_digest IS DISTINCT FROM last_hash OR encode(sha256(convert_to(v.raw,'UTF8')),'hex') IS DISTINCT FROM v.digest OR NOT bfit_account.customer_scoped_rows_valid(p_domain,v.raw,sub) THEN RAISE EXCEPTION 'history integrity held' USING ERRCODE='40001';END IF;
  rev:=v.revision;last_hash:=v.digest;
  IF p_mode='chain' THEN chain:=chain||jsonb_build_array(jsonb_build_object('accountId',p_account,'subject',sub,'domain',p_domain,'revision',rev,'baseDigest',v.base_digest,'digest',v.digest,'raw',v.raw));END IF;
 END LOOP;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF rev=0 OR bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 IF p_mode='head' THEN RETURN jsonb_build_object('status','head-verified','accountId',p_account,'subject',sub,'domain',p_domain,'identityRevision',p_ir,'scopeRevision',p_cr,'scopeEpoch',p_ep,'revision',rev,'digest',last_hash,'complete',true,'releaseAdmission',false);END IF;
 RETURN jsonb_build_object('status','chain-verified','accountId',p_account,'subject',sub,'domain',p_domain,'identityRevision',p_ir,'scopeRevision',p_cr,'scopeEpoch',p_ep,'revision',rev,'digest',last_hash,'history',chain,'releaseAdmission',false);
END;
$fn$;
ALTER FUNCTION bfit_account.customer_scoped_history_at_consent(uuid,text,text,bigint,bigint,bigint) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_history_at_consent(uuid,text,text,bigint,bigint,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_history_at_consent(uuid,text,text,bigint,bigint,bigint) TO bfit_customer_history_gateway;
COMMIT;
