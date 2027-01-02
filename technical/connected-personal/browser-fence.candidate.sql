-- REVIEW ONLY. Apply exclusively to disposable fixture, not hosted.
-- Browser-scoped authorization pointer, NOT another account/record authority.
CREATE TABLE bfit_customer_state.browser_fence (
 -- Store a hashed browser reference instead of the opaque cookie itself.
 browser_hash text PRIMARY KEY CHECK(browser_hash ~ '^[a-f0-9]{64}$'),
 -- Bound the monotonic epoch to the exact integer range used by the application.
 epoch bigint NOT NULL DEFAULT 0 CHECK(epoch BETWEEN 0 AND 9007199254740990),
 phase text NOT NULL CHECK(phase IN ('idle','pending','claimed','active')),
 flow_hash text CHECK(flow_hash ~ '^[a-f0-9]{64}$'),
 -- A retained credential reference cannot bind more than one browser row.
 credential_ref text UNIQUE REFERENCES bfit_customer_state.credential(ref),
 -- Enforce mutually exclusive idle, flow-bound and credential-bound states at the database boundary.
 CHECK ((phase='idle' AND flow_hash IS NULL AND credential_ref IS NULL)
 OR (phase IN ('pending','claimed') AND flow_hash IS NOT NULL AND credential_ref IS NULL)
 OR (phase='active' AND flow_hash IS NULL AND credential_ref IS NOT NULL))
);
ALTER TABLE bfit_customer_state.browser_fence ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_customer_state.browser_fence FORCE ROW LEVEL SECURITY;
-- The internal gateway has a permissive row policy by design; the restricted application methods must validate the actual binding.
CREATE POLICY private_browser_fence ON bfit_customer_state.browser_fence FOR ALL TO bfit_customer_state_gateway USING (true) WITH CHECK (true);
REVOKE ALL ON bfit_customer_state.browser_fence FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON bfit_customer_state.browser_fence TO bfit_customer_state_gateway;
-- Keep the row identity immutable under ordinary gateway updates; only lifecycle fields can change.
GRANT UPDATE(epoch,phase,flow_hash,credential_ref) ON bfit_customer_state.browser_fence TO bfit_customer_state_gateway;
-- No DELETE or browser_hash UPDATE. Retention/capacity policy requires separate review.

-- Atomic callback must prove one successful consumption; absence is not proof.
-- Persist explicit one-use flow consumption independently of whether a credential was subsequently created.
ALTER TABLE bfit_customer_state.pkce_flow ADD COLUMN consumed boolean NOT NULL DEFAULT false;
GRANT UPDATE(consumed) ON bfit_customer_state.pkce_flow TO bfit_customer_state_gateway;
