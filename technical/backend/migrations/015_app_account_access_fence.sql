-- Synthetic irreversible access fence. No actual provider account or data erased.
CREATE TABLE bfit_synthetic.app_account_access_fence (
 tenant text NOT NULL, owner_id text NOT NULL,
 review_revision bigint NOT NULL CHECK(review_revision>0),
 evidence_digest text NOT NULL CHECK(evidence_digest ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(tenant,owner_id)
);
REVOKE ALL ON bfit_synthetic.app_account_access_fence FROM PUBLIC,bfit_fixture_reader;
CREATE TRIGGER access_fence_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON bfit_synthetic.app_account_access_fence FOR EACH STATEMENT EXECUTE FUNCTION bfit_synthetic.reject_app_delivery_mutation();
