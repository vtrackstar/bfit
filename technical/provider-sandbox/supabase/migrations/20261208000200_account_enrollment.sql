-- Separate provider-sandbox candidate. No remote application authorized.
-- No LOGIN, role membership, public RPC or privileged API grant.
CREATE ROLE bfit_account_enroller NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA bfit_account TO bfit_account_enroller;
GRANT SELECT (account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_account_enroller;
GRANT INSERT (auth_subject) ON bfit_account.identity TO bfit_account_enroller;
-- The trusted backend sets this transaction-local subject after proof checks.
-- This GUC is NOT authentication: never grant role membership to API users.
CREATE POLICY enrollment_read ON bfit_account.identity FOR SELECT TO bfit_account_enroller
 USING (auth_subject = nullif(current_setting('bfit.enrollment_subject', true),'')::uuid);
CREATE POLICY enrollment_insert ON bfit_account.identity FOR INSERT TO bfit_account_enroller
 WITH CHECK (auth_subject = nullif(current_setting('bfit.enrollment_subject', true),'')::uuid
 AND lifecycle = 'active' AND revision = 1);
-- No UPDATE, DELETE or TRUNCATE grant; deletion-review cannot be reversed by enrollment.
-- No actual login role created. Future hosted role grants and access fences require review.
