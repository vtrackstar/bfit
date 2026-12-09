-- Rollback-only initial link candidate. No API grants, role membership or remote deployment.
CREATE ROLE bfit_training_linker NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE TABLE bfit_training_candidate.initial_receipt (
 account_id uuid PRIMARY KEY REFERENCES bfit_training_candidate.head(account_id),
 intent text NOT NULL CHECK(octet_length(intent) BETWEEN 1 AND 256),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
 digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision=1),
 FOREIGN KEY(account_id,revision) REFERENCES bfit_training_candidate.anchor(account_id,revision)
);
ALTER TABLE bfit_training_candidate.initial_receipt ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.initial_receipt FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_training_candidate.initial_receipt FROM PUBLIC,anon,authenticated,service_role,bfit_account_enroller,bfit_training_writer;
GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_training_linker;
GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_training_linker;
CREATE POLICY linker_identity_read ON bfit_account.identity FOR SELECT TO bfit_training_linker
 USING(auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid) AND account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid));
GRANT SELECT ON bfit_training_candidate.consent,bfit_training_candidate.head,bfit_training_candidate.anchor,bfit_training_candidate.initial_receipt TO bfit_training_linker;
GRANT INSERT ON bfit_training_candidate.head,bfit_training_candidate.initial_receipt TO bfit_training_linker;
GRANT INSERT(account_id,revision,digest,body) ON bfit_training_candidate.anchor TO bfit_training_linker;
CREATE POLICY linker_consent_read ON bfit_training_candidate.consent FOR SELECT TO bfit_training_linker
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
CREATE POLICY linker_head_read ON bfit_training_candidate.head FOR SELECT TO bfit_training_linker
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
CREATE POLICY linker_head_insert ON bfit_training_candidate.head FOR INSERT TO bfit_training_linker
 WITH CHECK(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)) AND revision=1 AND generation=0);
CREATE POLICY linker_anchor_read ON bfit_training_candidate.anchor FOR SELECT TO bfit_training_linker
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)) AND revision=1);
CREATE POLICY linker_anchor_insert ON bfit_training_candidate.anchor FOR INSERT TO bfit_training_linker
 WITH CHECK(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)) AND revision=1);
CREATE POLICY linker_receipt_read ON bfit_training_candidate.initial_receipt FOR SELECT TO bfit_training_linker
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
CREATE POLICY linker_receipt_insert ON bfit_training_candidate.initial_receipt FOR INSERT TO bfit_training_linker
 WITH CHECK(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)) AND revision=1);
-- No update/delete, event access, provisioning, consent mutation or role membership.
