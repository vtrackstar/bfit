-- Private provider-compatible schema candidate. Never run against live provider.
-- Assumes Supabase auth.uid(), anon/authenticated roles; CI emulates those only.
CREATE SCHEMA bfit_account_candidate;
REVOKE ALL ON SCHEMA bfit_account_candidate FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA bfit_account_candidate TO authenticated;
CREATE TABLE bfit_account_candidate.account_state (
 subject uuid PRIMARY KEY,
 epoch bigint NOT NULL DEFAULT 0 CHECK(epoch>=0),
 sync_enabled boolean NOT NULL DEFAULT false,
 revision bigint NOT NULL DEFAULT 0 CHECK(revision>=0),
 consent_version text CHECK(consent_version IS NULL OR length(consent_version) BETWEEN 1 AND 100),
 CHECK(NOT sync_enabled OR consent_version IS NOT NULL)
);
CREATE TABLE bfit_account_candidate.sync_receipt (
 subject uuid NOT NULL REFERENCES bfit_account_candidate.account_state(subject),
 intent uuid NOT NULL,
 base_digest text NOT NULL CHECK(base_digest ~ '^[a-f0-9]{64}$'),
 local_digest text NOT NULL CHECK(local_digest ~ '^[a-f0-9]{64}$'),
 remote_digest text NOT NULL CHECK(remote_digest ~ '^[a-f0-9]{64}$'),
 state text NOT NULL CHECK(state IN ('open','abandoned')),
 PRIMARY KEY(subject,intent)
);
CREATE UNIQUE INDEX one_open_sync ON bfit_account_candidate.sync_receipt(subject) WHERE state='open';
ALTER TABLE bfit_account_candidate.account_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account_candidate.sync_receipt ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_account_candidate.account_state FORCE ROW LEVEL SECURITY;
ALTER TABLE bfit_account_candidate.sync_receipt FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA bfit_account_candidate FROM PUBLIC, anon, authenticated;
GRANT SELECT ON bfit_account_candidate.account_state TO authenticated;
GRANT SELECT ON bfit_account_candidate.sync_receipt TO authenticated;
CREATE POLICY self_account ON bfit_account_candidate.account_state FOR SELECT TO authenticated USING(subject=(SELECT auth.uid()));
CREATE POLICY self_receipt ON bfit_account_candidate.sync_receipt FOR SELECT TO authenticated USING(subject=(SELECT auth.uid()));
-- No direct client insert/update/delete policies. No raw training payload.
-- No executable privileged RPC, account provisioning trigger or auth user cascade.
-- Trusted transaction service, reauth, revocation, consent and deletion still require review.
