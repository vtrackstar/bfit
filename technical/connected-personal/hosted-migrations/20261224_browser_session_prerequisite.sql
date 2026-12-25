-- Hosted additive prerequisite, qualified against disposable PostgreSQL.
-- No customer release, no customer data migration, no production billing.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='15s';
LOCK TABLE bfit_account.customer_release_gate IN SHARE MODE;
LOCK TABLE bfit_customer_state.pkce_flow, bfit_customer_state.credential IN SHARE ROW EXCLUSIVE MODE;
DO $guard$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND enabled IS FALSE AND owner_pilot_enabled IS FALSE AND restricted_trial_enabled IS FALSE)
 OR EXISTS(SELECT 1 FROM bfit_customer_state.pkce_flow)
 OR EXISTS(SELECT 1 FROM bfit_customer_state.credential)
 OR to_regclass('bfit_customer_state.browser_fence') IS NOT NULL
 OR EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='bfit_customer_state' AND table_name='pkce_flow' AND column_name='consumed')
 OR to_regprocedure('bfit_account.customer_public_release_enabled()') IS NULL
 THEN RAISE EXCEPTION 'host prerequisite changed'; END IF;
END $guard$;
CREATE TABLE bfit_customer_state.browser_fence (
 browser_hash text PRIMARY KEY CHECK(browser_hash ~ '^[a-f0-9]{64}$'),
 epoch bigint NOT NULL DEFAULT 0 CHECK(epoch BETWEEN 0 AND 9007199254740990),
 phase text NOT NULL CHECK(phase IN ('idle','pending','claimed','active')),
 flow_hash text CHECK(flow_hash ~ '^[a-f0-9]{64}$'),
 credential_ref text UNIQUE REFERENCES bfit_customer_state.credential(ref),
 CHECK ((phase='idle' AND flow_hash IS NULL AND credential_ref IS NULL)
 OR (phase IN ('pending','claimed') AND flow_hash IS NOT NULL AND credential_ref IS NULL)
 OR (phase='active' AND flow_hash IS NULL AND credential_ref IS NOT NULL))
);
ALTER TABLE bfit_customer_state.browser_fence ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_customer_state.browser_fence FORCE ROW LEVEL SECURITY;
CREATE POLICY private_browser_fence ON bfit_customer_state.browser_fence FOR ALL TO bfit_customer_state_gateway USING (true) WITH CHECK (true);
REVOKE ALL ON bfit_customer_state.browser_fence FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON bfit_customer_state.browser_fence TO bfit_customer_state_gateway;
GRANT UPDATE(epoch,phase,flow_hash,credential_ref) ON bfit_customer_state.browser_fence TO bfit_customer_state_gateway;
-- No DELETE or browser_hash UPDATE. Retention/capacity policy requires separate review.

-- Atomic callback must prove one successful consumption; absence is not proof.
ALTER TABLE bfit_customer_state.pkce_flow ADD COLUMN consumed boolean NOT NULL DEFAULT false;
GRANT UPDATE(consumed) ON bfit_customer_state.pkce_flow TO bfit_customer_state_gateway;

GRANT EXECUTE ON FUNCTION bfit_account.customer_public_release_enabled() TO bfit_customer_control_gateway;
COMMIT;
