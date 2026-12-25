-- Disposable runtime login lanes; customer is provisioned by explicit checkout.
BEGIN;
CREATE ROLE bfit_billing_runtime_reader_login LOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEROLE NOCREATEDB PASSWORD 'disposable_billing_runtime_reader_only';
CREATE ROLE bfit_billing_runtime_worker_login LOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEROLE NOCREATEDB PASSWORD 'disposable_billing_runtime_worker_only';
GRANT bfit_subscription_fixture_reader TO bfit_billing_runtime_reader_login;
GRANT bfit_subscription_fixture_worker TO bfit_billing_runtime_worker_login;
CREATE ROLE bfit_billing_runtime_device_login LOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEROLE NOCREATEDB PASSWORD 'disposable_billing_runtime_device_only';
GRANT bfit_subscription_fixture_device_writer TO bfit_billing_runtime_device_login;
UPDATE bfit_account.customer_release_gate SET restricted_trial_approval_digest=repeat('a',64),restricted_trial_expires=now()+interval '1 hour';
UPDATE bfit_account.identity SET lifecycle='active' WHERE account_id='44444444-4444-4444-8444-444444444444';
COMMIT;
