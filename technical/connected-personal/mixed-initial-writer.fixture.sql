-- Disposable fixture; captured existing functions with synthetic table projections.
\set ON_ERROR_STOP on
CREATE ROLE bfit_training_linker NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE bfit_customer_receipt_reader NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE bfit_customer_native_write_gateway NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE bfit_customer_native_write_login LOGIN NOINHERIT NOBYPASSRLS PASSWORD 'disposable_writer_fixture_only';
CREATE ROLE bfit_customer_receipt_gateway NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE bfit_customer_receipt_login LOGIN NOINHERIT NOBYPASSRLS PASSWORD 'disposable_receipt_fixture_only';
GRANT bfit_customer_native_write_gateway TO bfit_customer_native_write_login WITH INHERIT FALSE;
GRANT bfit_customer_receipt_gateway TO bfit_customer_receipt_login WITH INHERIT FALSE;
GRANT USAGE ON SCHEMA bfit_account TO bfit_training_linker,bfit_customer_receipt_reader,bfit_customer_native_write_gateway,bfit_customer_receipt_gateway;
GRANT USAGE ON SCHEMA bfit_training_candidate TO bfit_training_linker,bfit_customer_receipt_reader;
GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_training_linker;
GRANT SELECT(account_id,auth_subject,lifecycle) ON bfit_account.identity TO bfit_customer_receipt_reader;
CREATE POLICY initial_linker_scope ON bfit_account.identity FOR SELECT TO bfit_training_linker,bfit_customer_receipt_reader USING(auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid);
GRANT SELECT(account_id,enabled,revision,epoch) ON bfit_training_candidate.consent TO bfit_training_linker;
CREATE POLICY initial_linker_consent ON bfit_training_candidate.consent FOR SELECT TO bfit_training_linker USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
ALTER TABLE bfit_training_candidate.head ADD COLUMN revision bigint NOT NULL DEFAULT 1 CHECK(revision>=1),ADD COLUMN generation bigint NOT NULL DEFAULT 0 CHECK(generation>=0),ADD COLUMN digest text NOT NULL DEFAULT repeat('0',64) CHECK(digest ~ '^[a-f0-9]{64}$'),ADD PRIMARY KEY(account_id);
ALTER TABLE bfit_training_candidate.anchor ADD COLUMN revision bigint NOT NULL DEFAULT 1,ADD COLUMN digest text NOT NULL DEFAULT repeat('0',64),ADD COLUMN body jsonb NOT NULL DEFAULT '{}'::jsonb,ADD COLUMN event_revision bigint,ADD PRIMARY KEY(account_id,revision),ADD FOREIGN KEY(account_id) REFERENCES bfit_training_candidate.head(account_id);
ALTER TABLE bfit_training_candidate.initial_receipt ADD COLUMN revision bigint NOT NULL DEFAULT 1 CHECK(revision=1),ADD COLUMN intent text NOT NULL DEFAULT 'fixture',ADD COLUMN fingerprint text NOT NULL DEFAULT repeat('0',64),ADD COLUMN digest text NOT NULL DEFAULT repeat('0',64),ADD PRIMARY KEY(account_id),ADD FOREIGN KEY(account_id,revision) REFERENCES bfit_training_candidate.anchor(account_id,revision);
GRANT SELECT ON bfit_training_candidate.head TO bfit_training_linker,bfit_customer_receipt_reader;
GRANT INSERT(account_id,revision,generation,digest) ON bfit_training_candidate.head TO bfit_training_linker;
CREATE POLICY initial_linker_read ON bfit_training_candidate.head FOR SELECT TO bfit_training_linker,bfit_customer_receipt_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=head.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE POLICY initial_linker_insert ON bfit_training_candidate.head FOR INSERT TO bfit_training_linker WITH CHECK (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=head.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')) AND revision=1 AND generation=0);
GRANT SELECT ON bfit_training_candidate.anchor TO bfit_training_linker,bfit_customer_receipt_reader;
GRANT INSERT(account_id,revision,digest,body) ON bfit_training_candidate.anchor TO bfit_training_linker;
CREATE POLICY initial_linker_read ON bfit_training_candidate.anchor FOR SELECT TO bfit_training_linker,bfit_customer_receipt_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=anchor.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE POLICY initial_linker_insert ON bfit_training_candidate.anchor FOR INSERT TO bfit_training_linker WITH CHECK (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=anchor.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')) AND revision=1);
GRANT SELECT ON bfit_training_candidate.initial_receipt TO bfit_training_linker,bfit_customer_receipt_reader;
GRANT INSERT(account_id,revision,intent,fingerprint,digest) ON bfit_training_candidate.initial_receipt TO bfit_training_linker;
CREATE POLICY initial_linker_read ON bfit_training_candidate.initial_receipt FOR SELECT TO bfit_training_linker,bfit_customer_receipt_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=initial_receipt.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE POLICY initial_linker_insert ON bfit_training_candidate.initial_receipt FOR INSERT TO bfit_training_linker WITH CHECK (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=initial_receipt.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')) AND revision=1);
CREATE OR REPLACE FUNCTION bfit_account.customer_canonical_native(p_raw text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE item jsonb;k text;val jsonb;seen text[]:=ARRAY[]::text[];raw text;rows jsonb;
 keys constant text[]:=ARRAY['bfit-first-pushup-v1','bfit-first-pullup-v1','bfit-first-pistol-squat-v1','bfit-first-5k-dev-v1','bfit-glutes-v1','bfit-mobility-draft-v1','bfit.conditioning.public.v1','bfit-50plus-v1','bfit-weekend-warrior-v1'];
BEGIN
 IF p_raw IS NULL OR octet_length(p_raw)>262144 OR NOT (p_raw IS JSON ARRAY WITH UNIQUE KEYS) THEN RETURN NULL;END IF;
 rows:=p_raw::jsonb;
 IF jsonb_array_length(rows) NOT BETWEEN 1 AND 9 THEN RETURN NULL;END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(rows) LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'array' THEN RETURN NULL;END IF;
  IF jsonb_array_length(item)<>2 OR jsonb_typeof(item->0) IS DISTINCT FROM 'string' OR jsonb_typeof(item->1) IS DISTINCT FROM 'string' THEN RETURN NULL;END IF;
  k:=item->>0;
  IF NOT(k=ANY(keys)) OR k=ANY(seen) OR NOT ((item->>1) IS JSON WITH UNIQUE KEYS) THEN RETURN NULL;END IF;
  seen:=array_append(seen,k);val:=(item->>1)::jsonb;
  IF jsonb_typeof(val)<>'object' AND NOT(k='bfit-mobility-draft-v1' AND jsonb_typeof(val)='array') THEN RETURN NULL;END IF;
 END LOOP;
 SELECT '['||string_agg('['||to_json(v->>0)::text||','||to_json(v->>1)::text||']',',' ORDER BY (v->>0) COLLATE "C")||']' INTO raw FROM jsonb_array_elements(rows) v;
 IF raw IS DISTINCT FROM p_raw THEN RETURN NULL;END IF;
 RETURN raw;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL;
END;
$function$
;
CREATE OR REPLACE FUNCTION bfit_account.customer_canonical_mixed_initial(p_raw text, p_subject uuid)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE rows jsonb;item jsonb;k text;v jsonb;food_count integer:=0;native_raw text;canonical text;
BEGIN
 IF p_subject IS NULL OR p_raw IS NULL OR octet_length(p_raw)>2400000 OR NOT (p_raw IS JSON ARRAY WITH UNIQUE KEYS) THEN RETURN NULL;END IF;
 rows:=p_raw::jsonb;
 IF jsonb_array_length(rows) NOT BETWEEN 2 AND 10 THEN RETURN NULL;END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(rows) LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'array' THEN RETURN NULL;END IF;
  IF jsonb_array_length(item)<>2 OR jsonb_typeof(item->0) IS DISTINCT FROM 'string' OR jsonb_typeof(item->1) IS DISTINCT FROM 'string' THEN RETURN NULL;END IF;
  k:=item->>0;
  IF k LIKE 'bfit-nutrition-v1:%' THEN
   food_count:=food_count+1;
   IF food_count<>1 OR k IS DISTINCT FROM 'bfit-nutrition-v1:'||p_subject::text OR octet_length(item->>1)>2000000 OR NOT ((item->>1) IS JSON OBJECT WITH UNIQUE KEYS) THEN RETURN NULL;END IF;
   v:=(item->>1)::jsonb;
   IF v->>'owner' IS DISTINCT FROM p_subject::text OR v->'nutrition'->>'owner' IS DISTINCT FROM p_subject::text
    OR v->'schema' IS DISTINCT FROM '1'::jsonb OR coalesce(v->'nutrition'->'schema','null'::jsonb) NOT IN ('1'::jsonb,'2'::jsonb)
    OR coalesce(v->>'revision','') !~ '^[0-9]{1,16}$' OR (v->>'revision')::numeric>9007199254740991
    OR jsonb_typeof(v->'nutrition') IS DISTINCT FROM 'object' OR jsonb_typeof(v->'habits') IS DISTINCT FROM 'object'
    OR NOT(v ?& ARRAY['schema','owner','revision','nutrition','habits']) OR (SELECT count(*) FROM jsonb_object_keys(v))<>5 THEN RETURN NULL;END IF;
  END IF;
 END LOOP;
 IF food_count<>1 THEN RETURN NULL;END IF;
 SELECT '['||string_agg('['||to_json(x->>0)::text||','||to_json(x->>1)::text||']',',' ORDER BY (x->>0) COLLATE "C")||']' INTO native_raw
 FROM jsonb_array_elements(rows) x WHERE x->>0 NOT LIKE 'bfit-nutrition-v1:%';
 IF bfit_account.customer_canonical_native(native_raw) IS DISTINCT FROM native_raw OR native_raw IS NULL THEN RETURN NULL;END IF;
 SELECT '['||string_agg('['||to_json(x->>0)::text||','||to_json(x->>1)::text||']',',' ORDER BY (x->>0) COLLATE "C")||']' INTO canonical FROM jsonb_array_elements(rows) x;
 IF canonical IS DISTINCT FROM p_raw THEN RETURN NULL;END IF;
 RETURN canonical;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL;
END;
$function$
;
CREATE OR REPLACE FUNCTION bfit_account.customer_link_reviewed_mixed_initial(p_account uuid, p_request uuid, p_identity_revision bigint, p_consent_revision bigint, p_epoch bigint, p_source_digest text, p_reviewed_rows text, p_expected_digest text, p_explicit_training boolean, p_explicit_nutrition boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE sub uuid;raw text;h text;fp text;intent_value text;body_value jsonb;
 hd bfit_training_candidate.head%ROWTYPE;rc bfit_training_candidate.initial_receipt%ROWTYPE;
 a bfit_training_candidate.anchor%ROWTYPE;status_value text;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_explicit_training IS DISTINCT FROM true OR p_explicit_nutrition IS DISTINCT FROM true
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_expected_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 raw:=bfit_account.customer_canonical_mixed_initial(p_reviewed_rows,sub);IF raw IS NULL THEN RETURN hold;END IF;
 h:=encode(sha256(convert_to(raw,'UTF8')),'hex');IF h IS DISTINCT FROM p_expected_digest THEN RETURN hold;END IF;
 intent_value:='customer-mixed-link-v1:'||p_request::text;
 fp:=encode(sha256(convert_to(jsonb_build_array('customer-mixed-link-v1',p_account,p_request,sub,
 (current_setting('request.jwt.claims',true)::jsonb->>'session_id'),p_identity_revision,p_consent_revision,p_epoch,p_source_digest,h)::text,'UTF8')),'hex');
 body_value:=jsonb_build_object('domain','customer-mixed-initial-v1','revision',1,'digest',h,'sourceDigest',p_source_digest,'rows',raw::jsonb);
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
  WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision
  AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO hd FROM bfit_training_candidate.head WHERE account_id=p_account;
  SELECT * INTO rc FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account;
  IF rc.account_id IS NOT NULL THEN
   IF rc.intent=intent_value AND rc.fingerprint=fp AND rc.digest=h AND hd.revision=1 AND hd.generation=0 AND hd.digest=h THEN status_value:='replay-noop';END IF;
  ELSIF hd.account_id IS NULL THEN
   INSERT INTO bfit_training_candidate.head(account_id,revision,digest) VALUES(p_account,1,h);
   INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body) VALUES(p_account,1,h,body_value);
   INSERT INTO bfit_training_candidate.initial_receipt(account_id,intent,fingerprint,digest) VALUES(p_account,intent_value,fp,h);
   status_value:='committed';
  END IF;
  IF status_value IS NOT NULL THEN
   SELECT * INTO a FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1;
   IF a.body IS DISTINCT FROM body_value OR a.digest IS DISTINCT FROM h OR NOT EXISTS(
    SELECT 1 FROM bfit_training_candidate.head x JOIN bfit_training_candidate.initial_receipt r USING(account_id)
    WHERE x.account_id=p_account AND x.revision=1 AND x.generation=0 AND x.digest=h AND r.intent=intent_value AND r.fingerprint=fp AND r.digest=h
   ) THEN RAISE EXCEPTION 'initial readback mismatch' USING ERRCODE='40001';END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',1,'digest',h,'releaseAdmission',false);
END;
$function$
;
CREATE OR REPLACE FUNCTION bfit_account.customer_initial_mixed_receipt(p_account uuid, p_request uuid, p_source_digest text, p_digest text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE sub uuid; body_value jsonb; raw text; result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR coalesce(p_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT a.body INTO body_value
 FROM bfit_training_candidate.initial_receipt r JOIN bfit_training_candidate.anchor a ON a.account_id=r.account_id AND a.revision=r.revision
 JOIN bfit_training_candidate.head h ON h.account_id=r.account_id JOIN bfit_account.identity i ON i.account_id=r.account_id
 WHERE r.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused')
 AND r.intent='customer-mixed-link-v1:'||p_request::text AND r.revision=1 AND r.digest=p_digest AND r.fingerprint ~ '^[a-f0-9]{64}$'
 AND a.revision=1 AND a.digest=p_digest AND a.body->>'domain'='customer-mixed-initial-v1'
 AND a.body->'revision'='1'::jsonb AND a.body->>'digest'=p_digest AND a.body->>'sourceDigest'=p_source_digest
 AND jsonb_typeof(a.body->'rows')='array' AND h.generation=0 AND h.revision=1 AND h.digest=p_digest;
 IF body_value IS NOT NULL THEN
  SELECT '['||string_agg('['||to_json(x->>0)::text||','||to_json(x->>1)::text||']',',' ORDER BY ord)||']' INTO raw
  FROM jsonb_array_elements(body_value->'rows') WITH ORDINALITY AS a(x,ord);
  IF raw IS NOT NULL AND bfit_account.customer_canonical_mixed_initial(raw,sub)=raw AND encode(sha256(convert_to(raw,'UTF8')),'hex')=p_digest THEN
   result:=jsonb_build_object('status','receipt-verified','revision',1,'digest',p_digest,'releaseAdmission',false);
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$function$
;
ALTER FUNCTION bfit_account.customer_link_reviewed_mixed_initial(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean,boolean) OWNER TO bfit_training_linker;
ALTER FUNCTION bfit_account.customer_initial_mixed_receipt(uuid,uuid,text,text) OWNER TO bfit_customer_receipt_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_canonical_native(text),bfit_account.customer_canonical_mixed_initial(text,uuid),bfit_account.customer_link_reviewed_mixed_initial(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean,boolean),bfit_account.customer_initial_mixed_receipt(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_session_subject(),bfit_account.customer_canonical_mixed_initial(text,uuid),bfit_account.customer_canonical_native(text) TO bfit_training_linker,bfit_customer_receipt_reader;
GRANT EXECUTE ON FUNCTION bfit_account.customer_link_reviewed_mixed_initial(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean,boolean) TO bfit_customer_native_write_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_initial_mixed_receipt(uuid,uuid,text,text) TO bfit_customer_receipt_gateway;
\ir mixed-initial-writer-fence.candidate.sql
