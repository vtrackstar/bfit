-- Applied sandbox migration 20261210062049, not a release migration.
BEGIN;
CREATE FUNCTION bfit_account.qa_session_active() RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE claims jsonb; subject uuid; sid uuid; epoch_now bigint;
BEGIN
  claims := auth.jwt(); subject := auth.uid();
  epoch_now := floor(extract(epoch from statement_timestamp()))::bigint;
  IF subject IS NULL OR claims->>'role' IS DISTINCT FROM 'authenticated'
     OR claims->>'aud' IS DISTINCT FROM 'authenticated'
     OR claims->>'iss' IS DISTINCT FROM 'https://plymigufepnnlzgybpuh.supabase.co/auth/v1'
     OR claims->>'is_anonymous' IS DISTINCT FROM 'false'
     OR claims->>'session_id' IS NULL
     OR coalesce(claims->>'exp','') !~ '^[0-9]{1,12}$'
     OR coalesce(claims->>'iat','') !~ '^[0-9]{1,12}$'
     THEN RETURN false; END IF;
  IF (claims->>'exp')::bigint <= epoch_now OR (claims->>'iat')::bigint > epoch_now
     OR epoch_now-(claims->>'iat')::bigint > 300
     OR (claims->>'exp')::bigint-(claims->>'iat')::bigint > 3600 THEN RETURN false; END IF;
  sid := (claims->>'session_id')::uuid;
  RETURN EXISTS (SELECT 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id
    WHERE s.id=sid AND s.user_id=subject AND u.id=subject
      AND u.email='bfit-qa-test@example.com'
      AND u.is_anonymous IS FALSE AND u.email_confirmed_at IS NOT NULL
      AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until <= statement_timestamp())
      AND (s.not_after IS NULL OR s.not_after > statement_timestamp()));
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN false;
END;
$$;
REVOKE ALL ON FUNCTION bfit_account.qa_session_active() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bfit_account.qa_session_active() TO authenticated;
CREATE FUNCTION public.bfit_qa_session_active() RETURNS boolean
LANGUAGE sql SECURITY INVOKER SET search_path = pg_catalog
AS $$ SELECT bfit_account.qa_session_active() $$;
REVOKE ALL ON FUNCTION public.bfit_qa_session_active() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bfit_qa_session_active() TO authenticated;
COMMIT;
