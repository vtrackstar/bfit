-- Synthetic opt-in personal progress summary history. Never a workout, safety, coaching or order authority.
CREATE TABLE bfit_synthetic.app_progress_summary (
 tenant text NOT NULL CHECK (tenant ~ '^fixture-[a-z0-9-]{1,62}$'),
 owner_id text NOT NULL CHECK (owner_id ~ '^fixture-[a-z0-9-]{1,62}$'),
 revision bigint NOT NULL CHECK (revision BETWEEN 1 AND 10000),
 intent text NOT NULL CHECK (intent ~ '^fixture-[a-z0-9-]{1,62}$'),
 source_revision text NOT NULL CHECK (source_revision ~ '^fixture-[a-z0-9-]{1,62}$'),
 payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object'),
 evidence_digest text NOT NULL CHECK (evidence_digest ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(tenant,owner_id,revision), UNIQUE(tenant,intent)
);
REVOKE ALL ON bfit_synthetic.app_progress_summary FROM PUBLIC,bfit_fixture_reader;
CREATE TRIGGER app_progress_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON bfit_synthetic.app_progress_summary
FOR EACH STATEMENT EXECUTE FUNCTION bfit_synthetic.reject_app_delivery_mutation();
