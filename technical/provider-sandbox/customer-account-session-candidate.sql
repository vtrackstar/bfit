-- Customer session eligibility candidate, NOT an applied migration.
-- Separate from QA admission. Do not replace the hosted QA functions.
-- Run only in rollback qualification until production environment, auth,
-- provider session refresh and customer write permissions are reviewed.
-- No public RPC or grant to anon/authenticated/service_role.
CREATE TABLE bfit_account.customer_release_gate (
    singleton boolean PRIMARY KEY CHECK (singleton),
    enabled boolean NOT NULL DEFAULT false,
    revision bigint NOT NULL DEFAULT 1 CHECK (revision BETWEEN 1 AND 9007199254740991)
);
ALTER TABLE bfit_account.customer_release_gate ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.customer_release_gate FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_account.customer_release_gate FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO bfit_account.customer_release_gate(singleton) VALUES(true);

-- Caller must use claims established by the trusted provider gateway, never
-- caller-controlled SQL/GUCs. This private helper receives no subject or
-- account parameter. Its owner must be the separately qualified auth-row
-- reader; no direct API execution or role membership is granted here.
CREATE FUNCTION bfit_account.customer_session_subject()
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog
AS $customer$
DECLARE claims jsonb; sub uuid; sid uuid; t bigint; issued bigint; expires bigint; admitted boolean;
BEGIN
    SELECT enabled INTO admitted FROM bfit_account.customer_release_gate
      WHERE singleton FOR SHARE;
    IF admitted IS DISTINCT FROM true THEN RETURN NULL; END IF;
    claims:=auth.jwt(); sub:=auth.uid();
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
    RETURN sub;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL;
END;
$customer$;
REVOKE ALL ON FUNCTION bfit_account.customer_session_subject() FROM PUBLIC,anon,authenticated,service_role;
-- No caller grants until exact owner/privilege and hosted gateway tests.
