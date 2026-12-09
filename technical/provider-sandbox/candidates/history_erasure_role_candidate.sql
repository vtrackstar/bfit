-- Rollback-only erasure rehearsal. No provider migration or live role membership.
CREATE ROLE bfit_training_eraser NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_training_eraser;
GRANT SELECT(account_id,lifecycle,revision) ON bfit_account.identity TO bfit_training_eraser;
CREATE POLICY eraser_identity_read ON bfit_account.identity FOR SELECT TO bfit_training_eraser
 USING(account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND lifecycle='deletion-review');
GRANT SELECT(account_id,enabled,revision,epoch) ON bfit_training_candidate.consent TO bfit_training_eraser;
CREATE POLICY eraser_consent_read ON bfit_training_candidate.consent FOR SELECT TO bfit_training_eraser USING(account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND i.lifecycle='deletion-review'));
CREATE TABLE bfit_training_candidate.erasure_receipt (
 account_id uuid PRIMARY KEY REFERENCES bfit_account.identity(account_id),
 evidence_digest text NOT NULL CHECK(evidence_digest ~ '^[a-f0-9]{64}$'),
 identity_revision bigint NOT NULL CHECK(identity_revision>=1),
 consent_revision bigint NOT NULL CHECK(consent_revision>=0),
 epoch bigint NOT NULL CHECK(epoch>=0),
 counts jsonb NOT NULL CHECK(jsonb_typeof(counts)='object' AND octet_length(counts::text)<=2048)
);
ALTER TABLE bfit_training_candidate.erasure_receipt ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.erasure_receipt FORCE ROW LEVEL SECURITY;
REVOKE ALL ON bfit_training_candidate.erasure_receipt FROM PUBLIC,anon,authenticated,service_role,bfit_account_enroller,bfit_training_writer,bfit_training_linker,bfit_training_reader,bfit_training_controller;
GRANT SELECT,INSERT ON bfit_training_candidate.erasure_receipt TO bfit_training_eraser;
CREATE POLICY eraser_receipt_read ON bfit_training_candidate.erasure_receipt FOR SELECT TO bfit_training_eraser USING(account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND i.lifecycle='deletion-review'));
CREATE POLICY eraser_receipt_insert ON bfit_training_candidate.erasure_receipt FOR INSERT TO bfit_training_eraser WITH CHECK(account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND i.lifecycle='deletion-review'));
GRANT SELECT(account_id),DELETE ON bfit_training_candidate.restore_review TO bfit_training_eraser;
CREATE POLICY eraser_restore_review_read ON bfit_training_candidate.restore_review FOR SELECT TO bfit_training_eraser USING(account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND i.lifecycle='deletion-review'));
CREATE POLICY eraser_restore_review_delete ON bfit_training_candidate.restore_review FOR DELETE TO bfit_training_eraser USING(account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND i.lifecycle='deletion-review'));
GRANT SELECT(account_id),DELETE ON bfit_training_candidate.initial_receipt TO bfit_training_eraser;
CREATE POLICY eraser_initial_receipt_read ON bfit_training_candidate.initial_receipt FOR SELECT TO bfit_training_eraser USING(account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND i.lifecycle='deletion-review'));
CREATE POLICY eraser_initial_receipt_delete ON bfit_training_candidate.initial_receipt FOR DELETE TO bfit_training_eraser USING(account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND i.lifecycle='deletion-review'));
GRANT SELECT(account_id),DELETE ON bfit_training_candidate.anchor TO bfit_training_eraser;
CREATE POLICY eraser_anchor_read ON bfit_training_candidate.anchor FOR SELECT TO bfit_training_eraser USING(account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND i.lifecycle='deletion-review'));
CREATE POLICY eraser_anchor_delete ON bfit_training_candidate.anchor FOR DELETE TO bfit_training_eraser USING(account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND i.lifecycle='deletion-review'));
GRANT SELECT(account_id),DELETE ON bfit_training_candidate.event TO bfit_training_eraser;
CREATE POLICY eraser_event_read ON bfit_training_candidate.event FOR SELECT TO bfit_training_eraser USING(account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND i.lifecycle='deletion-review'));
CREATE POLICY eraser_event_delete ON bfit_training_candidate.event FOR DELETE TO bfit_training_eraser USING(account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND i.lifecycle='deletion-review'));
GRANT SELECT(account_id),DELETE ON bfit_training_candidate.head TO bfit_training_eraser;
CREATE POLICY eraser_head_read ON bfit_training_candidate.head FOR SELECT TO bfit_training_eraser USING(account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND i.lifecycle='deletion-review'));
CREATE POLICY eraser_head_delete ON bfit_training_candidate.head FOR DELETE TO bfit_training_eraser USING(account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND EXISTS (SELECT 1 FROM bfit_account.identity i WHERE i.account_id=(SELECT nullif(current_setting('bfit.erasure_account',true),'')::uuid) AND i.lifecycle='deletion-review'));
-- Keep identity and disabled consent fence. No raw payload SELECT, UPDATE,
-- TRUNCATE, auth-user deletion, receipt deletion or client-facing RPC.
