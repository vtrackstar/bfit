-- Disposable-only projection of the existing history tables and ownership policies.
-- Inventory reads only account_id; payload columns are irrelevant to this suite.
\set ON_ERROR_STOP on
CREATE ROLE bfit_customer_history_reader NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE bfit_customer_history_gateway NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE bfit_customer_history_login LOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD 'disposable_history_fixture_only';
GRANT bfit_customer_history_gateway TO bfit_customer_history_login WITH INHERIT FALSE;
GRANT USAGE ON SCHEMA bfit_account TO bfit_customer_history_reader,bfit_customer_history_gateway;
GRANT USAGE ON SCHEMA bfit_training_candidate TO bfit_customer_history_reader;
GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_customer_history_reader;
CREATE POLICY customer_history_identity_read ON bfit_account.identity FOR SELECT TO bfit_customer_history_reader USING (auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid);
GRANT SELECT(account_id,enabled,revision,epoch) ON bfit_training_candidate.consent TO bfit_customer_history_reader;
CREATE POLICY inventory_scope_read ON bfit_training_candidate.consent FOR SELECT TO bfit_customer_history_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=consent.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE TABLE bfit_training_candidate.head(account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id));
ALTER TABLE bfit_training_candidate.head ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.head FORCE ROW LEVEL SECURITY;
GRANT SELECT(account_id) ON bfit_training_candidate.head TO bfit_customer_history_reader;
CREATE POLICY inventory_scope_read ON bfit_training_candidate.head FOR SELECT TO bfit_customer_history_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=head.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE TABLE bfit_training_candidate.anchor(account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id));
ALTER TABLE bfit_training_candidate.anchor ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.anchor FORCE ROW LEVEL SECURITY;
GRANT SELECT(account_id) ON bfit_training_candidate.anchor TO bfit_customer_history_reader;
CREATE POLICY inventory_scope_read ON bfit_training_candidate.anchor FOR SELECT TO bfit_customer_history_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=anchor.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE TABLE bfit_training_candidate.event(account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id));
ALTER TABLE bfit_training_candidate.event ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.event FORCE ROW LEVEL SECURITY;
GRANT SELECT(account_id) ON bfit_training_candidate.event TO bfit_customer_history_reader;
CREATE POLICY inventory_scope_read ON bfit_training_candidate.event FOR SELECT TO bfit_customer_history_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=event.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE TABLE bfit_training_candidate.initial_receipt(account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id));
ALTER TABLE bfit_training_candidate.initial_receipt ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.initial_receipt FORCE ROW LEVEL SECURITY;
GRANT SELECT(account_id) ON bfit_training_candidate.initial_receipt TO bfit_customer_history_reader;
CREATE POLICY inventory_scope_read ON bfit_training_candidate.initial_receipt FOR SELECT TO bfit_customer_history_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=initial_receipt.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE TABLE bfit_training_candidate.customer_journal(account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id));
ALTER TABLE bfit_training_candidate.customer_journal ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.customer_journal FORCE ROW LEVEL SECURITY;
GRANT SELECT(account_id) ON bfit_training_candidate.customer_journal TO bfit_customer_history_reader;
CREATE POLICY inventory_scope_read ON bfit_training_candidate.customer_journal FOR SELECT TO bfit_customer_history_reader USING (account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=customer_journal.account_id AND i.auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND i.lifecycle IN ('active','paused')));
CREATE TABLE bfit_training_candidate.erasure_receipt(account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id));
ALTER TABLE bfit_training_candidate.erasure_receipt ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.erasure_receipt FORCE ROW LEVEL SECURITY;

CREATE TABLE bfit_training_candidate.restore_review(account_id uuid NOT NULL REFERENCES bfit_account.identity(account_id));
ALTER TABLE bfit_training_candidate.restore_review ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.restore_review FORCE ROW LEVEL SECURITY;

GRANT EXECUTE ON FUNCTION bfit_account.customer_session_subject(),bfit_account.customer_trial_scope_matches(uuid,uuid) TO bfit_customer_history_reader;
CREATE TABLE public.bfit_account_sync_training_snapshot(user_id uuid PRIMARY KEY REFERENCES auth.users(id));
ALTER TABLE public.bfit_account_sync_training_snapshot ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bfit_account_sync_training_snapshot FORCE ROW LEVEL SECURITY;
\ir initial-history-inventory.candidate.sql
DO $$ BEGIN
 IF has_function_privilege('authenticated','bfit_account.customer_initial_history_inventory(uuid)','EXECUTE')
 OR has_function_privilege('bfit_customer_history_login','bfit_account.customer_initial_history_inventory(uuid)','EXECUTE')
 OR has_column_privilege('bfit_customer_history_gateway','bfit_training_candidate.head','account_id','SELECT')
 OR has_column_privilege('bfit_customer_history_reader','bfit_training_candidate.head','account_id','INSERT')
 OR has_column_privilege('authenticated','public.bfit_account_sync_training_snapshot','user_id','SELECT')
 OR has_column_privilege('bfit_customer_history_gateway','public.bfit_account_sync_training_snapshot','user_id','SELECT')
 THEN RAISE EXCEPTION 'unexpected history inventory authority';END IF;
END $$;
