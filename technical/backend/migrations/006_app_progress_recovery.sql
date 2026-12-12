-- UI recovery evidence only; no metric values, private files, or credentials.
CREATE TABLE bfit_synthetic.app_progress_recovery (
 tenant text NOT NULL CHECK (tenant ~ '^fixture-[a-z0-9-]{1,62}$'),
 owner_id text NOT NULL CHECK (owner_id ~ '^fixture-[a-z0-9-]{1,62}$'),
 intent text NOT NULL CHECK (intent ~ '^fixture-[a-z0-9-]{1,62}$'),
 state text NOT NULL CHECK (state IN ('open','verified','abandoned')),
 PRIMARY KEY(tenant,intent)
);
CREATE UNIQUE INDEX app_progress_one_open ON bfit_synthetic.app_progress_recovery(tenant,owner_id) WHERE state='open';
REVOKE ALL ON bfit_synthetic.app_progress_recovery FROM PUBLIC,bfit_fixture_reader;
