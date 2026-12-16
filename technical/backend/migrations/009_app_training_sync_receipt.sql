-- Fictional synchronization receipt reservation only; no workout payload or live account.
CREATE TABLE bfit_synthetic.app_training_sync_receipt (
 tenant text NOT NULL CHECK (tenant ~ '^fixture-[a-z0-9-]{1,62}$'),
 owner_id text NOT NULL CHECK (owner_id ~ '^fixture-[a-z0-9-]{1,62}$'),
 intent text NOT NULL CHECK (intent ~ '^fixture-[a-z0-9-]{1,62}$'),
 base_digest text NOT NULL CHECK (base_digest ~ '^[a-f0-9]{64}$'),
 local_digest text NOT NULL CHECK (local_digest ~ '^[a-f0-9]{64}$'),
 remote_digest text NOT NULL CHECK (remote_digest ~ '^[a-f0-9]{64}$'),
 state text NOT NULL CHECK (state IN ('open','abandoned')),
 PRIMARY KEY(tenant,intent)
);
CREATE UNIQUE INDEX app_training_sync_one_open ON bfit_synthetic.app_training_sync_receipt(tenant,owner_id) WHERE state='open';
REVOKE ALL ON bfit_synthetic.app_training_sync_receipt FROM PUBLIC,bfit_fixture_reader;
