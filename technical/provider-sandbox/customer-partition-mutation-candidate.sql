-- Dormant generation-one mutation candidate; no live grants or deployment.
-- The server must independently perform native semantic review. SQL checks
-- exact stable entry identity, action, unrelated records and root continuity.
-- First qualification is deliberately bounded by existing native limits.
CREATE INDEX partition_entry_index_page ON bfit_training_candidate.partition_entry_index(account_id,head_revision,ordinal);
CREATE ROLE bfit_partition_writer NOLOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE bfit_partition_write_gateway NOLOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_partition_writer;
GRANT EXECUTE ON FUNCTION bfit_account.customer_session_subject() TO bfit_partition_writer;
GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_partition_writer;
CREATE POLICY partition_update_identity ON bfit_account.identity FOR SELECT TO bfit_partition_writer USING (auth_subject=nullif(current_setting('bfit.training_subject',true),'')::uuid AND account_id=nullif(current_setting('bfit.training_account',true),'')::uuid);
GRANT SELECT ON bfit_training_candidate.consent,bfit_training_candidate.head,bfit_training_candidate.event,bfit_training_candidate.partition_manifest,bfit_training_candidate.partition_page,bfit_training_candidate.partition_manifest_page,bfit_training_candidate.partition_entry_index TO bfit_partition_writer;
GRANT INSERT ON bfit_training_candidate.event,bfit_training_candidate.partition_manifest,bfit_training_candidate.partition_page,bfit_training_candidate.partition_manifest_page,bfit_training_candidate.partition_entry_index TO bfit_partition_writer;
GRANT UPDATE(revision,digest) ON bfit_training_candidate.head TO bfit_partition_writer;
DO $policies$
DECLARE t text; predicate text;
BEGIN
 FOREACH t IN ARRAY ARRAY['consent','head','event','partition_manifest','partition_page','partition_manifest_page','partition_entry_index'] LOOP
  predicate:=format('account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.auth_subject=nullif(current_setting(''bfit.training_subject'',true),'''')::uuid AND i.lifecycle=''active'')',t);
  EXECUTE format('CREATE POLICY partition_update_read ON bfit_training_candidate.%I FOR SELECT TO bfit_partition_writer USING (%s)',t,predicate);
  IF t IN ('event','partition_manifest','partition_page','partition_manifest_page','partition_entry_index') THEN
   EXECUTE format('CREATE POLICY partition_update_insert ON bfit_training_candidate.%I FOR INSERT TO bfit_partition_writer WITH CHECK (%s)',t,predicate);
  END IF;
  IF t='head' THEN
   EXECUTE format('CREATE POLICY partition_update_head ON bfit_training_candidate.head FOR UPDATE TO bfit_partition_writer USING (%s AND generation=1) WITH CHECK (%s AND generation=1)',predicate,predicate);
  END IF;
 END LOOP;
END
$policies$;
CREATE FUNCTION bfit_account.customer_mutate_partition_diary(
 p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_base_revision bigint,p_base_digest text,p_manifest_raw text,p_manifest_digest text,p_new_pages jsonb,
 p_root_raw text,p_root_digest text,p_action_raw text,p_explicit_training boolean,p_explicit_nutrition boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $mutation$
DECLARE sub uuid; h bfit_training_candidate.head%ROWTYPE; prior bfit_training_candidate.partition_manifest%ROWTYPE;
 prev_root jsonb; m jsonb; old_m jsonb; old_shell jsonb; new_shell jsonb; a jsonb; d jsonb; pair jsonb; page_body jsonb; rec jsonb;
 page_raw text; prev_month text:=''; prev_index integer:=-1; ord integer:=0; total bigint:=0; n integer:=0; seen integer:=0;
 old_records jsonb; new_records jsonb:='{}'::jsonb; expected jsonb; old_rec jsonb; id_value text; kind text; seq integer;
 new_pages_used integer:=0; affected_months text[]; source_month text; dest_month text; old_affected_count integer; next_affected_count integer; old_ordinal integer; copied integer; status_value text; next_rev bigint; intent_value text; body_value jsonb; fp text; affected bigint;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR p_explicit_training IS DISTINCT FROM true OR p_explicit_nutrition IS DISTINCT FROM true
 OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 2 AND 5000
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_manifest_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_root_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_manifest_raw IS NULL OR octet_length(p_manifest_raw)>2000000 OR NOT(p_manifest_raw IS JSON OBJECT WITH UNIQUE KEYS)
 OR p_root_raw IS NULL OR octet_length(p_root_raw)>300000 OR NOT(p_root_raw IS JSON OBJECT WITH UNIQUE KEYS)
 OR p_action_raw IS NULL OR octet_length(p_action_raw)>262144 OR NOT(p_action_raw IS JSON OBJECT WITH UNIQUE KEYS)
 OR p_new_pages IS NULL OR jsonb_typeof(p_new_pages) IS DISTINCT FROM 'array' OR octet_length(p_new_pages::text)>8388608
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 IF encode(sha256(convert_to(p_manifest_raw,'UTF8')),'hex')<>p_manifest_digest OR encode(sha256(convert_to(p_root_raw,'UTF8')),'hex')<>p_root_digest THEN RETURN hold;END IF;
 a:=p_action_raw::jsonb;kind:=a->>'type';
 IF kind='delete' THEN id_value:=a->>'id';IF (SELECT count(*) FROM jsonb_object_keys(a))<>2 THEN RETURN hold;END IF;
 ELSIF kind IN ('add','edit') THEN id_value:=a->'entry'->>'id';IF (SELECT count(*) FROM jsonb_object_keys(a))<>2 OR jsonb_typeof(a->'entry') IS DISTINCT FROM 'object' THEN RETURN hold;END IF;
 ELSE RETURN hold;END IF;
 IF coalesce(id_value,'') !~ '^[A-Za-z0-9_-]{1,96}$' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 next_rev:=p_base_revision+1;intent_value:='customer-partition-diary-v3:'||p_request::text;
 body_value:=jsonb_build_object('domain','customer-partition-diary-v3','revision',next_rev,'rootRaw',p_root_raw,'manifestDigest',p_manifest_digest,'actionRaw',p_action_raw);
 fp:=encode(sha256(convert_to(jsonb_build_array(p_account,p_request,sub,(current_setting('request.jwt.claims',true)::jsonb->>'session_id'),p_identity_revision,p_consent_revision,p_epoch,p_base_revision,p_base_digest,p_root_digest,body_value,encode(sha256(convert_to(p_new_pages::text,'UTF8')),'hex'))::text,'UTF8')),'hex');
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 -- All validation failures after scoping exit via this inner block, then clear GUCs.
 <<validate>>
 BEGIN
  IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN EXIT validate;END IF;
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF h.generation IS DISTINCT FROM 1 THEN EXIT validate;END IF;
  IF h.revision=next_rev AND h.digest=p_root_digest AND EXISTS(SELECT 1 FROM bfit_training_candidate.event e WHERE e.account_id=p_account AND e.revision=next_rev AND e.intent=intent_value AND e.base_digest=p_base_digest AND e.next_digest=p_root_digest AND e.fingerprint=fp AND e.body=body_value)
   AND EXISTS(SELECT 1 FROM bfit_training_candidate.partition_manifest pm WHERE pm.account_id=p_account AND pm.head_revision=next_rev AND pm.head_digest=p_root_digest AND pm.digest=p_manifest_digest AND pm.raw=p_manifest_raw) THEN status_value:='replay-noop';EXIT validate;END IF;
  IF h.revision IS DISTINCT FROM p_base_revision OR h.digest IS DISTINCT FROM p_base_digest OR EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND intent IN (intent_value,'customer-partition-workout-v3:'||p_request::text,'customer-partition-cutover-v3:'||p_request::text,'customer-partition-metadata-v3:'||p_request::text)) THEN EXIT validate;END IF;
  SELECT * INTO prior FROM bfit_training_candidate.partition_manifest WHERE account_id=p_account AND head_revision=p_base_revision AND head_digest=p_base_digest;
  SELECT (e.body->>'rootRaw')::jsonb INTO prev_root FROM bfit_training_candidate.event e WHERE e.account_id=p_account AND e.revision=p_base_revision AND e.next_digest=p_base_digest AND e.body->>'domain' IN ('customer-partition-cutover-v3','customer-partition-diary-v3','customer-partition-workout-add-v3','customer-partition-workout-update-v3','customer-partition-metadata-v3') AND encode(sha256(convert_to(e.body->>'rootRaw','UTF8')),'hex')=p_base_digest;
  IF prior.account_id IS NULL OR prev_root IS NULL OR prev_root->>'nutritionManifestDigest' IS DISTINCT FROM prior.digest OR encode(sha256(convert_to(prior.raw,'UTF8')),'hex')<>prior.digest THEN EXIT validate;END IF;
  IF p_root_raw::jsonb IS DISTINCT FROM (prev_root||jsonb_build_object('revision',next_rev,'nutritionManifestDigest',p_manifest_digest)) THEN EXIT validate;END IF;
  old_m:=prior.raw::jsonb;m:=p_manifest_raw::jsonb;
  IF old_m->>'domain' IS DISTINCT FROM 'bfit-partitioned-diary-v2' OR m->>'domain' IS DISTINCT FROM 'bfit-partitioned-diary-v2' OR m->>'subject' IS DISTINCT FROM sub::text
   OR NOT(m ?& ARRAY['domain','subject','revision','entryCount','shellRaw','shellDigest','pages','nextSequence','retiredIds']) OR (SELECT count(*) FROM jsonb_object_keys(m))<>9
   OR jsonb_typeof(m->'pages') IS DISTINCT FROM 'array' OR jsonb_array_length(m->'pages')>4096
   OR coalesce(m->>'entryCount','') !~ '^[0-9]{1,4}$' OR coalesce(m->>'nextSequence','') !~ '^[0-9]{1,4}$'
   OR (m->>'nextSequence')::integer>5000 OR jsonb_typeof(m->'retiredIds') IS DISTINCT FROM 'array'
   OR NOT((m->>'shellRaw') IS JSON OBJECT WITH UNIQUE KEYS) OR encode(sha256(convert_to(m->>'shellRaw','UTF8')),'hex') IS DISTINCT FROM m->>'shellDigest' THEN EXIT validate;END IF;
  old_shell:=(old_m->>'shellRaw')::jsonb;new_shell:=(m->>'shellRaw')::jsonb;
  IF m->'revision' IS DISTINCT FROM to_jsonb((old_m->>'revision')::bigint+1)
   OR new_shell IS DISTINCT FROM jsonb_set(jsonb_set(old_shell,'{revision}',to_jsonb((old_shell->>'revision')::bigint+1),false),'{nutrition,diary,revision}',to_jsonb((old_shell#>>'{nutrition,diary,revision}')::bigint+1),false) THEN EXIT validate;END IF;
  -- Previously published content-addressed pages and their indexes are
  -- immutable to all candidate writer roles. Determine the affected months
  -- via the stable ID index, not an untrusted caller-provided partition hint.
  SELECT left(entry_date,7) INTO source_month FROM bfit_training_candidate.partition_entry_index
   WHERE account_id=p_account AND head_revision=p_base_revision AND entry_id=id_value;
  dest_month:=CASE WHEN kind IN ('add','edit') THEN left(a->'entry'->>'date',7) ELSE NULL END;
  IF kind IN ('add','edit') AND coalesce(a->'entry'->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN EXIT validate;END IF;
  IF (kind='add' AND source_month IS NOT NULL) OR (kind IN ('edit','delete') AND source_month IS NULL) THEN EXIT validate;END IF;
  affected_months:=array_remove(ARRAY[source_month,dest_month],NULL);
  -- Unaffected descriptors must be byte-value equivalent, in the same order.
  -- Bind prior link inventory to manifest before trusting its references.
  IF (SELECT coalesce(jsonb_agg(t.descriptor ORDER BY t.position),'[]'::jsonb) FROM jsonb_array_elements(old_m->'pages') WITH ORDINALITY t(descriptor,position) WHERE NOT(t.descriptor->>'month'=ANY(affected_months)))
   IS DISTINCT FROM (SELECT coalesce(jsonb_agg(t.descriptor ORDER BY t.position),'[]'::jsonb) FROM jsonb_array_elements(m->'pages') WITH ORDINALITY t(descriptor,position) WHERE NOT(t.descriptor->>'month'=ANY(affected_months))) THEN EXIT validate;END IF;
  IF (SELECT count(*) FROM bfit_training_candidate.partition_manifest_page WHERE account_id=p_account AND head_revision=p_base_revision)<>jsonb_array_length(old_m->'pages')
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(old_m->'pages') WITH ORDINALITY t(d,ord) WHERE NOT EXISTS(SELECT 1 FROM bfit_training_candidate.partition_manifest_page mp WHERE mp.account_id=p_account AND mp.head_revision=p_base_revision AND mp.ordinal=t.ord-1 AND mp.digest=t.d->>'digest'))
   OR (SELECT count(*) FROM bfit_training_candidate.partition_entry_index WHERE account_id=p_account AND head_revision=p_base_revision)<>(old_m->>'entryCount')::integer THEN EXIT validate;END IF;
  IF (SELECT coalesce(sum((t.descriptor->>'bytes')::bigint),0) FROM jsonb_array_elements(old_m->'pages') t(descriptor))>8388608 THEN EXIT validate;END IF;
  SELECT coalesce(sum((t.descriptor->>'count')::integer),0) INTO old_affected_count FROM jsonb_array_elements(old_m->'pages') t(descriptor) WHERE t.descriptor->>'month'=ANY(affected_months);
  WITH chosen AS MATERIALIZED (
   SELECT pp.raw,pp.digest FROM jsonb_array_elements(old_m->'pages') WITH ORDINALITY t(descriptor,position)
   JOIN bfit_training_candidate.partition_manifest_page mp ON mp.account_id=p_account AND mp.head_revision=p_base_revision AND mp.ordinal=t.position-1 AND mp.digest=t.descriptor->>'digest'
   JOIN bfit_training_candidate.partition_page pp ON pp.account_id=mp.account_id AND pp.digest=mp.digest
   WHERE t.descriptor->>'month'=ANY(affected_months)
  )
  SELECT coalesce(jsonb_object_agg(r->'entry'->>'id',r),'{}'::jsonb),count(*) INTO old_records,seen
  FROM chosen CROSS JOIN LATERAL jsonb_array_elements(chosen.raw::jsonb->'records') r
  WHERE encode(sha256(convert_to(chosen.raw,'UTF8')),'hex')=chosen.digest;
  IF seen<>old_affected_count OR seen<>(SELECT count(*) FROM jsonb_object_keys(old_records))
   OR EXISTS(SELECT 1 FROM jsonb_each(old_records) j WHERE NOT EXISTS(SELECT 1 FROM bfit_training_candidate.partition_entry_index ix WHERE ix.account_id=p_account AND ix.head_revision=p_base_revision AND ix.entry_id=j.key AND ix.sequence=(j.value->>'sequence')::integer AND ix.entry_date=j.value->'entry'->>'date')) THEN EXIT validate;END IF;
  old_rec:=old_records->id_value;
  IF kind='add' THEN
   IF old_rec IS NOT NULL OR (old_m->'retiredIds') ? id_value OR m->'nextSequence' IS DISTINCT FROM to_jsonb((old_m->>'nextSequence')::integer+1) OR m->'retiredIds' IS DISTINCT FROM old_m->'retiredIds' THEN EXIT validate;END IF;
   expected:=old_records||jsonb_build_object(id_value,jsonb_build_object('sequence',(old_m->>'nextSequence')::integer,'entry',a->'entry'));
  ELSIF kind='edit' THEN
   IF old_rec IS NULL OR m->'nextSequence' IS DISTINCT FROM old_m->'nextSequence' OR m->'retiredIds' IS DISTINCT FROM old_m->'retiredIds' THEN EXIT validate;END IF;
   expected:=old_records||jsonb_build_object(id_value,jsonb_build_object('sequence',old_rec->'sequence','entry',a->'entry'));
  ELSE
   IF old_rec IS NULL OR m->'nextSequence' IS DISTINCT FROM old_m->'nextSequence' OR m->'retiredIds' IS DISTINCT FROM (SELECT jsonb_agg(v ORDER BY v COLLATE "C") FROM jsonb_array_elements_text((old_m->'retiredIds')||jsonb_build_array(id_value)) x(v)) THEN EXIT validate;END IF;
   expected:=old_records-id_value;
  END IF;
  IF (m->>'entryCount')::integer<>(old_m->>'entryCount')::integer-old_affected_count+(SELECT count(*) FROM jsonb_object_keys(expected)) OR (m->>'nextSequence')::integer<>(m->>'entryCount')::integer+jsonb_array_length(m->'retiredIds') THEN EXIT validate;END IF;
  -- Validate descriptors globally; hash/decode only affected-month pages.
  -- Unaffected page bodies are never needed by the mutation path.
  FOR d IN SELECT value FROM jsonb_array_elements(m->'pages') LOOP
   IF jsonb_typeof(d) IS DISTINCT FROM 'object' OR NOT(d ?& ARRAY['month','index','count','bytes','digest']) OR (SELECT count(*) FROM jsonb_object_keys(d))<>5
    OR coalesce(d->>'digest','') !~ '^[a-f0-9]{64}$' OR coalesce(d->>'month','') !~ '^[0-9]{4}-[0-9]{2}$' OR coalesce(d->>'index','') !~ '^[0-9]{1,4}$'
    OR coalesce(d->>'count','') !~ '^[0-9]{1,3}$' OR coalesce(d->>'bytes','') !~ '^[0-9]{1,6}$' THEN EXIT validate;END IF;
   IF d->>'month'=prev_month THEN prev_index:=prev_index+1;ELSE IF d->>'month'<=prev_month THEN EXIT validate;END IF;prev_month:=d->>'month';prev_index:=0;END IF;
   IF (d->>'index')::integer<>prev_index THEN EXIT validate;END IF;
   IF (d->>'bytes')::integer NOT BETWEEN 1 AND 262144 OR (d->>'count')::integer NOT BETWEEN 1 AND 128 THEN EXIT validate;END IF;
   total:=total+(d->>'bytes')::integer;IF total>8388608 THEN EXIT validate;END IF;
   IF NOT(d->>'month'=ANY(affected_months)) THEN CONTINUE;END IF;
   SELECT pp.raw INTO page_raw FROM bfit_training_candidate.partition_manifest_page mp JOIN bfit_training_candidate.partition_page pp USING(account_id,digest)
    WHERE mp.account_id=p_account AND mp.head_revision=p_base_revision AND mp.digest=d->>'digest';
   IF page_raw IS NULL THEN
    SELECT count(*),min(x->>1) INTO n,page_raw FROM jsonb_array_elements(p_new_pages) x WHERE jsonb_typeof(x)='array' AND jsonb_array_length(x)=2 AND x->>0=d->>'digest' AND jsonb_typeof(x->1)='string';
    IF n<>1 THEN EXIT validate;END IF;new_pages_used:=new_pages_used+1;
   END IF;
   IF page_raw IS NULL OR octet_length(page_raw)>262144 OR octet_length(page_raw)<>(d->>'bytes')::integer OR encode(sha256(convert_to(page_raw,'UTF8')),'hex')<>d->>'digest' OR NOT(page_raw IS JSON OBJECT WITH UNIQUE KEYS) THEN EXIT validate;END IF;
   page_body:=page_raw::jsonb;
   IF NOT(page_body ?& ARRAY['schema','subject','month','index','records']) OR (SELECT count(*) FROM jsonb_object_keys(page_body))<>5
    OR page_body->'schema' IS DISTINCT FROM '1'::jsonb OR page_body->>'subject' IS DISTINCT FROM sub::text OR page_body->>'month' IS DISTINCT FROM d->>'month' OR page_body->'index' IS DISTINCT FROM d->'index'
    OR jsonb_typeof(page_body->'records') IS DISTINCT FROM 'array' OR jsonb_array_length(page_body->'records') NOT BETWEEN 1 AND 128 OR jsonb_array_length(page_body->'records')<>(d->>'count')::integer THEN EXIT validate;END IF;
   seq:=-1;
   FOR rec IN SELECT value FROM jsonb_array_elements(page_body->'records') LOOP
    IF coalesce(rec->>'sequence','') !~ '^[0-9]{1,4}$' OR (rec->>'sequence')::integer<=seq OR (rec->>'sequence')::integer>4999
     OR coalesce(rec->'entry'->>'id','') !~ '^[A-Za-z0-9_-]{1,96}$' OR new_records ? (rec->'entry'->>'id')
     OR left(rec->'entry'->>'date',7) IS DISTINCT FROM d->>'month' OR rec IS DISTINCT FROM expected->(rec->'entry'->>'id') THEN EXIT validate;END IF;
    seq:=(rec->>'sequence')::integer;new_records:=new_records||jsonb_build_object(rec->'entry'->>'id',rec);
   END LOOP;
  END LOOP;
  IF new_records IS DISTINCT FROM expected OR new_pages_used<>jsonb_array_length(p_new_pages) THEN EXIT validate;END IF;
  SELECT coalesce(sum((t.descriptor->>'count')::integer),0) INTO next_affected_count FROM jsonb_array_elements(m->'pages') t(descriptor) WHERE t.descriptor->>'month'=ANY(affected_months);
  IF next_affected_count<>(SELECT count(*) FROM jsonb_object_keys(expected)) THEN EXIT validate;END IF;
  IF EXISTS(SELECT 1 FROM jsonb_each(new_records) j GROUP BY j.value->'entry'->>'date' HAVING count(*)>500) THEN EXIT validate;END IF;
  INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body) VALUES(p_account,next_rev,intent_value,p_base_digest,p_root_digest,fp,body_value);
  INSERT INTO bfit_training_candidate.partition_manifest(account_id,head_revision,head_digest,digest,raw) VALUES(p_account,next_rev,p_root_digest,p_manifest_digest,p_manifest_raw);
  FOR pair IN SELECT value FROM jsonb_array_elements(p_new_pages) LOOP
   INSERT INTO bfit_training_candidate.partition_page(account_id,digest,raw) VALUES(p_account,pair->>0,pair->>1) ON CONFLICT DO NOTHING;
   IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.partition_page pp WHERE pp.account_id=p_account AND pp.digest=pair->>0 AND pp.raw=pair->>1) THEN RAISE EXCEPTION 'partition page conflict' USING ERRCODE='40001';END IF;
  END LOOP;
  FOR d IN SELECT value FROM jsonb_array_elements(m->'pages') LOOP
   INSERT INTO bfit_training_candidate.partition_manifest_page(account_id,head_revision,ordinal,digest) VALUES(p_account,next_rev,ord,d->>'digest');
   IF d->>'month'=ANY(affected_months) THEN
    INSERT INTO bfit_training_candidate.partition_entry_index(account_id,head_revision,entry_id,ordinal,sequence,entry_date)
    SELECT p_account,next_rev,r->'entry'->>'id',ord,(r->>'sequence')::integer,r->'entry'->>'date' FROM bfit_training_candidate.partition_page pp CROSS JOIN LATERAL jsonb_array_elements(pp.raw::jsonb->'records') r WHERE pp.account_id=p_account AND pp.digest=d->>'digest';
   ELSE
    SELECT mp.ordinal INTO old_ordinal FROM bfit_training_candidate.partition_manifest_page mp WHERE mp.account_id=p_account AND mp.head_revision=p_base_revision AND mp.digest=d->>'digest';
    INSERT INTO bfit_training_candidate.partition_entry_index(account_id,head_revision,entry_id,ordinal,sequence,entry_date)
    SELECT p_account,next_rev,ix.entry_id,ord,ix.sequence,ix.entry_date FROM bfit_training_candidate.partition_entry_index ix WHERE ix.account_id=p_account AND ix.head_revision=p_base_revision AND ix.ordinal=old_ordinal;
   END IF;
   GET DIAGNOSTICS copied=ROW_COUNT;
   IF copied<>(d->>'count')::integer THEN RAISE EXCEPTION 'partition index inventory changed' USING ERRCODE='40001';END IF;
   ord:=ord+1;
  END LOOP;
  UPDATE bfit_training_candidate.head SET revision=next_rev,digest=p_root_digest WHERE account_id=p_account AND generation=1 AND revision=p_base_revision AND digest=p_base_digest;
  GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>1 THEN RAISE EXCEPTION 'partition mutation head changed' USING ERRCODE='40001';END IF;
  IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.head WHERE account_id=p_account AND generation=1 AND revision=next_rev AND digest=p_root_digest)
   OR (SELECT count(*) FROM bfit_training_candidate.partition_entry_index WHERE account_id=p_account AND head_revision=next_rev)<>(m->>'entryCount')::integer
   OR (SELECT count(*) FROM bfit_training_candidate.partition_manifest_page WHERE account_id=p_account AND head_revision=next_rev)<>jsonb_array_length(m->'pages') THEN RAISE EXCEPTION 'partition mutation readback conflict' USING ERRCODE='40001';END IF;
  status_value:='partition-mutation-committed';
 END validate;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',next_rev,'generation',1,'digest',p_root_digest,'releaseAdmission',false);
END;
$mutation$;
ALTER FUNCTION bfit_account.customer_mutate_partition_diary(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,jsonb,text,text,text,boolean,boolean) OWNER TO bfit_partition_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_mutate_partition_diary(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,jsonb,text,text,text,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_native_write_gateway,bfit_customer_history_gateway,bfit_customer_receipt_gateway,bfit_partition_migration_gateway;
