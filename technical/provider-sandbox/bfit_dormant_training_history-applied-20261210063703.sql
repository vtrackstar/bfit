-- Hosted sandbox migration readback; dormant and unexposed.
BEGIN;
-- Approved sandbox integration: install the already tested storage/role definitions, with no API exposure, role membership grants or enrolled accounts. Embedded source comments refer to original CI rehearsal.
-- Exact candidate: history_storage_candidate.sql
-- Rollback-only candidate against the existing portable account identity.
-- Not a migration, not a second active storage authority. No client or writer grants.
CREATE SCHEMA bfit_training_candidate;
REVOKE ALL ON SCHEMA bfit_training_candidate FROM PUBLIC,anon,authenticated,service_role,bfit_account_enroller;
CREATE TABLE bfit_training_candidate.head (
 account_id uuid PRIMARY KEY REFERENCES bfit_account.identity(account_id),
 revision bigint NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
 generation bigint NOT NULL DEFAULT 0 CHECK(generation BETWEEN 0 AND 9007199254740991),
 digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$')
);
CREATE TABLE bfit_training_candidate.event (
 account_id uuid NOT NULL REFERENCES bfit_training_candidate.head(account_id),
 revision bigint NOT NULL CHECK(revision BETWEEN 2 AND 9007199254740991),
 intent text NOT NULL CHECK(octet_length(intent) BETWEEN 1 AND 256),
 base_digest text NOT NULL CHECK(base_digest ~ '^[a-f0-9]{64}$'),
 next_digest text NOT NULL CHECK(next_digest ~ '^[a-f0-9]{64}$'),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
 body jsonb NOT NULL CHECK(jsonb_typeof(body)='object' AND octet_length(body::text)<=8000000),
 PRIMARY KEY(account_id,revision),
 UNIQUE(account_id,intent),
 UNIQUE(account_id,revision,next_digest)
);
CREATE TABLE bfit_training_candidate.anchor (
 account_id uuid NOT NULL REFERENCES bfit_training_candidate.head(account_id),
 revision bigint NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991 AND (revision-1)%16=0),
 digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),
 body jsonb NOT NULL CHECK(jsonb_typeof(body)='object' AND octet_length(body::text)<=8000000),
 event_revision bigint GENERATED ALWAYS AS (CASE WHEN revision>1 THEN revision ELSE NULL END) STORED,
 PRIMARY KEY(account_id,revision),
 FOREIGN KEY(account_id,event_revision,digest) REFERENCES bfit_training_candidate.event(account_id,revision,next_digest)
);
ALTER TABLE bfit_training_candidate.head ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.head FORCE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.event ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.event FORCE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.anchor ENABLE ROW LEVEL SECURITY;
ALTER TABLE bfit_training_candidate.anchor FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA bfit_training_candidate FROM PUBLIC,anon,authenticated,service_role,bfit_account_enroller;
-- No policies, RPCs, login roles, cascades or permissions. Application continuity,
-- verified server identity, control fencing, retention and transactional writer
-- must be qualified before any future narrowly scoped backend role is proposed.

-- Exact candidate: history_writer_role_candidate.sql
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

-- Exact candidate: history_initial_role_candidate.sql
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

-- Exact candidate: history_reader_role_candidate.sql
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

-- Exact candidate: history_control_role_candidate.sql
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

-- Exact candidate: history_erasure_role_candidate.sql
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

COMMIT;
