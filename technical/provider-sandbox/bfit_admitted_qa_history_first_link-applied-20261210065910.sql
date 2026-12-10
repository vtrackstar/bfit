-- Hosted sandbox migration readback; first link limited to disposable QA.
BEGIN;
-- Actual durable first-link storage, restricted to the pinned QA identity.
-- Probe evidence proves transport/byte shape, NOT production semantic review.
GRANT EXECUTE ON FUNCTION bfit_account.admitted_session_subject() TO bfit_training_linker,bfit_training_reader;
CREATE FUNCTION bfit_account.qa_transport_payload(p_request uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; raw text;
BEGIN
 sub:=bfit_account.admitted_session_subject();
 IF sub IS NULL OR p_request IS NULL THEN RETURN NULL; END IF;
 SELECT q.payload INTO raw FROM bfit_account.qa_native_probe q
  WHERE q.subject=sub AND q.request_id=p_request AND q.revision=1
  AND q.digest=encode(sha256(convert_to(q.payload,'UTF8')),'hex') FOR SHARE;
 RETURN raw;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.qa_transport_payload(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.qa_transport_payload(uuid) TO bfit_training_linker;

-- Canonical compact JSON matching the existing sorted raw-string row digest.
CREATE FUNCTION bfit_account.qa_canonical_nine(p_rows jsonb) RETURNS text
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE item jsonb; k text; val jsonb; seen text[]:=ARRAY[]::text[]; raw text;
 keys text[]:=ARRAY['bfit-first-pushup-v1','bfit-first-pullup-v1','bfit-first-pistol-squat-v1','bfit-first-5k-dev-v1','bfit-glutes-v1','bfit-mobility-draft-v1','bfit.conditioning.public.v1','bfit-50plus-v1','bfit-weekend-warrior-v1'];
BEGIN
 IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN RETURN NULL; END IF;
 IF jsonb_array_length(p_rows)<>9 THEN RETURN NULL; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'array' THEN RETURN NULL; END IF;
  IF jsonb_array_length(item)<>2 OR jsonb_typeof(item->0) IS DISTINCT FROM 'string' OR jsonb_typeof(item->1) IS DISTINCT FROM 'string' THEN RETURN NULL; END IF;
  k:=item->>0;
  IF NOT(k=ANY(keys)) OR k=ANY(seen) THEN RETURN NULL; END IF;
  seen:=array_append(seen,k);val:=(item->>1)::jsonb;
  IF jsonb_typeof(val)<>'object' AND NOT(k='bfit-mobility-draft-v1' AND jsonb_typeof(val)='array') THEN RETURN NULL; END IF;
 END LOOP;
 SELECT '['||string_agg('['||to_json(v->>0)::text||','||to_json(v->>1)::text||']',',' ORDER BY (v->>0) COLLATE "C")||']' INTO raw FROM jsonb_array_elements(p_rows) v;
 IF octet_length(raw)>262144 THEN RETURN NULL; END IF;
 RETURN raw;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.qa_canonical_nine(jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.qa_canonical_nine(jsonb) TO bfit_training_linker,bfit_training_reader;

CREATE FUNCTION bfit_account.link_admitted_qa_history(p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; raw text; h text; fingerprint_value text; intent_value text; body_value jsonb;
 hd bfit_training_candidate.head%ROWTYPE; receipt bfit_training_candidate.initial_receipt%ROWTYPE; a bfit_training_candidate.anchor%ROWTYPE; status_value text;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR p_request IS NULL OR p_explicit IS DISTINCT FROM true
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.admitted_session_subject(); IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 raw:=bfit_account.qa_transport_payload(p_request);
 IF raw IS NULL OR octet_length(raw)>262144 OR bfit_account.qa_canonical_nine(raw::jsonb) IS DISTINCT FROM raw THEN RETURN hold; END IF;
 h:=encode(sha256(convert_to(raw,'UTF8')),'hex');
 intent_value:='fixture-hosted-'||p_request::text;
 fingerprint_value:=encode(sha256(convert_to(jsonb_build_array('qa-first-link-v1',p_account,p_request,sub,(current_setting('request.jwt.claims',true)::jsonb->>'session_id'),p_identity_revision,p_consent_revision,p_epoch,h)::text,'UTF8')),'hex');
 body_value:=jsonb_build_object('revision',1,'digest',h,'rows',raw::jsonb);
 PERFORM set_config('bfit.training_subject',sub::text,true);
 PERFORM set_config('bfit.training_account',p_account::text,true);
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
  WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision
  AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO hd FROM bfit_training_candidate.head WHERE account_id=p_account;
  SELECT * INTO receipt FROM bfit_training_candidate.initial_receipt WHERE account_id=p_account;
  IF receipt.account_id IS NOT NULL THEN
   IF receipt.intent=intent_value AND receipt.fingerprint=fingerprint_value AND receipt.digest=h AND hd.revision=1 AND hd.digest=h THEN status_value:='replay-noop'; END IF;
  ELSIF hd.account_id IS NULL THEN
   INSERT INTO bfit_training_candidate.head(account_id,revision,digest) VALUES(p_account,1,h);
   INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body) VALUES(p_account,1,h,body_value);
   INSERT INTO bfit_training_candidate.initial_receipt(account_id,intent,fingerprint,digest) VALUES(p_account,intent_value,fingerprint_value,h);
   status_value:='committed';
  END IF;
  IF status_value IS NOT NULL THEN
   SELECT * INTO a FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1;
   IF a.body IS DISTINCT FROM body_value OR a.digest IS DISTINCT FROM h OR NOT EXISTS(
    SELECT 1 FROM bfit_training_candidate.head x JOIN bfit_training_candidate.initial_receipt r USING(account_id)
    WHERE x.account_id=p_account AND x.revision=1 AND x.generation=0 AND x.digest=h AND r.intent=intent_value AND r.fingerprint=fingerprint_value AND r.digest=h
   ) THEN RAISE EXCEPTION 'initial durable readback mismatch' USING ERRCODE='40001'; END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 IF status_value IS NULL THEN RETURN hold; END IF;
 RETURN jsonb_build_object('status',status_value,'revision',1,'digest',h,'releaseAdmission',false);
END;
$$;
-- Do not grant auth schema access merely to read a session claim in a role.
-- Session claim is already verified by admitted_session_subject; use request
-- setting instead of auth.jwt() within the restricted role.
REVOKE ALL ON FUNCTION bfit_account.link_admitted_qa_history(uuid,uuid,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT bfit_training_linker TO postgres WITH SET TRUE;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_linker;
ALTER FUNCTION bfit_account.link_admitted_qa_history(uuid,uuid,bigint,bigint,bigint,boolean) OWNER TO bfit_training_linker;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_linker;
GRANT bfit_training_linker TO postgres WITH SET FALSE;

CREATE FUNCTION bfit_account.read_admitted_qa_history(p_account uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; hd bfit_training_candidate.head%ROWTYPE; a bfit_training_candidate.anchor%ROWTYPE; raw text; result jsonb;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.admitted_session_subject();IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 result:=hold;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND c.enabled) THEN
  SELECT * INTO hd FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF hd.account_id IS NULL THEN result:='{"status":"no-history","releaseAdmission":false}'::jsonb;
  ELSIF hd.revision=1 THEN
   SELECT * INTO a FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1;
   raw:=bfit_account.qa_canonical_nine(a.body->'rows');
   IF raw IS NULL OR a.digest IS DISTINCT FROM hd.digest OR a.body->>'digest' IS DISTINCT FROM hd.digest
    OR a.body->>'revision' IS DISTINCT FROM '1' OR encode(sha256(convert_to(raw,'UTF8')),'hex') IS DISTINCT FROM hd.digest THEN
     RAISE EXCEPTION 'history digest mismatch' USING ERRCODE='40001'; END IF;
   result:=jsonb_build_object('status','readback','revision',1,'digest',hd.digest,'payload',raw,'releaseAdmission',false);
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.read_admitted_qa_history(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT bfit_training_reader TO postgres WITH SET TRUE;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_reader;
ALTER FUNCTION bfit_account.read_admitted_qa_history(uuid) OWNER TO bfit_training_reader;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_reader;
GRANT bfit_training_reader TO postgres WITH SET FALSE;
GRANT EXECUTE ON FUNCTION bfit_account.link_admitted_qa_history(uuid,uuid,bigint,bigint,bigint,boolean),bfit_account.read_admitted_qa_history(uuid) TO authenticated;
CREATE FUNCTION public.bfit_qa_history_link(p_account uuid,p_request uuid,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_explicit boolean) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT bfit_account.link_admitted_qa_history(p_account,p_request,p_identity_revision,p_consent_revision,p_epoch,p_explicit)
$$;
CREATE FUNCTION public.bfit_qa_history_read(p_account uuid) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT bfit_account.read_admitted_qa_history(p_account) $$;
REVOKE ALL ON FUNCTION public.bfit_qa_history_link(uuid,uuid,bigint,bigint,bigint,boolean),public.bfit_qa_history_read(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bfit_qa_history_link(uuid,uuid,bigint,bigint,bigint,boolean),public.bfit_qa_history_read(uuid) TO authenticated;
COMMIT;
