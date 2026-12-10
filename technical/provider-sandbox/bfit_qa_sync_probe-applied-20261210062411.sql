-- Sandbox migration read back from hosted migration ledger. Not release authority.
BEGIN;
-- Sandbox-only fixed fictional workout marker, not customer storage.
CREATE TABLE bfit_account.qa_sync_probe (
  subject uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  payload jsonb NOT NULL CHECK (payload = '{"kind":"fictional-workout-probe","completed":true,"reps":5}'::jsonb),
  revision integer NOT NULL CHECK (revision=1),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
ALTER TABLE bfit_account.qa_sync_probe ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.qa_sync_probe FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_account.qa_sync_probe FROM PUBLIC,anon,authenticated,service_role,bfit_account_enroller;
CREATE FUNCTION bfit_account.qa_sync_probe(p_operation text,p_request_id uuid,p_expected_revision integer,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE subject_id uuid; sid uuid; row_found bfit_account.qa_sync_probe%ROWTYPE;
  hold jsonb := '{"status":"review-required","releaseAdmission":false}'::jsonb;
  marker jsonb := '{"kind":"fictional-workout-probe","completed":true,"reps":5}'::jsonb;
BEGIN
  IF NOT bfit_account.qa_session_active() OR p_request_id IS NULL
     OR p_operation IS NULL OR p_operation NOT IN ('commit','read','cleanup')
     OR p_expected_revision IS DISTINCT FROM 0 OR p_payload IS DISTINCT FROM marker THEN RETURN hold; END IF;
  subject_id := auth.uid(); sid := (auth.jwt()->>'session_id')::uuid;
  -- Keep session and user rows locked until the mutation commits.
  PERFORM 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id
    WHERE s.id=sid AND s.user_id=subject_id AND u.id=subject_id
    AND u.email='bfit-qa-test@example.com' AND u.is_anonymous IS FALSE
    AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
    AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
    AND (s.not_after IS NULL OR s.not_after>clock_timestamp())
    FOR SHARE OF s,u;
  IF NOT FOUND OR NOT bfit_account.qa_session_active()
     OR (auth.jwt()->>'exp')::bigint <= extract(epoch from clock_timestamp()) THEN RETURN hold; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('bfit-qa-sync:'||subject_id::text,0));
  IF NOT bfit_account.qa_session_active()
     OR (auth.jwt()->>'exp')::bigint <= extract(epoch from clock_timestamp()) THEN RETURN hold; END IF;
  SELECT * INTO row_found FROM bfit_account.qa_sync_probe WHERE subject=subject_id FOR UPDATE;
  IF p_operation='commit' THEN
    IF FOUND THEN
      IF row_found.request_id=p_request_id AND row_found.payload=p_payload THEN
        RETURN '{"status":"replay-noop","revision":1,"releaseAdmission":false}'::jsonb;
      END IF;
      RETURN hold;
    END IF;
    INSERT INTO bfit_account.qa_sync_probe(subject,request_id,payload,revision)
      VALUES(subject_id,p_request_id,p_payload,1);
    RETURN '{"status":"committed","revision":1,"releaseAdmission":false}'::jsonb;
  END IF;
  IF NOT FOUND OR row_found.request_id<>p_request_id THEN RETURN hold; END IF;
  IF p_operation='read' THEN
    RETURN jsonb_build_object('status','readback','revision',row_found.revision,'payload',row_found.payload,'releaseAdmission',false);
  END IF;
  DELETE FROM bfit_account.qa_sync_probe WHERE subject=subject_id AND request_id=p_request_id;
  RETURN '{"status":"cleaned","releaseAdmission":false}'::jsonb;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.qa_sync_probe(text,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.qa_sync_probe(text,uuid,integer,jsonb) TO authenticated;
CREATE FUNCTION public.bfit_qa_sync_probe(p_operation text,p_request_id uuid,p_expected_revision integer,p_payload jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT bfit_account.qa_sync_probe(p_operation,p_request_id,p_expected_revision,p_payload)
$$;
REVOKE ALL ON FUNCTION public.bfit_qa_sync_probe(text,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bfit_qa_sync_probe(text,uuid,integer,jsonb) TO authenticated;
COMMIT;
