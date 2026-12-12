-- Private pre-write capacity guard. Match the existing SQL history-reader
-- body budget, reserving space for the next event and any periodic anchor.
-- Caller holds the existing account advisory lock and scoped RLS context.
-- Never trim confirmed history. No change to storage retention policy.
CREATE FUNCTION bfit_account.customer_mixed_history_capacity(p_account uuid,p_revision bigint,p_body jsonb,p_rows jsonb,p_digest text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $capacity$
DECLARE used_bytes bigint; anchor_bytes bigint:=0; ac bigint; ec bigint;
BEGIN
 IF p_account IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 2 AND 1025
 OR p_body IS NULL OR p_rows IS NULL OR coalesce(p_digest,'') !~ '^[a-f0-9]{64}$'
 OR current_setting('bfit.training_account',true) IS DISTINCT FROM p_account::text
 OR coalesce(current_setting('bfit.training_subject',true),'')='' THEN RETURN false;END IF;
 SELECT count(*),coalesce(sum(octet_length(body::text)),0) INTO ac,used_bytes FROM bfit_training_candidate.anchor WHERE account_id=p_account;
 SELECT count(*),used_bytes+coalesce(sum(octet_length(body::text)),0) INTO ec,used_bytes FROM bfit_training_candidate.event WHERE account_id=p_account;
 IF ac<>1+(p_revision-2)/16 OR ec<>p_revision-2 THEN RETURN false;END IF;
 IF (p_revision-1)%16=0 THEN
  anchor_bytes:=octet_length(jsonb_build_object('revision',p_revision,'digest',p_digest,'rows',p_rows)::text);
 END IF;
 RETURN used_bytes+octet_length(p_body::text)+anchor_bytes<=8388608;
END;
$capacity$;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_history_capacity(uuid,bigint,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated,service_role,authenticator;
GRANT EXECUTE ON FUNCTION bfit_account.customer_mixed_history_capacity(uuid,bigint,jsonb,jsonb,text) TO bfit_training_writer;
