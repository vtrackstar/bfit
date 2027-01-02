-- S1 restricted read-only identity probe candidate. DO NOT apply to hosted infrastructure.
-- Existing bfit_account identity/release gate and Supabase auth tables; no new account store.
-- Dedicated owner/role/ACL and actual Supabase compatibility require independent review.
BEGIN;
CREATE FUNCTION bfit_account.connected_identity_inspection(p_subject uuid,p_session uuid)
RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY DEFINER
SET search_path TO pg_catalog
AS $$
 SELECT jsonb_build_object(
    'subject',i.auth_subject,'sessionId',s.id,'active',true,'restrictedTrial',true,
    'accountId',i.account_id,'identityRevision',i.revision,'lifecycle',i.lifecycle)
 FROM bfit_account.identity i
 JOIN auth.users u ON u.id=i.auth_subject
 JOIN auth.sessions s ON s.user_id=u.id
 JOIN bfit_account.customer_release_gate g ON g.singleton IS TRUE
 WHERE i.auth_subject=p_subject AND s.id=p_session
   AND u.role='authenticated' AND u.is_anonymous IS FALSE
   AND u.email_confirmed_at IS NOT NULL AND u.email_confirmed_at<=clock_timestamp()
   AND u.email IS NOT NULL AND u.email IS DISTINCT FROM 'bfit-qa-test@example.com'
   AND NOT EXISTS (SELECT 1 FROM bfit_account.qa_native_subject q WHERE q.subject=i.auth_subject)
   AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
   AND (s.not_after IS NULL OR s.not_after>clock_timestamp())
   AND i.lifecycle IN ('active','paused')
   AND i.revision BETWEEN 1 AND 9007199254740991
   AND g.enabled IS FALSE AND g.owner_pilot_enabled IS FALSE
   AND g.restricted_trial_enabled IS TRUE
   AND g.restricted_trial_subject=i.auth_subject AND g.restricted_trial_account=i.account_id
   AND g.restricted_trial_expires>clock_timestamp()
   AND g.restricted_trial_approval_digest ~ '^[a-f0-9]{64}$';
$$;
REVOKE ALL ON FUNCTION bfit_account.connected_identity_inspection(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
-- No EXECUTE grant in candidate. Disposable fixture grants only to its synthetic reader.
-- This result is not a transactional write fence, does not admit enrollment/sync, and never
-- substitutes for current Auth verification. Provider inspection and actual-role tests required.
