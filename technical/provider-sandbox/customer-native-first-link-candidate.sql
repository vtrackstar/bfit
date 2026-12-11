-- Private first-link transaction candidate, NOT an applied migration.
-- Server-owned native review and explicit local import consent must occur
-- BEFORE invocation. Digests alone are NOT evidence of native validity.
-- No public grant or route. No existing QA RPC is modified.
-- Uses current hosted head/anchor/initial_receipt tables and linker role.
CREATE FUNCTION bfit_account.customer_canonical_native(p_raw text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $native$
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
$native$;
REVOKE ALL ON FUNCTION bfit_account.customer_canonical_native(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.customer_canonical_native(text),bfit_account.customer_session_subject() TO bfit_training_linker;

CREATE FUNCTION bfit_account.customer_link_reviewed_native(
 p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,
 p_source_digest text,p_reviewed_rows text,p_expected_digest text,p_explicit boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $link$
DECLARE sub uuid;raw text;h text;fp text;intent_value text;body_value jsonb;
 hd bfit_training_candidate.head%ROWTYPE;rc bfit_training_candidate.initial_receipt%ROWTYPE;
 a bfit_training_candidate.anchor%ROWTYPE;status_value text;
 hold constant jsonb:='{"status":"review-required","releaseAdmission":false}';
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_explicit IS DISTINCT FROM true
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR coalesce(p_source_digest,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_expected_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold;END IF;
 sub:=bfit_account.customer_session_subject();IF sub IS NULL THEN RETURN hold;END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.customer_session_subject() IS DISTINCT FROM sub THEN RETURN hold;END IF;
 raw:=bfit_account.customer_canonical_native(p_reviewed_rows);IF raw IS NULL THEN RETURN hold;END IF;
 h:=encode(sha256(convert_to(raw,'UTF8')),'hex');IF h IS DISTINCT FROM p_expected_digest THEN RETURN hold;END IF;
 intent_value:='customer-native-link-v1:'||p_request::text;
 fp:=encode(sha256(convert_to(jsonb_build_array('customer-native-link-v1',p_account,p_request,sub,
 (current_setting('request.jwt.claims',true)::jsonb->>'session_id'),p_identity_revision,p_consent_revision,p_epoch,p_source_digest,h)::text,'UTF8')),'hex');
 body_value:=jsonb_build_object('domain','customer-native-initial-v1','revision',1,'digest',h,'rows',raw::jsonb);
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
ALTER FUNCTION bfit_account.customer_link_reviewed_native(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean) OWNER TO bfit_training_linker;
REVOKE ALL ON FUNCTION bfit_account.customer_link_reviewed_native(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
-- No execution grant to any API or new application role.
