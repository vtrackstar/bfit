-- Hosted sandbox migration readback; QA-only incremental history.
BEGIN;
-- QA-only incremental transport: existing blank Weekend Warrior visit -> done.
-- Reuse existing delta schema and immutable initial anchor; no customer admission.
GRANT EXECUTE ON FUNCTION bfit_account.admitted_session_subject() TO bfit_training_writer;
GRANT EXECUTE ON FUNCTION bfit_account.qa_canonical_nine(jsonb) TO bfit_training_writer;
CREATE FUNCTION bfit_account.qa_weekend_delta(p_old text,p_next text,p_revision bigint) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE oldrows jsonb; newrows jsonb; x text; y text; oldv jsonb; newv jsonb; logs jsonb; entry jsonb; visit text; n integer; pre integer:=0; suf integer:=0; k constant text:='bfit-weekend-warrior-v1';
BEGIN
 IF p_revision NOT BETWEEN 2 AND 16 OR p_old IS NULL OR p_next IS NULL OR octet_length(p_old)>262144 OR octet_length(p_next)>262144 THEN RETURN NULL; END IF;
 oldrows:=p_old::jsonb;newrows:=p_next::jsonb;
 IF bfit_account.qa_canonical_nine(oldrows) IS DISTINCT FROM p_old OR bfit_account.qa_canonical_nine(newrows) IS DISTINCT FROM p_next THEN RETURN NULL; END IF;
 SELECT count(*) INTO n FROM jsonb_array_elements(oldrows) a JOIN jsonb_array_elements(newrows) b ON a->>0=b->>0 WHERE a->>1 IS DISTINCT FROM b->>1;
 IF n<>1 THEN RETURN NULL; END IF;
 SELECT a->>1,b->>1 INTO x,y FROM jsonb_array_elements(oldrows) a JOIN jsonb_array_elements(newrows) b ON a->>0=b->>0 WHERE a->>0=k;
 IF x IS NULL OR y IS NULL OR x=y THEN RETURN NULL; END IF;
 oldv:=x::jsonb;newv:=y::jsonb;logs:=oldv->'logs';
 IF jsonb_typeof(logs) IS DISTINCT FROM 'object' OR jsonb_typeof(newv->'logs') IS DISTINCT FROM 'object'
 OR oldv ? 'timerAttempt' AND oldv->'timerAttempt'<>'null'::jsonb THEN RETURN NULL; END IF;
 SELECT count(*),min(key) INTO n,visit FROM jsonb_each(logs) WHERE value IS DISTINCT FROM newv->'logs'->key;
 IF n<>1 OR visit !~ '^[1-4]-[0-2]$' THEN RETURN NULL; END IF;
 entry:=logs->visit;
 IF jsonb_typeof(entry) IS DISTINCT FROM 'object' OR entry->'done' IS DISTINCT FROM 'false'::jsonb OR entry->>'note' IS DISTINCT FROM ''
 OR coalesce(entry->'interrupted','false'::jsonb)<>'false'::jsonb OR entry ? 'interruptedSeconds'
 OR coalesce(entry->>'mode','') NOT IN ('Cardio','Biking','Swimming','HIIT','Strength') THEN RETURN NULL; END IF;
 IF newv IS DISTINCT FROM jsonb_set(oldv,ARRAY['logs',visit,'done'],'true'::jsonb,false) THEN RETURN NULL; END IF;
 -- Existing raw string delta, using character offsets (Python Unicode codepoints).
 WHILE pre<least(length(x),length(y)) AND substr(x,pre+1,1)=substr(y,pre+1,1) LOOP pre:=pre+1; END LOOP;
 WHILE suf<least(length(x),length(y))-pre AND substr(x,length(x)-suf,1)=substr(y,length(y)-suf,1) LOOP suf:=suf+1; END LOOP;
 RETURN jsonb_build_object('revision',p_revision,'scope','restored-weekend-completed-append-v1','key',k,
 'baseDigest',encode(sha256(convert_to(p_old,'UTF8')),'hex'),'nextDigest',encode(sha256(convert_to(p_next,'UTF8')),'hex'),
 'oldBlob',encode(sha256(convert_to(x,'UTF8')),'hex'),'newBlob',encode(sha256(convert_to(y,'UTF8')),'hex'),
 'prefix',pre,'remove',length(x)-pre-suf,'insert',substr(y,pre+1,length(y)-pre-suf));
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL;
END;
$$;
CREATE FUNCTION bfit_account.qa_delta_fingerprint(p_event jsonb) RETURNS text
LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT encode(sha256(convert_to('{'||string_agg(to_json(key)::text||':'||value::text,',' ORDER BY key COLLATE "C")||'}','UTF8')),'hex') FROM jsonb_each(p_event)
$$;
CREATE FUNCTION bfit_account.qa_recover_history(p_account uuid,p_revision bigint) RETURNS text
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE a bfit_training_candidate.anchor%ROWTYPE; e bfit_training_candidate.event%ROWTYPE; raw text; next_raw text; x text; y text; d jsonb; idx bigint:=1; pre integer; rem integer; k text;
BEGIN
 IF p_revision NOT BETWEEN 1 AND 16 OR current_setting('bfit.training_account',true) IS DISTINCT FROM p_account::text THEN RETURN NULL; END IF;
 SELECT * INTO a FROM bfit_training_candidate.anchor WHERE account_id=p_account AND revision=1;
 raw:=bfit_account.qa_canonical_nine(a.body->'rows');
 IF raw IS NULL OR a.body->>'revision' IS DISTINCT FROM '1' OR a.body->>'digest' IS DISTINCT FROM a.digest OR encode(sha256(convert_to(raw,'UTF8')),'hex') IS DISTINCT FROM a.digest THEN RETURN NULL; END IF;
 FOR e IN SELECT * FROM bfit_training_candidate.event WHERE account_id=p_account AND revision<=p_revision ORDER BY revision LOOP
  idx:=idx+1;d:=e.body;k:=d->>'key';
  IF e.revision<>idx OR d->>'revision' IS DISTINCT FROM idx::text OR k IS DISTINCT FROM 'bfit-weekend-warrior-v1'
   OR e.base_digest IS DISTINCT FROM encode(sha256(convert_to(raw,'UTF8')),'hex')
   OR e.base_digest IS DISTINCT FROM d->>'baseDigest' OR e.next_digest IS DISTINCT FROM d->>'nextDigest'
   OR e.fingerprint IS DISTINCT FROM bfit_account.qa_delta_fingerprint(d) THEN RETURN NULL; END IF;
  SELECT r->>1 INTO x FROM jsonb_array_elements(raw::jsonb) r WHERE r->>0=k;
  pre:=(d->>'prefix')::integer;rem:=(d->>'remove')::integer;
  IF x IS NULL OR pre IS NULL OR rem IS NULL OR pre<0 OR rem<0 OR pre>length(x) OR rem>length(x)-pre OR jsonb_typeof(d->'insert') IS DISTINCT FROM 'string' THEN RETURN NULL; END IF;
  y:=left(x,pre)||(d->>'insert')||substr(x,pre+rem+1);
  SELECT bfit_account.qa_canonical_nine(jsonb_agg(CASE WHEN r->>0=k THEN jsonb_build_array(k,y) ELSE r END)) INTO next_raw FROM jsonb_array_elements(raw::jsonb) r;
  IF next_raw IS NULL OR bfit_account.qa_weekend_delta(raw,next_raw,idx) IS DISTINCT FROM d THEN RETURN NULL; END IF;
  raw:=next_raw;
 END LOOP;
 IF idx<>p_revision THEN RETURN NULL; END IF;
 RETURN raw;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.qa_weekend_delta(text,text,bigint),bfit_account.qa_delta_fingerprint(jsonb),bfit_account.qa_recover_history(uuid,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.qa_weekend_delta(text,text,bigint),bfit_account.qa_delta_fingerprint(jsonb),bfit_account.qa_recover_history(uuid,bigint) TO bfit_training_writer,bfit_training_reader;
CREATE FUNCTION bfit_account.append_admitted_qa_history(p_account uuid,p_intent uuid,p_expected_revision bigint,p_expected_digest text,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_payload text,p_explicit boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; h bfit_training_candidate.head%ROWTYPE; e bfit_training_candidate.event%ROWTYPE; raw text; d jsonb; fp text; rev bigint; intent_value text; changed bigint; status_value text;
 hold jsonb:='{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF p_account IS NULL OR p_intent IS NULL OR p_expected_revision IS NULL OR p_expected_revision NOT BETWEEN 1 AND 15 OR p_expected_digest IS NULL OR p_expected_digest !~ '^[a-f0-9]{64}$'
 OR p_identity_revision IS NULL OR p_consent_revision IS NULL OR p_epoch IS NULL OR p_payload IS NULL OR octet_length(p_payload)>262144 OR p_explicit IS DISTINCT FROM true
 OR coalesce(current_setting('bfit.training_subject',true),'')<>'' OR coalesce(current_setting('bfit.training_account',true),'')<>'' THEN RETURN hold; END IF;
 sub:=bfit_account.admitted_session_subject(); IF sub IS NULL THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RETURN hold; END IF;
 PERFORM set_config('bfit.training_subject',sub::text,true);PERFORM set_config('bfit.training_account',p_account::text,true);
 rev:=p_expected_revision+1;intent_value:='fixture-hosted-'||p_intent::text;
 IF EXISTS(SELECT 1 FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id)
 WHERE i.account_id=p_account AND i.auth_subject=sub AND i.lifecycle='active' AND i.revision=p_identity_revision AND c.enabled AND c.revision=p_consent_revision AND c.epoch=p_epoch) THEN
  SELECT * INTO h FROM bfit_training_candidate.head WHERE account_id=p_account;
  IF h.account_id IS NOT NULL AND h.generation=0 AND h.revision>=p_expected_revision AND h.revision<=16 THEN
   raw:=bfit_account.qa_recover_history(p_account,p_expected_revision);
   IF raw IS NOT NULL AND encode(sha256(convert_to(raw,'UTF8')),'hex')=p_expected_digest THEN
    d:=bfit_account.qa_weekend_delta(raw,p_payload,rev);
    IF d IS NOT NULL THEN
     fp:=bfit_account.qa_delta_fingerprint(d);
     SELECT * INTO e FROM bfit_training_candidate.event WHERE account_id=p_account AND intent=intent_value;
     IF e.account_id IS NOT NULL THEN
      IF e.revision=rev AND e.body=d AND e.fingerprint=fp AND h.revision>=rev AND bfit_account.qa_recover_history(p_account,rev)=p_payload THEN status_value:='replay-noop'; END IF;
     ELSIF h.revision=p_expected_revision AND h.digest=p_expected_digest THEN
      INSERT INTO bfit_training_candidate.event(account_id,revision,intent,base_digest,next_digest,fingerprint,body) VALUES(p_account,rev,intent_value,d->>'baseDigest',d->>'nextDigest',fp,d);
      UPDATE bfit_training_candidate.head SET revision=rev,digest=d->>'nextDigest' WHERE account_id=p_account AND revision=p_expected_revision AND generation=0 AND digest=p_expected_digest;
      GET DIAGNOSTICS changed=ROW_COUNT;
      IF changed<>1 OR bfit_account.qa_recover_history(p_account,rev) IS DISTINCT FROM p_payload THEN RAISE EXCEPTION 'append readback mismatch' USING ERRCODE='40001'; END IF;
      status_value:='committed';
     END IF;
    END IF;
   END IF;
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 IF status_value IS NULL THEN RETURN hold; END IF;
 RETURN jsonb_build_object('status',status_value,'revision',rev,'digest',d->>'nextDigest','releaseAdmission',false);
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.append_admitted_qa_history(uuid,uuid,bigint,text,bigint,bigint,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT bfit_training_writer TO postgres WITH SET TRUE;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_writer;
ALTER FUNCTION bfit_account.append_admitted_qa_history(uuid,uuid,bigint,text,bigint,bigint,bigint,text,boolean) OWNER TO bfit_training_writer;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_writer;
GRANT bfit_training_writer TO postgres WITH SET FALSE;
GRANT EXECUTE ON FUNCTION bfit_account.append_admitted_qa_history(uuid,uuid,bigint,text,bigint,bigint,bigint,text,boolean) TO authenticated;
CREATE FUNCTION public.bfit_qa_history_append(p_account uuid,p_intent uuid,p_expected_revision bigint,p_expected_digest text,p_identity_revision bigint,p_consent_revision bigint,p_epoch bigint,p_payload text,p_explicit boolean) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT bfit_account.append_admitted_qa_history(p_account,p_intent,p_expected_revision,p_expected_digest,p_identity_revision,p_consent_revision,p_epoch,p_payload,p_explicit)
$$;
REVOKE ALL ON FUNCTION public.bfit_qa_history_append(uuid,uuid,bigint,text,bigint,bigint,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bfit_qa_history_append(uuid,uuid,bigint,text,bigint,bigint,bigint,text,boolean) TO authenticated;
-- Preserve original public read wrapper and restricted reader owner.
GRANT bfit_training_reader TO postgres WITH SET TRUE;
GRANT CREATE ON SCHEMA bfit_account TO bfit_training_reader;
SET LOCAL ROLE bfit_training_reader;
CREATE OR REPLACE FUNCTION bfit_account.read_admitted_qa_history(p_account uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; hd bfit_training_candidate.head%ROWTYPE; raw text; result jsonb;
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
  ELSIF hd.generation=0 AND hd.revision BETWEEN 1 AND 16 THEN
   raw:=bfit_account.qa_recover_history(p_account,hd.revision);
   IF raw IS NULL OR encode(sha256(convert_to(raw,'UTF8')),'hex') IS DISTINCT FROM hd.digest THEN RAISE EXCEPTION 'history digest mismatch' USING ERRCODE='40001'; END IF;
   result:=jsonb_build_object('status','readback','revision',hd.revision,'digest',hd.digest,'payload',raw,'releaseAdmission',false);
  END IF;
 END IF;
 PERFORM set_config('bfit.training_subject','',true);PERFORM set_config('bfit.training_account','',true);
 IF bfit_account.admitted_session_subject() IS DISTINCT FROM sub THEN RAISE EXCEPTION 'session changed' USING ERRCODE='40001'; END IF;
 RETURN result;
END;
$$;
RESET ROLE;
REVOKE CREATE ON SCHEMA bfit_account FROM bfit_training_reader;
GRANT bfit_training_reader TO postgres WITH SET FALSE;
COMMIT;
