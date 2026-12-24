-- Candidate additive grant only: let the restricted host read the existing public release flag.
-- This does not enable the gate, enroll accounts, or grant upload access.
BEGIN;
GRANT EXECUTE ON FUNCTION bfit_account.customer_public_release_enabled() TO bfit_customer_control_gateway;
COMMIT;
