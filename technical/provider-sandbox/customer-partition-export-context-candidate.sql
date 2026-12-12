-- Only the identity revision is additionally required by the private reader.
GRANT SELECT(revision) ON bfit_account.identity TO bfit_customer_history_reader;
GRANT SELECT(account_id,epoch) ON bfit_training_candidate.consent TO bfit_customer_history_reader;
CREATE POLICY export_context_consent_read ON bfit_training_candidate.consent FOR SELECT TO bfit_customer_history_reader USING (account_id=nullif(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=consent.account_id AND i.auth_subject=nullif(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
-- Dormant private export context discovery. No public API or download grant.
-- Read only a current authenticated subject's active/paused generation-one head.
CREATE FUNCTION bfit_account.customer_partition_export_context(p_account uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $context$
DECLARE sub uuid;session_value uuid;result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 session_value:=(current_setting('request.jwt.claims',true)::jsonb->>'session_id')::uuid;
 IF session_value IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('status','partition-export-context-ready',
 'context',jsonb_build_object('subject',sub,'account',p_account,'session',session_value,'identityRevision',i.revision,'epoch',c.epoch,'lifecycle',i.lifecycle),
 'trustedHead',jsonb_build_object('revision',h.revision,'generation',h.generation,'digest',h.digest,'manifestDigest',m.digest),
 'releaseAdmission',false) INTO result
 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 JOIN bfit_training_candidate.head h USING(account_id)
 JOIN bfit_training_candidate.partition_manifest m ON m.account_id=h.account_id AND m.head_revision=h.revision AND m.head_digest=h.digest
 JOIN bfit_training_candidate.event e ON e.account_id=h.account_id AND e.revision=h.revision AND e.next_digest=h.digest
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused') AND h.generation=1 AND h.revision BETWEEN 2 AND 5001
 AND e.body->>'manifestDigest'=m.digest
 AND encode(sha256(convert_to(m.raw,'UTF8')),'hex')=m.digest
 AND encode(sha256(convert_to(e.body->>'rootRaw','UTF8')),'hex')=h.digest;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$context$;
ALTER FUNCTION bfit_account.customer_partition_export_context(uuid) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_partition_export_context(uuid) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_native_write_gateway,bfit_customer_history_gateway,bfit_customer_receipt_gateway,bfit_partition_write_gateway,bfit_partition_migration_gateway;
