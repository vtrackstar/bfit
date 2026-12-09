-- Local rollback-only control role; never grant membership to API or writer roles.
CREATE ROLE bfit_training_controller NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_training_controller;
GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_training_controller;
GRANT UPDATE(lifecycle,revision) ON bfit_account.identity TO bfit_training_controller;
CREATE POLICY controller_identity_read ON bfit_account.identity FOR SELECT TO bfit_training_controller
 USING(auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid) AND account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid));
CREATE POLICY controller_identity_update ON bfit_account.identity FOR UPDATE TO bfit_training_controller
 USING(auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid) AND account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid))
 WITH CHECK(auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid) AND account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid));
GRANT SELECT ON bfit_training_candidate.consent TO bfit_training_controller;
GRANT UPDATE(enabled,revision,epoch) ON bfit_training_candidate.consent TO bfit_training_controller;
CREATE POLICY controller_consent_read ON bfit_training_candidate.consent FOR SELECT TO bfit_training_controller
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
CREATE POLICY controller_consent_update ON bfit_training_candidate.consent FOR UPDATE TO bfit_training_controller
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)))
 WITH CHECK(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
-- Account consent may be provisioned only in the disabled initial state.
GRANT INSERT(account_id,enabled,revision,epoch) ON bfit_training_candidate.consent TO bfit_training_controller;
CREATE POLICY controller_consent_initialize ON bfit_training_candidate.consent FOR INSERT TO bfit_training_controller
 WITH CHECK(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid)
 AND enabled IS FALSE AND revision=0 AND epoch=1
 AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid) AND i.lifecycle='active' AND i.revision=1));
-- No raw record access, DELETE/TRUNCATE, generation update or identity provisioning.
-- Deletion-review fences sync, but does not erase records.
-- GUC bindings require independently trusted server authentication.
