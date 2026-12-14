-- Private customer candidate. No route or gateway grants. Keep the account
-- head authoritative for lifecycle and the journal cursor independent.
CREATE TABLE bfit_training_candidate.customer_journal(
 account_id uuid NOT NULL REFERENCES bfit_training_candidate.head(account_id) ON DELETE CASCADE,
 version integer NOT NULL CHECK(version BETWEEN 1 AND 1000),
 command_id text NOT NULL CHECK(command_id ~ '^fixture-[a-z0-9-]{1,62}$'),
 command_raw text NOT NULL CHECK(octet_length(command_raw) BETWEEN 2 AND 65536),
 mixed_revision bigint NOT NULL, mixed_digest text NOT NULL CHECK(mixed_digest ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(account_id,version), UNIQUE(account_id,command_id)
);
REVOKE ALL ON bfit_training_candidate.customer_journal FROM PUBLIC,anon,authenticated,service_role,authenticator;
ALTER TABLE bfit_training_candidate.customer_journal ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.customer_journal FORCE ROW LEVEL SECURITY;
CREATE POLICY journal_scope ON bfit_training_candidate.customer_journal TO bfit_training_writer
 USING(account_id::text=(SELECT current_setting('bfit.training_account',true)))
 WITH CHECK(account_id::text=(SELECT current_setting('bfit.training_account',true)));
GRANT SELECT,INSERT ON bfit_training_candidate.customer_journal TO bfit_training_writer;

CREATE FUNCTION bfit_account.customer_journal_read(a uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $read$
DECLARE sub uuid; result jsonb;
 held constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF a IS NULL OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR
 coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN held;END IF;
 sub:=bfit_account.customer_session_subject();
 IF sub IS NULL THEN RETURN held;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text,58241029));
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',a::text,true);
 SELECT jsonb_build_object('account',a,'subject',sub,'identityRevision',i.revision,
  'consentRevision',c.revision,'epoch',c.epoch,'revision',h.revision,'digest',h.digest,
  'commands',coalesce((SELECT jsonb_agg(j.command_raw ORDER BY j.version)
    FROM bfit_training_candidate.customer_journal j WHERE j.account_id=a),'[]'::jsonb))
 INTO result FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 JOIN bfit_training_candidate.head h USING(account_id)
 WHERE i.account_id=a AND i.auth_subject=sub AND i.lifecycle='active' AND c.enabled AND h.generation=0
 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=a AND revision=1 AND body->>'domain'='customer-mixed-initial-v1');
 PERFORM set_config('bfit.training_subject','',true);
 PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN held;END IF;
 RETURN coalesce(result,held);
END;
$read$;
ALTER FUNCTION bfit_account.customer_journal_read(uuid) OWNER TO bfit_training_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_journal_read(uuid) FROM PUBLIC,anon,authenticated,service_role,authenticator;

CREATE FUNCTION bfit_account.customer_journal_append(a uuid,prior jsonb,batch jsonb,explicit_training boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $append$
DECLARE current_state jsonb; v integer; item text; cmd jsonb; sub uuid;
 held constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF explicit_training IS DISTINCT FROM true OR jsonb_typeof(batch) IS DISTINCT FROM 'array' OR
 jsonb_array_length(batch) NOT BETWEEN 1 AND 100 OR octet_length(batch::text)>1048576 THEN RETURN held;END IF;
 current_state:=bfit_account.customer_journal_read(a);
 IF current_state=held OR current_state IS DISTINCT FROM prior THEN RETURN held;END IF;
 sub:=(current_state->>'subject')::uuid;
 v:=jsonb_array_length(prior->'commands');
 IF v+jsonb_array_length(batch)>1000 OR octet_length((prior->'commands')::text)+octet_length(batch::text)>4194304 THEN RETURN held;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',a::text,true);
 FOR item IN SELECT jsonb_array_elements_text(batch) LOOP
  cmd:=item::jsonb;
  IF cmd->'expectedVersion' IS DISTINCT FROM to_jsonb(v) OR cmd->'epoch' IS DISTINCT FROM '1'::jsonb
  THEN RAISE EXCEPTION 'journal version' USING ERRCODE='40001';END IF;
  v:=v+1;
  INSERT INTO bfit_training_candidate.customer_journal VALUES(a,v,cmd->>'id',item,(prior->>'revision')::bigint,prior->>'digest');
 END LOOP;
 PERFORM set_config('bfit.training_subject','',true);
 PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_journal_read(a) IS DISTINCT FROM jsonb_set(prior,'{commands}',(prior->'commands')||batch)
 THEN RAISE EXCEPTION 'journal changed' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('status','journal-committed','version',v,'releaseAdmission',false);
END;
$append$;
ALTER FUNCTION bfit_account.customer_journal_append(uuid,jsonb,jsonb,boolean) OWNER TO bfit_training_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_journal_append(uuid,jsonb,jsonb,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator;

-- Private export-only journal read. Unlike the active training reader,
-- this does not require enabled sync. No gateway grant or live route.
-- Reuse the existing export consent policy and read-only history owner.
GRANT SELECT(revision) ON bfit_training_candidate.consent TO bfit_customer_history_reader;
GRANT SELECT(account_id,version,command_raw) ON bfit_training_candidate.customer_journal TO bfit_customer_history_reader;
CREATE POLICY journal_export_scope ON bfit_training_candidate.customer_journal FOR SELECT TO bfit_customer_history_reader
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid)
 AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=customer_journal.account_id
 AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid) AND i.lifecycle IN ('active','paused')));
CREATE FUNCTION bfit_account.customer_journal_export_read(a uuid,explicit_training boolean,explicit_nutrition boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $export$
DECLARE sub uuid; result jsonb;
 held constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF a IS NULL OR explicit_training IS DISTINCT FROM true OR explicit_nutrition IS DISTINCT FROM true
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN held;END IF;
 sub:=bfit_account.customer_session_subject();
 IF sub IS NULL THEN RETURN held;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN held;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',a::text,true);
 SELECT jsonb_build_object('account',a,'subject',sub,'identityRevision',i.revision,
  'consentRevision',c.revision,'epoch',c.epoch,'revision',h.revision,'digest',h.digest,
  'commands',coalesce((SELECT jsonb_agg(j.command_raw ORDER BY j.version)
    FROM bfit_training_candidate.customer_journal j WHERE j.account_id=a),'[]'::jsonb))
 INTO result FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 JOIN bfit_training_candidate.head h USING(account_id)
 WHERE i.account_id=a AND i.auth_subject=sub AND i.lifecycle IN ('active','paused')
 AND h.generation=0 AND h.revision BETWEEN 2 AND 1025 AND h.digest ~ '^[a-f0-9]{64}$'
 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=a AND revision=1 AND body->>'domain'='customer-mixed-initial-v1');
 PERFORM set_config('bfit.training_subject','',true);
 PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN held;END IF;
 RETURN coalesce(result,held);
END;
$export$;
ALTER FUNCTION bfit_account.customer_journal_export_read(uuid,boolean,boolean) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_journal_export_read(uuid,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_native_write_gateway,bfit_customer_history_gateway,bfit_customer_receipt_gateway,bfit_partition_write_gateway,bfit_partition_migration_gateway;
