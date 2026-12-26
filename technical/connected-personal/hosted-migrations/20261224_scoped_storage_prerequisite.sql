-- Hosted storage-only prerequisite extracted from qualified scoped candidate DDL.
-- No writer/read functions, public enrollment, data migration or sync admission.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='15s';
LOCK TABLE bfit_account.customer_release_gate IN SHARE MODE;
DO $guard$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled AND NOT owner_pilot_enabled AND NOT restricted_trial_enabled)
 OR to_regclass('bfit_training_candidate.scoped_consent') IS NOT NULL
 OR to_regclass('bfit_training_candidate.scoped_initial') IS NOT NULL
 OR to_regclass('bfit_training_candidate.scoped_event') IS NOT NULL
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='bfit_training_linker' AND NOT rolcanlogin AND NOT rolbypassrls)
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='bfit_customer_receipt_reader' AND NOT rolcanlogin AND NOT rolbypassrls)
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='bfit_customer_history_reader' AND NOT rolcanlogin AND NOT rolbypassrls)
 THEN RAISE EXCEPTION 'host scoped storage prerequisite changed'; END IF;
END $guard$;
CREATE TABLE bfit_training_candidate.scoped_consent(account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id),domain text NOT NULL CHECK(domain IN ('training','nutrition')),revision bigint NOT NULL DEFAULT 1 CHECK(revision=1),epoch bigint NOT NULL DEFAULT 1 CHECK(epoch=1),enabled boolean NOT NULL CHECK(enabled),PRIMARY KEY(account_id,domain));
CREATE TABLE bfit_training_candidate.scoped_initial(account_id uuid NOT NULL,domain text NOT NULL,request uuid NOT NULL,source_digest text NOT NULL CHECK(source_digest ~ '^[a-f0-9]{64}$'),checkpoint_digest text NOT NULL CHECK(checkpoint_digest ~ '^[a-f0-9]{64}$'),digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),raw text NOT NULL CHECK(octet_length(raw)<=8000000),PRIMARY KEY(account_id,domain),UNIQUE(account_id,request),FOREIGN KEY(account_id,domain) REFERENCES bfit_training_candidate.scoped_consent(account_id,domain));
ALTER TABLE bfit_training_candidate.scoped_consent ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.scoped_consent FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_training_candidate.scoped_consent FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON bfit_training_candidate.scoped_consent TO bfit_training_linker;
GRANT SELECT ON bfit_training_candidate.scoped_consent TO bfit_customer_receipt_reader;
CREATE POLICY scoped_read ON bfit_training_candidate.scoped_consent FOR SELECT TO bfit_training_linker,bfit_customer_receipt_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE POLICY scoped_insert ON bfit_training_candidate.scoped_consent FOR INSERT TO bfit_training_linker WITH CHECK (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
ALTER TABLE bfit_training_candidate.scoped_initial ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.scoped_initial FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_training_candidate.scoped_initial FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON bfit_training_candidate.scoped_initial TO bfit_training_linker;
GRANT SELECT ON bfit_training_candidate.scoped_initial TO bfit_customer_receipt_reader;
CREATE POLICY scoped_read ON bfit_training_candidate.scoped_initial FOR SELECT TO bfit_training_linker,bfit_customer_receipt_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_initial.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE POLICY scoped_insert ON bfit_training_candidate.scoped_initial FOR INSERT TO bfit_training_linker WITH CHECK (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_initial.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE TABLE bfit_training_candidate.scoped_event(
 account_id uuid NOT NULL, domain text NOT NULL, revision bigint NOT NULL CHECK(revision BETWEEN 2 AND 64),
 request uuid NOT NULL, source_digest text NOT NULL CHECK(source_digest ~ '^[a-f0-9]{64}$'),
 base_digest text NOT NULL CHECK(base_digest ~ '^[a-f0-9]{64}$'),
 digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'), raw text NOT NULL CHECK(octet_length(raw)<=8000000),
 PRIMARY KEY(account_id,domain,revision), UNIQUE(account_id,request),
 FOREIGN KEY(account_id,domain) REFERENCES bfit_training_candidate.scoped_initial(account_id,domain)
);
ALTER TABLE bfit_training_candidate.scoped_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.scoped_event FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_training_candidate.scoped_event FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON bfit_training_candidate.scoped_event TO bfit_training_linker;
GRANT SELECT ON bfit_training_candidate.scoped_event TO bfit_customer_receipt_reader;
CREATE POLICY scoped_event_read ON bfit_training_candidate.scoped_event FOR SELECT TO bfit_training_linker,bfit_customer_receipt_reader USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_event.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE POLICY scoped_event_insert ON bfit_training_candidate.scoped_event FOR INSERT TO bfit_training_linker WITH CHECK(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_event.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
ALTER TABLE bfit_training_candidate.scoped_consent DROP CONSTRAINT scoped_consent_revision_check,DROP CONSTRAINT scoped_consent_epoch_check,DROP CONSTRAINT scoped_consent_enabled_check;
ALTER TABLE bfit_training_candidate.scoped_consent ADD CONSTRAINT scoped_consent_lifecycle CHECK((enabled AND revision=1 AND epoch=1) OR (NOT enabled AND revision=2 AND epoch=2));
GRANT SELECT(account_id,domain,revision,epoch,enabled),UPDATE(revision,epoch,enabled) ON bfit_training_candidate.scoped_consent TO bfit_training_controller;
CREATE POLICY scoped_control_read ON bfit_training_candidate.scoped_consent FOR SELECT TO bfit_training_controller USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE POLICY scoped_control_revoke ON bfit_training_candidate.scoped_consent FOR UPDATE TO bfit_training_controller USING(enabled AND revision=1 AND epoch=1 AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused'))) WITH CHECK(NOT enabled AND revision=2 AND epoch=2 AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
ALTER TABLE bfit_training_candidate.scoped_consent DROP CONSTRAINT scoped_consent_lifecycle;
ALTER TABLE bfit_training_candidate.scoped_consent ADD CONSTRAINT scoped_consent_lifecycle CHECK((enabled AND revision=1 AND epoch=1) OR (NOT enabled AND revision=2 AND epoch=2) OR (enabled AND revision=3 AND epoch=3));
CREATE POLICY scoped_control_reconsent ON bfit_training_candidate.scoped_consent FOR UPDATE TO bfit_training_controller USING(NOT enabled AND revision=2 AND epoch=2 AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active')) WITH CHECK(enabled AND revision=3 AND epoch=3 AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
GRANT SELECT ON bfit_training_candidate.scoped_initial TO bfit_training_controller;
CREATE POLICY scoped_reconsent_history ON bfit_training_candidate.scoped_initial FOR SELECT TO bfit_training_controller USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_initial.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
GRANT SELECT ON bfit_training_candidate.scoped_event TO bfit_training_controller;
CREATE POLICY scoped_reconsent_history ON bfit_training_candidate.scoped_event FOR SELECT TO bfit_training_controller USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_event.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
ALTER TABLE bfit_training_candidate.scoped_event ADD COLUMN scope_epoch bigint NOT NULL DEFAULT 1 CHECK(scope_epoch IN (1,3));
ALTER TABLE bfit_training_candidate.scoped_consent DROP CONSTRAINT scoped_consent_lifecycle;
ALTER TABLE bfit_training_candidate.scoped_consent ADD CONSTRAINT scoped_consent_lifecycle CHECK(revision=epoch AND ((enabled AND (revision BETWEEN 1 AND 9007199254740990 AND revision%2=1)) OR (NOT enabled AND (revision BETWEEN 2 AND 9007199254740990 AND revision%2=0))));
ALTER TABLE bfit_training_candidate.scoped_event DROP CONSTRAINT scoped_event_scope_epoch_check;
ALTER TABLE bfit_training_candidate.scoped_event ADD CONSTRAINT scoped_event_scope_epoch_check CHECK((scope_epoch BETWEEN 1 AND 9007199254740990 AND scope_epoch%2=1));
GRANT SELECT ON bfit_training_candidate.scoped_consent TO bfit_customer_history_reader;
CREATE POLICY scoped_history_read ON bfit_training_candidate.scoped_consent FOR SELECT TO bfit_customer_history_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
GRANT SELECT ON bfit_training_candidate.scoped_initial TO bfit_customer_history_reader;
CREATE POLICY scoped_history_read ON bfit_training_candidate.scoped_initial FOR SELECT TO bfit_customer_history_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_initial.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
GRANT SELECT ON bfit_training_candidate.scoped_event TO bfit_customer_history_reader;
CREATE POLICY scoped_history_read ON bfit_training_candidate.scoped_event FOR SELECT TO bfit_customer_history_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_event.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle='active'));
DO $verify$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['scoped_consent','scoped_initial','scoped_event'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='bfit_training_candidate' AND c.relname=t AND c.relrowsecurity AND c.relforcerowsecurity)
  OR has_table_privilege('anon','bfit_training_candidate.'||t,'SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('authenticated','bfit_training_candidate.'||t,'SELECT,INSERT,UPDATE,DELETE')
  OR has_table_privilege('service_role','bfit_training_candidate.'||t,'SELECT,INSERT,UPDATE,DELETE')
  THEN RAISE EXCEPTION 'scoped storage permissions held';END IF;
 END LOOP;
END $verify$;
COMMIT;
