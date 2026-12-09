-- Rollback-only owner history reader. No API role membership or deployed grants.
CREATE ROLE bfit_training_reader NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_training_reader;
GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_training_reader;
CREATE POLICY reader_identity ON bfit_account.identity FOR SELECT TO bfit_training_reader
 USING(auth_subject=(SELECT nullif(current_setting('bfit.training_subject',true),'')::uuid) AND account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid));
GRANT SELECT ON bfit_training_candidate.consent,bfit_training_candidate.head,bfit_training_candidate.anchor,bfit_training_candidate.event,bfit_training_candidate.initial_receipt TO bfit_training_reader;
CREATE POLICY reader_consent ON bfit_training_candidate.consent FOR SELECT TO bfit_training_reader
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid));
CREATE POLICY reader_head ON bfit_training_candidate.head FOR SELECT TO bfit_training_reader
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid));
CREATE POLICY reader_anchor ON bfit_training_candidate.anchor FOR SELECT TO bfit_training_reader
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid));
CREATE POLICY reader_event ON bfit_training_candidate.event FOR SELECT TO bfit_training_reader
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid));
CREATE POLICY reader_initial_receipt ON bfit_training_candidate.initial_receipt FOR SELECT TO bfit_training_reader
 USING(account_id=(SELECT nullif(current_setting('bfit.training_account',true),'')::uuid));
-- No mutation, grant option, login, or direct client access. The binding
-- is set only by trusted server code after current provider proof.
