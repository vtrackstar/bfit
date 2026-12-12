-- Dormant initial-link partition authority cutover, restricted to revision 1.
-- One existing head, atomic generation change; old writers require generation 0.
-- No live migration, API grant, role membership, or later mutation authority.
CREATE ROLE bfit_partition_migrator NOLOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE bfit_partition_migration_gateway NOLOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_partition_migrator;
GRANT EXECUTE ON FUNCTION bfit_account.customer_session_subject(),bfit_account.customer_canonical_mixed_initial(text,uuid) TO bfit_partition_migrator;
GRANT EXECUTE ON FUNCTION bfit_account.customer_canonical_native(text) TO bfit_partition_migrator;
GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_partition_migrator;
CREATE POLICY partition_migration_identity ON bfit_account.identity FOR SELECT TO bfit_partition_migrator USING (auth_subject=nullif(current_setting('bfit.training_subject',true),'')::uuid AND account_id=nullif(current_setting('bfit.training_account',true),'')::uuid);
GRANT SELECT ON bfit_training_candidate.consent,bfit_training_candidate.head,bfit_training_candidate.anchor,bfit_training_candidate.initial_receipt,bfit_training_candidate.event,bfit_training_candidate.partition_manifest,bfit_training_candidate.partition_page,bfit_training_candidate.partition_manifest_page,bfit_training_candidate.partition_entry_index TO bfit_partition_migrator;
GRANT INSERT ON bfit_training_candidate.event,bfit_training_candidate.partition_manifest,bfit_training_candidate.partition_manifest_page,bfit_training_candidate.partition_entry_index TO bfit_partition_migrator;
GRANT UPDATE(revision,digest,generation) ON bfit_training_candidate.head TO bfit_partition_migrator;
DO $policies$
DECLARE t text; predicate text;
BEGIN
 FOREACH t IN ARRAY ARRAY['consent','head','anchor','initial_receipt','event','partition_manifest','partition_page','partition_manifest_page','partition_entry_index'] LOOP
  predicate:=format('account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.auth_subject=nullif(current_setting(''bfit.training_subject'',true),'''')::uuid AND i.lifecycle=''active'')',t);
  EXECUTE format('CREATE POLICY partition_migration_read ON bfit_training_candidate.%I FOR SELECT TO bfit_partition_migrator USING (%s)',t,predicate);
  IF t IN ('event','partition_manifest','partition_manifest_page','partition_entry_index') THEN
   EXECUTE format('CREATE POLICY partition_migration_insert ON bfit_training_candidate.%I FOR INSERT TO bfit_partition_migrator WITH CHECK (%s)',t,predicate);
  END IF;
  IF t='head' THEN
   EXECUTE format('CREATE POLICY partition_migration_update ON bfit_training_candidate.head FOR UPDATE TO bfit_partition_migrator USING (%s AND generation=0) WITH CHECK (%s AND generation=1)',predicate,predicate);
  END IF;
 END LOOP;
END
$policies$;
CREATE FUNCTION bfit_account.customer_cutover_initial_partition(
 p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_legacy_digest text,p_legacy_raw text,p_shadow_digest text,p_manifest_raw text,p_manifest_digest text,p_root_raw text,p_root_digest text,
 p_explicit_training boolean,p_explicit_nutrition boolean,p_explicit_conversion boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $cutover$
DECLARE sub uuid; h bfit_training_candidate.head%ROWTYPE; sh bfit_training_candidate.partition_manifest%ROWTYPE;
 m jsonb; r jsonb; prior jsonb; workouts jsonb; native_raw text; intent_value text; fp text; body_value jsonb; affected bigint; status_value text;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR p_explicit_training IS DISTINCT FROM true OR p_explicit_nutrition IS DISTINCT FROM true OR p_explicit_conversion IS DISTINCT FROM true
 OR coalesce(p_legacy_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_shadow_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_manifest_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_root_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_manifest_raw IS NULL OR octet_length(p_manifest_raw)>2000000 OR NOT(p_manifest_raw IS JSON OBJECT WITH UNIQUE KEYS)
 OR p_root_raw IS NULL OR octet_length(p_root_raw)>300000 OR NOT(p_root_raw IS JSON OBJECT WITH UNIQUE KEYS)
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 IF p_legacy_raw IS NULL OR bfit_account.customer_canonical_mixed_initial(p_legacy_raw,sub) IS DISTINCT FROM p_legacy_raw
 OR encode(sha256(convert_to(p_legacy_raw,'UTF8')),'hex') IS DISTINCT FROM p_legacy_digest
 OR encode(sha256(convert_to(p_manifest_raw,'UTF8')),'hex') IS DISTINCT FROM p_manifest_digest
 OR encode(sha256(convert_to(p_root_raw,'UTF8')),'hex') IS DISTINCT FROM p_root_digest THEN RETURN hold;END IF;
 SELECT jsonb_agg(x ORDER BY ord), '['||string_agg('['||to_json(x->>0)::text||','||to_json(x->>1)::text||']',',' ORDER BY ord)||']'
 INTO workouts,native_raw FROM jsonb_array_elements(p_legacy_raw::jsonb) WITH ORDINALITY a(x,ord) WHERE x->>0<>'bfit-nutrition-v1:'||sub::text;
 m:=p_manifest_raw::jsonb;r:=p_root_raw::jsonb;
 IF r IS DISTINCT FROM jsonb_build_object('domain','customer-partition-root-v3','subject',sub,'account',p_account,'revision',2,'generation',1,'legacyRevision',1,'legacyDigest',p_legacy_digest,'workouts',workouts,'workoutDigest',encode(sha256(convert_to(native_raw,'UTF8')),'hex'),'nutritionManifestDigest',p_manifest_digest) THEN RETURN hold;END IF;
 intent_value:='customer-partition-cutover-v3:'||p_request::text;
 body_value:=jsonb_build_object('domain','customer-partition-cutover-v3','revision',2,'rootRaw',p_root_raw,'legacyDigest',p_legacy_digest,'shadowDigest',p_shadow_digest,'manifestDigest',p_manifest_digest);
 fp:=encode(sha256(convert_to(jsonb_build_array(p_account,p_request,sub,(current_setting('request.jwt.claims',true)::jsonb->>'session_id'),p_identity_revision,p_consent_revision,p_epoch,p_legacy_digest,p_root_digest,body_value)::text,'UTF8')),'hex');
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  SELECT * INTO sh FROM bfit_training_candidate.partition_manifest WHERE account_id=p_account AND head_revision=1 AND head_digest=p_legacy_digest AND digest=p_shadow_digest;
  IF sh.account_id IS NOT NULL AND encode(sha256(convert_to(sh.raw,'UTF8')),'hex')=p_shadow_digest THEN
   prior:=sh.raw::jsonb;
   IF prior->>'domain'='bfit-partitioned-diary-v1' AND m=(prior||jsonb_build_object('domain','bfit-partitioned-diary-v2','nextSequence',prior->'entryCount','retiredIds','[]'::jsonb))
    AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a JOIN bfit_training_candidate.initial_receipt rc USING(account_id,revision)
     WHERE a.account_id=p_account AND a.revision=1 AND a.digest=p_legacy_digest AND rc.digest=p_legacy_digest AND a.body->>'domain'='customer-mixed-initial-v1' AND a.body->'rows'=p_legacy_raw::jsonb AND rc.intent LIKE 'customer-mixed-link-v1:%')
    AND (SELECT count(*) FROM bfit_training_candidate.partition_manifest_page mp WHERE mp.account_id=p_account AND mp.head_revision=1)=jsonb_array_length(prior->'pages')
    AND (SELECT count(*) FROM bfit_training_candidate.partition_entry_index ix WHERE ix.account_id=p_account AND ix.head_revision=1)=(prior->>'entryCount')::integer
    AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(prior->'pages') WITH ORDINALITY a(d,ord) WHERE NOT EXISTS(SELECT 1 FROM bfit_training_candidate.partition_manifest_page mp JOIN bfit_training_candidate.partition_page pp USING(account_id,digest) WHERE mp.account_id=p_account AND mp.head_revision=1 AND mp.ordinal=a.ord-1 AND mp.digest=a.d->>'digest' AND encode(sha256(convert_to(pp.raw,'UTF8')),'hex')=pp.digest)) THEN
    IF h.generation=0 AND h.revision=1 AND h.digest=p_legacy_digest AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account) THEN
     INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body) VALUES(p_account,2,intent_value,p_legacy_digest,p_root_digest,fp,body_value);
     INSERT INTO bfit_training_candidate.partition_manifest(account_id,head_revision,head_digest,digest,raw) VALUES(p_account,2,p_root_digest,p_manifest_digest,p_manifest_raw);
     INSERT INTO bfit_training_candidate.partition_manifest_page(account_id,head_revision,ordinal,digest) SELECT account_id,2,ordinal,digest FROM bfit_training_candidate.partition_manifest_page WHERE account_id=p_account AND head_revision=1;
     INSERT INTO bfit_training_candidate.partition_entry_index(account_id,head_revision,entry_id,ordinal,sequence,entry_date) SELECT account_id,2,entry_id,ordinal,sequence,entry_date FROM bfit_training_candidate.partition_entry_index WHERE account_id=p_account AND head_revision=1;
     UPDATE bfit_training_candidate.head SET revision=2,generation=1,digest=p_root_digest WHERE account_id=p_account AND revision=1 AND generation=0 AND digest=p_legacy_digest;
     GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>1 THEN RAISE EXCEPTION 'partition cutover head changed' USING ERRCODE='40001';END IF;
     status_value:='partition-cutover-committed';
    ELSIF h.generation=1 AND h.revision=2 AND h.digest=p_root_digest
      AND EXISTS(SELECT 1 FROM bfit_training_candidate.event e WHERE e.account_id=p_account AND e.revision=2 AND e.intent=intent_value AND e.fingerprint=fp AND e.body=body_value AND e.base_digest=p_legacy_digest AND e.next_digest=p_root_digest) THEN status_value:='replay-noop';
    END IF;
    IF status_value IS NOT NULL AND (NOT EXISTS(SELECT 1 FROM bfit_training_candidate.head WHERE account_id=p_account AND revision=2 AND generation=1 AND digest=p_root_digest)
     OR NOT EXISTS(SELECT 1 FROM bfit_training_candidate.partition_manifest WHERE account_id=p_account AND head_revision=2 AND head_digest=p_root_digest AND digest=p_manifest_digest AND raw=p_manifest_raw)
     OR EXISTS(SELECT ordinal,digest FROM bfit_training_candidate.partition_manifest_page WHERE account_id=p_account AND head_revision=1 EXCEPT SELECT ordinal,digest FROM bfit_training_candidate.partition_manifest_page WHERE account_id=p_account AND head_revision=2)
     OR (SELECT count(*) FROM bfit_training_candidate.partition_manifest_page WHERE account_id=p_account AND head_revision=2)<>jsonb_array_length(prior->'pages')
     OR EXISTS(SELECT entry_id,ordinal,sequence,entry_date FROM bfit_training_candidate.partition_entry_index WHERE account_id=p_account AND head_revision=1 EXCEPT SELECT entry_id,ordinal,sequence,entry_date FROM bfit_training_candidate.partition_entry_index WHERE account_id=p_account AND head_revision=2)
     OR (SELECT count(*) FROM bfit_training_candidate.partition_entry_index WHERE account_id=p_account AND head_revision=2)<>(prior->>'entryCount')::integer) THEN RAISE EXCEPTION 'partition cutover readback mismatch' USING ERRCODE='40001';END IF;
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',2,'generation',1,'digest',p_root_digest,'releaseAdmission',false);
END;
$cutover$;
ALTER FUNCTION bfit_account.customer_cutover_initial_partition(uuid,uuid,bigint,bigint,bigint,text,text,text,text,text,text,text,boolean,boolean,boolean) OWNER TO bfit_partition_migrator;
REVOKE ALL ON FUNCTION bfit_account.customer_cutover_initial_partition(uuid,uuid,bigint,bigint,bigint,text,text,text,text,text,text,text,boolean,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_native_write_gateway,bfit_customer_history_gateway,bfit_customer_receipt_gateway;
