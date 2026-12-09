-- Rollback-only owner history reader. No API role membership or deployed grants.
CREATE ROLE bfit_training_reader NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_training_reader;
GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_training_reader;
CREATE POLICY reader_identity ON bfit_account.identity FOR SELECT TO bfit_training_reader
 USING(auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid) AND account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid));
GRANT SELECT ON bfit_training_candidate.consent,bfit_training_candidate.head,bfit_training_candidate.anchor,bfit_training_candidate.event,bfit_training_candidate.initial_receipt TO bfit_training_reader;
CREATE POLICY reader_consent ON bfit_training_candidate.consent FOR SELECT TO bfit_training_reader
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
CREATE POLICY reader_head ON bfit_training_candidate.head FOR SELECT TO bfit_training_reader
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
CREATE POLICY reader_anchor ON bfit_training_candidate.anchor FOR SELECT TO bfit_training_reader
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
CREATE POLICY reader_event ON bfit_training_candidate.event FOR SELECT TO bfit_training_reader
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
CREATE POLICY reader_initial_receipt ON bfit_training_candidate.initial_receipt FOR SELECT TO bfit_training_reader
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
-- No mutation, grant option, login, or direct client access. The binding
-- is set only by trusted server code after current provider proof.

-- Separate bounded review metadata; no training payload and no mutation
-- privileges on the authoritative history. One current review per account.
CREATE TABLE bfit_training_candidate.restore_review (
 account_id uuid PRIMARY KEY REFERENCES bfit_training_candidate.head(account_id),
 review_digest text NOT NULL CHECK(review_digest ~ '^[a-f0-9]{64}$'),
 body jsonb NOT NULL CHECK(jsonb_typeof(body)='object' AND octet_length(body::text)<=8192),
 consumed boolean NOT NULL DEFAULT false
);
ALTER TABLE bfit_training_candidate.restore_review ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.restore_review FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_training_candidate.restore_review FROM PUBLIC,anon,authenticated,service_role,bfit_account_enroller,bfit_training_writer,bfit_training_linker;
GRANT SELECT,INSERT ON bfit_training_candidate.restore_review TO bfit_training_reader;
GRANT UPDATE(review_digest,body,consumed) ON bfit_training_candidate.restore_review TO bfit_training_reader;
CREATE POLICY reader_restore_review ON bfit_training_candidate.restore_review TO bfit_training_reader
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)))
 WITH CHECK(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity AS i WHERE i.account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid) AND i.auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid)));
