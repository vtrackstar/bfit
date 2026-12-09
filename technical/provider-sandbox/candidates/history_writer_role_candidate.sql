-- Separate rollback-only candidate; never grant membership to a client/API role.
CREATE ROLE bfit_training_writer NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE TABLE bfit_training_candidate.consent (
 account_id uuid PRIMARY KEY REFERENCES bfit_account.identity(account_id),
 enabled boolean NOT NULL DEFAULT false,
 revision bigint NOT NULL CHECK(revision BETWEEN 0 AND 9007199254740991),
 epoch bigint NOT NULL CHECK(epoch BETWEEN 0 AND 9007199254740991)
);
ALTER TABLE bfit_training_candidate.consent ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.consent FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_training_candidate.consent FROM PUBLIC,anon,authenticated,service_role,bfit_account_enroller;
GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_training_writer;
GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_training_writer;
CREATE POLICY training_identity_read ON bfit_account.identity FOR SELECT TO bfit_training_writer
 USING(auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid));
-- Transaction-local binding is NOT authentication. Only the trusted server
-- may set it after verifying the provider session and portable account map.
GRANT SELECT ON bfit_training_candidate.head,bfit_training_candidate.consent,bfit_training_candidate.event,bfit_training_candidate.anchor TO bfit_training_writer;
GRANT UPDATE(revision,digest) ON bfit_training_candidate.head TO bfit_training_writer;
GRANT INSERT ON bfit_training_candidate.event TO bfit_training_writer;
GRANT INSERT(account_id,revision,digest,body) ON bfit_training_candidate.anchor TO bfit_training_writer;
CREATE POLICY training_head_read ON bfit_training_candidate.head FOR SELECT TO bfit_training_writer
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
CREATE POLICY training_head_update ON bfit_training_candidate.head FOR UPDATE TO bfit_training_writer
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)))
 WITH CHECK(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
CREATE POLICY training_consent_read ON bfit_training_candidate.consent FOR SELECT TO bfit_training_writer
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
CREATE POLICY training_event_read ON bfit_training_candidate.event FOR SELECT TO bfit_training_writer
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
CREATE POLICY training_event_insert ON bfit_training_candidate.event FOR INSERT TO bfit_training_writer
 WITH CHECK(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
CREATE POLICY training_anchor_read ON bfit_training_candidate.anchor FOR SELECT TO bfit_training_writer
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
CREATE POLICY training_anchor_insert ON bfit_training_candidate.anchor FOR INSERT TO bfit_training_writer
 WITH CHECK(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
-- No direct initial provisioning, consent or lifecycle writes, deletion,
-- role membership, exposed RPCs, or provider login. Control writer TBD.
