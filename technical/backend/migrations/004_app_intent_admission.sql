-- Synthetic admission evidence, not a commercial ledger or domain action queue.
CREATE TABLE bfit_synthetic.app_intent_admission (
 tenant text NOT NULL CHECK (tenant ~ '^fixture-[a-z0-9-]{1,62}$'),
 intent text NOT NULL CHECK (intent ~ '^fixture-[a-z0-9-]{1,62}$'),
 actor text NOT NULL CHECK (actor ~ '^fixture-[a-z0-9-]{1,62}$'),
 object_id text NOT NULL CHECK (object_id ~ '^fixture-[a-z0-9-]{1,62}$'),
 revision text NOT NULL CHECK (revision ~ '^fixture-[a-z0-9-]{1,62}$'),
 action text NOT NULL CHECK (action IN ('check-in','review','delivery')),
 evidence_digest text NOT NULL CHECK (evidence_digest ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(tenant,intent)
);
REVOKE ALL ON bfit_synthetic.app_intent_admission FROM PUBLIC,bfit_fixture_reader;
CREATE TRIGGER app_intent_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON bfit_synthetic.app_intent_admission
FOR EACH STATEMENT EXECUTE FUNCTION bfit_synthetic.reject_app_delivery_mutation();
