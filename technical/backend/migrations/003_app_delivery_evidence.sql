-- Synthetic private receipt evidence only. Not a production migration or a second order ledger.
CREATE TABLE bfit_synthetic.app_delivery_evidence (
 tenant text NOT NULL CHECK (tenant ~ '^fixture-[a-z0-9-]{1,62}$'),
 obligation text NOT NULL CHECK (obligation ~ '^fixture-[a-z0-9-]{1,62}$'),
 revision bigint NOT NULL CHECK (revision BETWEEN 1 AND 10000),
 intent text NOT NULL CHECK (intent ~ '^fixture-[a-z0-9-]{1,62}$'),
 evidence_digest text NOT NULL CHECK (evidence_digest ~ '^[a-f0-9]{64}$'),
 receipt text NOT NULL CHECK (receipt ~ '^fixture-[a-z0-9-]{1,62}$'),
 outcome text NOT NULL CHECK (outcome IN ('uncertain','confirmed')),
 PRIMARY KEY (tenant,obligation,revision), UNIQUE (tenant,intent)
);
CREATE INDEX app_delivery_receipt ON bfit_synthetic.app_delivery_evidence(tenant,receipt);
REVOKE ALL ON bfit_synthetic.app_delivery_evidence FROM PUBLIC,bfit_fixture_reader;
CREATE FUNCTION bfit_synthetic.reject_app_delivery_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'fictional delivery evidence is append-only'; END;
$$;
CREATE TRIGGER app_delivery_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON bfit_synthetic.app_delivery_evidence
FOR EACH STATEMENT EXECUTE FUNCTION bfit_synthetic.reject_app_delivery_mutation();
