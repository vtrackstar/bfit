-- Sandbox migration read back from hosted migration ledger. Not release authority.
BEGIN;
-- Dedicated qualification-only identity and native record storage. Never customer enrollment.
CREATE TABLE bfit_account.qa_native_subject(subject uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE);
INSERT INTO bfit_account.qa_native_subject(subject) SELECT id FROM auth.users
 WHERE email='bfit-qa-test@example.com' AND email_confirmed_at IS NOT NULL AND is_anonymous IS FALSE;
DO $$ BEGIN IF (SELECT count(*) FROM bfit_account.qa_native_subject)<>1 THEN RAISE EXCEPTION 'exactly one verified QA subject required'; END IF; END $$;
CREATE TABLE bfit_account.qa_native_probe (
 subject uuid PRIMARY KEY REFERENCES bfit_account.qa_native_subject(subject) ON DELETE CASCADE,
 request_id uuid NOT NULL, payload text NOT NULL CHECK(octet_length(payload) BETWEEN 1 AND 262144),
 digest text NOT NULL CHECK(digest ~ '^[0-9a-f]{64}$'), revision integer NOT NULL CHECK(revision=1)
);
ALTER TABLE bfit_account.qa_native_subject ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.qa_native_subject FORCE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.qa_native_probe ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.qa_native_probe FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_account.qa_native_subject,bfit_account.qa_native_probe FROM PUBLIC,anon,authenticated,service_role,bfit_account_enroller;
CREATE FUNCTION bfit_account.qa_native_probe(p_operation text,p_request_id uuid,p_expected_revision integer,p_payload text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sub uuid; sid uuid; prior bfit_account.qa_native_probe%ROWTYPE; parsed jsonb; item jsonb; k text;
 keys text[] := ARRAY['bfit-first-pushup-v1','bfit-first-pullup-v1','bfit-first-pistol-squat-v1','bfit-first-5k-dev-v1','bfit-glutes-v1','bfit-mobility-draft-v1','bfit.conditioning.public.v1','bfit-50plus-v1','bfit-weekend-warrior-v1'];
 seen text[] := ARRAY[]::text[]; val jsonb; h text;
 hold jsonb := '{"status":"review-required","releaseAdmission":false}'::jsonb;
BEGIN
 IF NOT bfit_account.qa_session_active() OR p_request_id IS NULL OR p_operation IS NULL
 OR p_operation NOT IN ('commit','read','cleanup') OR p_expected_revision IS DISTINCT FROM 0 THEN RETURN hold; END IF;
 sub:=auth.uid(); sid:=(auth.jwt()->>'session_id')::uuid;
 IF NOT EXISTS(SELECT 1 FROM bfit_account.qa_native_subject q WHERE q.subject=sub) THEN RETURN hold; END IF;
 IF p_operation='commit' THEN
  IF p_payload IS NULL OR octet_length(p_payload) NOT BETWEEN 1 AND 262144 THEN RETURN hold; END IF;
  parsed:=p_payload::jsonb;
  IF jsonb_typeof(parsed) IS DISTINCT FROM 'array' THEN RETURN hold; END IF;
  IF jsonb_array_length(parsed)<>9 THEN RETURN hold; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(parsed) LOOP
   IF jsonb_typeof(item) IS DISTINCT FROM 'array' THEN RETURN hold; END IF;
   IF jsonb_array_length(item)<>2 OR jsonb_typeof(item->0) IS DISTINCT FROM 'string' OR jsonb_typeof(item->1) IS DISTINCT FROM 'string' THEN RETURN hold; END IF;
   k:=item->>0;
   IF NOT(k=ANY(keys)) OR k=ANY(seen) THEN RETURN hold; END IF;
   seen:=array_append(seen,k); val:=(item->>1)::jsonb;
   IF jsonb_typeof(val)<>'object' AND NOT(k='bfit-mobility-draft-v1' AND jsonb_typeof(val)='array') THEN RETURN hold; END IF;
  END LOOP;
  h:=encode(sha256(convert_to(p_payload,'UTF8')),'hex');
 ELSE
  IF p_payload IS NOT NULL THEN RETURN hold; END IF;
 END IF;
 PERFORM 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id
 WHERE s.id=sid AND s.user_id=sub AND u.email='bfit-qa-test@example.com'
 AND u.is_anonymous IS FALSE AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
 AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()) AND (s.not_after IS NULL OR s.not_after>clock_timestamp())
 FOR SHARE OF s,u;
 IF NOT FOUND THEN RETURN hold; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('bfit-qa-native:'||sub::text,0));
 IF NOT bfit_account.qa_session_active() OR (auth.jwt()->>'exp')::bigint<=extract(epoch from clock_timestamp())
 OR NOT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=sid AND s.user_id=sub AND (s.not_after IS NULL OR s.not_after>clock_timestamp())) THEN RETURN hold; END IF;
 SELECT * INTO prior FROM bfit_account.qa_native_probe q WHERE q.subject=sub FOR UPDATE;
 IF p_operation='commit' THEN
  IF FOUND THEN
   IF prior.request_id=p_request_id AND prior.digest=h AND prior.payload=p_payload THEN
    RETURN jsonb_build_object('status','replay-noop','revision',1,'digest',h,'releaseAdmission',false); END IF;
   RETURN hold;
  END IF;
  INSERT INTO bfit_account.qa_native_probe(subject,request_id,payload,digest,revision) VALUES(sub,p_request_id,p_payload,h,1);
  RETURN jsonb_build_object('status','committed','revision',1,'digest',h,'releaseAdmission',false);
 END IF;
 IF NOT FOUND OR prior.request_id<>p_request_id THEN RETURN hold; END IF;
 IF p_operation='read' THEN RETURN jsonb_build_object('status','readback','revision',prior.revision,'payload',prior.payload,'digest',prior.digest,'releaseAdmission',false); END IF;
 DELETE FROM bfit_account.qa_native_probe q WHERE q.subject=sub AND q.request_id=p_request_id;
 RETURN '{"status":"cleaned","releaseAdmission":false}'::jsonb;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN hold;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.qa_native_probe(text,uuid,integer,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.qa_native_probe(text,uuid,integer,text) TO authenticated;
CREATE FUNCTION public.bfit_qa_native_probe(p_operation text,p_request_id uuid,p_expected_revision integer,p_payload text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT bfit_account.qa_native_probe(p_operation,p_request_id,p_expected_revision,p_payload)
$$;
REVOKE ALL ON FUNCTION public.bfit_qa_native_probe(text,uuid,integer,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bfit_qa_native_probe(text,uuid,integer,text) TO authenticated;
COMMIT;
