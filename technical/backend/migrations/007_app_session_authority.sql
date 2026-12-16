-- Synthetic only. No raw session token, CSRF secret, provider assertion, or customer information.
CREATE TABLE bfit_synthetic.app_session_proof (
 issuer text NOT NULL CHECK (issuer='fixture-issuer'),
 proof_id text NOT NULL CHECK (proof_id ~ '^fixture-[a-z0-9-]{1,62}$'),
 expires bigint NOT NULL CHECK (expires>0),
 PRIMARY KEY(issuer,proof_id)
);
CREATE TABLE bfit_synthetic.app_session_authority (
 token_digest text PRIMARY KEY CHECK (token_digest ~ '^[a-f0-9]{64}$'),
 generation text NOT NULL CHECK (generation ~ '^[a-f0-9]{64}$'),
 tenant text NOT NULL CHECK (tenant ~ '^fixture-[a-z0-9-]{1,62}$'),
 actor text NOT NULL CHECK (actor ~ '^fixture-[a-z0-9-]{1,62}$'),
 role text NOT NULL CHECK (role IN ('client','coach')),
 epoch bigint NOT NULL CHECK (epoch>=0),
 verified_at bigint NOT NULL CHECK (verified_at>=0),
 expires bigint NOT NULL CHECK (expires>verified_at)
);
CREATE INDEX app_session_account ON bfit_synthetic.app_session_authority(tenant,actor);
CREATE INDEX app_session_expiry ON bfit_synthetic.app_session_authority(expires);
CREATE INDEX app_session_proof_expiry ON bfit_synthetic.app_session_proof(expires);
REVOKE ALL ON bfit_synthetic.app_session_authority,bfit_synthetic.app_session_proof FROM PUBLIC,bfit_fixture_reader;
