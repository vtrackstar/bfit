-- REVIEW ONLY: private, bounded history read candidate, no hosted application.
BEGIN;
-- This reader receives narrow SELECT access only; it cannot modify consent or stored history.
GRANT SELECT ON bfit_training_candidate.scoped_consent TO bfit_customer_history_reader;
CREATE POLICY scoped_history_read ON bfit_training_candidate.scoped_consent FOR SELECT TO bfit_customer_history_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
GRANT SELECT ON bfit_training_candidate.scoped_initial TO bfit_customer_history_reader;
-- Initial records are visible only for the exact active account and subject in the scoped transaction.
CREATE POLICY scoped_history_read ON bfit_training_candidate.scoped_initial FOR SELECT TO bfit_customer_history_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_initial.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
GRANT SELECT ON bfit_training_candidate.scoped_event TO bfit_customer_history_reader;
-- Apply the same ownership condition to later events, not just the initial snapshot.
CREATE POLICY scoped_history_read ON bfit_training_candidate.scoped_event FOR SELECT TO bfit_customer_history_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_event.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_rows_valid(text,text,uuid) TO bfit_customer_history_reader;
CREATE FUNCTION bfit_account.customer_scoped_history(p_account uuid,p_domain text,p_mode text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $fn$
DECLARE sub uuid; inv jsonb; v record; rev bigint:=0; last_hash text; total bigint:=0; chain jsonb:='[]'::jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF session_user::text<>'bfit_customer_history_login' OR p_account IS NULL OR p_domain IS NULL OR p_domain NOT IN ('training','nutrition') OR p_mode IS NULL OR p_mode NOT IN ('head','chain')
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' OR coalesce(current_setting('request.jwt.claim',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.sub',true),'')<>'' OR coalesce(current_setting('request.jwt.claim.role',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 -- Existing inventory obtains the same account lock as writers; validates
 -- active identity, old consent disabled and no legacy destination evidence.
 inv:=bfit_account.customer_initial_history_inventory(p_account);
 IF inv->>'status' IS DISTINCT FROM 'candidate-history-empty' THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 -- This early history reader requires the original enabled consent episode; later readers extend the epoch contract.
 IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id=p_account AND domain=p_domain AND enabled AND revision=1 AND epoch=1) THEN RAISE EXCEPTION 'history held' USING ERRCODE='40001';END IF;
 -- Reconstruct the entire ordered chain from initial record plus later append-only events.
 FOR v IN SELECT x.* FROM (
 SELECT 1::bigint AS revision,i.digest,i.raw,NULL::text AS base_digest FROM bfit_training_candidate.scoped_initial i WHERE i.account_id=p_account AND i.domain=p_domain
 UNION ALL SELECT e.revision,e.digest,e.raw,e.base_digest FROM bfit_training_candidate.scoped_event e WHERE e.account_id=p_account AND e.domain=p_domain) x ORDER BY x.revision LOOP
  total:=total+octet_length(v.raw);
  -- Check continuity, previous digest, current bytes, structural validity and fixture capacity before returning any projection.
  IF v.revision<>rev+1 OR v.revision>64 OR total>16777216 OR v.base_digest IS DISTINCT FROM last_hash OR encode(sha256(convert_to(v.raw,'UTF8')),'hex') IS DISTINCT FROM v.digest OR NOT bfit_account.customer_scoped_rows_valid(p_domain,v.raw,sub) THEN RAISE EXCEPTION 'history integrity held' USING ERRCODE='40001';END IF;
  rev:=v.revision;last_hash:=v.digest;
  -- Only the explicit chain mode includes original raw record bytes; head mode returns digest and revision metadata.
  IF p_mode='chain' THEN chain:=chain||jsonb_build_array(jsonb_build_object('accountId',p_account,'subject',sub,'domain',p_domain,'revision',rev,'baseDigest',v.base_digest,'digest',v.digest,'raw',v.raw));END IF;
 END LOOP;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 -- No retained revision or a changed session or trial scope must yield a hold, not an empty verified chain.
 IF rev=0 OR bfit_account.customer_session_subject() IS DISTINCT FROM sub OR NOT bfit_account.customer_trial_scope_matches(sub,p_account) THEN RETURN hold;END IF;
 IF p_mode='head' THEN RETURN jsonb_build_object('status','head-verified','accountId',p_account,'subject',sub,'domain',p_domain,'identityRevision',(inv->>'identityRevision')::bigint,'revision',rev,'digest',last_hash,'complete',true,'releaseAdmission',false);END IF;
 RETURN jsonb_build_object('status','chain-verified','accountId',p_account,'subject',sub,'domain',p_domain,'identityRevision',(inv->>'identityRevision')::bigint,'revision',rev,'digest',last_hash,'history',chain,'releaseAdmission',false);
END;
$fn$;
ALTER FUNCTION bfit_account.customer_scoped_history(uuid,text,text) OWNER TO bfit_customer_history_reader;
-- The security-definer function is not a public RPC; execution is limited to the named history gateway.
REVOKE ALL ON FUNCTION bfit_account.customer_scoped_history(uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_scoped_history(uuid,text,text) TO bfit_customer_history_gateway;
COMMIT;
-- Private fixture only. Actual production transport, retention and browser
-- bound read admission remain mandatory before mounting any route.
