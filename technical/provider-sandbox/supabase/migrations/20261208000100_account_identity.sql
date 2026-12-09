-- Candidate for a separately approved Supabase development sandbox ONLY.
-- Not a synthetic fixture migration; never apply from a push workflow.
-- No training, payment, email, password, token, or profile health data.
CREATE SCHEMA bfit_account;
REVOKE ALL ON SCHEMA bfit_account FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE bfit_account.identity (
    account_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_subject uuid NOT NULL UNIQUE,
    lifecycle text NOT NULL DEFAULT 'active' CHECK (lifecycle IN ('active','paused','deletion-review')),
    revision bigint NOT NULL DEFAULT 1 CHECK (revision BETWEEN 1 AND 9007199254740991),
    created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE bfit_account.identity IS 'Minimal account mapping; not training authority or commercial entitlement. Server enrollment and deletion are separate reviewed operations.';
ALTER TABLE bfit_account.identity ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account.identity FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE bfit_account.identity FROM PUBLIC, anon, authenticated, service_role;
-- Only the current account's nonsensitive status projection may be read.
-- Keep schema outside PostgREST exposed schemas. No browser writes or RPCs.
GRANT USAGE ON SCHEMA bfit_account TO authenticated;
GRANT SELECT (account_id,lifecycle,revision,created_at) ON bfit_account.identity TO authenticated;
CREATE POLICY own_verified_identity_status ON bfit_account.identity
    FOR SELECT TO authenticated
    USING (
        auth_subject = (SELECT auth.uid())
        AND (SELECT auth.jwt() ->> 'is_anonymous') = 'false'
    );
-- No INSERT/UPDATE/DELETE policies or grants; enrollment, lifecycle changes
-- and provider revocation require a separately reviewed server-owned path.
-- The independent account_id is a portability boundary; do not key by email.
-- No FK cascade from auth.users: provider deletion cannot silently erase or
-- recreate BFit data. Reconcile orphaned identity and revocation separately.
