"""Disposable extension rehearsal using the established baseline fixture setup.
No live migration, provider credentials or activation.
"""
import os,runpy
from .store import connect
from .test_provider_enrollment_session_candidate import A,B,S,ROOT
from .check_current_mixed_initial_sql import HOLD,one
def main():
    assert os.environ.get("CI")=="true" and os.environ.get("BFIT_SYNTHETIC_DSN")=="postgresql://bfit_fixture:local_fixture_only@127.0.0.1:5432/bfit_synthetic"
    ext=runpy.run_path(str(ROOT.parents[1]/"build-customer-dormant-core-extension.py"))
    with connect() as db,db.transaction(force_rollback=True):
        assert one(db,"SELECT current_database()='bfit_synthetic' AND to_regnamespace('bfit_account') IS NULL AS result")
        db.execute("CREATE ROLE anon NOLOGIN")
        db.execute("CREATE ROLE authenticated NOLOGIN")
        # Model the existing Supabase API role in this disposable database;
        # dormant state SQL explicitly revokes it and checks its privileges.
        db.execute("CREATE ROLE authenticator NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION")
        db.execute("CREATE ROLE service_role NOLOGIN BYPASSRLS")
        db.execute("CREATE SCHEMA auth")
        db.execute("""CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
          AS $test$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $test$""")
        db.execute("""CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
          AS $test$ SELECT (auth.jwt()->>'sub')::uuid $test$""")
        db.execute("CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,role text,email_confirmed_at timestamptz,is_anonymous boolean,deleted_at timestamptz,banned_until timestamptz)")
        db.execute("CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),not_after timestamptz)")
        db.execute((ROOT/"20261208000100_account_identity.sql").read_text())
        db.execute("CREATE TABLE bfit_account.qa_native_subject(subject uuid PRIMARY KEY)")
        db.execute("INSERT INTO auth.users VALUES (%s,'fixture-customer@example.invalid','authenticated',now(),false,NULL,NULL),(%s,'bfit-qa-test@example.com','authenticated',now(),false,NULL,NULL)",(A,B))
        db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(S,A))
        db.execute((ROOT/"20261208000200_account_enrollment.sql").read_text())
        db.execute("CREATE ROLE bfit_training_controller NOLOGIN NOINHERIT NOBYPASSRLS")
        db.execute("CREATE SCHEMA bfit_training_candidate")
        db.execute("CREATE TABLE bfit_training_candidate.consent(account_id uuid PRIMARY KEY REFERENCES bfit_account.identity,enabled boolean NOT NULL DEFAULT false,revision bigint NOT NULL,epoch bigint NOT NULL)")
        db.execute("ALTER TABLE bfit_training_candidate.consent ENABLE ROW LEVEL SECURITY")
        db.execute("ALTER TABLE bfit_training_candidate.consent FORCE ROW LEVEL SECURITY")
        db.execute("REVOKE ALL ON bfit_training_candidate.consent FROM PUBLIC,anon,authenticated,service_role")
        db.execute("GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_training_controller")
        db.execute("GRANT SELECT(account_id,auth_subject,lifecycle,revision),UPDATE(lifecycle,revision) ON bfit_account.identity TO bfit_training_controller")
        db.execute("GRANT SELECT,INSERT(account_id,enabled,revision,epoch),UPDATE(enabled,revision,epoch) ON bfit_training_candidate.consent TO bfit_training_controller")
        identity_pred="auth_subject=nullif(current_setting('bfit.training_subject',true),'')::uuid AND account_id=nullif(current_setting('bfit.training_account',true),'')::uuid"
        db.execute("CREATE POLICY controller_identity_read ON bfit_account.identity FOR SELECT TO bfit_training_controller USING ("+identity_pred+")")
        db.execute("CREATE POLICY controller_identity_update ON bfit_account.identity FOR UPDATE TO bfit_training_controller USING ("+identity_pred+") WITH CHECK ("+identity_pred+")")
        consent_pred="account_id=nullif(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=consent.account_id AND i.auth_subject=nullif(current_setting('bfit.training_subject',true),'')::uuid)"
        db.execute("CREATE POLICY controller_consent_read ON bfit_training_candidate.consent FOR SELECT TO bfit_training_controller USING ("+consent_pred+")")
        db.execute("CREATE POLICY controller_consent_update ON bfit_training_candidate.consent FOR UPDATE TO bfit_training_controller USING ("+consent_pred+") WITH CHECK ("+consent_pred+")")
        db.execute("CREATE POLICY controller_consent_initialize ON bfit_training_candidate.consent FOR INSERT TO bfit_training_controller WITH CHECK ("+consent_pred+" AND enabled IS FALSE AND revision=0 AND epoch=1 AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=consent.account_id AND i.lifecycle='active' AND i.revision=1))")
        db.execute("CREATE ROLE bfit_training_linker NOLOGIN NOINHERIT NOBYPASSRLS")
        db.execute("GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_training_linker")
        db.execute("GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_training_linker")
        db.execute("CREATE POLICY linker_identity_read ON bfit_account.identity FOR SELECT TO bfit_training_linker USING ("+identity_pred+")")
        db.execute("GRANT SELECT ON bfit_training_candidate.consent TO bfit_training_linker")
        db.execute("CREATE POLICY linker_consent_read ON bfit_training_candidate.consent FOR SELECT TO bfit_training_linker USING ("+consent_pred+")")
        db.execute("CREATE TABLE bfit_training_candidate.head(account_id uuid PRIMARY KEY REFERENCES bfit_account.identity,revision bigint NOT NULL CHECK(revision>=1),generation bigint NOT NULL DEFAULT 0 CHECK(generation>=0),digest text NOT NULL)")
        db.execute("CREATE TABLE bfit_training_candidate.anchor(account_id uuid REFERENCES bfit_training_candidate.head,revision bigint NOT NULL,digest text NOT NULL,body jsonb NOT NULL,event_revision bigint,PRIMARY KEY(account_id,revision))")
        db.execute("CREATE TABLE bfit_training_candidate.initial_receipt(account_id uuid PRIMARY KEY REFERENCES bfit_training_candidate.head,revision bigint NOT NULL DEFAULT 1 CHECK(revision=1),intent text NOT NULL,fingerprint text NOT NULL,digest text NOT NULL,FOREIGN KEY(account_id,revision) REFERENCES bfit_training_candidate.anchor)")
        for table in ("head","anchor","initial_receipt"):
            name="bfit_training_candidate."+table
            db.execute("ALTER TABLE "+name+" ENABLE ROW LEVEL SECURITY")
            db.execute("ALTER TABLE "+name+" FORCE ROW LEVEL SECURITY")
            db.execute("REVOKE ALL ON "+name+" FROM PUBLIC,anon,authenticated,service_role")
            db.execute("GRANT SELECT,INSERT ON "+name+" TO bfit_training_linker")
            pred=consent_pred.replace("consent.account_id",table+".account_id")
            db.execute("CREATE POLICY linker_read ON "+name+" FOR SELECT TO bfit_training_linker USING ("+pred+(" AND revision=1" if table=="anchor" else "")+")")
            db.execute("CREATE POLICY linker_insert ON "+name+" FOR INSERT TO bfit_training_linker WITH CHECK ("+pred+" AND revision=1"+(" AND generation=0" if table=="head" else "")+")")
        db.execute("CREATE ROLE bfit_training_writer NOLOGIN NOINHERIT NOBYPASSRLS")
        db.execute("GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_training_writer")
        db.execute("GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_training_writer")
        db.execute("CREATE POLICY writer_identity_read ON bfit_account.identity FOR SELECT TO bfit_training_writer USING ("+identity_pred+")")
        db.execute("CREATE TABLE bfit_training_candidate.event(account_id uuid REFERENCES bfit_training_candidate.head,revision bigint NOT NULL CHECK(revision>=2),intent text NOT NULL,base_digest text NOT NULL,next_digest text NOT NULL,fingerprint text NOT NULL,body jsonb NOT NULL,PRIMARY KEY(account_id,revision),UNIQUE(account_id,intent))")
        db.execute("ALTER TABLE bfit_training_candidate.event ADD UNIQUE(account_id,revision,next_digest)")
        db.execute("ALTER TABLE bfit_training_candidate.anchor ADD FOREIGN KEY(account_id,event_revision,digest) REFERENCES bfit_training_candidate.event(account_id,revision,next_digest)")
        db.execute("ALTER TABLE bfit_training_candidate.event ENABLE ROW LEVEL SECURITY")
        db.execute("ALTER TABLE bfit_training_candidate.event FORCE ROW LEVEL SECURITY")
        db.execute("REVOKE ALL ON bfit_training_candidate.event FROM PUBLIC,anon,authenticated,service_role")
        db.execute("GRANT SELECT ON bfit_training_candidate.consent,bfit_training_candidate.head,bfit_training_candidate.anchor,bfit_training_candidate.event TO bfit_training_writer")
        db.execute("GRANT INSERT ON bfit_training_candidate.event,bfit_training_candidate.anchor TO bfit_training_writer")
        db.execute("GRANT UPDATE(revision,digest) ON bfit_training_candidate.head TO bfit_training_writer")
        for table in ("consent","head","anchor","event"):
            name="bfit_training_candidate."+table
            pred=consent_pred.replace("consent.account_id",table+".account_id")
            db.execute("CREATE POLICY writer_read ON "+name+" FOR SELECT TO bfit_training_writer USING ("+pred+")")
            if table in ("anchor","event"):db.execute("CREATE POLICY writer_insert ON "+name+" FOR INSERT TO bfit_training_writer WITH CHECK ("+pred+")")
            if table=="head":db.execute("CREATE POLICY writer_update ON "+name+" FOR UPDATE TO bfit_training_writer USING ("+pred+") WITH CHECK ("+pred+")")
        import runpy
        bundle=runpy.run_path(str(ROOT.parents[1]/"build-customer-disabled-deployment.py"))["build"]()
        db.execute(bundle)
        assert db.execute("SELECT enabled FROM bfit_account.customer_release_gate WHERE singleton").fetchone()["enabled"] is False
        print("BFIT_CUSTOMER_DISABLED_DEPLOYMENT_BUNDLE_PASS; customer_gate=false; hosted_shape_fk=true; no_api_grants=true")

        # Model the actual observed dormant gate columns. The deployed
        # owner-only gate body is separately reviewed; never turn it on here.
        db.execute("ALTER TABLE bfit_account.customer_release_gate ADD COLUMN owner_pilot_enabled boolean NOT NULL DEFAULT false, ADD COLUMN owner_pilot_subject uuid REFERENCES auth.users(id)")
        before=one(db,"SELECT count(*) AS result FROM bfit_training_candidate.head")
        with db.transaction(force_rollback=True):
            db.execute(ext["build"]())
            assert one(db,"SELECT count(*) AS result FROM bfit_training_candidate.head")==before
            assert one(db,"SELECT NOT enabled AND NOT owner_pilot_enabled AS result FROM bfit_account.customer_release_gate WHERE singleton")
            for gateway,sigs in ext["GRANTS"].items():
                for sig in sigs:
                    qualified="bfit_account."+sig
                    for role in ext["GRANTS"]:
                        assert one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,qualified))==(role==gateway)
                    for role in ("anon","authenticated","service_role","authenticator"):
                        assert not one(db,"SELECT has_function_privilege(%s,%s,'EXECUTE') AS result",(role,qualified))
            db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
            assert one(db,"SELECT bfit_account.customer_mixed_review_base(%s::uuid) AS result",(A,))==HOLD
            assert one(db,"SELECT bfit_account.customer_journal_read(%s::uuid) AS result",(A,))==HOLD
            db.execute("RESET ROLE")
            for gateway in ext["GRANTS"]:
                assert not one(db,"SELECT has_table_privilege(%s,'bfit_training_candidate.customer_journal','SELECT,INSERT,UPDATE,DELETE') AS result",(gateway,))
        assert one(db,"SELECT to_regclass('bfit_training_candidate.customer_journal') IS NULL AND to_regprocedure('bfit_account.customer_mixed_origin(uuid)') IS NULL AS result")
        assert one(db,"SELECT NOT enabled AND NOT owner_pilot_enabled AS result FROM bfit_account.customer_release_gate WHERE singleton")
    print("BFIT_DORMANT_CORE_EXTENSION_ROLLBACK_PASS; exact pinned core sources, narrow gateway grants, default-off, rollback, no provider access")
if __name__=="__main__":main()
