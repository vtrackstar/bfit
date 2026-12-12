-- Private partition shadow persistence. Existing authoritative account head
-- remains the ONLY sync authority. No partition-only writes, restore, or
-- production migration. Store an exact reviewed projection of that head.
CREATE TABLE bfit_training_candidate.partition_page (
 account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id),
 digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),
 raw text NOT NULL CHECK(octet_length(raw)<=262144),
 PRIMARY KEY(account_id,digest)
);
CREATE TABLE bfit_training_candidate.partition_manifest (
 account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id),
 head_revision bigint NOT NULL CHECK(head_revision>0),
 head_digest text NOT NULL CHECK(head_digest ~ '^[a-f0-9]{64}$'),
 digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),
 raw text NOT NULL CHECK(octet_length(raw)<=2000000),
 PRIMARY KEY(account_id,head_revision),
 UNIQUE(account_id,head_revision,digest)
);
CREATE TABLE bfit_training_candidate.partition_manifest_page (
 account_id uuid NOT NULL,
 head_revision bigint NOT NULL,
 ordinal integer NOT NULL CHECK(ordinal>=0 AND ordinal<4096),
 digest text NOT NULL,
 PRIMARY KEY(account_id,head_revision,ordinal),
 UNIQUE(account_id,head_revision,digest),
 FOREIGN KEY(account_id,head_revision) REFERENCES bfit_training_candidate.partition_manifest(account_id,head_revision),
 FOREIGN KEY(account_id,digest) REFERENCES bfit_training_candidate.partition_page(account_id,digest)
);
-- Stable ID lookup for an immutable projected revision, without scanning
-- historical pages. Index rows share the publication transaction.
CREATE TABLE bfit_training_candidate.partition_entry_index (
 account_id uuid NOT NULL,
 head_revision bigint NOT NULL,
 entry_id text NOT NULL CHECK(entry_id ~ '^[A-Za-z0-9_-]{1,96}$'),
 ordinal integer NOT NULL CHECK(ordinal>=0 AND ordinal<4096),
 sequence integer NOT NULL CHECK(sequence>=0 AND sequence<5000),
 entry_date text NOT NULL CHECK(entry_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
 PRIMARY KEY(account_id,head_revision,entry_id),
 UNIQUE(account_id,head_revision,sequence),
 FOREIGN KEY(account_id,head_revision,ordinal) REFERENCES bfit_training_candidate.partition_manifest_page(account_id,head_revision,ordinal)
);
DO $policy$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['partition_page','partition_manifest','partition_manifest_page','partition_entry_index'] LOOP
  EXECUTE format('ALTER TABLE bfit_training_candidate.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE bfit_training_candidate.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON bfit_training_candidate.%I FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_native_write_gateway,bfit_customer_history_gateway,bfit_customer_receipt_gateway',t);
  EXECUTE format('GRANT SELECT,INSERT ON bfit_training_candidate.%I TO bfit_training_writer',t);
  EXECUTE format('GRANT SELECT ON bfit_training_candidate.%I TO bfit_customer_history_reader',t);
  EXECUTE format('CREATE POLICY partition_writer_read ON bfit_training_candidate.%I FOR SELECT TO bfit_training_writer USING (account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.auth_subject=nullif(current_setting(''bfit.training_subject'',true),'''')::uuid AND i.lifecycle=''active''))',t,t);
  EXECUTE format('CREATE POLICY partition_writer_insert ON bfit_training_candidate.%I FOR INSERT TO bfit_training_writer WITH CHECK (account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.auth_subject=nullif(current_setting(''bfit.training_subject'',true),'''')::uuid AND i.lifecycle=''active''))',t,t);
  EXECUTE format('CREATE POLICY partition_reader_read ON bfit_training_candidate.%I FOR SELECT TO bfit_customer_history_reader USING (account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.auth_subject=nullif(current_setting(''bfit.training_subject'',true),'''')::uuid AND i.lifecycle IN (''active'',''paused'')))',t,t);
 END LOOP;
END
$policy$;
-- Server-reviewed native raw and canonical partition output are mandatory.
-- SQL independently checks the exact current head hash and compares ALL
-- partition entry values/sequence and non-entry metadata with that source.
CREATE FUNCTION bfit_account.customer_publish_partition_shadow(
 p_account uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_head_revision bigint,p_head_digest text,p_mixed_raw text,p_manifest_raw text,p_manifest_digest text,p_pages jsonb,
 p_explicit_training boolean,p_explicit_nutrition boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $publish$
DECLARE sub uuid; m jsonb; shell jsonb; food jsonb; d jsonb; pair jsonb; body jsonb; rec jsonb; entries jsonb; previous text; page_raw text; total bigint:=0; page_count integer:=0; entry_count integer:=0; n integer; prior_count integer;
 status_value text; existing bfit_training_candidate.partition_manifest%ROWTYPE; page_digest text; ordinal integer:=0;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR p_head_revision IS NULL OR p_head_revision NOT BETWEEN 1 AND 5001 OR p_explicit_training IS DISTINCT FROM true OR p_explicit_nutrition IS DISTINCT FROM true
 OR coalesce(p_head_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_manifest_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_manifest_raw IS NULL OR octet_length(p_manifest_raw)>2000000 OR NOT (p_manifest_raw IS JSON OBJECT WITH UNIQUE KEYS)
 OR p_pages IS NULL OR jsonb_typeof(p_pages) IS DISTINCT FROM 'array'
 OR octet_length(p_pages::text)>8388608 OR jsonb_array_length(p_pages)>4096
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 IF bfit_account.customer_canonical_mixed_initial(p_mixed_raw,sub) IS DISTINCT FROM p_mixed_raw OR p_mixed_raw IS NULL
 OR encode(sha256(convert_to(p_mixed_raw,'UTF8')),'hex')<>p_head_digest
 OR encode(sha256(convert_to(p_manifest_raw,'UTF8')),'hex')<>p_manifest_digest THEN RETURN hold;END IF;
 SELECT (x->>1)::jsonb INTO food FROM jsonb_array_elements(p_mixed_raw::jsonb) x WHERE x->>0='bfit-nutrition-v1:'||sub::text;
 m:=p_manifest_raw::jsonb;
 IF NOT(m ?& ARRAY['domain','subject','revision','entryCount','shellRaw','shellDigest','pages']) OR (SELECT count(*) FROM jsonb_object_keys(m))<>7
 OR m->>'domain' IS DISTINCT FROM 'bfit-partitioned-diary-v1' OR m->>'subject' IS DISTINCT FROM sub::text
 OR m->'revision' IS DISTINCT FROM food->'revision'
 OR jsonb_typeof(m->'entryCount') IS DISTINCT FROM 'number' OR coalesce(m->>'entryCount','') !~ '^[0-9]{1,6}$'
 OR jsonb_typeof(m->'pages') IS DISTINCT FROM 'array' OR jsonb_typeof(m->'shellRaw') IS DISTINCT FROM 'string'
 OR NOT ((m->>'shellRaw') IS JSON OBJECT WITH UNIQUE KEYS)
 OR encode(sha256(convert_to(m->>'shellRaw','UTF8')),'hex') IS DISTINCT FROM m->>'shellDigest' THEN RETURN hold;END IF;
 shell:=(m->>'shellRaw')::jsonb;entries:=food#>'{nutrition,diary,entries}';
 IF jsonb_typeof(entries) IS DISTINCT FROM 'array' OR jsonb_array_length(entries)>5000
 OR shell IS DISTINCT FROM jsonb_set(food,'{nutrition,diary,entries}','[]'::jsonb,false)
 OR (m->>'entryCount')::integer<>jsonb_array_length(entries)
 OR jsonb_array_length(m->'pages')<>jsonb_array_length(p_pages) THEN RETURN hold;END IF;
 -- Page descriptors and supplied pages are in the same verified manifest order.
 -- Sequence must uniquely cover the exact source; no value may be dropped.
 FOR d IN SELECT value FROM jsonb_array_elements(m->'pages') LOOP
  IF jsonb_typeof(d) IS DISTINCT FROM 'object' OR NOT(d ?& ARRAY['month','index','count','bytes','digest'])
   OR (SELECT count(*) FROM jsonb_object_keys(d))<>5 OR coalesce(d->>'digest','') !~ '^[a-f0-9]{64}$'
   OR coalesce(d->>'count','') !~ '^[0-9]{1,3}$' OR coalesce(d->>'bytes','') !~ '^[0-9]{1,6}$' OR coalesce(d->>'index','') !~ '^[0-9]{1,4}$'
   OR coalesce(d->>'month','') !~ '^[0-9]{4}-[0-9]{2}$' THEN RETURN hold;END IF;
  pair:=p_pages->page_count;
  IF jsonb_typeof(pair) IS DISTINCT FROM 'array' OR jsonb_array_length(pair)<>2 OR jsonb_typeof(pair->1) IS DISTINCT FROM 'string' OR pair->>0 IS DISTINCT FROM d->>'digest' THEN RETURN hold;END IF;
  page_raw:=pair->>1;
  IF octet_length(page_raw)>262144 OR octet_length(page_raw)<>(d->>'bytes')::integer OR encode(sha256(convert_to(page_raw,'UTF8')),'hex')<>d->>'digest' OR NOT (page_raw IS JSON OBJECT WITH UNIQUE KEYS) THEN RETURN hold;END IF;
  body:=page_raw::jsonb;
  IF NOT(body ?& ARRAY['schema','subject','month','index','records']) OR (SELECT count(*) FROM jsonb_object_keys(body))<>5
   OR body->'schema' IS DISTINCT FROM '1'::jsonb OR body->>'subject' IS DISTINCT FROM sub::text OR body->>'month' IS DISTINCT FROM d->>'month'
   OR body->'index' IS DISTINCT FROM d->'index' OR jsonb_typeof(body->'records') IS DISTINCT FROM 'array'
   OR jsonb_array_length(body->'records')<>(d->>'count')::integer OR jsonb_array_length(body->'records') NOT BETWEEN 1 AND 128 THEN RETURN hold;END IF;
  FOR rec IN SELECT value FROM jsonb_array_elements(body->'records') LOOP
   IF jsonb_typeof(rec) IS DISTINCT FROM 'object' OR NOT(rec ?& ARRAY['sequence','entry']) OR (SELECT count(*) FROM jsonb_object_keys(rec))<>2
    OR coalesce(rec->>'sequence','') !~ '^[0-9]{1,6}$' OR (rec->>'sequence')::integer>=jsonb_array_length(entries)
    OR rec->'entry' IS DISTINCT FROM entries->((rec->>'sequence')::integer)
    OR left(rec->'entry'->>'date',7) IS DISTINCT FROM d->>'month' THEN RETURN hold;END IF;
   entry_count:=entry_count+1;
  END LOOP;
  total:=total+octet_length(page_raw);page_count:=page_count+1;
 END LOOP;
 IF entry_count<>jsonb_array_length(entries) OR total>8388608 THEN RETURN hold;END IF;
 -- Independent exact coverage; reject duplicate sequence even when value matches.
 SELECT count(DISTINCT (r->>'sequence')::integer) INTO n FROM jsonb_array_elements(p_pages) pp CROSS JOIN LATERAL jsonb_array_elements((pp->>1)::jsonb->'records') r;
 IF n<>entry_count THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) JOIN bfit_training_candidate.head h USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch AND h.generation=0 AND h.revision=p_head_revision AND h.digest=p_head_digest) THEN
  SELECT * INTO existing FROM bfit_training_candidate.partition_manifest WHERE account_id=p_account AND head_revision=p_head_revision;
  IF existing.account_id IS NOT NULL THEN
   IF existing.head_digest=p_head_digest AND existing.digest=p_manifest_digest AND existing.raw=p_manifest_raw THEN status_value:='replay-noop';END IF;
  ELSE
   INSERT INTO bfit_training_candidate.partition_manifest(account_id,head_revision,head_digest,digest,raw) VALUES(p_account,p_head_revision,p_head_digest,p_manifest_digest,p_manifest_raw);
   FOR pair IN SELECT value FROM jsonb_array_elements(p_pages) LOOP
    INSERT INTO bfit_training_candidate.partition_page(account_id,digest,raw) VALUES(p_account,pair->>0,pair->>1) ON CONFLICT DO NOTHING;
    IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.partition_page pp WHERE pp.account_id=p_account AND pp.digest=pair->>0 AND pp.raw=pair->>1) THEN RAISE EXCEPTION 'partition collision' USING ERRCODE='40001';END IF;
    INSERT INTO bfit_training_candidate.partition_manifest_page(account_id,head_revision,ordinal,digest) VALUES(p_account,p_head_revision,ordinal,pair->>0);
    INSERT INTO bfit_training_candidate.partition_entry_index(account_id,head_revision,entry_id,ordinal,sequence,entry_date)
      SELECT p_account,p_head_revision,r->'entry'->>'id',ordinal,(r->>'sequence')::integer,r->'entry'->>'date'
      FROM jsonb_array_elements((pair->>1)::jsonb->'records') r;
    ordinal:=ordinal+1;
   END LOOP;
   status_value:='shadow-published';
  END IF;
  IF status_value IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.partition_manifest pm WHERE pm.account_id=p_account AND pm.head_revision=p_head_revision AND pm.digest=p_manifest_digest AND pm.raw=p_manifest_raw)
   OR (SELECT count(*) FROM bfit_training_candidate.partition_manifest_page mp WHERE mp.account_id=p_account AND mp.head_revision=p_head_revision)<>page_count
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_pages) WITH ORDINALITY a(pair,ord) WHERE NOT EXISTS(SELECT 1 FROM bfit_training_candidate.partition_manifest_page mp JOIN bfit_training_candidate.partition_page pp USING(account_id,digest) WHERE mp.account_id=p_account AND mp.head_revision=p_head_revision AND mp.ordinal=a.ord-1 AND mp.digest=a.pair->>0 AND pp.raw=a.pair->>1))
   OR (SELECT count(*) FROM bfit_training_candidate.partition_entry_index ix WHERE ix.account_id=p_account AND ix.head_revision=p_head_revision)<>entry_count
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_pages) WITH ORDINALITY a(pair,ord)
      CROSS JOIN LATERAL jsonb_array_elements((a.pair->>1)::jsonb->'records') r
      WHERE NOT EXISTS(SELECT 1 FROM bfit_training_candidate.partition_entry_index ix
       WHERE ix.account_id=p_account AND ix.head_revision=p_head_revision AND ix.ordinal=a.ord-1
       AND ix.sequence=(r->>'sequence')::integer AND ix.entry_id=r->'entry'->>'id' AND ix.entry_date=r->'entry'->>'date'))
   THEN RAISE EXCEPTION 'partition readback conflict' USING ERRCODE='40001';END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',p_head_revision,'manifestDigest',p_manifest_digest,'releaseAdmission',false);
END;
$publish$;
ALTER FUNCTION bfit_account.customer_publish_partition_shadow(uuid,bigint,bigint,bigint,bigint,text,text,text,text,jsonb,boolean,boolean) OWNER TO bfit_training_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_publish_partition_shadow(uuid,bigint,bigint,bigint,bigint,text,text,text,text,jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator;
),
 ordinal integer NOT NULL CHECK(ordinal>=0 AND ordinal<4096),
 sequence integer NOT NULL CHECK(sequence>=0 AND sequence<5000),
 entry_date text NOT NULL CHECK(entry_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['partition_page','partition_manifest','partition_manifest_page'] LOOP
  EXECUTE format('ALTER TABLE bfit_training_candidate.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE bfit_training_candidate.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON bfit_training_candidate.%I FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_native_write_gateway,bfit_customer_history_gateway,bfit_customer_receipt_gateway',t);
  EXECUTE format('GRANT SELECT,INSERT ON bfit_training_candidate.%I TO bfit_training_writer',t);
  EXECUTE format('GRANT SELECT ON bfit_training_candidate.%I TO bfit_customer_history_reader',t);
  EXECUTE format('CREATE POLICY partition_writer_read ON bfit_training_candidate.%I FOR SELECT TO bfit_training_writer USING (account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.auth_subject=nullif(current_setting(''bfit.training_subject'',true),'''')::uuid AND i.lifecycle=''active''))',t,t);
  EXECUTE format('CREATE POLICY partition_writer_insert ON bfit_training_candidate.%I FOR INSERT TO bfit_training_writer WITH CHECK (account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.auth_subject=nullif(current_setting(''bfit.training_subject'',true),'''')::uuid AND i.lifecycle=''active''))',t,t);
  EXECUTE format('CREATE POLICY partition_reader_read ON bfit_training_candidate.%I FOR SELECT TO bfit_customer_history_reader USING (account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.auth_subject=nullif(current_setting(''bfit.training_subject'',true),'''')::uuid AND i.lifecycle IN (''active'',''paused'')))',t,t);
 END LOOP;
END
$policy$;
-- Server-reviewed native raw and canonical partition output are mandatory.
-- SQL independently checks the exact current head hash and compares ALL
-- partition entry values/sequence and non-entry metadata with that source.
CREATE FUNCTION bfit_account.customer_publish_partition_shadow(
 p_account uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_head_revision bigint,p_head_digest text,p_mixed_raw text,p_manifest_raw text,p_manifest_digest text,p_pages jsonb,
 p_explicit_training boolean,p_explicit_nutrition boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $publish$
DECLARE sub uuid; m jsonb; shell jsonb; food jsonb; d jsonb; pair jsonb; body jsonb; rec jsonb; entries jsonb; previous text; page_raw text; total bigint:=0; page_count integer:=0; entry_count integer:=0; n integer; prior_count integer;
 status_value text; existing bfit_training_candidate.partition_manifest%ROWTYPE; page_digest text; ordinal integer:=0;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR p_head_revision IS NULL OR p_head_revision NOT BETWEEN 1 AND 5001 OR p_explicit_training IS DISTINCT FROM true OR p_explicit_nutrition IS DISTINCT FROM true
 OR coalesce(p_head_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_manifest_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_manifest_raw IS NULL OR octet_length(p_manifest_raw)>2000000 OR NOT (p_manifest_raw IS JSON OBJECT WITH UNIQUE KEYS)
 OR p_pages IS NULL OR jsonb_typeof(p_pages) IS DISTINCT FROM 'array'
 OR octet_length(p_pages::text)>8388608 OR jsonb_array_length(p_pages)>4096
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 IF bfit_account.customer_canonical_mixed_initial(p_mixed_raw,sub) IS DISTINCT FROM p_mixed_raw OR p_mixed_raw IS NULL
 OR encode(sha256(convert_to(p_mixed_raw,'UTF8')),'hex')<>p_head_digest
 OR encode(sha256(convert_to(p_manifest_raw,'UTF8')),'hex')<>p_manifest_digest THEN RETURN hold;END IF;
 SELECT (x->>1)::jsonb INTO food FROM jsonb_array_elements(p_mixed_raw::jsonb) x WHERE x->>0='bfit-nutrition-v1:'||sub::text;
 m:=p_manifest_raw::jsonb;
 IF NOT(m ?& ARRAY['domain','subject','revision','entryCount','shellRaw','shellDigest','pages']) OR (SELECT count(*) FROM jsonb_object_keys(m))<>7
 OR m->>'domain' IS DISTINCT FROM 'bfit-partitioned-diary-v1' OR m->>'subject' IS DISTINCT FROM sub::text
 OR m->'revision' IS DISTINCT FROM food->'revision'
 OR jsonb_typeof(m->'entryCount') IS DISTINCT FROM 'number' OR coalesce(m->>'entryCount','') !~ '^[0-9]{1,6}$'
 OR jsonb_typeof(m->'pages') IS DISTINCT FROM 'array' OR jsonb_typeof(m->'shellRaw') IS DISTINCT FROM 'string'
 OR NOT ((m->>'shellRaw') IS JSON OBJECT WITH UNIQUE KEYS)
 OR encode(sha256(convert_to(m->>'shellRaw','UTF8')),'hex') IS DISTINCT FROM m->>'shellDigest' THEN RETURN hold;END IF;
 shell:=(m->>'shellRaw')::jsonb;entries:=food#>'{nutrition,diary,entries}';
 IF jsonb_typeof(entries) IS DISTINCT FROM 'array' OR jsonb_array_length(entries)>5000
 OR shell IS DISTINCT FROM jsonb_set(food,'{nutrition,diary,entries}','[]'::jsonb,false)
 OR (m->>'entryCount')::integer<>jsonb_array_length(entries)
 OR jsonb_array_length(m->'pages')<>jsonb_array_length(p_pages) THEN RETURN hold;END IF;
 -- Page descriptors and supplied pages are in the same verified manifest order.
 -- Sequence must uniquely cover the exact source; no value may be dropped.
 FOR d IN SELECT value FROM jsonb_array_elements(m->'pages') LOOP
  IF jsonb_typeof(d) IS DISTINCT FROM 'object' OR NOT(d ?& ARRAY['month','index','count','bytes','digest'])
   OR (SELECT count(*) FROM jsonb_object_keys(d))<>5 OR coalesce(d->>'digest','') !~ '^[a-f0-9]{64}$'
   OR coalesce(d->>'count','') !~ '^[0-9]{1,3}$' OR coalesce(d->>'bytes','') !~ '^[0-9]{1,6}$' OR coalesce(d->>'index','') !~ '^[0-9]{1,4}$'
   OR coalesce(d->>'month','') !~ '^[0-9]{4}-[0-9]{2}$' THEN RETURN hold;END IF;
  pair:=p_pages->page_count;
  IF jsonb_typeof(pair) IS DISTINCT FROM 'array' OR jsonb_array_length(pair)<>2 OR jsonb_typeof(pair->1) IS DISTINCT FROM 'string' OR pair->>0 IS DISTINCT FROM d->>'digest' THEN RETURN hold;END IF;
  page_raw:=pair->>1;
  IF octet_length(page_raw)>262144 OR octet_length(page_raw)<>(d->>'bytes')::integer OR encode(sha256(convert_to(page_raw,'UTF8')),'hex')<>d->>'digest' OR NOT (page_raw IS JSON OBJECT WITH UNIQUE KEYS) THEN RETURN hold;END IF;
  body:=page_raw::jsonb;
  IF NOT(body ?& ARRAY['schema','subject','month','index','records']) OR (SELECT count(*) FROM jsonb_object_keys(body))<>5
   OR body->'schema' IS DISTINCT FROM '1'::jsonb OR body->>'subject' IS DISTINCT FROM sub::text OR body->>'month' IS DISTINCT FROM d->>'month'
   OR body->'index' IS DISTINCT FROM d->'index' OR jsonb_typeof(body->'records') IS DISTINCT FROM 'array'
   OR jsonb_array_length(body->'records')<>(d->>'count')::integer OR jsonb_array_length(body->'records') NOT BETWEEN 1 AND 128 THEN RETURN hold;END IF;
  FOR rec IN SELECT value FROM jsonb_array_elements(body->'records') LOOP
   IF jsonb_typeof(rec) IS DISTINCT FROM 'object' OR NOT(rec ?& ARRAY['sequence','entry']) OR (SELECT count(*) FROM jsonb_object_keys(rec))<>2
    OR coalesce(rec->>'sequence','') !~ '^[0-9]{1,6}$' OR (rec->>'sequence')::integer>=jsonb_array_length(entries)
    OR rec->'entry' IS DISTINCT FROM entries->((rec->>'sequence')::integer)
    OR left(rec->'entry'->>'date',7) IS DISTINCT FROM d->>'month' THEN RETURN hold;END IF;
   entry_count:=entry_count+1;
  END LOOP;
  total:=total+octet_length(page_raw);page_count:=page_count+1;
 END LOOP;
 IF entry_count<>jsonb_array_length(entries) OR total>8388608 THEN RETURN hold;END IF;
 -- Independent exact coverage; reject duplicate sequence even when value matches.
 SELECT count(DISTINCT (r->>'sequence')::integer) INTO n FROM jsonb_array_elements(p_pages) pp CROSS JOIN LATERAL jsonb_array_elements((pp->>1)::jsonb->'records') r;
 IF n<>entry_count THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) JOIN bfit_training_candidate.head h USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch AND h.generation=0 AND h.revision=p_head_revision AND h.digest=p_head_digest) THEN
  SELECT * INTO existing FROM bfit_training_candidate.partition_manifest WHERE account_id=p_account AND head_revision=p_head_revision;
  IF existing.account_id IS NOT NULL THEN
   IF existing.head_digest=p_head_digest AND existing.digest=p_manifest_digest AND existing.raw=p_manifest_raw THEN status_value:='replay-noop';END IF;
  ELSE
   INSERT INTO bfit_training_candidate.partition_manifest(account_id,head_revision,head_digest,digest,raw) VALUES(p_account,p_head_revision,p_head_digest,p_manifest_digest,p_manifest_raw);
   FOR pair IN SELECT value FROM jsonb_array_elements(p_pages) LOOP
    INSERT INTO bfit_training_candidate.partition_page(account_id,digest,raw) VALUES(p_account,pair->>0,pair->>1) ON CONFLICT DO NOTHING;
    IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.partition_page pp WHERE pp.account_id=p_account AND pp.digest=pair->>0 AND pp.raw=pair->>1) THEN RAISE EXCEPTION 'partition collision' USING ERRCODE='40001';END IF;
    INSERT INTO bfit_training_candidate.partition_manifest_page(account_id,head_revision,ordinal,digest) VALUES(p_account,p_head_revision,ordinal,pair->>0);
    ordinal:=ordinal+1;
   END LOOP;
   status_value:='shadow-published';
  END IF;
  IF status_value IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.partition_manifest pm WHERE pm.account_id=p_account AND pm.head_revision=p_head_revision AND pm.digest=p_manifest_digest AND pm.raw=p_manifest_raw)
   OR (SELECT count(*) FROM bfit_training_candidate.partition_manifest_page mp WHERE mp.account_id=p_account AND mp.head_revision=p_head_revision)<>page_count
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_pages) WITH ORDINALITY a(pair,ord) WHERE NOT EXISTS(SELECT 1 FROM bfit_training_candidate.partition_manifest_page mp JOIN bfit_training_candidate.partition_page pp USING(account_id,digest) WHERE mp.account_id=p_account AND mp.head_revision=p_head_revision AND mp.ordinal=a.ord-1 AND mp.digest=a.pair->>0 AND pp.raw=a.pair->>1))
   THEN RAISE EXCEPTION 'partition readback conflict' USING ERRCODE='40001';END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',p_head_revision,'manifestDigest',p_manifest_digest,'releaseAdmission',false);
END;
$publish$;
ALTER FUNCTION bfit_account.customer_publish_partition_shadow(uuid,bigint,bigint,bigint,bigint,text,text,text,text,jsonb,boolean,boolean) OWNER TO bfit_training_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_publish_partition_shadow(uuid,bigint,bigint,bigint,bigint,text,text,text,text,jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator;
),
 PRIMARY KEY(account_id,head_revision,entry_id),
 UNIQUE(account_id,head_revision,sequence),
 FOREIGN KEY(account_id,head_revision,ordinal) REFERENCES bfit_training_candidate.partition_manifest_page(account_id,head_revision,ordinal)
);
DO $policy$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['partition_page','partition_manifest','partition_manifest_page'] LOOP
  EXECUTE format('ALTER TABLE bfit_training_candidate.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE bfit_training_candidate.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON bfit_training_candidate.%I FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_native_write_gateway,bfit_customer_history_gateway,bfit_customer_receipt_gateway',t);
  EXECUTE format('GRANT SELECT,INSERT ON bfit_training_candidate.%I TO bfit_training_writer',t);
  EXECUTE format('GRANT SELECT ON bfit_training_candidate.%I TO bfit_customer_history_reader',t);
  EXECUTE format('CREATE POLICY partition_writer_read ON bfit_training_candidate.%I FOR SELECT TO bfit_training_writer USING (account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.auth_subject=nullif(current_setting(''bfit.training_subject'',true),'''')::uuid AND i.lifecycle=''active''))',t,t);
  EXECUTE format('CREATE POLICY partition_writer_insert ON bfit_training_candidate.%I FOR INSERT TO bfit_training_writer WITH CHECK (account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.auth_subject=nullif(current_setting(''bfit.training_subject'',true),'''')::uuid AND i.lifecycle=''active''))',t,t);
  EXECUTE format('CREATE POLICY partition_reader_read ON bfit_training_candidate.%I FOR SELECT TO bfit_customer_history_reader USING (account_id=nullif(current_setting(''bfit.training_account'',true),'''')::uuid AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=%I.account_id AND i.auth_subject=nullif(current_setting(''bfit.training_subject'',true),'''')::uuid AND i.lifecycle IN (''active'',''paused'')))',t,t);
 END LOOP;
END
$policy$;
-- Server-reviewed native raw and canonical partition output are mandatory.
-- SQL independently checks the exact current head hash and compares ALL
-- partition entry values/sequence and non-entry metadata with that source.
CREATE FUNCTION bfit_account.customer_publish_partition_shadow(
 p_account uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_head_revision bigint,p_head_digest text,p_mixed_raw text,p_manifest_raw text,p_manifest_digest text,p_pages jsonb,
 p_explicit_training boolean,p_explicit_nutrition boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $publish$
DECLARE sub uuid; m jsonb; shell jsonb; food jsonb; d jsonb; pair jsonb; body jsonb; rec jsonb; entries jsonb; previous text; page_raw text; total bigint:=0; page_count integer:=0; entry_count integer:=0; n integer; prior_count integer;
 status_value text; existing bfit_training_candidate.partition_manifest%ROWTYPE; page_digest text; ordinal integer:=0;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR p_head_revision IS NULL OR p_head_revision NOT BETWEEN 1 AND 5001 OR p_explicit_training IS DISTINCT FROM true OR p_explicit_nutrition IS DISTINCT FROM true
 OR coalesce(p_head_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_manifest_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_manifest_raw IS NULL OR octet_length(p_manifest_raw)>2000000 OR NOT (p_manifest_raw IS JSON OBJECT WITH UNIQUE KEYS)
 OR p_pages IS NULL OR jsonb_typeof(p_pages) IS DISTINCT FROM 'array'
 OR octet_length(p_pages::text)>8388608 OR jsonb_array_length(p_pages)>4096
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 IF bfit_account.customer_canonical_mixed_initial(p_mixed_raw,sub) IS DISTINCT FROM p_mixed_raw OR p_mixed_raw IS NULL
 OR encode(sha256(convert_to(p_mixed_raw,'UTF8')),'hex')<>p_head_digest
 OR encode(sha256(convert_to(p_manifest_raw,'UTF8')),'hex')<>p_manifest_digest THEN RETURN hold;END IF;
 SELECT (x->>1)::jsonb INTO food FROM jsonb_array_elements(p_mixed_raw::jsonb) x WHERE x->>0='bfit-nutrition-v1:'||sub::text;
 m:=p_manifest_raw::jsonb;
 IF NOT(m ?& ARRAY['domain','subject','revision','entryCount','shellRaw','shellDigest','pages']) OR (SELECT count(*) FROM jsonb_object_keys(m))<>7
 OR m->>'domain' IS DISTINCT FROM 'bfit-partitioned-diary-v1' OR m->>'subject' IS DISTINCT FROM sub::text
 OR m->'revision' IS DISTINCT FROM food->'revision'
 OR jsonb_typeof(m->'entryCount') IS DISTINCT FROM 'number' OR coalesce(m->>'entryCount','') !~ '^[0-9]{1,6}$'
 OR jsonb_typeof(m->'pages') IS DISTINCT FROM 'array' OR jsonb_typeof(m->'shellRaw') IS DISTINCT FROM 'string'
 OR NOT ((m->>'shellRaw') IS JSON OBJECT WITH UNIQUE KEYS)
 OR encode(sha256(convert_to(m->>'shellRaw','UTF8')),'hex') IS DISTINCT FROM m->>'shellDigest' THEN RETURN hold;END IF;
 shell:=(m->>'shellRaw')::jsonb;entries:=food#>'{nutrition,diary,entries}';
 IF jsonb_typeof(entries) IS DISTINCT FROM 'array' OR jsonb_array_length(entries)>5000
 OR shell IS DISTINCT FROM jsonb_set(food,'{nutrition,diary,entries}','[]'::jsonb,false)
 OR (m->>'entryCount')::integer<>jsonb_array_length(entries)
 OR jsonb_array_length(m->'pages')<>jsonb_array_length(p_pages) THEN RETURN hold;END IF;
 -- Page descriptors and supplied pages are in the same verified manifest order.
 -- Sequence must uniquely cover the exact source; no value may be dropped.
 FOR d IN SELECT value FROM jsonb_array_elements(m->'pages') LOOP
  IF jsonb_typeof(d) IS DISTINCT FROM 'object' OR NOT(d ?& ARRAY['month','index','count','bytes','digest'])
   OR (SELECT count(*) FROM jsonb_object_keys(d))<>5 OR coalesce(d->>'digest','') !~ '^[a-f0-9]{64}$'
   OR coalesce(d->>'count','') !~ '^[0-9]{1,3}$' OR coalesce(d->>'bytes','') !~ '^[0-9]{1,6}$' OR coalesce(d->>'index','') !~ '^[0-9]{1,4}$'
   OR coalesce(d->>'month','') !~ '^[0-9]{4}-[0-9]{2}$' THEN RETURN hold;END IF;
  pair:=p_pages->page_count;
  IF jsonb_typeof(pair) IS DISTINCT FROM 'array' OR jsonb_array_length(pair)<>2 OR jsonb_typeof(pair->1) IS DISTINCT FROM 'string' OR pair->>0 IS DISTINCT FROM d->>'digest' THEN RETURN hold;END IF;
  page_raw:=pair->>1;
  IF octet_length(page_raw)>262144 OR octet_length(page_raw)<>(d->>'bytes')::integer OR encode(sha256(convert_to(page_raw,'UTF8')),'hex')<>d->>'digest' OR NOT (page_raw IS JSON OBJECT WITH UNIQUE KEYS) THEN RETURN hold;END IF;
  body:=page_raw::jsonb;
  IF NOT(body ?& ARRAY['schema','subject','month','index','records']) OR (SELECT count(*) FROM jsonb_object_keys(body))<>5
   OR body->'schema' IS DISTINCT FROM '1'::jsonb OR body->>'subject' IS DISTINCT FROM sub::text OR body->>'month' IS DISTINCT FROM d->>'month'
   OR body->'index' IS DISTINCT FROM d->'index' OR jsonb_typeof(body->'records') IS DISTINCT FROM 'array'
   OR jsonb_array_length(body->'records')<>(d->>'count')::integer OR jsonb_array_length(body->'records') NOT BETWEEN 1 AND 128 THEN RETURN hold;END IF;
  FOR rec IN SELECT value FROM jsonb_array_elements(body->'records') LOOP
   IF jsonb_typeof(rec) IS DISTINCT FROM 'object' OR NOT(rec ?& ARRAY['sequence','entry']) OR (SELECT count(*) FROM jsonb_object_keys(rec))<>2
    OR coalesce(rec->>'sequence','') !~ '^[0-9]{1,6}$' OR (rec->>'sequence')::integer>=jsonb_array_length(entries)
    OR rec->'entry' IS DISTINCT FROM entries->((rec->>'sequence')::integer)
    OR left(rec->'entry'->>'date',7) IS DISTINCT FROM d->>'month' THEN RETURN hold;END IF;
   entry_count:=entry_count+1;
  END LOOP;
  total:=total+octet_length(page_raw);page_count:=page_count+1;
 END LOOP;
 IF entry_count<>jsonb_array_length(entries) OR total>8388608 THEN RETURN hold;END IF;
 -- Independent exact coverage; reject duplicate sequence even when value matches.
 SELECT count(DISTINCT (r->>'sequence')::integer) INTO n FROM jsonb_array_elements(p_pages) pp CROSS JOIN LATERAL jsonb_array_elements((pp->>1)::jsonb->'records') r;
 IF n<>entry_count THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) JOIN bfit_training_candidate.head h USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch AND h.generation=0 AND h.revision=p_head_revision AND h.digest=p_head_digest) THEN
  SELECT * INTO existing FROM bfit_training_candidate.partition_manifest WHERE account_id=p_account AND head_revision=p_head_revision;
  IF existing.account_id IS NOT NULL THEN
   IF existing.head_digest=p_head_digest AND existing.digest=p_manifest_digest AND existing.raw=p_manifest_raw THEN status_value:='replay-noop';END IF;
  ELSE
   INSERT INTO bfit_training_candidate.partition_manifest(account_id,head_revision,head_digest,digest,raw) VALUES(p_account,p_head_revision,p_head_digest,p_manifest_digest,p_manifest_raw);
   FOR pair IN SELECT value FROM jsonb_array_elements(p_pages) LOOP
    INSERT INTO bfit_training_candidate.partition_page(account_id,digest,raw) VALUES(p_account,pair->>0,pair->>1) ON CONFLICT DO NOTHING;
    IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.partition_page pp WHERE pp.account_id=p_account AND pp.digest=pair->>0 AND pp.raw=pair->>1) THEN RAISE EXCEPTION 'partition collision' USING ERRCODE='40001';END IF;
    INSERT INTO bfit_training_candidate.partition_manifest_page(account_id,head_revision,ordinal,digest) VALUES(p_account,p_head_revision,ordinal,pair->>0);
    ordinal:=ordinal+1;
   END LOOP;
   status_value:='shadow-published';
  END IF;
  IF status_value IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.partition_manifest pm WHERE pm.account_id=p_account AND pm.head_revision=p_head_revision AND pm.digest=p_manifest_digest AND pm.raw=p_manifest_raw)
   OR (SELECT count(*) FROM bfit_training_candidate.partition_manifest_page mp WHERE mp.account_id=p_account AND mp.head_revision=p_head_revision)<>page_count
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_pages) WITH ORDINALITY a(pair,ord) WHERE NOT EXISTS(SELECT 1 FROM bfit_training_candidate.partition_manifest_page mp JOIN bfit_training_candidate.partition_page pp USING(account_id,digest) WHERE mp.account_id=p_account AND mp.head_revision=p_head_revision AND mp.ordinal=a.ord-1 AND mp.digest=a.pair->>0 AND pp.raw=a.pair->>1))
   THEN RAISE EXCEPTION 'partition readback conflict' USING ERRCODE='40001';END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',p_head_revision,'manifestDigest',p_manifest_digest,'releaseAdmission',false);
END;
$publish$;
ALTER FUNCTION bfit_account.customer_publish_partition_shadow(uuid,bigint,bigint,bigint,bigint,text,text,text,text,jsonb,boolean,boolean) OWNER TO bfit_training_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_publish_partition_shadow(uuid,bigint,bigint,bigint,bigint,text,text,text,text,jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator;
