DO $pre$
DECLARE r text;
BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres' OR current_setting('server_version_num')::int/10000<>17 THEN RAISE EXCEPTION 'unexpected hosted migration operator'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='postgres' AND rolbypassrls AND rolcreaterole AND rolcanlogin) THEN RAISE EXCEPTION 'operator attributes drift'; END IF;
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND owner_pilot_subject IS NULL FOR UPDATE) THEN RAISE EXCEPTION 'hosted admission baseline changed'; END IF;
 FOREACH r IN ARRAY ARRAY['bfit_account_enroller','bfit_training_controller','bfit_training_linker','bfit_training_writer','bfit_customer_history_reader','bfit_customer_receipt_reader'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r AND NOT(rolcanlogin OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication OR rolinherit)) OR pg_has_role('postgres',r,'SET') OR has_schema_privilege(r,'bfit_account','CREATE') THEN RAISE EXCEPTION 'restricted owner attributes drift'; END IF;
 END LOOP;
 IF EXISTS (WITH actual AS (SELECT r.rolname AS role_name,g.rolname AS grantor,m.admin_option,m.inherit_option,m.set_option
FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles g ON g.oid=m.grantor
WHERE m.member='postgres'::regrole AND r.rolname IN ('bfit_account_enroller','bfit_training_controller','bfit_training_linker','bfit_training_writer','bfit_customer_history_reader','bfit_customer_receipt_reader')), expected(role_name,grantor,admin_option,inherit_option,set_option) AS (VALUES ('bfit_account_enroller','supabase_admin',true,false,false),('bfit_account_enroller','postgres',false,true,false),('bfit_training_controller','supabase_admin',true,false,false),('bfit_training_controller','postgres',false,true,false),('bfit_training_linker','supabase_admin',true,false,false),('bfit_training_linker','postgres',false,true,false),('bfit_training_writer','supabase_admin',true,false,false),('bfit_training_writer','postgres',false,true,false),('bfit_customer_history_reader','supabase_admin',true,false,false),('bfit_customer_receipt_reader','supabase_admin',true,false,false))
(SELECT * FROM actual EXCEPT SELECT * FROM expected)
UNION ALL (SELECT * FROM expected EXCEPT SELECT * FROM actual))
THEN RAISE EXCEPTION 'hosted membership drift'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('bfit_account.customer_session_subject()') AND pg_get_userbyid(proowner)='postgres' AND md5(pg_get_functiondef(oid))='839964c2df98510739b6b4e60190c176') THEN RAISE EXCEPTION 'hosted function drift'; END IF;
IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('bfit_account.customer_consent_control(uuid,text,bigint,bigint,bigint,boolean)') AND pg_get_userbyid(proowner)='bfit_training_controller' AND md5(pg_get_functiondef(oid))='5a729ddc278c45d65365ae93b052fa2e') THEN RAISE EXCEPTION 'hosted function drift'; END IF;
IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('bfit_account.customer_enroll(boolean)') AND pg_get_userbyid(proowner)='bfit_account_enroller' AND md5(pg_get_functiondef(oid))='ce0aa1d477e5a077138cc0e2ee4c4597') THEN RAISE EXCEPTION 'hosted function drift'; END IF;
IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('bfit_account.customer_public_release_enabled()') AND pg_get_userbyid(proowner)='postgres' AND md5(pg_get_functiondef(oid))='dab50a43406427e05b45eed691418374') THEN RAISE EXCEPTION 'hosted function drift'; END IF;
END;
$pre$;
GRANT bfit_account_enroller TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_account_enroller;
GRANT bfit_training_controller TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_controller;
GRANT bfit_training_linker TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_linker;
GRANT bfit_training_writer TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_writer;
GRANT bfit_customer_history_reader TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_customer_history_reader;
GRANT bfit_customer_receipt_reader TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA bfit_account TO bfit_customer_receipt_reader;
DO $pre$
DECLARE t text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled FOR UPDATE) THEN RAISE EXCEPTION 'both gates must be dormant'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'bfit_partition_%') OR to_regclass('bfit_training_candidate.partition_manifest') IS NOT NULL OR to_regclass('bfit_training_candidate.customer_journal') IS NOT NULL OR to_regprocedure('bfit_account.customer_mixed_origin(uuid)') IS NOT NULL OR to_regprocedure('bfit_account.customer_link_reviewed_mixed_initial(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean,boolean)') IS NOT NULL THEN RAISE EXCEPTION 'schema extension already present or drifted'; END IF;
 FOREACH t IN ARRAY ARRAY['bfit_account.identity','bfit_account.customer_release_gate','bfit_training_candidate.consent','bfit_training_candidate.head','bfit_training_candidate.anchor','bfit_training_candidate.event','bfit_training_candidate.initial_receipt'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=to_regclass(t) AND relrowsecurity AND relforcerowsecurity) THEN RAISE EXCEPTION 'protected baseline drift'; END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('bfit_training_linker','bfit_training_writer','bfit_customer_history_reader','bfit_customer_receipt_reader','bfit_customer_native_write_gateway','bfit_customer_history_gateway','bfit_customer_receipt_gateway') AND NOT (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication OR rolinherit))<>7 THEN RAISE EXCEPTION 'restricted role drift'; END IF;
END;
$pre$;
GRANT SELECT(revision) ON bfit_account.identity TO bfit_customer_history_reader;
GRANT SELECT(account_id,epoch) ON bfit_training_candidate.consent TO bfit_customer_history_reader;
CREATE POLICY export_context_consent_read ON bfit_training_candidate.consent FOR SELECT TO bfit_customer_history_reader USING (account_id=nullif(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=consent.account_id AND i.auth_subject=nullif(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
-- pinned source customer-mixed-initial-link-candidate.sql git blob a86b39ac8317446c305c2b088cbfbbcf1553fffa
-- Review-only mixed initial link candidate. Not in the deployment bundle.
-- Existing head/anchor/receipt authority, same account lock and session fence.
-- Independent semantic review and exact dual consent must precede any call.
-- Structural SQL validation is not nutrition semantic validation.
CREATE FUNCTION bfit_account.customer_canonical_mixed_initial(p_raw text,p_subject uuid)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $mixed$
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
$mixed$;
REVOKE ALL ON FUNCTION bfit_account.customer_canonical_mixed_initial(text,uuid) FROM PUBLIC,anon,authenticated,service_role,authenticator;
GRANT EXECUTE ON FUNCTION bfit_account.customer_canonical_mixed_initial(text,uuid) TO bfit_training_linker;

CREATE FUNCTION bfit_account.customer_link_reviewed_mixed_initial(
 p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_source_digest text,p_reviewed_rows text,p_expected_digest text,p_explicit_training boolean,p_explicit_nutrition boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $link$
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
$link$;
ALTER FUNCTION bfit_account.customer_link_reviewed_mixed_initial(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean,boolean) OWNER TO bfit_training_linker;
REVOKE ALL ON FUNCTION bfit_account.customer_link_reviewed_mixed_initial(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator;
-- No execution grant to any API or new application role.

-- Separate SELECT-only recovery function for the exact initial mixed commit.
-- Deliberately holds after later revisions until mixed replay is qualified.
-- No raw record return; no retry/write/restore authority.
GRANT EXECUTE ON FUNCTION bfit_account.customer_canonical_native(text),bfit_account.customer_canonical_mixed_initial(text,uuid) TO bfit_customer_receipt_reader;
CREATE FUNCTION bfit_account.customer_initial_mixed_receipt(p_account uuid,p_request uuid,p_source_digest text,p_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $receipt$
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
$receipt$;
ALTER FUNCTION bfit_account.customer_initial_mixed_receipt(uuid,uuid,text,text) OWNER TO bfit_customer_receipt_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_initial_mixed_receipt(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role,authenticator;
-- No gateway execution grant until the isolated qualification passes.

-- pinned source customer-mixed-initial-history-candidate.sql git blob f7a623180e6f71f7426e700d62dd7f590485af6b
-- Revision-one mixed history only. Reuse existing protected reader role and lock.
-- No gateway grant; no deployment or restoration authority.
CREATE FUNCTION bfit_account.customer_mixed_history_head(p_account uuid)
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
 WHERE h.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused') AND h.generation=0 AND h.revision=1 AND h.digest ~ '^[a-f0-9]{64}$'
 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a WHERE a.account_id=h.account_id AND a.revision=1 AND a.body->>'domain'='customer-mixed-initial-v1');
 PERFORM set_config('bfit.training_subject','',true);
 PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$head$;
ALTER FUNCTION bfit_account.customer_mixed_history_head(uuid) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_history_head(uuid) FROM PUBLIC,anon,authenticated,service_role,authenticator;

CREATE FUNCTION bfit_account.customer_mixed_history_snapshot(p_account uuid,p_revision bigint,p_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $snapshot$
DECLARE sub uuid; h jsonb; anchors jsonb; events jsonb; receipt jsonb; result jsonb; ac bigint; ec bigint; sz bigint;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_revision IS NULL OR p_revision<>1 OR coalesce(p_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('revision',revision,'generation',generation,'digest',digest) INTO h
 FROM bfit_training_candidate.head WHERE account_id=p_account AND revision=p_revision AND generation=0 AND digest=p_digest AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a WHERE a.account_id=p_account AND a.revision=1 AND a.body->>'domain'='customer-mixed-initial-v1');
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
ALTER FUNCTION bfit_account.customer_mixed_history_snapshot(uuid,bigint,text) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_history_snapshot(uuid,bigint,text) FROM PUBLIC,anon,authenticated,service_role,authenticator;

-- Discover the immutable original mixed-link binding from the existing
-- protected receipt and revision-one anchor. No training rows or write
-- permission returned; current authenticated own-account scope only.
CREATE FUNCTION bfit_account.customer_mixed_origin(p_account uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $origin$
DECLARE sub uuid; result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR sub=p_account THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('operation','mixed-initial-receipt','account',p_account,
 'request',substring(r.intent from 1+length('customer-mixed-link-v1:')),'sourceDigest',a.body->>'sourceDigest','nextDigest',a.digest)
 INTO result FROM bfit_training_candidate.head h JOIN bfit_account.identity i USING(account_id)
 JOIN bfit_training_candidate.anchor a ON a.account_id=h.account_id AND a.revision=1
 JOIN bfit_training_candidate.initial_receipt r ON r.account_id=h.account_id AND r.revision=1
 WHERE h.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused')
 AND h.generation=0 AND h.revision BETWEEN 1 AND 1025 AND h.digest ~ '^[a-f0-9]{64}$'
 AND a.body->>'domain'='customer-mixed-initial-v1' AND a.body->'revision'='1'::jsonb
 AND a.body->>'digest'=a.digest AND a.digest ~ '^[a-f0-9]{64}$'
 AND a.body->>'sourceDigest' ~ '^[a-f0-9]{64}$'
 AND r.digest=a.digest AND r.fingerprint ~ '^[a-f0-9]{64}$'
 AND r.intent ~ '^customer-mixed-link-v1:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 AND (h.revision>1 OR h.digest=a.digest);
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$origin$;
ALTER FUNCTION bfit_account.customer_mixed_origin(uuid) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_origin(uuid) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_history_gateway,bfit_customer_native_write_gateway,bfit_customer_receipt_gateway;

-- Internal read-only destination observation. Reuse the protected history
-- reader and account lock; absence of readable history alone is not empty.
GRANT SELECT(enabled,revision) ON bfit_training_candidate.consent TO bfit_customer_history_reader;
CREATE FUNCTION bfit_account.customer_mixed_review_base(p_account uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $base$
DECLARE sub uuid; state jsonb; h jsonb; result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR sub=p_account THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('subject',sub,'account',p_account,'identityRevision',i.revision,'consentRevision',c.revision,'epoch',c.epoch)
 INTO state FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND c.enabled;
 IF state IS NOT NULL THEN
  SELECT jsonb_build_object('revision',revision,'generation',generation,'digest',digest) INTO h
  FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF h IS NULL THEN
   IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account)
    AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account)
    AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account)
   THEN result:=jsonb_build_object('status','mixed-review-empty','state',state,'releaseAdmission',false);END IF;
  ELSIF h->'generation'='0'::jsonb AND (h->>'revision')::bigint BETWEEN 1 AND 1025
   AND h->>'digest' ~ '^[a-f0-9]{64}$'
   AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a JOIN bfit_training_candidate.initial_receipt r ON r.account_id=a.account_id AND r.revision=1 AND r.digest=a.digest WHERE a.account_id=p_account AND a.revision=1 AND a.body->>'domain'='customer-mixed-initial-v1')
  THEN result:=jsonb_build_object('status','mixed-review-head','state',state,'head',h,'releaseAdmission',false);END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$base$;
ALTER FUNCTION bfit_account.customer_mixed_review_base(uuid) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_review_base(uuid) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_history_gateway,bfit_customer_native_write_gateway,bfit_customer_receipt_gateway;

-- pinned source customer-mixed-history-capacity-candidate.sql git blob 98e42435896b4e528f19001d214e4d6f7ce6bb47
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

-- pinned source customer-mixed-diary-increment-candidate.sql git blob b5366675d985ed8a44cae92503264abcc96ff459
-- Private recurring mixed diary addition only, no gateway grant or deployment.
GRANT EXECUTE ON FUNCTION bfit_account.customer_canonical_mixed_initial(text,uuid) TO bfit_training_writer;
CREATE FUNCTION bfit_account.customer_append_reviewed_mixed_diary(
 p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_base_revision bigint,p_base_digest text,p_prior_rows text,p_next_rows text,
 p_source_digest text,p_next_digest text,p_explicit_training boolean,p_explicit_nutrition boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $append$
DECLARE sub uuid;old_raw text;new_raw text;old_rows jsonb;new_rows jsonb;
 changed_key text;old_blob text;new_blob text;changes bigint;next_rev bigint;
 intent_value text;fp text;body_value jsonb;status_value text;affected bigint;
 hd bfit_training_candidate.head%ROWTYPE;e bfit_training_candidate.event%ROWTYPE;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_explicit_training IS DISTINCT FROM true OR p_explicit_nutrition IS DISTINCT FROM true
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 1024
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_base_digest=p_next_digest
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 old_raw:=bfit_account.customer_canonical_mixed_initial(p_prior_rows,sub);
 new_raw:=bfit_account.customer_canonical_mixed_initial(p_next_rows,sub);
 IF old_raw IS NULL OR new_raw IS NULL
 OR encode(sha256(convert_to(old_raw,'UTF8')),'hex') IS DISTINCT FROM p_base_digest
 OR encode(sha256(convert_to(new_raw,'UTF8')),'hex') IS DISTINCT FROM p_next_digest THEN RETURN hold;END IF;
 old_rows:=old_raw::jsonb;new_rows:=new_raw::jsonb;
 -- Existing family inventory is preserved. Adding/removing a family needs a
 -- separate review path; changing more than one family cannot enter this lane.
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(old_rows) x FULL JOIN jsonb_array_elements(new_rows) y
   ON x->>0=y->>0 WHERE x IS NULL OR y IS NULL) THEN RETURN hold;END IF;
 SELECT count(*),min(x->>0),min(x->>1),min(y->>1)
 INTO changes,changed_key,old_blob,new_blob
 FROM jsonb_array_elements(old_rows) x JOIN jsonb_array_elements(new_rows) y ON x->>0=y->>0
 WHERE x->>1 IS DISTINCT FROM y->>1;
 IF changes<>1 OR changed_key IS DISTINCT FROM 'bfit-nutrition-v1:'||sub::text THEN RETURN hold;END IF;
 -- Independent sealed semantic replay is required before this structural check.
 IF (new_blob::jsonb->>'revision')::numeric IS DISTINCT FROM (old_blob::jsonb->>'revision')::numeric+1
 OR jsonb_typeof(new_blob::jsonb#>'{nutrition,diary,entries}') IS DISTINCT FROM 'array'
 OR jsonb_typeof(old_blob::jsonb#>'{nutrition,diary,entries}') IS DISTINCT FROM 'array' THEN RETURN hold;END IF;
 IF jsonb_array_length(new_blob::jsonb#>'{nutrition,diary,entries}')<>jsonb_array_length(old_blob::jsonb#>'{nutrition,diary,entries}')+1
 OR ((new_blob::jsonb#>'{nutrition,diary,entries}') - (jsonb_array_length(new_blob::jsonb#>'{nutrition,diary,entries}')-1)) IS DISTINCT FROM (old_blob::jsonb#>'{nutrition,diary,entries}') THEN RETURN hold;END IF;
 IF (((new_blob::jsonb #- ARRAY['nutrition','diary','entries']::text[]) #- ARRAY['nutrition','diary','revision']::text[]) - 'revision'::text) IS DISTINCT FROM (((old_blob::jsonb #- ARRAY['nutrition','diary','entries']::text[]) #- ARRAY['nutrition','diary','revision']::text[]) - 'revision'::text)
 OR coalesce(new_blob::jsonb#>>'{nutrition,diary,revision}','') !~ '^[0-9]{1,16}$'
 OR coalesce(old_blob::jsonb#>>'{nutrition,diary,revision}','') !~ '^[0-9]{1,16}$'
 OR (new_blob::jsonb#>>'{nutrition,diary,revision}')::numeric IS DISTINCT FROM (old_blob::jsonb#>>'{nutrition,diary,revision}')::numeric+1 THEN RETURN hold;END IF;
 next_rev:=p_base_revision+1;intent_value:='customer-mixed-diary-append-v1:'||p_request::text;
 body_value:=jsonb_build_object('domain','customer-mixed-diary-addition-v1','revision',next_rev,
   'key',changed_key,'oldBlobDigest',encode(sha256(convert_to(old_blob,'UTF8')),'hex'),
   'newBlobDigest',encode(sha256(convert_to(new_blob,'UTF8')),'hex'),
   'newRaw',new_blob,'sourceDigest',p_source_digest);
 fp:=encode(sha256(convert_to(jsonb_build_array('customer-mixed-diary-append-v1',p_account,p_request,sub,
 (current_setting('request.jwt.claims',true)::jsonb->>'session_id'),p_identity_revision,p_consent_revision,p_epoch,
 p_base_revision,p_base_digest,p_next_digest,body_value)::text,'UTF8')),'hex');
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision
 AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO hd FROM bfit_training_candidate.head WHERE account_id=p_account;
  SELECT * INTO e FROM bfit_training_candidate.event WHERE account_id=p_account AND intent=intent_value;
  IF e.account_id IS NOT NULL THEN
   IF e.revision=next_rev AND e.base_digest=p_base_digest AND e.next_digest=p_next_digest
   AND e.fingerprint=fp AND e.body=body_value AND hd.generation=0 AND hd.revision>=next_rev THEN status_value:='replay-noop';END IF;
  ELSIF hd.revision=p_base_revision AND hd.generation=0 AND hd.digest=p_base_digest
   AND (p_base_revision=1 OR EXISTS(SELECT 1 FROM bfit_training_candidate.event
    WHERE account_id=p_account AND revision=p_base_revision AND next_digest=p_base_digest
    AND body->>'domain' IN ('customer-mixed-diary-addition-v1','customer-mixed-family-addition-v1','customer-mixed-workout-edit-v1'))) THEN
   -- Require a customer first-link anchor, never a QA history.
   IF EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1 AND body->>'domain'='customer-mixed-initial-v1')
      AND (p_base_revision<>1 OR EXISTS(SELECT 1 FROM bfit_training_candidate.anchor
      WHERE account_id=p_account AND revision=1 AND digest=p_base_digest AND body->'rows'=old_rows)) THEN
    IF NOT bfit_account.customer_mixed_history_capacity(p_account,next_rev,body_value,new_rows,p_next_digest) THEN
     status_value:=NULL;
    ELSE
    INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body)
      VALUES(p_account,next_rev,intent_value,p_base_digest,p_next_digest,fp,body_value);
    IF (next_rev-1)%16=0 THEN
     INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body,event_revision)
       VALUES(p_account,next_rev,p_next_digest,jsonb_build_object('revision',next_rev,'digest',p_next_digest,'rows',new_rows),next_rev);
    END IF;
    UPDATE bfit_training_candidate.head SET revision=next_rev,digest=p_next_digest
      WHERE account_id=p_account AND generation=0 AND revision=p_base_revision AND digest=p_base_digest;
    GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>1 THEN RAISE EXCEPTION 'head changed' USING ERRCODE='40001';END IF;
    status_value:='committed';
    END IF;
   END IF;
  END IF;
  IF status_value IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND revision=next_rev
    AND intent=intent_value AND base_digest=p_base_digest AND next_digest=p_next_digest AND fingerprint=fp AND body=body_value)
    OR NOT EXISTS(SELECT 1 FROM bfit_training_candidate.head WHERE account_id=p_account AND generation=0 AND revision>=next_rev
    AND (revision>next_rev OR digest=p_next_digest))
    OR ((next_rev-1)%16=0 AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.anchor
      WHERE account_id=p_account AND revision=next_rev AND digest=p_next_digest
      AND body=jsonb_build_object('revision',next_rev,'digest',p_next_digest,'rows',new_rows)))
    THEN RAISE EXCEPTION 'increment readback conflict' USING ERRCODE='40001';END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',next_rev,'digest',p_next_digest,'releaseAdmission',false);
END;
$append$;
ALTER FUNCTION bfit_account.customer_append_reviewed_mixed_diary(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean) OWNER TO bfit_training_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_append_reviewed_mixed_diary(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator;


-- pinned source customer-mixed-family-addition-candidate.sql git blob d295c21b26ff0da4e70c34fc3e11401e4b645d24
-- Private reviewed mixed family addition; same shared intent namespace as diary events.
-- Requires separately qualified semantic source review and capacity check. No gateway grant.
CREATE FUNCTION bfit_account.customer_add_reviewed_mixed_family(
 p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_base_revision bigint,p_base_digest text,p_prior_rows text,p_next_rows text,
 p_source_digest text,p_next_digest text,p_explicit_training boolean,p_explicit_nutrition boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $append$
DECLARE sub uuid;old_raw text;new_raw text;old_rows jsonb;new_rows jsonb;
 changed_key text;new_blob text;changes bigint;next_rev bigint;
 intent_value text;fp text;body_value jsonb;status_value text;affected bigint;
 hd bfit_training_candidate.head%ROWTYPE;e bfit_training_candidate.event%ROWTYPE;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_explicit_training IS DISTINCT FROM true OR p_explicit_nutrition IS DISTINCT FROM true
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 1024
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_base_digest=p_next_digest
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 old_raw:=bfit_account.customer_canonical_mixed_initial(p_prior_rows,sub);
 new_raw:=bfit_account.customer_canonical_mixed_initial(p_next_rows,sub);
 IF old_raw IS NULL OR new_raw IS NULL
 OR encode(sha256(convert_to(old_raw,'UTF8')),'hex') IS DISTINCT FROM p_base_digest
 OR encode(sha256(convert_to(new_raw,'UTF8')),'hex') IS DISTINCT FROM p_next_digest THEN RETURN hold;END IF;
 old_rows:=old_raw::jsonb;new_rows:=new_raw::jsonb;
 -- Exactly one new known family, no edits or removals of existing rows.
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(old_rows) x LEFT JOIN jsonb_array_elements(new_rows) y
   ON x->>0=y->>0 WHERE y IS NULL OR x->>1 IS DISTINCT FROM y->>1) THEN RETURN hold;END IF;
 SELECT count(*),min(y->>0),min(y->>1) INTO changes,changed_key,new_blob
 FROM jsonb_array_elements(new_rows) y LEFT JOIN jsonb_array_elements(old_rows) x ON x->>0=y->>0 WHERE x IS NULL;
 IF changes<>1 OR changed_key LIKE 'bfit-nutrition-v1:%' THEN RETURN hold;END IF;
 next_rev:=p_base_revision+1;intent_value:='customer-mixed-diary-append-v1:'||p_request::text;
 body_value:=jsonb_build_object('domain','customer-mixed-family-addition-v1','revision',next_rev,
   'key',changed_key,'newBlobDigest',encode(sha256(convert_to(new_blob,'UTF8')),'hex'),
   'newRaw',new_blob,'sourceDigest',p_source_digest);
 fp:=encode(sha256(convert_to(jsonb_build_array('customer-mixed-family-addition-v1',p_account,p_request,sub,
 (current_setting('request.jwt.claims',true)::jsonb->>'session_id'),p_identity_revision,p_consent_revision,p_epoch,
 p_base_revision,p_base_digest,p_next_digest,body_value)::text,'UTF8')),'hex');
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision
 AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO hd FROM bfit_training_candidate.head WHERE account_id=p_account;
  SELECT * INTO e FROM bfit_training_candidate.event WHERE account_id=p_account AND intent=intent_value;
  IF e.account_id IS NOT NULL THEN
   IF e.revision=next_rev AND e.base_digest=p_base_digest AND e.next_digest=p_next_digest
   AND e.fingerprint=fp AND e.body=body_value AND hd.generation=0 AND hd.revision>=next_rev THEN status_value:='replay-noop';END IF;
  ELSIF hd.revision=p_base_revision AND hd.generation=0 AND hd.digest=p_base_digest
   AND (p_base_revision=1 OR EXISTS(SELECT 1 FROM bfit_training_candidate.event
    WHERE account_id=p_account AND revision=p_base_revision AND next_digest=p_base_digest
    AND body->>'domain' IN ('customer-mixed-diary-addition-v1','customer-mixed-family-addition-v1','customer-mixed-workout-edit-v1'))) THEN
   -- Require a customer first-link anchor, never a QA history.
   IF EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1 AND body->>'domain'='customer-mixed-initial-v1')
      AND (p_base_revision<>1 OR EXISTS(SELECT 1 FROM bfit_training_candidate.anchor
      WHERE account_id=p_account AND revision=1 AND digest=p_base_digest AND body->'rows'=old_rows)) THEN
    IF NOT bfit_account.customer_mixed_history_capacity(p_account,next_rev,body_value,new_rows,p_next_digest) THEN
     status_value:=NULL;
    ELSE
    INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body)
      VALUES(p_account,next_rev,intent_value,p_base_digest,p_next_digest,fp,body_value);
    IF (next_rev-1)%16=0 THEN
     INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body,event_revision)
       VALUES(p_account,next_rev,p_next_digest,jsonb_build_object('revision',next_rev,'digest',p_next_digest,'rows',new_rows),next_rev);
    END IF;
    UPDATE bfit_training_candidate.head SET revision=next_rev,digest=p_next_digest
      WHERE account_id=p_account AND generation=0 AND revision=p_base_revision AND digest=p_base_digest;
    GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>1 THEN RAISE EXCEPTION 'head changed' USING ERRCODE='40001';END IF;
    status_value:='committed';
    END IF;
   END IF;
  END IF;
  IF status_value IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND revision=next_rev
    AND intent=intent_value AND base_digest=p_base_digest AND next_digest=p_next_digest AND fingerprint=fp AND body=body_value)
    OR NOT EXISTS(SELECT 1 FROM bfit_training_candidate.head WHERE account_id=p_account AND generation=0 AND revision>=next_rev
    AND (revision>next_rev OR digest=p_next_digest))
    OR ((next_rev-1)%16=0 AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.anchor
      WHERE account_id=p_account AND revision=next_rev AND digest=p_next_digest
      AND body=jsonb_build_object('revision',next_rev,'digest',p_next_digest,'rows',new_rows)))
    THEN RAISE EXCEPTION 'increment readback conflict' USING ERRCODE='40001';END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',next_rev,'digest',p_next_digest,'releaseAdmission',false);
END;
$append$;
ALTER FUNCTION bfit_account.customer_add_reviewed_mixed_family(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean) OWNER TO bfit_training_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_add_reviewed_mixed_family(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator;

-- Private reviewed single-session strength append; same shared intent namespace as diary events.
-- Requires separately qualified semantic source review and capacity check. No gateway grant.
CREATE FUNCTION bfit_account.customer_edit_reviewed_mixed_workout(
 p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_base_revision bigint,p_base_digest text,p_prior_rows text,p_next_rows text,
 p_source_digest text,p_next_digest text,p_explicit_training boolean,p_explicit_nutrition boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $append$
DECLARE sub uuid;old_raw text;new_raw text;old_rows jsonb;new_rows jsonb;
 changed_key text;new_blob text;old_blob text;prior_log jsonb;next_log jsonb;changes bigint;next_rev bigint;
 intent_value text;fp text;body_value jsonb;status_value text;affected bigint;
 hd bfit_training_candidate.head%ROWTYPE;e bfit_training_candidate.event%ROWTYPE;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_explicit_training IS DISTINCT FROM true OR p_explicit_nutrition IS DISTINCT FROM true
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 1024
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$'
 OR p_base_digest=p_next_digest
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 old_raw:=bfit_account.customer_canonical_mixed_initial(p_prior_rows,sub);
 new_raw:=bfit_account.customer_canonical_mixed_initial(p_next_rows,sub);
 IF old_raw IS NULL OR new_raw IS NULL
 OR encode(sha256(convert_to(old_raw,'UTF8')),'hex') IS DISTINCT FROM p_base_digest
 OR encode(sha256(convert_to(new_raw,'UTF8')),'hex') IS DISTINCT FROM p_next_digest THEN RETURN hold;END IF;
 old_rows:=old_raw::jsonb;new_rows:=new_raw::jsonb;
 -- Identical keys and exactly one changed strength journal, preserving
 -- every older session. The service independently replays the native engine.
 IF jsonb_array_length(old_rows)<>jsonb_array_length(new_rows)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(old_rows) x LEFT JOIN jsonb_array_elements(new_rows) y
    ON x->>0=y->>0 WHERE y IS NULL) THEN RETURN hold;END IF;
 SELECT count(*),min(y->>0),min(y->>1),min(x->>1) INTO changes,changed_key,new_blob,old_blob
 FROM jsonb_array_elements(new_rows) y JOIN jsonb_array_elements(old_rows) x ON x->>0=y->>0 WHERE x->>1 IS DISTINCT FROM y->>1;
 IF changes<>1 OR changed_key NOT IN ('bfit-first-pushup-v1','bfit-first-pullup-v1') THEN RETURN hold;END IF;
 prior_log:=old_blob::jsonb->'history';next_log:=new_blob::jsonb->'history';
 IF jsonb_typeof(prior_log) IS DISTINCT FROM 'array' OR jsonb_typeof(next_log) IS DISTINCT FROM 'array' THEN RETURN hold;END IF;
 IF jsonb_array_length(next_log)<>jsonb_array_length(prior_log)+1 OR next_log - (-1) IS DISTINCT FROM prior_log
 OR jsonb_typeof(next_log->(-1)) IS DISTINCT FROM 'object' OR next_log->(-1)->>'pain' IS DISTINCT FROM 'no'
 OR next_log->(-1)->>'recovery' IS DISTINCT FROM 'ready'
 OR next_log->(-1)->'changed' IS DISTINCT FROM 'false'::jsonb THEN RETURN hold;END IF;
 next_rev:=p_base_revision+1;intent_value:='customer-mixed-diary-append-v1:'||p_request::text;
 body_value:=jsonb_build_object('domain','customer-mixed-workout-edit-v1','revision',next_rev,
   'key',changed_key,'oldBlobDigest',encode(sha256(convert_to(old_blob,'UTF8')),'hex'),'newBlobDigest',encode(sha256(convert_to(new_blob,'UTF8')),'hex'),
   'newRaw',new_blob,'sourceDigest',p_source_digest);
 fp:=encode(sha256(convert_to(jsonb_build_array('customer-mixed-workout-edit-v1',p_account,p_request,sub,
 (current_setting('request.jwt.claims',true)::jsonb->>'session_id'),p_identity_revision,p_consent_revision,p_epoch,
 p_base_revision,p_base_digest,p_next_digest,body_value)::text,'UTF8')),'hex');
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision
 AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO hd FROM bfit_training_candidate.head WHERE account_id=p_account;
  SELECT * INTO e FROM bfit_training_candidate.event WHERE account_id=p_account AND intent=intent_value;
  IF e.account_id IS NOT NULL THEN
   IF e.revision=next_rev AND e.base_digest=p_base_digest AND e.next_digest=p_next_digest
   AND e.fingerprint=fp AND e.body=body_value AND hd.generation=0 AND hd.revision>=next_rev THEN status_value:='replay-noop';END IF;
  ELSIF hd.revision=p_base_revision AND hd.generation=0 AND hd.digest=p_base_digest
   AND (p_base_revision=1 OR EXISTS(SELECT 1 FROM bfit_training_candidate.event
    WHERE account_id=p_account AND revision=p_base_revision AND next_digest=p_base_digest
    AND body->>'domain' IN ('customer-mixed-diary-addition-v1','customer-mixed-family-addition-v1','customer-mixed-workout-edit-v1'))) THEN
   -- Require a customer first-link anchor, never a QA history.
   IF EXISTS(SELECT 1 FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1 AND body->>'domain'='customer-mixed-initial-v1')
      AND (p_base_revision<>1 OR EXISTS(SELECT 1 FROM bfit_training_candidate.anchor
      WHERE account_id=p_account AND revision=1 AND digest=p_base_digest AND body->'rows'=old_rows)) THEN
    IF NOT bfit_account.customer_mixed_history_capacity(p_account,next_rev,body_value,new_rows,p_next_digest) THEN
     status_value:=NULL;
    ELSE
    INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body)
      VALUES(p_account,next_rev,intent_value,p_base_digest,p_next_digest,fp,body_value);
    IF (next_rev-1)%16=0 THEN
     INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body,event_revision)
       VALUES(p_account,next_rev,p_next_digest,jsonb_build_object('revision',next_rev,'digest',p_next_digest,'rows',new_rows),next_rev);
    END IF;
    UPDATE bfit_training_candidate.head SET revision=next_rev,digest=p_next_digest
      WHERE account_id=p_account AND generation=0 AND revision=p_base_revision AND digest=p_base_digest;
    GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>1 THEN RAISE EXCEPTION 'head changed' USING ERRCODE='40001';END IF;
    status_value:='committed';
    END IF;
   END IF;
  END IF;
  IF status_value IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.event WHERE account_id=p_account AND revision=next_rev
    AND intent=intent_value AND base_digest=p_base_digest AND next_digest=p_next_digest AND fingerprint=fp AND body=body_value)
    OR NOT EXISTS(SELECT 1 FROM bfit_training_candidate.head WHERE account_id=p_account AND generation=0 AND revision>=next_rev
    AND (revision>next_rev OR digest=p_next_digest))
    OR ((next_rev-1)%16=0 AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.anchor
      WHERE account_id=p_account AND revision=next_rev AND digest=p_next_digest
      AND body=jsonb_build_object('revision',next_rev,'digest',p_next_digest,'rows',new_rows)))
    THEN RAISE EXCEPTION 'increment readback conflict' USING ERRCODE='40001';END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 IF status_value IS NULL THEN RETURN hold;END IF;
 RETURN jsonb_build_object('status',status_value,'revision',next_rev,'digest',p_next_digest,'releaseAdmission',false);
END;
$append$;
ALTER FUNCTION bfit_account.customer_edit_reviewed_mixed_workout(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean) OWNER TO bfit_training_writer;
REVOKE ALL ON FUNCTION bfit_account.customer_edit_reviewed_mixed_workout(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator;

-- pinned source customer-mixed-recurring-history-candidate.sql git blob 305c116fad2eed3c894a70291bff470b43415aa9
-- Recurring diary and new-workout-family mixed history; separate from initial-only readers. Reuse existing protected reader role and lock.
-- No gateway grant; no deployment or restoration authority.
CREATE FUNCTION bfit_account.customer_mixed_recurring_history_head(p_account uuid)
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
 WHERE h.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused') AND h.generation=0 AND h.revision BETWEEN 2 AND 1025 AND h.digest ~ '^[a-f0-9]{64}$'
 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a WHERE a.account_id=h.account_id AND a.revision=1 AND a.body->>'domain'='customer-mixed-initial-v1');
 PERFORM set_config('bfit.training_subject','',true);
 PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$head$;
ALTER FUNCTION bfit_account.customer_mixed_recurring_history_head(uuid) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_recurring_history_head(uuid) FROM PUBLIC,anon,authenticated,service_role,authenticator;

CREATE FUNCTION bfit_account.customer_mixed_recurring_history_snapshot(p_account uuid,p_revision bigint,p_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $snapshot$
DECLARE sub uuid; h jsonb; anchors jsonb; events jsonb; receipt jsonb; result jsonb; ac bigint; ec bigint; sz bigint;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 2 AND 1025 OR coalesce(p_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('revision',revision,'generation',generation,'digest',digest) INTO h
 FROM bfit_training_candidate.head WHERE account_id=p_account AND revision=p_revision AND generation=0 AND digest=p_digest AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a WHERE a.account_id=p_account AND a.revision=1 AND a.body->>'domain'='customer-mixed-initial-v1');
 IF h IS NOT NULL THEN
  SELECT count(*),coalesce(sum(octet_length(body::text)),0) INTO ac,sz FROM bfit_training_candidate.anchor WHERE account_id=p_account;
  SELECT count(*),sz+coalesce(sum(octet_length(body::text)),0) INTO ec,sz FROM bfit_training_candidate.event WHERE account_id=p_account;
  -- No truncation. Hold before allocating the aggregate if out of bounds.
  IF ac=1+(p_revision-1)/16 AND ec=p_revision-1 AND sz<=8388608 AND NOT EXISTS(SELECT 1 FROM bfit_training_candidate.event e WHERE e.account_id=p_account AND coalesce(e.body->>'domain','') NOT IN ('customer-mixed-diary-addition-v1','customer-mixed-family-addition-v1','customer-mixed-workout-edit-v1')) THEN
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
ALTER FUNCTION bfit_account.customer_mixed_recurring_history_snapshot(uuid,bigint,text) OWNER TO bfit_customer_history_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_recurring_history_snapshot(uuid,bigint,text) FROM PUBLIC,anon,authenticated,service_role,authenticator;

-- pinned source customer-mixed-diary-receipt-candidate.sql git blob 92a095ad910705a5d9b62af25a3c65593916c08e
-- Latest committed diary event receipt only; no write or restore authority.
CREATE FUNCTION bfit_account.customer_mixed_diary_receipt(
 p_account uuid,p_request uuid,p_base_revision bigint,p_base_digest text,p_next_digest text,p_source_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $receipt$
DECLARE sub uuid;result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 1024
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('status','receipt-verified','revision',e.revision,'digest',e.next_digest,'releaseAdmission',false) INTO result
 FROM bfit_training_candidate.event e JOIN bfit_training_candidate.head h USING(account_id)
 JOIN bfit_account.identity i USING(account_id)
 WHERE e.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused')
 AND e.intent='customer-mixed-diary-append-v1:'||p_request::text AND e.revision=p_base_revision+1
 AND e.base_digest=p_base_digest AND e.next_digest=p_next_digest
 AND e.body->>'domain' ='customer-mixed-diary-addition-v1' AND e.body->>'sourceDigest'=p_source_digest
 AND h.generation=0 AND h.revision=e.revision AND h.digest=e.next_digest
 AND e.body->>'key'='bfit-nutrition-v1:'||sub::text AND e.body->'revision'=to_jsonb(e.revision)
 AND e.body->>'newBlobDigest'=encode(sha256(convert_to(e.body->>'newRaw','UTF8')),'hex')
 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a WHERE a.account_id=p_account AND a.revision=1 AND a.body->>'domain'='customer-mixed-initial-v1');
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$receipt$;
-- Existing SELECT-only receipt reader; no new gateway grant.
ALTER FUNCTION bfit_account.customer_mixed_diary_receipt(uuid,uuid,bigint,text,text,text) OWNER TO bfit_customer_receipt_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_diary_receipt(uuid,uuid,bigint,text,text,text) FROM PUBLIC,anon,authenticated,service_role,authenticator;

-- Latest committed new workout family receipt only; no write or restore authority.
CREATE FUNCTION bfit_account.customer_mixed_family_receipt(
 p_account uuid,p_request uuid,p_base_revision bigint,p_base_digest text,p_next_digest text,p_source_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $receipt$
DECLARE sub uuid;result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 1024
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('status','receipt-verified','revision',e.revision,'digest',e.next_digest,'releaseAdmission',false) INTO result
 FROM bfit_training_candidate.event e JOIN bfit_training_candidate.head h USING(account_id)
 JOIN bfit_account.identity i USING(account_id)
 WHERE e.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused')
 AND e.intent='customer-mixed-diary-append-v1:'||p_request::text AND e.revision=p_base_revision+1
 AND e.base_digest=p_base_digest AND e.next_digest=p_next_digest
 AND e.body->>'domain' ='customer-mixed-family-addition-v1' AND e.body->>'sourceDigest'=p_source_digest
 AND h.generation=0 AND h.revision=e.revision AND h.digest=e.next_digest
 AND e.body->>'key' IN ('bfit-first-pushup-v1','bfit-first-pullup-v1','bfit-first-pistol-squat-v1','bfit-first-5k-dev-v1','bfit-glutes-v1','bfit-mobility-draft-v1','bfit.conditioning.public.v1','bfit-50plus-v1','bfit-weekend-warrior-v1') AND e.body->'revision'=to_jsonb(e.revision)
 AND e.body->>'newBlobDigest'=encode(sha256(convert_to(e.body->>'newRaw','UTF8')),'hex')
 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a WHERE a.account_id=p_account AND a.revision=1 AND a.body->>'domain'='customer-mixed-initial-v1');
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$receipt$;
-- Existing SELECT-only receipt reader; no new gateway grant.
ALTER FUNCTION bfit_account.customer_mixed_family_receipt(uuid,uuid,bigint,text,text,text) OWNER TO bfit_customer_receipt_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_family_receipt(uuid,uuid,bigint,text,text,text) FROM PUBLIC,anon,authenticated,service_role,authenticator;

-- Latest committed workout edit receipt only; no write or restore authority.
CREATE FUNCTION bfit_account.customer_mixed_workout_receipt(
 p_account uuid,p_request uuid,p_base_revision bigint,p_base_digest text,p_next_digest text,p_source_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $receipt$
DECLARE sub uuid;result jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_base_revision IS NULL OR p_base_revision NOT BETWEEN 1 AND 1024
 OR coalesce(p_base_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_next_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 SELECT jsonb_build_object('status','receipt-verified','revision',e.revision,'digest',e.next_digest,'releaseAdmission',false) INTO result
 FROM bfit_training_candidate.event e JOIN bfit_training_candidate.head h USING(account_id)
 JOIN bfit_account.identity i USING(account_id)
 WHERE e.account_id=p_account AND i.auth_subject=sub AND i.lifecycle IN ('active','paused')
 AND e.intent='customer-mixed-diary-append-v1:'||p_request::text AND e.revision=p_base_revision+1
 AND e.base_digest=p_base_digest AND e.next_digest=p_next_digest
 AND e.body->>'domain' ='customer-mixed-workout-edit-v1' AND e.body->>'sourceDigest'=p_source_digest
 AND h.generation=0 AND h.revision=e.revision AND h.digest=e.next_digest
 AND e.body->>'key' IN ('bfit-first-pushup-v1','bfit-first-pullup-v1') AND e.body->'revision'=to_jsonb(e.revision)
 AND e.body->>'newBlobDigest'=encode(sha256(convert_to(e.body->>'newRaw','UTF8')),'hex')
 AND EXISTS(SELECT 1 FROM bfit_training_candidate.anchor a WHERE a.account_id=p_account AND a.revision=1 AND a.body->>'domain'='customer-mixed-initial-v1');
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 RETURN coalesce(result,hold);
END;
$receipt$;
-- Existing SELECT-only receipt reader; no new gateway grant.
ALTER FUNCTION bfit_account.customer_mixed_workout_receipt(uuid,uuid,bigint,text,text,text) OWNER TO bfit_customer_receipt_reader;
REVOKE ALL ON FUNCTION bfit_account.customer_mixed_workout_receipt(uuid,uuid,bigint,text,text,text) FROM PUBLIC,anon,authenticated,service_role,authenticator;

-- pinned source customer-advanced-journal-candidate.sql git blob 867a096425d97823d9e9e1da6be0ee2b20d7e1b4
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
 USING(account_id::text=current_setting('bfit.training_account',true))
 WITH CHECK(account_id::text=current_setting('bfit.training_account',true));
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
 USING(account_id=nullif(current_setting('bfit.training_account',true),'')::uuid
 AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=customer_journal.account_id
 AND i.auth_subject=nullif(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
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
REVOKE ALL ON FUNCTION bfit_account.customer_journal_export_read(uuid,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role,authenticator,bfit_customer_native_write_gateway,bfit_customer_history_gateway,bfit_customer_receipt_gateway;

GRANT EXECUTE ON FUNCTION bfit_account.customer_link_reviewed_mixed_initial(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean,boolean) TO bfit_customer_native_write_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_append_reviewed_mixed_diary(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean) TO bfit_customer_native_write_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_add_reviewed_mixed_family(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean) TO bfit_customer_native_write_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_edit_reviewed_mixed_workout(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean,boolean) TO bfit_customer_native_write_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_journal_append(uuid,jsonb,jsonb,boolean) TO bfit_customer_native_write_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_mixed_history_head(uuid) TO bfit_customer_history_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_mixed_history_snapshot(uuid,bigint,text) TO bfit_customer_history_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_mixed_origin(uuid) TO bfit_customer_history_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_mixed_review_base(uuid) TO bfit_customer_history_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_mixed_recurring_history_head(uuid) TO bfit_customer_history_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_mixed_recurring_history_snapshot(uuid,bigint,text) TO bfit_customer_history_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_journal_read(uuid) TO bfit_customer_history_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_journal_export_read(uuid,boolean,boolean) TO bfit_customer_history_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_initial_mixed_receipt(uuid,uuid,text,text) TO bfit_customer_receipt_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_mixed_diary_receipt(uuid,uuid,bigint,text,text,text) TO bfit_customer_receipt_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_mixed_family_receipt(uuid,uuid,bigint,text,text,text) TO bfit_customer_receipt_gateway;
GRANT EXECUTE ON FUNCTION bfit_account.customer_mixed_workout_receipt(uuid,uuid,bigint,text,text,text) TO bfit_customer_receipt_gateway;
DO $post$
DECLARE f record;r text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled) THEN RAISE EXCEPTION 'gate changed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid='bfit_training_candidate.customer_journal'::regclass AND relrowsecurity AND relforcerowsecurity) THEN RAISE EXCEPTION 'journal RLS missing'; END IF;
 FOR f IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='bfit_account' AND p.proname LIKE 'customer_%' LOOP
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role','authenticator'] LOOP
   IF has_function_privilege(r,f.oid,'EXECUTE') THEN RAISE EXCEPTION 'API function grant'; END IF;
  END LOOP;
 END LOOP;
END;
$post$;
DO $pre$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled FOR UPDATE) THEN RAISE EXCEPTION 'admission not dormant'; END IF;
 IF to_regprocedure('bfit_account.customer_trial_scope_matches(uuid,uuid)') IS NOT NULL THEN RAISE EXCEPTION 'trial schema drift'; END IF;
END;
$pre$;
ALTER TABLE bfit_account.customer_release_gate
 ADD COLUMN restricted_trial_enabled boolean NOT NULL DEFAULT false,
 ADD COLUMN restricted_trial_subject uuid REFERENCES auth.users(id),
 ADD COLUMN restricted_trial_account uuid REFERENCES bfit_account.identity(account_id),
 ADD COLUMN restricted_trial_expires timestamptz,
 ADD COLUMN restricted_trial_approval_digest text,
 ADD CONSTRAINT customer_gate_exclusive_restricted_trial CHECK (
  NOT restricted_trial_enabled OR (
   NOT enabled AND NOT owner_pilot_enabled AND restricted_trial_subject IS NOT NULL AND restricted_trial_account IS NOT NULL AND restricted_trial_subject<>restricted_trial_account AND restricted_trial_expires IS NOT NULL AND restricted_trial_approval_digest IS NOT NULL AND restricted_trial_approval_digest ~ '^[a-f0-9]{64}$'
  )
 );
CREATE FUNCTION bfit_account.customer_trial_scope_matches(p_subject uuid,p_account uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $trial$
 SELECT coalesce((
  SELECT NOT g.enabled AND NOT g.owner_pilot_enabled AND g.restricted_trial_enabled
   AND p_subject IS NOT NULL AND g.restricted_trial_subject=p_subject
   AND (p_account IS NULL OR p_account=g.restricted_trial_account)
   AND g.restricted_trial_approval_digest=nullif(current_setting('bfit.restricted_trial_approval',true),'')
   AND g.restricted_trial_expires>clock_timestamp()
   AND g.restricted_trial_expires<=clock_timestamp()+interval '24 hours'
   AND session_user IN ('bfit_customer_control_login','bfit_customer_native_write_login','bfit_customer_history_login','bfit_customer_receipt_login')
   AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=g.restricted_trial_account AND i.auth_subject=p_subject)
  FROM bfit_account.customer_release_gate g WHERE singleton
 ),false)
$trial$;
REVOKE ALL ON FUNCTION bfit_account.customer_trial_scope_matches(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role,authenticator;
GRANT EXECUTE ON FUNCTION bfit_account.customer_trial_scope_matches(uuid,uuid) TO bfit_training_controller,bfit_account_enroller;
CREATE OR REPLACE FUNCTION bfit_account.customer_session_subject()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE claims jsonb; sub uuid; sid uuid; t bigint; issued bigint; expires bigint; admitted boolean; pilot_enabled boolean; pilot_subject uuid;
BEGIN
    SELECT enabled,owner_pilot_enabled,owner_pilot_subject INTO admitted,pilot_enabled,pilot_subject FROM bfit_account.customer_release_gate
      WHERE singleton FOR SHARE;
    claims:=auth.jwt(); sub:=auth.uid();
    IF admitted IS DISTINCT FROM true AND NOT (pilot_enabled IS TRUE AND pilot_subject IS NOT NULL AND sub IS NOT NULL AND sub=pilot_subject AND session_user='bfit_customer_control_login') AND NOT bfit_account.customer_trial_scope_matches(sub,NULL) THEN RETURN NULL; END IF;
    IF sub IS NULL OR jsonb_typeof(claims) IS DISTINCT FROM 'object'
       OR claims->>'sub' IS DISTINCT FROM sub::text
       OR claims->>'role' IS DISTINCT FROM 'authenticated'
       OR claims->>'aud' IS DISTINCT FROM 'authenticated'
       OR claims->>'iss' IS DISTINCT FROM 'https://plymigufepnnlzgybpuh.supabase.co/auth/v1'
       OR claims->'is_anonymous' IS DISTINCT FROM 'false'::jsonb
       OR coalesce(claims->>'session_id','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR jsonb_typeof(claims->'iat') IS DISTINCT FROM 'number'
       OR jsonb_typeof(claims->'exp') IS DISTINCT FROM 'number'
       OR coalesce(claims->>'iat','') !~ '^[0-9]{1,12}$'
       OR coalesce(claims->>'exp','') !~ '^[0-9]{1,12}$'
       THEN RETURN NULL; END IF;
    sid:=(claims->>'session_id')::uuid;
    issued:=(claims->>'iat')::bigint;expires:=(claims->>'exp')::bigint;
    t:=floor(extract(epoch FROM clock_timestamp()))::bigint;
    IF issued>t OR t-issued>300 OR expires<=t OR expires-issued>3600 THEN RETURN NULL; END IF;
    PERFORM 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id
      WHERE s.id=sid AND s.user_id=sub
      AND u.role='authenticated' AND u.is_anonymous IS FALSE
      AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
      AND (s.not_after IS NULL OR s.not_after>clock_timestamp())
      AND u.email IS DISTINCT FROM 'bfit-qa-test@example.com'
      AND NOT EXISTS(SELECT 1 FROM bfit_account.qa_native_subject q WHERE q.subject=sub)
      FOR SHARE OF s,u;
    IF NOT FOUND THEN RETURN NULL; END IF;
    t:=floor(extract(epoch FROM clock_timestamp()))::bigint;
    IF issued>t OR t-issued>300 OR expires<=t THEN RETURN NULL; END IF;
    IF admitted IS DISTINCT FROM true AND NOT (pilot_enabled IS TRUE AND pilot_subject IS NOT NULL AND sub IS NOT NULL AND sub=pilot_subject AND session_user='bfit_customer_control_login') AND NOT bfit_account.customer_trial_scope_matches(sub,NULL) THEN RETURN NULL; END IF;
    RETURN sub;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL;
END;
$function$;
CREATE OR REPLACE FUNCTION bfit_account.customer_consent_control(p_account uuid, p_operation text, p_identity_revision bigint, p_consent_revision bigint, p_epoch bigint, p_explicit boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE sub uuid; life text; ir bigint; cr bigint; ep bigint; enabled_now boolean;
 next_life text; next_enabled boolean; changed bigint;
 result jsonb; hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_operation IS NULL OR p_operation NOT IN ('inspect','initialize','enable-sync','pause','resume','request-deletion')
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 IF p_operation IN ('inspect','initialize') THEN
  IF p_explicit IS DISTINCT FROM (p_operation='initialize') OR p_identity_revision IS NOT NULL OR p_consent_revision IS NOT NULL OR p_epoch IS NOT NULL THEN RETURN hold; END IF;
 ELSIF p_explicit IS DISTINCT FROM true OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL THEN RETURN hold; END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 IF bfit_account.customer_trial_scope_matches(sub,NULL) THEN
  IF NOT bfit_account.customer_trial_scope_matches(sub,p_account) OR p_operation NOT IN ('inspect','enable-sync','pause','resume','request-deletion') THEN RETURN hold; END IF;
 ELSIF p_operation NOT IN ('inspect','initialize') AND bfit_account.customer_public_release_enabled() IS DISTINCT FROM true THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 IF p_operation='initialize' THEN
  INSERT INTO bfit_training_candidate.consent(account_id,enabled,revision,epoch)
   SELECT i.account_id,false,0,1 FROM bfit_account.identity i
   WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=1
   ON CONFLICT(account_id) DO NOTHING;
 END IF;
 SELECT i.lifecycle,i.revision,c.revision,c.epoch,c.enabled INTO life,ir,cr,ep,enabled_now
 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub;
 result:=hold;
 IF FOUND THEN
  IF p_operation IN ('inspect','initialize') AND life IN ('active','paused') THEN
   result:=jsonb_build_object('status','account-state','lifecycle',life,'identityRevision',ir,'consentRevision',cr,'epoch',ep,'enabled',enabled_now,'uploadAuthorized',false,'releaseAdmission',false);
  ELSIF ir=p_identity_revision AND cr=p_consent_revision AND ep=p_epoch
    AND greatest(ir,cr,ep)<9007199254740991 THEN
   IF p_operation='enable-sync' AND life='active' AND NOT enabled_now THEN next_life:='active';next_enabled:=true;
   ELSIF p_operation='pause' AND life='active' THEN next_life:='paused';next_enabled:=false;
   ELSIF p_operation='resume' AND life='paused' THEN next_life:='active';next_enabled:=false;
   ELSIF p_operation='request-deletion' AND life IN ('active','paused') THEN next_life:='deletion-review';next_enabled:=false;
   END IF;
   IF next_life IS NOT NULL THEN
    UPDATE bfit_account.identity SET lifecycle=next_life,revision=ir+1 WHERE account_id=p_account AND auth_subject=sub AND revision=ir;
    GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'identity conflict' USING ERRCODE='40001';END IF;
    UPDATE bfit_training_candidate.consent SET enabled=next_enabled,revision=cr+1,epoch=ep+1 WHERE account_id=p_account AND revision=cr AND epoch=ep;
    GET DIAGNOSTICS changed=ROW_COUNT;IF changed<>1 THEN RAISE EXCEPTION 'consent conflict' USING ERRCODE='40001';END IF;
    IF NOT EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
      WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle=next_life AND i.revision=ir+1 AND c.enabled=next_enabled AND c.revision=cr+1 AND c.epoch=ep+1)
      THEN RAISE EXCEPTION 'control readback conflict' USING ERRCODE='40001';END IF;
    result:=jsonb_build_object('status','control-applied','lifecycle',next_life,'identityRevision',ir+1,'consentRevision',cr+1,'epoch',ep+1,'enabled',next_enabled,'uploadAuthorized',false,'releaseAdmission',false);
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN result;
END;
$function$;
CREATE OR REPLACE FUNCTION bfit_account.customer_enroll(p_explicit boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog
AS $enroll$
DECLARE sub uuid; aid uuid; life text; rev bigint; consent jsonb;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_explicit IS DISTINCT FROM true OR coalesce(current_setting('bfit.enrollment_subject',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL OR bfit_account.customer_trial_scope_matches(sub,NULL) THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('bfit-enrollment:'||sub::text,0));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 PERFORM set_config('bfit.enrollment_subject',sub::text,true);
 INSERT INTO bfit_account.identity(auth_subject) VALUES(sub) ON CONFLICT(auth_subject) DO NOTHING;
 SELECT i.account_id,i.lifecycle,i.revision INTO aid,life,rev FROM bfit_account.identity i WHERE i.auth_subject=sub;
 PERFORM set_config('bfit.enrollment_subject','',true);
 IF aid IS NULL OR life NOT IN ('active','paused') THEN RETURN hold;END IF;
 consent:=bfit_account.customer_consent_control(aid,'initialize',NULL,NULL,NULL,true);
 IF consent->>'status' IS DISTINCT FROM 'account-state' OR consent->>'lifecycle' IS DISTINCT FROM life OR consent->>'identityRevision' IS DISTINCT FROM rev::text
 THEN RAISE EXCEPTION 'enrollment consent conflict' USING ERRCODE='40001';END IF;
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001';END IF;
 RETURN jsonb_build_object('status','account-ready','accountId',aid,'revision',rev,'consent',consent,'uploadAuthorized',false,'releaseAdmission',false);
END;
$enroll$;
DO $post$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled AND restricted_trial_subject IS NULL AND restricted_trial_account IS NULL) THEN RAISE EXCEPTION 'unexpected trial activation'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated','service_role','authenticator','bfit_customer_control_gateway','bfit_customer_native_write_gateway','bfit_customer_history_gateway','bfit_customer_receipt_gateway']) r WHERE has_function_privilege(r,'bfit_account.customer_trial_scope_matches(uuid,uuid)','EXECUTE')) THEN RAISE EXCEPTION 'trial helper grant escaped'; END IF;
END;
$post$;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_customer_receipt_reader;
REVOKE bfit_customer_receipt_reader FROM postgres GRANTED BY postgres;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_customer_history_reader;
REVOKE bfit_customer_history_reader FROM postgres GRANTED BY postgres;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_writer;
GRANT bfit_training_writer TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET FALSE GRANTED BY postgres;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_linker;
GRANT bfit_training_linker TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET FALSE GRANTED BY postgres;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_controller;
GRANT bfit_training_controller TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET FALSE GRANTED BY postgres;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_account_enroller;
GRANT bfit_account_enroller TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET FALSE GRANTED BY postgres;
DO $post$
DECLARE r text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled AND restricted_trial_subject IS NULL AND restricted_trial_account IS NULL AND restricted_trial_approval_digest IS NULL AND restricted_trial_expires IS NULL) THEN RAISE EXCEPTION 'unexpected activation'; END IF;
 FOREACH r IN ARRAY ARRAY['bfit_account_enroller','bfit_training_controller','bfit_training_linker','bfit_training_writer','bfit_customer_history_reader','bfit_customer_receipt_reader'] LOOP
  IF pg_has_role('postgres',r,'SET') OR has_schema_privilege(r,'bfit_account','CREATE') THEN RAISE EXCEPTION 'temporary privilege retained'; END IF;
 END LOOP;
 IF EXISTS (WITH actual AS (SELECT r.rolname AS role_name,g.rolname AS grantor,m.admin_option,m.inherit_option,m.set_option
FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles g ON g.oid=m.grantor
WHERE m.member='postgres'::regrole AND r.rolname IN ('bfit_account_enroller','bfit_training_controller','bfit_training_linker','bfit_training_writer','bfit_customer_history_reader','bfit_customer_receipt_reader')), expected(role_name,grantor,admin_option,inherit_option,set_option) AS (VALUES ('bfit_account_enroller','supabase_admin',true,false,false),('bfit_account_enroller','postgres',false,true,false),('bfit_training_controller','supabase_admin',true,false,false),('bfit_training_controller','postgres',false,true,false),('bfit_training_linker','supabase_admin',true,false,false),('bfit_training_linker','postgres',false,true,false),('bfit_training_writer','supabase_admin',true,false,false),('bfit_training_writer','postgres',false,true,false),('bfit_customer_history_reader','supabase_admin',true,false,false),('bfit_customer_receipt_reader','supabase_admin',true,false,false))
(SELECT * FROM actual EXCEPT SELECT * FROM expected)
UNION ALL (SELECT * FROM expected EXCEPT SELECT * FROM actual))
THEN RAISE EXCEPTION 'hosted membership drift'; END IF;
 IF pg_get_userbyid((SELECT proowner FROM pg_proc WHERE oid='bfit_account.customer_session_subject()'::regprocedure))<>'postgres' OR pg_get_userbyid((SELECT proowner FROM pg_proc WHERE oid='bfit_account.customer_trial_scope_matches(uuid,uuid)'::regprocedure))<>'postgres' OR pg_get_userbyid((SELECT proowner FROM pg_proc WHERE oid='bfit_account.customer_consent_control(uuid,text,bigint,bigint,bigint,boolean)'::regprocedure))<>'bfit_training_controller' OR pg_get_userbyid((SELECT proowner FROM pg_proc WHERE oid='bfit_account.customer_enroll(boolean)'::regprocedure))<>'bfit_account_enroller' THEN RAISE EXCEPTION 'function owner changed'; END IF;
END;
$post$;